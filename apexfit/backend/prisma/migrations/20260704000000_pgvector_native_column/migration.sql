-- Enable pgvector (requires the extension to be installed on the Postgres
-- server itself — e.g. Supabase/Neon/RDS support it out of the box; a
-- self-hosted server needs the `pgvector/pgvector` image or the
-- `postgresql-<version>-pgvector` apt package).
CREATE EXTENSION IF NOT EXISTS vector;

-- Native vector column, fixed at 768 dims to match nomic-embed-text.
-- If you ever change EMBEDDING_MODEL to one with a different output size,
-- this column (and the index below) must be recreated at the new dimension —
-- pgvector enforces a single fixed dimension per column.
ALTER TABLE fitness_embeddings ADD COLUMN IF NOT EXISTS embedding_vec vector(768);

-- Backfill existing JSONB rows into the new native column.
-- Rows whose stored array isn't 768-dim (e.g. seeded before a model change)
-- are intentionally skipped, not force-cast — matches the existing
-- matchesCurrentEmbeddingConfig() guard's philosophy of never silently
-- comparing incompatible vectors.
UPDATE fitness_embeddings
SET embedding_vec = embedding::text::vector
WHERE embedding_vec IS NULL
  AND jsonb_array_length(embedding) = 768;

-- HNSW index for fast approximate nearest-neighbor search.
-- vector_cosine_ops matches the cosine similarity used throughout the app
-- (see cosineSimilarity() in embeddings.ts, which this replaces for storage).
CREATE INDEX IF NOT EXISTS fitness_embeddings_vec_idx
  ON fitness_embeddings USING hnsw (embedding_vec vector_cosine_ops);
