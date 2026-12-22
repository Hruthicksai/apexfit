-- ─────────────────────────────────────────────────────────────────────────────
-- Gives each (user, exercise) exactly one 'plateau_analysis' row, enforced by
-- Postgres rather than application logic. rag.service.ts stores each
-- exercise's plateau-cause embedding with metadata.exerciseId set, so this
-- partial unique index lets us INSERT ... ON CONFLICT (a real upsert) keyed
-- on that field, scoped to plateau_analysis rows only.
--
-- Why this matters in practice: several call sites can trigger a refresh
-- close together (e.g. completing a workout and logging a meal within the
-- same minute). Two concurrent "is this exercise already embedded?" checks
-- followed by separate INSERTs is a classic TOCTOU race — both can see "no
-- row yet" and both insert, leaving two cause chunks for the same lift, one
-- of them stale. An upsert with this index as the conflict target is atomic:
-- Postgres serializes the two inserts and the second becomes an UPDATE, so
-- there is only ever one current cause per exercise, no matter how the
-- refreshes overlap.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE UNIQUE INDEX IF NOT EXISTS "fitness_embeddings_plateau_exercise_uidx"
  ON "fitness_embeddings" ("user_id", (metadata->>'exerciseId'))
  WHERE "chunk_type" = 'plateau_analysis';
