import type { Request, Response, NextFunction } from 'express'
import prisma from '../config/prisma'
import { ApiError, respond } from '../utils/apiResponse'
import type { CreateWorkoutInput, CompleteWorkoutInput, UpdateWorkoutInput } from '../utils/schemas'
import { logStrengthSet } from '../utils/strength'

// ─── GET /api/workouts ────────────────────────────────────────────────────────
export async function listWorkouts(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const page   = parseInt(String(req.query.page  ?? '1'),  10)
    const limit  = parseInt(String(req.query.limit ?? '20'), 10)
    const skip   = (page - 1) * limit

    const [workouts, total] = await Promise.all([
      prisma.workout.findMany({
        where:   { userId },
        include: { exercises: { include: { exercise: true }, orderBy: { order: 'asc' } } },
        orderBy: { scheduledAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.workout.count({ where: { userId } }),
    ])

    return respond.ok(res, workouts, { page, limit, total, pages: Math.ceil(total / limit) })
  } catch (err) {
    return next(err)
  }
}

// ─── GET /api/workouts/:id ────────────────────────────────────────────────────
export async function getWorkout(req: Request, res: Response, next: NextFunction) {
  try {
    const workout = await prisma.workout.findFirst({
      where:   { id: req.params.id, userId: req.user!.sub },
      include: { exercises: { include: { exercise: true }, orderBy: { order: 'asc' } } },
    })
    if (!workout) return next(ApiError.notFound('Workout not found'))

    return respond.ok(res, workout)
  } catch (err) {
    return next(err)
  }
}

// ─── POST /api/workouts ───────────────────────────────────────────────────────
export async function createWorkout(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const { exercises, ...rest } = req.body as CreateWorkoutInput

    // Batch-fetch exercise names for all exercises in this payload so each
    // WorkoutExercise row stores the name denormalized alongside exerciseId.
    // One query for all IDs — not N queries — so there's no per-exercise overhead.
    const exerciseIds = (exercises ?? []).map(e => e.exerciseId)
    const exerciseRows = exerciseIds.length
      ? await prisma.exercise.findMany({
          where:  { id: { in: exerciseIds } },
          select: { id: true, name: true },
        })
      : []
    const nameById = Object.fromEntries(exerciseRows.map(e => [e.id, e.name]))

    const workout = await prisma.workout.create({
      data: {
        ...rest,
        userId,
        exercises: exercises?.length
          ? {
              create: exercises.map((e, i) => ({
                exerciseId:   e.exerciseId,
                exerciseName: nameById[e.exerciseId] ?? '',  // denormalized name alongside ID
                sets:         e.sets,
                reps:         e.reps,
                weightKg:     e.weightKg,
                restSec:      e.restSec ?? 90,
                order:        e.order ?? i,
              })),
            }
          : undefined,
      },
      include: { exercises: { include: { exercise: true } } },
    })

    return respond.created(res, workout)
  } catch (err) {
    return next(err)
  }
}

// ─── PATCH /api/workouts/:id ──────────────────────────────────────────────────
export async function updateWorkout(req: Request, res: Response, next: NextFunction) {
  try {
    const existing = await prisma.workout.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
    })
    if (!existing) return next(ApiError.notFound('Workout not found'))

    const updated = await prisma.workout.update({
      where: { id: req.params.id },
      data:  req.body as UpdateWorkoutInput,
    })

    return respond.ok(res, updated)
  } catch (err) {
    return next(err)
  }
}

// ─── DELETE /api/workouts/:id ─────────────────────────────────────────────────
export async function deleteWorkout(req: Request, res: Response, next: NextFunction) {
  try {
    const existing = await prisma.workout.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
    })
    if (!existing) return next(ApiError.notFound('Workout not found'))

    await prisma.workout.delete({ where: { id: req.params.id } })
    return respond.noContent(res)
  } catch (err) {
    return next(err)
  }
}

// ─── POST /api/workouts/:id/complete ─────────────────────────────────────────
export async function completeWorkout(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const { durationMin, caloriesBurned, volumeKg, avgHeartRate, notes } =
      req.body as CompleteWorkoutInput

    const existing = await prisma.workout.findFirst({
      where: { id: req.params.id, userId },
      include: { exercises: { include: { exercise: true } } },
    })
    if (!existing) return next(ApiError.notFound('Workout not found'))
    if (existing.completed) return next(ApiError.badRequest('Workout already completed'))

    const updated = await prisma.workout.update({
      where: { id: req.params.id },
      data: {
        completed:      true,
        completedAt:    new Date(),
        durationMin,
        caloriesBurned,
        volumeKg:       volumeKg ?? existing.volumeKg,
        avgHeartRate,
        notes:          notes ?? existing.notes,
      },
    })

    // ── Log a strength set per attached exercise (PR + plateau detection) ────
    // Each WorkoutExercise row has a `sets` field — the number of sets the
    // user actually performed. We log each set individually so the regression
    // in utils/regression.ts has per-set granularity: a user who adds reps or
    // weight mid-workout shows up in the trend the same way a progression
    // across separate sessions does. Sequential (not Promise.all) so sets of
    // the same exercise in one workout compare against each other correctly,
    // not just against the pre-existing DB best.
    ;(async () => {
      for (const we of existing.exercises) {
        if (!we.weightKg || we.weightKg <= 0) continue
        const setCount = Math.max(1, we.sets ?? 1) // default to 1 if sets is somehow 0
        for (let setIndex = 0; setIndex < setCount; setIndex++) {
          try {
            await logStrengthSet(userId, we.exerciseId, we.weightKg, we.reps, new Date())
          } catch (strengthErr) {
            console.error('[Strength] Failed to log set for exercise', we.exerciseId, strengthErr)
          }
        }
      }

      // Runs AFTER the sets above are logged (sequential within this same
      // fire-and-forget block, not racing it) — a plateau can newly appear
      // or resolve as a direct result of this workout, so the RAG-searchable
      // profile snapshot needs to reflect that, not whatever was true before
      // this session.
      try {
        const { refreshProfileSnapshot } = await import('../services/rag.service')
        await refreshProfileSnapshot(userId)
      } catch (err) {
        console.error('[RAG] profile snapshot refresh (completeWorkout) failed:', err)
      }
    })()

    // ── RAG: embed this workout so the AI can retrieve it later ──────────────
    // Fire-and-forget — does NOT block the HTTP response
    ;(async () => {
      try {
        const { storeEmbedding } = await import('../config/embeddings')
        const { format }         = await import('date-fns')

        const dateStr  = format(new Date(), 'MMM d, yyyy')
        const hrStr    = avgHeartRate ? `, avg HR ${avgHeartRate} bpm`  : ''
        const volStr   = volumeKg     ? `\nVolume: ${volumeKg} kg`      : ''
        const noteStr  = notes        ? `\nNotes: ${notes}`             : ''

        const chunkText = [
          `Completed workout: "${updated.name}" on ${dateStr}`,
          `Type: ${updated.type}, Intensity: ${updated.intensity ?? 'N/A'}`,
          `Duration: ${durationMin} minutes`,
          `Calories burned: ${caloriesBurned} kcal${hrStr}`,
          volStr,
          noteStr,
        ].filter(Boolean).join('\n')

        await storeEmbedding(userId, 'workout', chunkText, {
          workoutId: updated.id,
          type:      updated.type,
          date:      new Date().toISOString(),
        })
      } catch (embeddingErr) {
        // Never crash the main request — RAG is best-effort
        console.error('[RAG] Workout embedding failed:', embeddingErr)
      }
    })()

    return respond.ok(res, updated)
  } catch (err) {
    return next(err)
  }
}