import prisma from '../config/prisma'
import { computeWeightTrend, estimateOneRepMax, TREND_WINDOW } from './regression'

export interface LoggedStrengthSet {
  logId:      string
  exerciseId: string
  exerciseName: string
  weightKg:   number
  reps:       number
  isPR:       boolean
  prevBest:   number | null
}

// ─── Shared "log one strength set" operation ──────────────────────────────────
// Used by BOTH:
//   - POST /progress/strength           (dashboard "Log Today" → Strength tab)
//   - POST /workouts/:id/complete       (Workouts page, per attached exercise)
// so a lift counts toward PRs/plateaus/RAG no matter which screen it was
// logged from — previously only the first path did any of this.
export async function logStrengthSet(
  userId: string,
  exerciseId: string,
  weightKg: number,
  reps: number,
  loggedAt: Date = new Date(),
): Promise<LoggedStrengthSet> {
  const prevBest = await prisma.strengthLog.findFirst({
    where:   { userId, exerciseId },
    orderBy: { weightKg: 'desc' },
  })
  const isPR = !prevBest || weightKg > prevBest.weightKg

  // Look up the name so it's stored denormalized alongside exerciseId —
  // no JOIN required for any downstream consumer (plateau analysis, RAG, UI).
  const exerciseRow  = await prisma.exercise.findUnique({ where: { id: exerciseId }, select: { name: true } })
  const exerciseName = exerciseRow?.name ?? ''

  const log = await prisma.strengthLog.create({
    data:    { userId, exerciseId, exerciseName, weightKg, reps, isPR, loggedAt },
    include: { exercise: true },
  })


  // RAG: embed this set so the AI coach can retrieve it later — fire-and-forget,
  // never blocks or fails the caller's HTTP response.
  ;(async () => {
    try {
      const { storeEmbedding } = await import('../config/embeddings')
      const { format }         = await import('date-fns')

      const dateStr = format(loggedAt, 'MMM d, yyyy')
      const exName  = log.exercise?.name ?? exerciseId
      const prLabel = isPR ? ' 🏆 NEW PERSONAL RECORD' : ''

      const chunkText = [
        `Strength log on ${dateStr}: ${exName}${prLabel}`,
        `Weight: ${weightKg} kg × ${reps} reps`,
        prevBest ? `Previous best: ${prevBest.weightKg} kg` : 'First logged set',
      ].join('\n')

      await storeEmbedding(userId, 'workout', chunkText, {
        logId: log.id, exerciseId, exerciseName: exName, weightKg, isPR,
        date: loggedAt.toISOString(),
      })
    } catch (embeddingErr) {
      console.error('[RAG] Strength log embedding failed:', embeddingErr)
    }
  })()

  return {
    logId: log.id, exerciseId, exerciseName: log.exercise?.name ?? exerciseId,
    weightKg, reps, isPR, prevBest: prevBest?.weightKg ?? null,
  }
}

// ─── Shared strength PR / plateau computation ─────────────────────────────────
// Single source of truth so the /progress/strength API and the AI coach's
// context (coach.controller.ts) never disagree on what counts as a PR or a
// plateau.

export interface StrengthSummary {
  exerciseId:   string
  exerciseName: string
  muscleGroup:  string
  current:      number   // all-time max weight logged (kg)
  maxReps:      number   // reps performed at that max weight
  target:       number   // next milestone — 10% above current, rounded to 2.5kg
  pct:          number   // current / target, capped at 100
  plateau:      boolean
  trendSlope:   number   // e1RM change per logged set over the last few sets (OLS regression, Epley e1RM — see utils/regression.ts) — the actual number `plateau` is derived from
  lastLoggedAt: Date
}

// A lift is considered "plateaued" when its e1RM trend (Epley — weight AND
// reps combined, see utils/regression.ts's estimateOneRepMax) over its most
// recent sets is flat or declining — an ordinary-least-squares regression
// slope at or below the shared threshold in utils/regression.ts. This is
// the SAME detector services/exerciseScoring.ts uses for workout ranking;
// see that shared module for why a single regression-based definition
// replaced the two independent detectors this app used to have (this one
// used to compare the max weight of the last 3 sessions against everything
// before that — a single before/after pair, blind both to the shape of the
// trend in between AND to rep changes at the same weight, and liable to
// disagree with the ranking engine's regression-based read of the exact
// same history).

function computeTarget(current: number): number {
  // Next milestone: ~10% above current best, rounded up to the nearest 2.5kg plate.
  return Math.ceil((current * 1.1) / 2.5) * 2.5 || 2.5
}

export async function computeStrengthSummary(userId: string): Promise<StrengthSummary[]> {
  const logs = await prisma.strengthLog.findMany({
    where:   { userId },
    orderBy: { loggedAt: 'asc' },
    include: { exercise: true },
  })
  if (!logs.length) return []

  const byExercise = new Map<string, typeof logs>()
  for (const log of logs) {
    const arr = byExercise.get(log.exerciseId) ?? []
    arr.push(log)
    byExercise.set(log.exerciseId, arr)
  }

  const result: StrengthSummary[] = []
  for (const exerciseLogs of byExercise.values()) {
    const exercise = exerciseLogs[0].exercise
    const current  = Math.max(...exerciseLogs.map(l => l.weightKg))
    const maxReps  = Math.max(
      ...exerciseLogs.filter(l => l.weightKg === current).map(l => l.reps),
    )
    const target  = computeTarget(current)
    const pct     = Math.min(100, Math.round((current / target) * 100))
    // Regress on e1RM per set (Epley), not raw weight — see
    // utils/regression.ts's estimateOneRepMax for why: raw weight alone
    // can't see a rep count quietly dropping at the same weight, or credit
    // a rep count quietly climbing at the same weight, both of which are
    // real strength changes.
    const trend = computeWeightTrend(exerciseLogs.map(l => estimateOneRepMax(l.weightKg, l.reps)))

    // A plateau requires evidence from at least 2 distinct calendar days —
    // sets within a single session all share the same date and the same weight,
    // which gives an OLS slope of exactly 0 and would always trigger a false
    // positive. One session, no matter how many sets, tells you nothing about
    // whether a lift is stalled over time; only cross-session data does.
    const trendLogs   = exerciseLogs.slice(-TREND_WINDOW)
    const distinctDays = new Set(trendLogs.map(l => l.loggedAt.toISOString().slice(0, 10))).size
    const isPlateaued  = trend.isPlateaued && distinctDays >= 2

    result.push({
      exerciseId:   exercise.id,
      exerciseName: exercise.name,
      muscleGroup:  exercise.muscleGroup,
      current,
      maxReps,
      target,
      pct,
      plateau:      isPlateaued,
      trendSlope:   Math.round(trend.trendSlope * 100) / 100,
      lastLoggedAt: exerciseLogs[exerciseLogs.length - 1].loggedAt,
    })
  }

  return result.sort((a, b) => b.current - a.current)
}
