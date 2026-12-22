-- Restore fitness_embeddings table for RAG vector search
-- Using JSONB to store embeddings (no pgvector extension required)

CREATE TABLE IF NOT EXISTS "fitness_embeddings" (
  "id"          TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "user_id"     TEXT NOT NULL,
  "chunk_type"  TEXT NOT NULL,
  "content"     TEXT NOT NULL,
  "embedding"   JSONB NOT NULL DEFAULT '[]',
  "metadata"    JSONB NOT NULL DEFAULT '{}',
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fitness_embeddings_pkey"            PRIMARY KEY ("id"),
  CONSTRAINT "fitness_embeddings_chunk_type_check"
    CHECK ("chunk_type" IN ('workout', 'body', 'meal'))
);

CREATE INDEX IF NOT EXISTS "fitness_embeddings_user_idx"
  ON "fitness_embeddings"("user_id");

CREATE INDEX IF NOT EXISTS "fitness_embeddings_type_idx"
  ON "fitness_embeddings"("user_id", "chunk_type");

CREATE INDEX IF NOT EXISTS "fitness_embeddings_created_idx"
  ON "fitness_embeddings"("created_at" DESC);
