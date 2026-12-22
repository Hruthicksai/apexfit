-- ─────────────────────────────────────────────────────────────────────────────
-- BUG FIX: the previous migration (20260617080648_restore_embeddings) was
-- mis-named "restore" but actually contained `DROP TABLE "fitness_embeddings"`.
-- That dropped the table that the entire RAG pipeline (config/embeddings.ts,
-- rag.service.ts, seedEmbeddings.ts, coach.controller.ts) reads from and
-- writes to, while schema.prisma still declares the `fitness_embeddings`
-- model. Every storeEmbedding()/searchRelevantChunks() call was silently
-- failing (caught, logged, RAG context permanently empty) after this ran.
--
-- This migration recreates the table so the database matches schema.prisma
-- again. It is safe to run whether or not the bad DROP has already executed
-- against a given database, and it does not touch any other tables.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "fitness_embeddings" (
  "id"          TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
  "user_id"     TEXT NOT NULL,
  "chunk_type"  TEXT NOT NULL,
  "content"     TEXT NOT NULL,
  "embedding"   JSONB NOT NULL DEFAULT '[]',
  "metadata"    JSONB NOT NULL DEFAULT '{}',
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fitness_embeddings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fitness_embeddings_chunk_type_check"
    CHECK ("chunk_type" IN ('workout', 'body', 'meal'))
);

CREATE INDEX IF NOT EXISTS "fitness_embeddings_user_idx"
  ON "fitness_embeddings"("user_id");

CREATE INDEX IF NOT EXISTS "fitness_embeddings_type_idx"
  ON "fitness_embeddings"("user_id", "chunk_type");

CREATE INDEX IF NOT EXISTS "fitness_embeddings_created_idx"
  ON "fitness_embeddings"("created_at" DESC);
