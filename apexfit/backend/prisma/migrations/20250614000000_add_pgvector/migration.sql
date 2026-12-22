-- Enable pgvector extension (requires pg >= 11 and pgvector installed)
-- Enable pgvector extension (requires pg >= 11 and pgvector installed)
-- No pgvector needed — embeddings stored as JSONB float arrays
CREATE TABLE IF NOT EXISTS "fitness_embeddings" (
  "id"          TEXT NOT NULL DEFAULT gen_random_uuid()::text,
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

CREATE INDEX IF NOT EXISTS "fitness_embeddings_user_idx"  ON "fitness_embeddings"("user_id");
CREATE INDEX IF NOT EXISTS "fitness_embeddings_type_idx"  ON "fitness_embeddings"("user_id","chunk_type");