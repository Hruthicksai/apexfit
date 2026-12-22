import type { Request, Response, NextFunction } from 'express'
import { subDays, startOfDay, format } from 'date-fns'
import prisma from '../config/prisma'
import { respond } from '../utils/apiResponse'
import type { BodyLogInput, StrengthLogInput } from '../utils/schemas'
import { computeStrengthSummary, logStrengthSet } from '../utils/strength'
import { analyzePlateauCause } from '../services/plateauAnalysis.service'

// ─── GET /api/progress/body ───────────────────────────────────────────────────
export async function getBodyStats(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const days   = parseInt(String(req.query.days ?? '42'), 10)

    const logs = await prisma.bodyLog.findMany({
      where: {
        userId,
        loggedAt: { gte: subDays(new Date(), days) },
      },
      orderBy: { loggedAt: 'asc' },
    })

    const latest      = logs.at(-1)
    const earliest    = logs.at(0)
    const weightDelta = latest && earliest
      ? +(latest.weight - earliest.weight).toFixed(2)
      : 0

    return respond.ok(res, { logs, summary: { latest, weightDelta } })
  } catch (err) {
    return next(err)
  }
}

// ─── POST /api/progress/body ──────────────────────────────────────────────────
export async function logBodyStats(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const { weight, bodyFat, muscleMass, notes, loggedAt } = req.body as BodyLogInput

    const log = await prisma.bodyLog.create({
      data: {
        userId,
        weight,
        bodyFat,
        muscleMass,
        notes,
        loggedAt: loggedAt ? new Date(loggedAt) : new Date(),
      },
    })

    // ── RAG: embed body stats for future retrieval ────────────────────────────
    // Fire-and-forget — does NOT block the HTTP response
    ;(async () => {
      try {
        const { storeEmbedding } = await import('../config/embeddings')
        const { format: fmt }    = await import('date-fns')

        const dateStr = fmt(new Date(), 'MMM d, yyyy')

        const chunkText = [
          `Body stats recorded on ${dateStr}`,
          `Weight: ${weight} kg`,
          bodyFat    ? `Body fat: ${bodyFat}%`         : '',
          muscleMass ? `Muscle mass: ${muscleMass} kg` : '',
          notes      ? `Notes: ${notes}`               : '',
        ].filter(Boolean).join('\n')

        await storeEmbedding(userId, 'body', chunkText, {
          logId:  log.id,
          weight,
          date:   new Date().toISOString(),
        })
      } catch (embeddingErr) {
        // Never crash the main request — RAG is best-effort
        console.error('[RAG] Body log embedding failed:', embeddingErr)
      }
    })()

    // New weight/body-fat/muscle-mass reading — the consolidated profile
    // snapshot is stale too. Separate fire-and-forget call, same
    // never-blocks-the-response guarantee.
    import('../services/rag.service')
      .then(({ refreshProfileSnapshot }) => refreshProfileSnapshot(userId))
      .catch(err => console.error('[RAG] profile snapshot refresh (logBodyStats) failed:', err))

    return respond.created(res, log)
  } catch (err) {
    return next(err)
  }
}

// ─── GET /api/progress/strength ───────────────────────────────────────────────
export async function getStrengthPRs(req: Request, res: Response, next: NextFunction) {
  try {
    const userId  = req.user!.sub
    const summary = await computeStrengthSummary(userId)

    // Keep the historical `exercise` / `maxWeight` / `maxReps` shape the
    // frontend already parses, and ADD target/pct/plateau/trendSlope so the
    // client no longer has to (re-)invent its own — often wrong — plateau
    // logic. trendSlope is the actual regression number `plateau` is
    // derived from (utils/strength.ts / utils/regression.ts) — surfaced so
    // the UI can show real evidence for the badge, not just a boolean.
    const result = summary.map((s) => ({
      exercise: { id: s.exerciseId, name: s.exerciseName, muscleGroup: s.muscleGroup },
      maxWeight: s.current,
      maxReps:   s.maxReps,
      target:    s.target,
      pct:       s.pct,
      plateau:   s.plateau,
      trendSlope: s.trendSlope,
    }))

    return respond.ok(res, result)
  } catch (err) {
    return next(err)
  }
}

// ─── GET /api/progress/exercises ──────────────────────────────────────────────
// Powers the exercise picker in the "Log Strength" form.
export async function listExercises(req: Request, res: Response, next: NextFunction) {
  try {
    const exercises = await prisma.exercise.findMany({
      orderBy: { name: 'asc' },
    })
    return respond.ok(res, exercises)
  } catch (err) {
    return next(err)
  }
}

// ─── POST /api/progress/strength ─────────────────────────────────────────────
export async function logStrength(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const { exerciseId, weightKg, reps, loggedAt } = req.body as StrengthLogInput

    const result = await logStrengthSet(
      userId, exerciseId, weightKg, reps,
      loggedAt ? new Date(loggedAt) : new Date(),
    )

    // Same trigger as completeWorkout — a plateau can newly appear or
    // resolve from this single logged set, via the dashboard's direct
    // "Log Today's Strength" flow, not just through a full workout.
    import('../services/rag.service')
      .then(({ refreshProfileSnapshot }) => refreshProfileSnapshot(userId))
      .catch(err => console.error('[RAG] profile snapshot refresh (logStrength) failed:', err))

    return respond.created(res, {
      id: result.logId,
      exerciseId: result.exerciseId,
      weightKg:   result.weightKg,
      reps:       result.reps,
      isPR:       result.isPR,
    })
  } catch (err) {
    return next(err)
  }
}

// ─── GET /api/progress/weekly ─────────────────────────────────────────────────
export async function getWeeklyStats(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const since  = subDays(startOfDay(new Date()), 6)

    const workouts = await prisma.workout.findMany({
      where: {
        userId,
        completed:   true,
        completedAt: { gte: since },
      },
      select: {
        completedAt:    true,
        caloriesBurned: true,
        durationMin:    true,
        avgHeartRate:   true,
      },
    })

    const days: Record<string, { calories: number; workout: number; hr: number; count: number }> = {}
    for (let i = 6; i >= 0; i--) {
      const key = format(subDays(new Date(), i), 'EEE')
      days[key]  = { calories: 0, workout: 0, hr: 0, count: 0 }
    }

    for (const w of workouts) {
      if (!w.completedAt) continue
      const key = format(w.completedAt, 'EEE')
      if (!days[key]) continue
      days[key].calories += w.caloriesBurned
      days[key].workout  += w.durationMin
      days[key].hr        = w.avgHeartRate ?? days[key].hr
      days[key].count    += 1
    }

    const series = Object.entries(days).map(([day, v]) => ({ day, ...v }))
    return respond.ok(res, series)
  } catch (err) {
    return next(err)
  }
}

// ─── GET /api/progress/plateau-analysis/:exerciseId ───────────────────────────
// Cross-references recovery, nutrition, and training-volume history to
// surface a likely cause for a plateaued lift — see
// services/plateauAnalysis.service.ts for the full explanation of why this
// exists and how it's computed.
export async function getPlateauAnalysis(req: Request, res: Response, next: NextFunction) {
  try {
    const userId     = req.user!.sub
    const exerciseId = req.params.exerciseId
    const analysis    = await analyzePlateauCause(userId, exerciseId)
    return respond.ok(res, analysis)
  } catch (err) {
    return next(err)
  }
}