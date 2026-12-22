// ─── Shared trend/regression primitives ────────────────────────────────────
// The single source of truth for "is this lift's weight trending up, flat,
// or down" — used by BOTH utils/strength.ts (which feeds the Progress page,
// the AI coach's context, RAG's embedded profile/plateau chunks, and the
// Plateau Analysis root-cause endpoint) and services/exerciseScoring.ts
// (which feeds the workout-ranking/recommendation engine).
//
// Before this module existed, those two call sites each had their own
// plateau definition: utils/strength.ts compared the max weight of the last
// 3 sessions against the max weight of everything before that (a single
// pair of numbers, blind to the shape of what happened in between —a dip
// and recovery, or one lucky session hiding a real decline, reads
// identically to a genuine plateau). exerciseScoring.ts, meanwhile, already
// used an OLS regression slope over a 6-session window. Two detectors means
// two possible answers to "is this lift plateaued" for the exact same
// logged history — e.g. the coach chat and the workout recommender could
// disagree about the same lift. Moving the regression here and having both
// sides import it removes that possibility structurally: there is now
// exactly one implementation and one threshold, so every consumer — the
// dashboard's plateau badge, the AI coach's system context, the RAG-
// embedded plateau-cause chunks, and the exercise ranking — necessarily
// agrees, because they're calling the same function on the same data.

export interface TrendPoint { x: number; y: number }

// ─── Estimated one-rep max (Epley formula) ─────────────────────────────────
// Regressing on raw weight alone treats "5 reps at 80kg" and "1 rep at
// 82.5kg" as basically the same data point, and — worse — treats "same
// weight, but reps quietly dropped from 8 to 5" as if nothing changed at
// all, even though that IS a real regression in strength. e1RM folds weight
// AND reps into one comparable number per set, so a genuine change in
// either direction shows up in the trend instead of being invisible to it.
//
// Epley: e1RM = weight × (1 + reps / 30). Like any e1RM formula this is an
// estimate, least accurate at very high rep counts (>12) where different
// formulas diverge more — fine here since this feeds a WITHIN-LIFter,
// session-over-session comparison (is this number trending up or down for
// THIS person), not an attempt at their true one-rep max.
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (reps <= 1) return weightKg // the formula is only meant to extrapolate FROM multi-rep sets
  return weightKg * (1 + reps / 30)
}

// Ordinary least squares slope of y vs. x (session index) for whatever
// value series the caller passes in — needs >=2 points to define a line at
// all; MIN_POINTS_FOR_TREND (below) is the higher bar for treating that
// line as meaningful rather than noise.
export function linearRegressionSlope(points: TrendPoint[]): number {
  const n = points.length
  if (n < 2) return 0
  const sumX  = points.reduce((s, p) => s + p.x, 0)
  const sumY  = points.reduce((s, p) => s + p.y, 0)
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0)
  const sumXX = points.reduce((s, p) => s + p.x * p.x, 0)
  const denom = n * sumXX - sumX * sumX
  if (denom === 0) return 0
  return (n * sumXY - sumX * sumY) / denom
}

export const PLATEAU_SLOPE_THRESHOLD = 0.05 // kg-equivalent/set — at or below this counts as "flat"
export const MIN_POINTS_FOR_TREND    = 3    // fewer sets than this and a slope is just noise
export const TREND_WINDOW            = 6    // most recent N sets considered for the trend

export interface WeightTrend {
  trendSlope:    number  // e1RM change per logged set (OLS regression), 0 if not enough data
  hasTrend:      boolean // enough windowed sets to call the slope meaningful at all
  isPlateaued:   boolean
  isProgressing: boolean
}

// Shared entry point: given a lift's per-set e1RM values in chronological
// order (oldest first — see estimateOneRepMax above; pass e1RM here, NOT
// raw weight, so a rep change shows up in the trend the same way a weight
// change does), windows to the most recent TREND_WINDOW sets and returns
// the trend classification every consumer should use verbatim rather than
// re-deriving its own boolean from trendSlope.
export function computeWeightTrend(e1rmAsc: number[]): WeightTrend {
  const windowPoints = e1rmAsc.slice(-TREND_WINDOW).map((y, i) => ({ x: i, y }))
  const hasTrend      = windowPoints.length >= MIN_POINTS_FOR_TREND
  const trendSlope    = hasTrend ? linearRegressionSlope(windowPoints) : 0
  const isPlateaued   = hasTrend && trendSlope <= PLATEAU_SLOPE_THRESHOLD
  const isProgressing = hasTrend && trendSlope > PLATEAU_SLOPE_THRESHOLD
  return { trendSlope, hasTrend, isPlateaued, isProgressing }
}
