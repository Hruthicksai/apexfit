-- AddColumn: exerciseName to workout_exercises and strength_logs
-- Denormalized name stored alongside exerciseId so no JOIN is needed for display.
-- DEFAULT '' ensures all existing rows are backfilled non-null immediately.

ALTER TABLE "workout_exercises" ADD COLUMN IF NOT EXISTS "exerciseName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "strength_logs"     ADD COLUMN IF NOT EXISTS "exerciseName" TEXT NOT NULL DEFAULT '';

-- Backfill existing rows with the real exercise name from the exercises table
UPDATE "workout_exercises" we
SET    "exerciseName" = e.name
FROM   "exercises" e
WHERE  we."exerciseId" = e.id
  AND  we."exerciseName" = '';

UPDATE "strength_logs" sl
SET    "exerciseName" = e.name
FROM   "exercises" e
WHERE  sl."exerciseId" = e.id
  AND  sl."exerciseName" = '';
