// ─── Hypertrophy-oriented exercise scoring engine ──────────────────────────
// This is a small, standalone recommender: candidate generation happens in
// the caller (workoutRecommendation.service.ts — filter by muscle group +
// equipment), this module does feature extraction + weighted scoring +
// ranking, the same shape production recsys use (think: YouTube's
// candidate generation -> ranking split), just with hand-engineered
// features from real user data instead of learned embeddings.
//
// Every feature below is computed from the user's own StrengthLog history.
// Nothing is random or LLM-generated, so identical history always produces
// an identical ranking — this is what makes it explainable and testable,
// unlike a black-box model call.
//
// Plateau/progression classification comes from utils/regression.ts, the
// SAME module utils/strength.ts uses for the dashboard's plateau badge, the
// AI coach's context, and the RAG-embedded plateau-cause chunks — one
// regression, one threshold, so the ranking here can never disagree with
// what the rest of the app is telling the user about a lift.

import { computeWeightTrend, estimateOneRepMax } from '../utils/regression'

export interface ExerciseHistoryPoint {
  weightKg: number
  reps:     number
  loggedAt: Date
}

export interface ScoredExercise<T> {
  exercise:      T
  score:         number
  isPlateaued:   boolean
  isProgressing: boolean
  trendSlope:    number       // e1RM change per logged set (OLS regression, Epley e1RM)
  daysSinceLast: number | null
}

// Tunable weights — this is the "model" in the sense that changing these
// numbers changes recommendation behavior without touching selection logic.
// Documented in one place so the tradeoffs are explicit and defensible:
export const SCORING_WEIGHTS = {
  // Session variety: reward exercises that haven't been trained recently.
  // Highest-weighted feature because for hypertrophy, exercise ROTATION
  // (hitting a muscle from varied angles across the week/month) matters
  // more than any single lift's specific numbers.
  recency: 0.5,

  // Reward exercises where the user has a genuine upward trend — these are
  // "working" for them; don't disrupt a lift that's actively producing
  // progress just to force variety.
  progressing: 0.2,

  // Penalize (not exclude) exercises that have statistically stalled.
  // Negative weight makes the scorer prefer an alternative when one with a
  // similar score exists, without banning the lift outright — sometimes
  // there's no substitute available in the user's equipment.
  plateaued: -0.25,

  // Compound lifts recruit more total muscle mass per set — more efficient
  // hypertrophy stimulus per unit of session time and fatigue.
  compound: 0.15,

  // Slight bump for exercises that show up in RAG-retrieved history but
  // have no StrengthLog row yet (e.g. a logged-but-unweighed bodyweight
  // session) — treat "you've done this" as a weak positive signal.
  ragHistory: 0.1,
} as const

export function scoreExercise<T>(
  exercise: T,
  isCompound: boolean,
  history: ExerciseHistoryPoint[], // must be sorted ascending by loggedAt
  ragMentioned: boolean,
  now: Date = new Date(),
): ScoredExercise<T> {
  const last = history[history.length - 1]
  const daysSinceLast = last
    ? Math.floor((now.getTime() - last.loggedAt.getTime()) / 86_400_000)
    : null

  // 0 = trained today (deprioritize repeating it), 1 = trained 30+ days ago
  // or never trained (fully "fresh" — good candidate for today).
  const recencyScore = daysSinceLast === null ? 1 : Math.min(daysSinceLast / 30, 1)

  // e1RM (Epley), not raw weight — see utils/regression.ts's
  // estimateOneRepMax. Identical substitution to utils/strength.ts, so this
  // ranking's plateau/progression read can't drift from the dashboard's.
  const trend = computeWeightTrend(history.map(h => estimateOneRepMax(h.weightKg, h.reps)))
  const { trendSlope, isPlateaued, isProgressing } = trend

  let score = recencyScore * SCORING_WEIGHTS.recency
  if (isCompound) score += SCORING_WEIGHTS.compound
  if (isProgressing) score += SCORING_WEIGHTS.progressing
  if (isPlateaued) score += SCORING_WEIGHTS.plateaued
  if (ragMentioned && !last) score += SCORING_WEIGHTS.ragHistory

  return { exercise, score, isPlateaued, isProgressing, trendSlope, daysSinceLast }
}

// Rank a group of candidates highest-score-first. Ties broken by exercise
// id for determinism (stable output, not insertion-order-dependent).
export function rankExercises<T extends { id: string }>(scored: ScoredExercise<T>[]): ScoredExercise<T>[] {
  return [...scored].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.exercise.id < b.exercise.id ? -1 : 1
  })
}
