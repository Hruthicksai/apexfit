-- ─────────────────────────────────────────────────────────────────────────────
-- BUG FIX: fitness_embeddings_chunk_type_check has, since the table was
-- first created, only ever allowed ('workout', 'body', 'meal') — it was
-- never widened when rag.service.ts's storeProfileSnapshot() started
-- writing chunk_type = 'profile' (see refreshProfileSnapshot). Every one of
-- those inserts has been silently rejected by Postgres at the DB layer ever
-- since: storeEmbedding() catches the error, logs it, and returns false, so
-- nothing upstream ever surfaced this — the profile snapshot (body stats,
-- goals, equipment, injuries, currently-plateaued lift names) has never
-- actually been retrievable via RAG search, only ever reaching the coach
-- through the direct, non-RAG system context.
--
-- This migration widens the constraint to include 'profile', and also adds
-- 'plateau_analysis' — the new chunk type used to embed plateau root-cause
-- findings (see rag.service.ts's refreshPlateauCauseSnapshots) so that a
-- question like "why is my bench plateaued" has something for RAG to
-- retrieve, not just confirmation that a plateau exists.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE "fitness_embeddings"
  DROP CONSTRAINT IF EXISTS "fitness_embeddings_chunk_type_check";

ALTER TABLE "fitness_embeddings"
  ADD CONSTRAINT "fitness_embeddings_chunk_type_check"
  CHECK ("chunk_type" IN ('workout', 'body', 'meal', 'profile', 'plateau_analysis'));
