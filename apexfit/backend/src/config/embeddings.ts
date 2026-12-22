import prisma from './prisma'

export const EMBEDDING_PROVIDER = 'ollama' as const
export const EMBEDDING_MODEL = process.env.OLLAMA_EMBED_MODEL?.trim() || 'nomic-embed-text'
export const EMBEDDING_BASE_URL = (process.env.OLLAMA_BASE_URL?.trim() || 'http://localhost:11434').replace(/\/$/, '')
export const VECTOR_DIM = Number.parseInt(process.env.OLLAMA_EMBED_DIMENSIONS ?? '', 10) || 0
const MAX_INPUT_CHARS = 8000

function toVectorLiteral(vec: number[]): string {
  // pgvector accepts a text literal like '[0.1,0.2,...]' cast with ::vector
  return `[${vec.join(',')}]`
}

// Fixed at the DB layer (see migration 20260704000000_pgvector_native_column) —
// pgvector requires one fixed dimension per column. If EMBEDDING_MODEL is ever
// changed to something with a different output size, this column (and its
// HNSW index) must be recreated at the new size.
const PGVECTOR_DIM = 768

function parseEmbedding(value: unknown): number[] {
  if (Array.isArray(value)) {
    return value.map(Number).filter(n => Number.isFinite(n))
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parseEmbedding(parsed)
    } catch {
      return []
    }
  }
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).map(Number).filter(n => Number.isFinite(n))
  }
  return []
}

async function requestOllamaEmbedding(text: string): Promise<number[] | null> {
  const payloads: Array<{ url: string; body: Record<string, unknown> }> = [
    {
      url: `${EMBEDDING_BASE_URL}/api/embeddings`,
      body: {
        model: EMBEDDING_MODEL,
        prompt: text.slice(0, MAX_INPUT_CHARS),
      },
    },
    {
      url: `${EMBEDDING_BASE_URL}/api/embed`,
      body: {
        model: EMBEDDING_MODEL,
        input: text.slice(0, MAX_INPUT_CHARS),
      },
    },
  ]

  for (const attempt of payloads) {
    try {
      const response = await fetch(attempt.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(attempt.body),
      })

      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        console.warn(`[RAG] Ollama embedding request failed (${response.status}) at ${attempt.url}: ${detail || response.statusText}`)
        continue
      }

      const data = await response.json() as {
        embedding?: unknown
        embeddings?: unknown
      }

      const embedding = Array.isArray(data.embedding)
        ? data.embedding
        : Array.isArray(data.embeddings)
          ? data.embeddings[0]
          : null

      const vec = parseEmbedding(embedding)
      if (vec.length) return vec
    } catch (err) {
      console.warn(`[RAG] Ollama embedding request error at ${attempt.url}:`, err)
    }
  }

  return null
}

export async function generateEmbedding(text: string): Promise<number[] | null> {
  const embedding = await requestOllamaEmbedding(text)
  if (!embedding) {
    console.error('[RAG] Embedding generation failed: Ollama returned no vector')
    return null
  }

  if (VECTOR_DIM > 0 && embedding.length !== VECTOR_DIM) {
    console.warn(`[RAG] Ollama embedding dimension mismatch: got ${embedding.length}, expected ${VECTOR_DIM}. Proceeding anyway.`)
  }

  return embedding
}

export async function storeEmbedding(
  userId: string,
  chunkType: 'workout' | 'body' | 'meal' | 'profile' | 'plateau_analysis',
  content: string,
  metadata: Record<string, unknown> = {},
): Promise<boolean> {
  const embedding = await generateEmbedding(content)
  if (!embedding) return false

  // Only populate the native vector column when the dimension actually
  // matches the fixed column size — pgvector will throw a hard DB error on
  // a mismatched cast, and a model swap producing a different size should
  // fail loudly here rather than corrupt the index. The row is still stored
  // via the legacy JSONB column either way (rollback-safe), it just won't
  // be retrievable via the pgvector search path until the column is migrated.
  const canUseVector = embedding.length === PGVECTOR_DIM
  if (!canUseVector) {
    console.warn(`[RAG] Embedding dimension ${embedding.length} != pgvector column dimension ${PGVECTOR_DIM}; storing JSONB only, this row will be invisible to vector search.`)
  }

  try {
    if (canUseVector) {
      await prisma.$executeRaw`
        INSERT INTO fitness_embeddings
          (id, user_id, chunk_type, content, embedding, embedding_vec, metadata, created_at)
        VALUES (
          gen_random_uuid()::text,
          ${userId},
          ${chunkType},
          ${content},
          ${JSON.stringify(embedding)}::jsonb,
          ${toVectorLiteral(embedding)}::vector,
          ${JSON.stringify({
            provider: EMBEDDING_PROVIDER,
            model: EMBEDDING_MODEL,
            dimensions: embedding.length,
            ...metadata,
          })}::jsonb,
          NOW()
        )
      `
    } else {
      await prisma.$executeRaw`
        INSERT INTO fitness_embeddings
          (id, user_id, chunk_type, content, embedding, metadata, created_at)
        VALUES (
          gen_random_uuid()::text,
          ${userId},
          ${chunkType},
          ${content},
          ${JSON.stringify(embedding)}::jsonb,
          ${JSON.stringify({
            provider: EMBEDDING_PROVIDER,
            model: EMBEDDING_MODEL,
            dimensions: embedding.length,
            ...metadata,
          })}::jsonb,
          NOW()
        )
      `
    }
    console.log('[RAG] ✅ Stored ' + chunkType + ' embedding for user ' + userId.slice(0, 8) + '…')
    return true
  } catch (err) {
    console.error('[RAG] Failed to store embedding:', err)
    return false
  }
}

export interface EmbeddingChunk {
  content: string
  chunk_type: string
  similarity: number
  metadata: Record<string, unknown>
}

// Unlike storeEmbedding (which always APPENDS — correct for episodic
// history like one workout or one meal), a profile snapshot represents the
// user's CURRENT state: body stats, goals, equipment, injuries, and any
// currently-plateaued lifts. Only one should ever exist per user. Appending
// here instead would leave a stale snapshot (e.g. one written before an
// injury was reported) semantically retrievable right alongside — or
// instead of — the current one, which is a real safety concern for injury
// context specifically, not just staleness. So this deletes any previous
// snapshot before inserting the new one.
export async function storeProfileSnapshot(
  userId: string,
  content: string,
  metadata: Record<string, unknown> = {},
): Promise<boolean> {
  try {
    await prisma.$executeRaw`DELETE FROM fitness_embeddings WHERE user_id = ${userId} AND chunk_type = 'profile'`
  } catch (err) {
    console.error('[RAG] Failed to clear previous profile snapshot (inserting new one anyway):', err)
  }
  return storeEmbedding(userId, 'profile', content, metadata)
}

// ─── Plateau-cause embedding lifecycle (one row per user per exercise) ────
// Unlike the profile snapshot (one row per user, always fully replaced) or
// episodic chunks (always appended), a plateau-cause chunk has a natural
// per-exercise identity: it exists exactly while that specific lift is
// plateaued, and should be created the moment a plateau is first detected,
// updated in place while it persists (the cause can shift week to week —
// protein recovers, strain rises), and deleted the moment it resolves. The
// partial unique index in migration 20260714010000 is what makes "upsert
// keyed on exerciseId" possible and race-safe; see that migration for why
// that matters under concurrent refreshes.

// Which exercises currently have a plateau-cause chunk — used by the caller
// to diff against the live plateau list and know which ones just resolved.
export async function listPlateauCauseExerciseIds(userId: string): Promise<string[]> {
  try {
    const rows = await prisma.$queryRaw<Array<{ exercise_id: string | null }>>`
      SELECT metadata->>'exerciseId' AS exercise_id
      FROM fitness_embeddings
      WHERE user_id = ${userId} AND chunk_type = 'plateau_analysis'
    `
    return rows.map(r => r.exercise_id).filter((id): id is string => Boolean(id))
  } catch (err) {
    console.error('[RAG] Failed to list existing plateau-cause exercise ids:', err)
    return []
  }
}

// Plateau resolved (or the exercise dropped out of the current summary
// entirely) — remove just that exercise's chunk, leaving every other
// currently-plateaued lift's chunk untouched.
export async function deletePlateauCauseEmbedding(userId: string, exerciseId: string): Promise<void> {
  try {
    const result = await prisma.$executeRaw`
      DELETE FROM fitness_embeddings
      WHERE user_id = ${userId}
        AND chunk_type = 'plateau_analysis'
        AND metadata->>'exerciseId' = ${exerciseId}
    `
    if (result) console.log(`[RAG] Plateau resolved — removed cause embedding for exercise ${exerciseId}`)
  } catch (err) {
    console.error(`[RAG] Failed to delete plateau-cause embedding for exercise ${exerciseId}:`, err)
  }
}

// Plateau newly detected → creates the row. Still plateaued but the cause
// text changed → replaces it in place. Still plateaued and nothing about
// the cause changed → skipped before ever calling the embedding model, since
// that network round-trip is the one genuinely expensive step here and a
// day-to-day refresh with an identical conclusion shouldn't pay for it.
export async function upsertPlateauCauseEmbedding(
  userId: string,
  exerciseId: string,
  content: string,
  metadata: Record<string, unknown> = {},
): Promise<boolean> {
  try {
    const existing = await prisma.$queryRaw<Array<{ content: string }>>`
      SELECT content FROM fitness_embeddings
      WHERE user_id = ${userId} AND chunk_type = 'plateau_analysis' AND metadata->>'exerciseId' = ${exerciseId}
      LIMIT 1
    `
    if (existing.length && existing[0].content === content) {
      console.log(`[RAG] Plateau cause for exercise ${exerciseId} unchanged — skipping re-embed`)
      return true
    }
  } catch (err) {
    console.error(`[RAG] Failed to check existing plateau-cause content for exercise ${exerciseId} (upserting anyway):`, err)
  }

  const embedding = await generateEmbedding(content)
  if (!embedding) return false

  const canUseVector = embedding.length === PGVECTOR_DIM
  if (!canUseVector) {
    console.warn(`[RAG] Embedding dimension ${embedding.length} != pgvector column dimension ${PGVECTOR_DIM}; storing JSONB only, this row will be invisible to vector search.`)
  }

  const fullMetadata = {
    provider: EMBEDDING_PROVIDER,
    model: EMBEDDING_MODEL,
    dimensions: embedding.length,
    exerciseId,
    ...metadata,
  }

  try {
    if (canUseVector) {
      await prisma.$executeRaw`
        INSERT INTO fitness_embeddings
          (id, user_id, chunk_type, content, embedding, embedding_vec, metadata, created_at)
        VALUES (
          gen_random_uuid()::text, ${userId}, 'plateau_analysis', ${content},
          ${JSON.stringify(embedding)}::jsonb, ${toVectorLiteral(embedding)}::vector,
          ${JSON.stringify(fullMetadata)}::jsonb, NOW()
        )
        ON CONFLICT (user_id, (metadata->>'exerciseId')) WHERE chunk_type = 'plateau_analysis'
        DO UPDATE SET
          content       = EXCLUDED.content,
          embedding     = EXCLUDED.embedding,
          embedding_vec = EXCLUDED.embedding_vec,
          metadata      = EXCLUDED.metadata,
          created_at    = NOW()
      `
    } else {
      await prisma.$executeRaw`
        INSERT INTO fitness_embeddings
          (id, user_id, chunk_type, content, embedding, metadata, created_at)
        VALUES (
          gen_random_uuid()::text, ${userId}, 'plateau_analysis', ${content},
          ${JSON.stringify(embedding)}::jsonb, ${JSON.stringify(fullMetadata)}::jsonb, NOW()
        )
        ON CONFLICT (user_id, (metadata->>'exerciseId')) WHERE chunk_type = 'plateau_analysis'
        DO UPDATE SET
          content    = EXCLUDED.content,
          embedding  = EXCLUDED.embedding,
          metadata   = EXCLUDED.metadata,
          created_at = NOW()
      `
    }
    console.log(`[RAG] ✅ Upserted plateau-cause embedding for exercise ${exerciseId}`)
    return true
  } catch (err) {
    console.error(`[RAG] Failed to upsert plateau-cause embedding for exercise ${exerciseId}:`, err)
    return false
  }
}

export async function searchRelevantChunks(
  userId: string,
  query: string,
  limit = 6,
  threshold = 0.25,
): Promise<EmbeddingChunk[]> {
  const queryEmbedding = await generateEmbedding(query)
  if (!queryEmbedding) return []

  if (queryEmbedding.length !== PGVECTOR_DIM) {
    console.warn(`[RAG] Query embedding dimension ${queryEmbedding.length} != pgvector column dimension ${PGVECTOR_DIM}; cannot search.`)
    return []
  }

  try {
    const queryVec = toVectorLiteral(queryEmbedding)

    // `<=>` is pgvector's cosine DISTANCE operator (0 = identical), so
    // similarity = 1 - distance. The HNSW index on embedding_vec
    // (see migration 20260704000000_pgvector_native_column) makes this an
    // approximate-nearest-neighbor search across the user's ENTIRE history —
    // no more capping to the most recent 200 rows like the old JS-side scan.
    const rows = await prisma.$queryRaw<Array<{
      content: string
      chunk_type: string
      metadata: unknown
      similarity: number
    }>>`
      SELECT
        content,
        chunk_type,
        metadata,
        1 - (embedding_vec <=> ${queryVec}::vector) AS similarity
      FROM fitness_embeddings
      WHERE user_id = ${userId}
        AND embedding_vec IS NOT NULL
        AND metadata->>'model' = ${EMBEDDING_MODEL}
      ORDER BY embedding_vec <=> ${queryVec}::vector
      LIMIT ${limit}
    `

    if (!rows.length) {
      console.log('[RAG] No embeddings found for user ' + userId.slice(0, 8) + '…')
      return []
    }

    const scored = rows
      .map(row => ({
        content:    row.content,
        chunk_type: row.chunk_type,
        similarity: Number(row.similarity),
        metadata:   (row.metadata && typeof row.metadata === 'object' ? row.metadata : {}) as Record<string, unknown>,
      }))
      .filter(r => r.similarity >= threshold)

    console.log('[RAG] Found ' + scored.length + ' relevant chunks (threshold: ' + threshold + ')')
    return scored
  } catch (err) {
    console.error('[RAG] Search failed:', err)
    return []
  }
}
