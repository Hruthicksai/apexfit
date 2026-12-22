import { startOfDay, endOfDay, subDays, differenceInCalendarDays } from 'date-fns'
import prisma from '../config/prisma'
import { lookupFoodMacros } from '../config/usda'
import { normalizeInjuries, type InjuryFilter } from '../utils/injuryFilter'

export interface DailyBriefing {
  timeOfDay: 'morning' | 'afternoon' | 'evening'
  yesterday: {
    workoutName: string | null
    proteinG:    number
  }
  today: {
    recommendedFocus: string // muscle group, or 'Full Body' / 'Rest Day' if no history
    proteinRemainingG: number
    suggestedDinner: { text: string; grams: number; matchedTo: string } | null
    recoveryScore: number // 1-10, based on real recent training load
    recoveryNote: string
  }
}

const MUSCLE_GROUPS = ['CHEST', 'BACK', 'SHOULDERS', 'ARMS', 'LEGS', 'CORE', 'FULL_BODY'] as const

// A small, real rotation of whole-food protein sources + a typical carb
// pairing — picked deterministically (day-of-month) for variety, then
// GROUNDED against real USDA data so the suggested gram amount is accurate,
// not guessed.
const DINNER_ROTATION = [
  { protein: 'paneer',          carb: 'rice' },
  { protein: 'chicken breast',  carb: 'rice' },
  { protein: 'eggs',            carb: 'toast' },
  { protein: 'tofu',            carb: 'quinoa' },
  { protein: 'salmon',          carb: 'rice' },
  { protein: 'lentils',         carb: 'rice' },
  { protein: 'greek yogurt',    carb: 'oats' },
]

function getTimeOfDay(): DailyBriefing['timeOfDay'] {
  const hour = new Date().getHours()
  if (hour < 12) return 'morning'
  if (hour < 17) return 'afternoon'
  return 'evening'
}

async function getYesterdaySummary(userId: string) {
  const yesterday = subDays(new Date(), 1)
  const start = startOfDay(yesterday)
  const end   = endOfDay(yesterday)

  const [workout, nutritionLog] = await Promise.all([
    prisma.workout.findFirst({
      where:   { userId, completed: true, completedAt: { gte: start, lte: end } },
      orderBy: { durationMin: 'desc' }, // the "main" session if multiple
    }),
    // Range match rather than findUnique on exact date equality — a small
    // defensive hardening in case of any date-normalization edge case,
    // on top of the actual fix (see the cache-invalidation changes across
    // every log action, which is what caused this to appear stuck).
    prisma.nutritionLog.findFirst({
      where: { userId, date: { gte: start, lte: end } },
    }),
  ])

  return {
    workoutName: workout?.name ?? null,
    proteinG:    Math.round(nutritionLog?.proteinG ?? 0),
  }
}

// Best-effort inference of a muscle group from a workout's free-text name
// (e.g. "Shoulder Day", "Push session", "Leg day pump"). This exists
// because the dashboard's Quick Log lets someone log+complete a workout by
// name alone, with NO exercises attached (see QuickLog.tsx's "workout"
// tab — it only collects name/type/duration/calories/HR). Without this,
// that kind of entry is invisible to the two structured signals below
// (StrengthLog and WorkoutExercise both require a linked Exercise row),
// so a workout logged as just "Shoulder Day" would silently NOT count as
// having trained shoulders — which is exactly what caused shoulders to
// keep getting recommended again the day after a Quick-Logged shoulder
// session. This is a real, if imprecise, third signal — not a guess used
// for anything beyond "was this muscle group probably touched."
const NAME_KEYWORD_TO_GROUP: Record<string, string> = {
  shoulder: 'SHOULDERS', shoulders: 'SHOULDERS', delt: 'SHOULDERS', delts: 'SHOULDERS',
  chest: 'CHEST', pec: 'CHEST', pecs: 'CHEST', push: 'CHEST',
  back: 'BACK', lat: 'BACK', lats: 'BACK', pull: 'BACK',
  arm: 'ARMS', arms: 'ARMS', bicep: 'ARMS', biceps: 'ARMS', tricep: 'ARMS', triceps: 'ARMS',
  leg: 'LEGS', legs: 'LEGS', quad: 'LEGS', quads: 'LEGS', hamstring: 'LEGS', glute: 'LEGS', glutes: 'LEGS',
  core: 'CORE', abs: 'CORE', ab: 'CORE',
  fullbody: 'FULL_BODY',
}

function inferMuscleGroupFromName(name: string | null | undefined): string | null {
  if (!name) return null
  const lower = name.toLowerCase()
  if (lower.includes('full body') || lower.includes('full-body')) return 'FULL_BODY'
  for (const [keyword, group] of Object.entries(NAME_KEYWORD_TO_GROUP)) {
    if (lower.includes(keyword)) return group
  }
  return null
}
// Recommend a full rest day after this many CONSECUTIVE trained days. At
// least one rest day per week is a standard recovery guideline — without
// this, the least-recently-trained rotation below will happily suggest a
// muscle group every single day forever, since it only ever compares
// groups against EACH OTHER, never asks "has this person trained every day
// this week with no break at all."
const REST_DAY_STREAK_THRESHOLD = 6

async function getConsecutiveTrainingDaysBeforeToday(userId: string): Promise<number> {
  const lookback = subDays(new Date(), 30) // hard cap so a very long streak can't make this scan unbounded
  const completed = await prisma.workout.findMany({
    where:  { userId, completed: true, completedAt: { gte: lookback } },
    select: { completedAt: true },
  })

  const trainedDays = new Set(
    completed
      .filter(w => w.completedAt)
      .map(w => startOfDay(w.completedAt as Date).getTime()),
  )

  let streak = 0
  let cursor = subDays(new Date(), 1) // count backward starting from YESTERDAY — today's own status is decided by this calculation, not an input to it
  while (trainedDays.has(startOfDay(cursor).getTime())) {
    streak++
    cursor = subDays(cursor, 1)
  }
  return streak
}

// Ranks every muscle group from most-preferred (most stale / never trained)
// to least-preferred (trained today), the same "least recently trained"
// logic computeBaseFocus uses for its top pick — but returns the FULL
// order, not just the winner. This exists so the injury-safety fallback
// below can walk this SAME ranking when the top pick is excluded, instead
// of falling back to a fixed, recency-blind array (see
// getRecommendedFocus — that was the actual bug: the previous fallback,
// utils/injuryFilter.ts's pickSafeAlternativeGroup, just returns the first
// entry off a static ['LEGS','BACK','CHEST',...] list with no idea when
// anything was last trained, so a group trained YESTERDAY could still win
// the moment the true best pick got excluded by an injury).
//
// Groups trained today/yesterday are NOT dropped, only deprioritized to
// the very end (yesterday still ranked above today) — so there's always a
// full, safety-ordered list to fall through, even in the rare case every
// other group is also injury-excluded.
async function rankMuscleGroupsByRecency(userId: string): Promise<{ ranked: string[]; hasAnyHistory: boolean }> {
  const since = subDays(new Date(), 21) // 3-week lookback is enough to see a real rotation

  const [strengthLogs, workoutExercises, namedWorkouts] = await Promise.all([
    prisma.strengthLog.findMany({
      where:  { userId, loggedAt: { gte: since } },
      select: { loggedAt: true, exercise: { select: { muscleGroup: true } } },
    }),
    prisma.workoutExercise.findMany({
      where: {
        workout: { userId, completed: true, completedAt: { gte: since } },
      },
      select: {
        workout:  { select: { completedAt: true } },
        exercise: { select: { muscleGroup: true } },
      },
    }),
    prisma.workout.findMany({
      where:  { userId, completed: true, completedAt: { gte: since } },
      select: { name: true, completedAt: true },
    }),
  ])

  const lastTrained = new Map<string, Date>()
  const record = (mg: string | undefined | null, date: Date | null | undefined) => {
    if (!mg || !date) return
    const existing = lastTrained.get(mg)
    if (!existing || date > existing) lastTrained.set(mg, date)
  }
  for (const log of strengthLogs) record(log.exercise.muscleGroup, log.loggedAt)
  for (const we of workoutExercises) record(we.exercise.muscleGroup, we.workout.completedAt)
  for (const w of namedWorkouts) record(inferMuscleGroupFromName(w.name), w.completedAt)

  const now = new Date()
  const withAge = MUSCLE_GROUPS.map(mg => {
    const last = lastTrained.get(mg)
    const ageDays = last ? differenceInCalendarDays(now, last) : Infinity
    return { mg, ageDays }
  })

  withAge.sort((a, b) => {
    const aRecent = a.ageDays <= 1
    const bRecent = b.ageDays <= 1
    if (aRecent !== bRecent) return aRecent ? 1 : -1 // non-recent (age > 1) groups always sort ahead
    if (a.ageDays === b.ageDays) return 0            // covers the Infinity/Infinity tie among never-trained groups
    return b.ageDays - a.ageDays                      // more stale (larger age) first
  })

  return { ranked: withAge.map(x => x.mg), hasAnyHistory: lastTrained.size > 0 }
}

// The BASE recommendation for today — least-recently-trained muscle group,
// or a rest day if the user has trained every day for a while. Deliberately
// has NO injury awareness: injury safety is layered on top fresh at read
// time (see getRecommendedFocus below), so it can react instantly to an
// injuries-field change without needing to invalidate anything here.
async function computeBaseFocus(userId: string): Promise<string> {
  const todayStart = startOfDay(new Date())
  const todayEnd   = endOfDay(new Date())

  const [alreadyTrainedToday, streak] = await Promise.all([
    prisma.workout.findFirst({
      where:  { userId, completed: true, completedAt: { gte: todayStart, lte: todayEnd } },
      select: { id: true },
    }),
    getConsecutiveTrainingDaysBeforeToday(userId),
  ])

  // Don't suggest resting on a day the user already trained — that's
  // backward-looking advice, not useful. The streak check only applies
  // when deciding what to recommend BEFORE today's session happens.
  if (!alreadyTrainedToday && streak >= REST_DAY_STREAK_THRESHOLD) {
    return 'REST DAY'
  }

  const { ranked, hasAnyHistory } = await rankMuscleGroupsByRecency(userId)
  if (!hasAnyHistory) return 'Full Body' // no history at all yet — sensible default

  return ranked[0].replace('_', ' ')
}

// Real training-split logic, using THREE signals unioned together inside
// computeBaseFocus:
//   1. StrengthLog — precise, weighted sets (what PR tracking uses)
//   2. WorkoutExercise attached to any COMPLETED workout — catches
//      bodyweight/no-weight exercises that never produce a StrengthLog
//      (StrengthLog is only created when a weight is actually entered —
//      see workout.controller.ts's completeWorkout). Without this second
//      signal, a shoulder day logged without weights would look identical
//      to "never trained shoulders" and get recommended again and again.
//   3. Workout.name text inference (above) — catches Quick-Logged workouts
//      with NO exercises attached at all.
// Whichever signal has the MORE RECENT date per muscle group wins.
//
// PINNING: the result is computed once per calendar day and persisted in
// DailyFocus, then reused for every subsequent call that same day. Without
// this, the recommendation would flip the moment the user logs today's
// workout — generate SHOULDERS, complete a shoulder session, and the app
// immediately recommends something else for the SAME day, since "today"
// instantly counts as trained. A day's recommendation should be decided
// once and held, the same pattern a daily digest/recommendation would use
// in production — reactive-to-every-action is the wrong shape for
// something the user reads once in the morning and acts on all day.
//
// `injuries` (free text from the user's profile) is intentionally NOT part
// of the pin — it's layered on top fresh on every call, so editing an
// injury mid-day takes effect immediately rather than waiting for
// tomorrow's recompute. Safety always overrides same-day stability.
export async function getRecommendedFocus(userId: string, injuries?: string): Promise<string> {
  const todayStart = startOfDay(new Date())
  const injuryFilter: InjuryFilter = normalizeInjuries(injuries)

  let base: string
  try {
    const existing = await prisma.dailyFocus.findUnique({
      where: { userId_date: { userId, date: todayStart } },
    })
    if (existing) {
      base = existing.focus
    } else {
      base = await computeBaseFocus(userId)
      await prisma.dailyFocus.upsert({
        where:  { userId_date: { userId, date: todayStart } },
        create: { userId, date: todayStart, focus: base },
        update: { focus: base },
      })
    }
  } catch (err) {
    // Best-effort persistence — if the DailyFocus table isn't migrated yet,
    // or the write fails for any other reason, fall back to computing it
    // fresh for this request rather than breaking the whole dashboard.
    console.error('[DailyFocus] pin read/write failed — computing fresh for this request only:', err)
    base = await computeBaseFocus(userId)
  }

  const baseGroupKey = base.toUpperCase().replace(/ /g, '_')
  if (injuryFilter.excludeGroups.has(baseGroupKey)) {
    // BUG FIX: this used to call utils/injuryFilter.ts's pickSafeAlternativeGroup,
    // which walks a fixed ['LEGS','BACK','CHEST',...] array with no notion of
    // training recency at all — so the moment the TRUE least-recently-trained
    // pick got excluded by an injury, it could hand back a group trained as
    // recently as yesterday, simply because that group happened to be next
    // in the static list and wasn't itself injury-excluded. That's exactly
    // what "recommends BACK again the day after a back session" looks like
    // whenever the real best pick is off-limits due to a reported injury.
    // Walking the SAME recency ranking here means the fallback can never
    // rank a just-trained group ahead of a genuinely rested one.
    const { ranked } = await rankMuscleGroupsByRecency(userId)
    const safeAlt = ranked.find(mg => mg !== baseGroupKey && !injuryFilter.excludeGroups.has(mg))
    return safeAlt ? safeAlt.replace('_', ' ') : 'Full Body'
  }

  return base
}

// Deterministic recovery heuristic based on real recent training load —
// NOT biometric data (no HRV/sleep tracking in this app), so this is
// explicitly a training-load proxy, not a medical readiness score.
export async function getRecoveryScore(userId: string): Promise<{ score: number; note: string }> {
  const since = subDays(new Date(), 3)
  const recentWorkouts = await prisma.workout.findMany({
    where: { userId, completed: true, completedAt: { gte: since } },
    select: { completedAt: true, intensity: true },
  })

  let score = 10
  const highIntensityRecent = recentWorkouts.filter(w => w.intensity === 'HIGH' || w.intensity === 'MAX')
  const lastTwoDays = recentWorkouts.filter(w => w.completedAt && differenceInCalendarDays(new Date(), w.completedAt) <= 1)

  score -= highIntensityRecent.length * 1.5   // hard sessions cost more recovery
  score -= Math.max(0, lastTwoDays.length - 1) * 1 // back-to-back-to-back days without a gap
  score = Math.max(1, Math.min(10, score))

  const note = recentWorkouts.length === 0
    ? "No recent training load — you're fresh."
    : highIntensityRecent.length >= 2
      ? 'Multiple high-intensity sessions recently — consider a lighter day.'
      : 'Training load looks manageable.'

  return { score: Math.round(score * 10) / 10, note }
}

async function getSuggestedDinner(proteinRemainingG: number): Promise<DailyBriefing['today']['suggestedDinner']> {
  if (proteinRemainingG <= 5) return null // already hit the target — no suggestion needed

  const pick = DINNER_ROTATION[new Date().getDate() % DINNER_ROTATION.length]
  const macros = await lookupFoodMacros(pick.protein)
  if (!macros || macros.proteinPer100g <= 0) return null // honest — don't guess if ungrounded

  const gramsNeeded = Math.max(60, Math.min(350, Math.round((proteinRemainingG / macros.proteinPer100g) * 100 / 10) * 10))
  return {
    text:      `${pick.protein} + ${pick.carb}`,
    grams:     gramsNeeded,
    matchedTo: macros.description,
  }
}

export async function getDailyBriefing(userId: string, proteinTargetG: number, injuries?: string): Promise<DailyBriefing> {
  const todayStart = startOfDay(new Date())

  const [yesterday, recommendedFocus, recovery, todayLog] = await Promise.all([
    getYesterdaySummary(userId),
    getRecommendedFocus(userId, injuries),
    getRecoveryScore(userId),
    prisma.nutritionLog.findUnique({ where: { userId_date: { userId, date: todayStart } } }),
  ])

  const proteinRemainingG = Math.max(0, Math.round(proteinTargetG - (todayLog?.proteinG ?? 0)))
  const suggestedDinner   = await getSuggestedDinner(proteinRemainingG)

  return {
    timeOfDay: getTimeOfDay(),
    yesterday,
    today: {
      recommendedFocus,
      proteinRemainingG,
      suggestedDinner,
      recoveryScore: recovery.score,
      recoveryNote:  recovery.note,
    },
  }
}
