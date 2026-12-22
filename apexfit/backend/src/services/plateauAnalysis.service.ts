import prisma from '../config/prisma'
import { computeStrengthSummary, type StrengthSummary } from '../utils/strength'

// ─── Cross-domain plateau root-cause analysis ──────────────────────────────
// The actual differentiator this feature is built around: every mainstream
// fitness app treats training, nutrition, and recovery as separate
// products — a strength-tracking app has no idea your protein intake
// dropped; a nutrition app has no idea your bench stalled. This correlates
// all three from data this app ALREADY logs, comparing the weeks leading
// up to a plateau against the user's OWN prior baseline (not a population-
// average target, which may not even be right for them), and returns a
// concrete, numbers-backed hypothesis instead of generic "eat more
// protein" advice that may not apply.
//
// Fully deterministic — every threshold below is a plain comparison against
// the user's own recent history, no LLM involved. That's a deliberate
// choice: a root-cause claim is exactly the kind of thing that needs to be
// explainable and reproducible, not a model's best guess.

// Windows are ADAPTIVE, not fixed at 14/14 — a brand-new user with 8 days of
// history would otherwise get a "baseline" period that's mostly empty
// (or entirely before they ever logged anything), making every comparison
// below meaningless until they've used the app for a month. Instead, both
// windows scale with however much history this user actually has, up to a
// ceiling of 14/14 once they've got enough for the full comparison:
//
//   Total history    Baseline    Recent
//   7 days           3 days      4 days
//   14 days          7 days      7 days
//   21 days          10 days     11 days
//   28+ days         14 days     14 days
//
// i.e. recent = ceil(min(totalHistoryDays, 28) / 2), baseline = the rest —
// so a new user still gets a real (if smaller) before/after comparison
// instead of "not enough data" for their first month, while an established
// user gets the full two-week comparison this was originally built for.
const MAX_TOTAL_WINDOW_DAYS = 28 // 14 + 14 — the ceiling both windows grow toward

export interface PlateauFinding {
  factor:        'recovery' | 'nutrition' | 'volume'
  flagged:       boolean
  summary:       string
  windowValue:   number
  baselineValue: number
}

export interface PlateauAnalysis {
  exerciseName:  string
  muscleGroup:   string
  isPlateaued:   boolean
  hasEnoughData: boolean
  headline:      string
  findings:      PlateauFinding[]
  windowDays:    number // the "recent" window actually used for this user (adaptive — see MAX_TOTAL_WINDOW_DAYS above)
  baselineDays:  number // the baseline window actually used for this user
}

function daysAgo(n: number): Date {
  const d = new Date()
  d.setDate(d.getDate() - n)
  d.setHours(0, 0, 0, 0)
  return d
}

function windowLengthDays(start: Date, end: Date): number {
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000))
}

// How much history does this user actually have to work with? Uses the
// earliest record across all three signals this analysis correlates
// (training, nutrition, strength) — not just this one exercise — since a
// baseline/recent split needs to be internally consistent across all three
// factors being compared, not sized differently per signal.
export async function computeAdaptiveWindow(userId: string): Promise<{ windowDays: number; baselineDays: number }> {
  const [firstWorkout, firstNutrition, firstStrength] = await Promise.all([
    prisma.workout.findFirst({ where: { userId, completed: true }, orderBy: { completedAt: 'asc' }, select: { completedAt: true } }),
    prisma.nutritionLog.findFirst({ where: { userId }, orderBy: { date: 'asc' }, select: { date: true } }),
    prisma.strengthLog.findFirst({ where: { userId }, orderBy: { loggedAt: 'asc' }, select: { loggedAt: true } }),
  ])

  const candidates = [firstWorkout?.completedAt, firstNutrition?.date, firstStrength?.loggedAt]
    .filter((d): d is Date => d != null)

  // No logged history at all yet — smallest possible windows; the
  // hasEnoughData checks downstream already communicate "not enough yet"
  // rather than this function needing to.
  if (!candidates.length) return { windowDays: 1, baselineDays: 0 }

  const earliest = new Date(Math.min(...candidates.map(d => d.getTime())))
  const totalHistoryDays = Math.max(1, Math.floor((Date.now() - earliest.getTime()) / 86_400_000))
  const cappedTotal = Math.min(totalHistoryDays, MAX_TOTAL_WINDOW_DAYS)

  // Recent gets the extra day on an odd split (matches the specified table:
  // 7→3/4, 21→10/11), capping at 14/14 once the user has 28+ days logged.
  const windowDays   = Math.ceil(cappedTotal / 2)
  const baselineDays = cappedTotal - windowDays

  return { windowDays, baselineDays }
}

// Same signals as dailyBriefing.service.ts's getRecoveryScore (high-
// intensity session count + back-to-back-day count), generalized to an
// arbitrary date range instead of just "the last 3 days," and normalized to
// a per-14-day rate so windows of different lengths are comparable. Higher
// = more training strain relative to rest, not a 1-10 "readiness" score
// like the dashboard's version — this is purely for window-vs-window
// comparison.
async function computeStrainProxy(userId: string, start: Date, end: Date): Promise<number> {
  const workouts = await prisma.workout.findMany({
    where:  { userId, completed: true, completedAt: { gte: start, lt: end } },
    select: { completedAt: true, intensity: true },
  })

  const highIntensity = workouts.filter(w => w.intensity === 'HIGH' || w.intensity === 'MAX').length

  const trainedDayNumbers = Array.from(new Set(
    workouts
      .filter(w => w.completedAt)
      .map(w => Math.floor((w.completedAt as Date).getTime() / 86_400_000)),
  )).sort((a, b) => a - b)

  let backToBackDays = 0
  for (let i = 1; i < trainedDayNumbers.length; i++) {
    if (trainedDayNumbers[i] - trainedDayNumbers[i - 1] === 1) backToBackDays++
  }

  const rate = (highIntensity * 1.5 + backToBackDays) / windowLengthDays(start, end)
  return rate * 14
}

async function computeAvgProtein(userId: string, start: Date, end: Date): Promise<number | null> {
  const logs = await prisma.nutritionLog.findMany({
    where:  { userId, date: { gte: start, lt: end } },
    select: { proteinG: true },
  })
  if (!logs.length) return null
  return logs.reduce((s, l) => s + l.proteinG, 0) / logs.length
}

async function computeWeeklySetRate(userId: string, muscleGroup: string, start: Date, end: Date): Promise<number> {
  const count = await prisma.strengthLog.count({
    where: {
      userId,
      loggedAt:  { gte: start, lt: end },
      exercise:  { muscleGroup: muscleGroup as any },
    },
  })
  return (count / windowLengthDays(start, end)) * 7
}

export async function analyzePlateauCause(
  userId: string,
  exerciseId: string,
  precomputedSummary?: StrengthSummary[],
  precomputedWindow?: { windowDays: number; baselineDays: number },
): Promise<PlateauAnalysis> {
  const exercise = await prisma.exercise.findUnique({ where: { id: exerciseId } })
  if (!exercise) throw new Error('Exercise not found.')

  // Confirm plateau status with the SAME detector that powers the Progress
  // page's orange badge (utils/strength.ts) — this must never disagree with
  // what's already on screen. Callers that already fetched this in the same
  // request (e.g. rag.service.ts refreshing several lifts at once) can pass
  // it in so we don't re-query it once per lift and risk two near-simultaneous
  // calls landing on different underlying data.
  const summary     = precomputedSummary ?? await computeStrengthSummary(userId)
  const thisLift    = summary.find(s => s.exerciseId === exerciseId)
  const isPlateaued = thisLift?.plateau ?? false

  // Same idea for the adaptive window — it depends on account-wide history,
  // not this specific exercise, so refreshing several plateaued lifts in one
  // pass (rag.service.ts) can compute it once and pass it to every lift
  // instead of re-running the same three "how much history" queries per lift.
  // ── Early-return: cause analysis is only meaningful when the lift IS
  // plateaued. Skip all six DB queries (strain, protein, volume × 2 windows)
  // for healthy lifts — there is nothing to explain, and returning findings
  // for a non-plateaued lift would be misleading noise. The RAG refresh path
  // (rag.service.ts) already gates on plateau=true before calling here, so
  // this guard adds belt-and-suspenders coverage for the direct API call path
  // (GET /api/progress/plateau-analysis/:exerciseId) and any future callers.
  if (!isPlateaued) {
    const { windowDays: wd, baselineDays: bd } = precomputedWindow ?? await computeAdaptiveWindow(userId)
    return {
      exerciseName:  exercise.name,
      muscleGroup:   exercise.muscleGroup,
      isPlateaued:   false,
      hasEnoughData: false,
      headline:      `${exercise.name} isn't currently flagged as plateaued — no cause analysis needed.`,
      findings:      [],
      windowDays:    wd,
      baselineDays:  bd,
    }
  }

  const { windowDays, baselineDays } = precomputedWindow ?? await computeAdaptiveWindow(userId)

  const now           = new Date()
  const windowStart   = daysAgo(windowDays)
  const baselineStart = daysAgo(windowDays + baselineDays)
  const baselineEnd   = windowStart

  const [strainWindow, strainBaseline, proteinWindow, proteinBaseline, volumeWindow, volumeBaseline] =
    await Promise.all([
      computeStrainProxy(userId, windowStart, now),
      computeStrainProxy(userId, baselineStart, baselineEnd),
      computeAvgProtein(userId, windowStart, now),
      computeAvgProtein(userId, baselineStart, baselineEnd),
      computeWeeklySetRate(userId, exercise.muscleGroup, windowStart, now),
      computeWeeklySetRate(userId, exercise.muscleGroup, baselineStart, baselineEnd),
    ])

  const findings: PlateauFinding[] = []

  const strainRose = strainBaseline >= 0 && strainWindow >= 2 && strainWindow > strainBaseline * 1.3
  findings.push({
    factor:  'recovery',
    flagged: strainRose,
    summary: strainRose
      ? `Training strain rose during this stretch (${strainWindow.toFixed(1)} vs your usual ${strainBaseline.toFixed(1)}) — more high-intensity or back-to-back sessions than normal.`
      : 'Training strain looks in line with your usual pattern.',
    windowValue:   Math.round(strainWindow * 10) / 10,
    baselineValue: Math.round(strainBaseline * 10) / 10,
  })

  const proteinHasData = proteinWindow != null && proteinBaseline != null
  const proteinDropped = proteinHasData && proteinBaseline! > 0 && proteinWindow! < proteinBaseline! * 0.85
  findings.push({
    factor:  'nutrition',
    flagged: proteinDropped,
    summary: !proteinHasData
      ? 'Not enough logged nutrition data in this window to compare.'
      : proteinDropped
        ? `Average logged protein dropped to ${Math.round(proteinWindow!)}g/day, down from your usual ${Math.round(proteinBaseline!)}g/day.`
        : 'Logged protein intake looks consistent with your usual pattern.',
    windowValue:   proteinWindow   != null ? Math.round(proteinWindow)   : 0,
    baselineValue: proteinBaseline != null ? Math.round(proteinBaseline) : 0,
  })

  const volumeSpiked = volumeWindow >= 10 && volumeWindow > volumeBaseline * 1.3
  findings.push({
    factor:  'volume',
    flagged: volumeSpiked,
    summary: volumeSpiked
      ? `${exercise.muscleGroup} training volume rose to ~${volumeWindow.toFixed(1)} sets/week, up from your usual ~${volumeBaseline.toFixed(1)} — possible overreaching for this muscle group.`
      : `${exercise.muscleGroup} training volume looks in line with your usual pattern.`,
    windowValue:   Math.round(volumeWindow * 10) / 10,
    baselineValue: Math.round(volumeBaseline * 10) / 10,
  })

  const flagged      = findings.filter(f => f.flagged)
  const hasEnoughData = proteinHasData || strainBaseline > 0 || volumeBaseline > 0

  const factorLabel: Record<PlateauFinding['factor'], string> = {
    recovery:  'reduced recovery (elevated training strain)',
    nutrition: 'a drop in protein intake',
    volume:    'a spike in training volume for this muscle group',
  }

  const headline = !isPlateaued
    ? `${exercise.name} isn't currently flagged as plateaued.`
    : !hasEnoughData
      ? `${exercise.name} looks plateaued, but there isn't enough logged nutrition/training history yet to identify a likely cause — the more consistently you log, the sharper this gets.`
      : flagged.length === 0
        ? `${exercise.name}'s plateau doesn't correlate with a recovery, nutrition, or volume change in your recent data — this may call for a program change (new rep range, exercise variation, or a planned deload) rather than a lifestyle factor.`
        : flagged.length === 1
          ? `${exercise.name}'s plateau most likely correlates with ${factorLabel[flagged[0].factor]} over the last ${windowDays} days.`
          : `${exercise.name}'s plateau correlates with multiple overlapping factors: ${flagged.map(f => factorLabel[f.factor]).join(' and ')}.`

  return {
    exerciseName: exercise.name,
    muscleGroup:  exercise.muscleGroup,
    isPlateaued,
    hasEnoughData,
    headline,
    findings,
    windowDays,
    baselineDays,
  }
}
