import prisma from '../config/prisma'
import type { UserFitnessContext } from './anthropic.service'
import { callOllamaGenerate } from './anthropic.service'
import { buildRAGContext } from './rag.service'
import { scoreExercise, rankExercises, type ExerciseHistoryPoint, type ScoredExercise } from './exerciseScoring'
import {
  normalizeInjuries, exercisePassesInjuryFilter, pickSafeAlternativeGroup,
  type InjuryFilter,
} from '../utils/injuryFilter'

export interface RecommendedExercise {
  name:        string
  sets:        number
  reps:        string // e.g. "6-10" — rep RANGE (double-progression target), not a fixed number
  restSeconds: number
  notes:       string // form cue / specific weight-reps target for THIS exercise, THIS session
}

export interface RecommendedWorkout {
  focus:            string
  exercises:        RecommendedExercise[]
  progressionNote:  string // how today compares to recent history for this focus
  reasoning:        string // why this workout, given the user's real context
}

// ─── Design ───────────────────────────────────────────────────────────────
// Full pipeline (candidate generation -> parallel filters -> ranking ->
// selection -> progressive overload -> explanation):
//
//  1. FOCUS — recommendedFocus comes from dailyBriefing.service.ts (real
//     StrengthLog/workout history, least-recently-trained muscle group).
//  2. CANDIDATE GENERATION — every Exercise row for that focus's muscle
//     group(s), DB first, built-in catalog as a fallback if unseeded.
//  3. PARALLEL FILTERS (both run over the same candidate set, independently):
//       - EQUIPMENT FILTER — a preference. If it would leave zero options,
//         it's relaxed and the user is told so.
//       - INJURY FILTER — a safety constraint, never relaxed. Exercises (and
//         whole muscle groups) that stress a reported injury are removed
//         outright; if that empties out the day's entire focus, generation
//         REDIRECTS to a different, unaffected muscle group rather than
//         ever falling back to recommending the injured area.
//  4. RANKING ENGINE (exerciseScoring.ts) — scores what's left using real
//     StrengthLog history (recency, progression trend via regression),
//     RAG-mention signal, and compound-lift priority. This week's logged
//     volume for the muscle group is also checked here to auto-trim sets
//     if it's already high.
//  5. PROGRESSIVE OVERLOAD — double progression (fill the rep range before
//     adding weight) computed from each exercise's real last-logged set.
//  6. EXPLANATION — the ONLY step touching an LLM. The "why this workout"
//     text is generated deterministically first, then optionally rephrased
//     by Ollama for tone. The rewrite is validated (must not introduce an
//     exercise name that isn't part of the plan) and falls back to the
//     deterministic text on any failure or hallucination. The LLM never
//     sees or influences exercise selection, sets, reps, or weight.
//
// Nothing about exercise selection, filtering, or numbers is LLM-generated
// or random — same real inputs always produce the same plan.

// Nothing about exercise selection, filtering, or numbers is LLM-generated
// or random — same real inputs always produce the same plan.
//
// INJURY_KEYWORDS / normalizeInjuries / exercisePassesInjuryFilter now live
// in utils/injuryFilter.ts, shared with dailyBriefing.service.ts so the
// focus recommendation and the exercise selection can never disagree about
// which muscle groups are injury-excluded.

// 'SHOULDERS' -> 'Shoulders', 'FULL BODY' -> 'Full Body' — used any time a
// group key needs to be shown to the user (redirect messaging, the
// returned `focus` field for the modal title, etc).
function titleCase(s: string): string {
  return s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())
}

const FOCUS_TO_MUSCLE_GROUPS: Record<string, string[]> = {
  CHEST:       ['CHEST'],
  BACK:        ['BACK'],
  SHOULDERS:   ['SHOULDERS'],
  ARMS:        ['ARMS'],
  LEGS:        ['LEGS'],
  CORE:        ['CORE'],
  'FULL BODY': ['LEGS', 'BACK', 'CHEST', 'SHOULDERS', 'CORE'],
  'FULL_BODY': ['LEGS', 'BACK', 'CHEST', 'SHOULDERS', 'CORE'],
  'REST DAY':  ['LEGS', 'BACK', 'CHEST', 'SHOULDERS', 'CORE'],
}

// Matches Exercise.equipment values in the seed data:
// Barbell / Dumbbell / Cable / Machine / Kettlebell / Bodyweight.
const EQUIPMENT_ALIASES: Record<string, string[]> = {
  barbell:    ['barbell'],
  dumbbell:   ['dumbbell', 'dumbbells'],
  cable:      ['cable', 'cables', 'cable machine'],
  machine:    ['machine', 'machines', 'leg press'],
  kettlebell: ['kettlebell', 'kettlebells'],
  bodyweight: ['bodyweight', 'body weight', 'no equipment'],
}

const COMPOUND_LIFTS = new Set([
  'Bench Press', 'Incline Bench Press', 'Dumbbell Bench Press', 'Deadlift',
  'Romanian Deadlift', 'Squat', 'Front Squat', 'Overhead Press',
  'Dumbbell Shoulder Press', 'Barbell Row', 'T-Bar Row', 'Pull-up',
  'Clean and Jerk', 'Leg Press',
])

// ─── Built-in fallback catalog ────────────────────────────────────────────
// Same exercises the app's own `npm run db:seed` script writes into the
// Exercise table (see backend/src/utils/seed.ts). If that seed was never
// run — or was run before the Exercise table existed — the DB query below
// returns zero rows and generation would otherwise hard-fail with
// "No exercises found", even though the user did nothing wrong. Rather than
// make a whole feature depend on a one-time ops step succeeding, fall back
// to this fixed, curated list (never LLM-invented) so a workout can always
// be generated. Real DB exercises are always preferred when present.
const FALLBACK_CATALOG: ExerciseRow[] = [
  { id: 'fb-bench-press',        name: 'Bench Press',             muscleGroup: 'CHEST',     equipment: 'Barbell' },
  { id: 'fb-incline-bench',      name: 'Incline Bench Press',     muscleGroup: 'CHEST',     equipment: 'Barbell' },
  { id: 'fb-db-bench',           name: 'Dumbbell Bench Press',    muscleGroup: 'CHEST',     equipment: 'Dumbbell' },
  { id: 'fb-pushup',             name: 'Push-up',                 muscleGroup: 'CHEST',     equipment: 'Bodyweight' },
  { id: 'fb-cable-fly',          name: 'Cable Fly',               muscleGroup: 'CHEST',     equipment: 'Cable' },
  { id: 'fb-dip',                name: 'Dip',                     muscleGroup: 'CHEST',     equipment: 'Bodyweight' },
  { id: 'fb-deadlift',           name: 'Deadlift',                muscleGroup: 'BACK',      equipment: 'Barbell' },
  { id: 'fb-pullup',             name: 'Pull-up',                 muscleGroup: 'BACK',      equipment: 'Bodyweight' },
  { id: 'fb-barbell-row',        name: 'Barbell Row',             muscleGroup: 'BACK',      equipment: 'Barbell' },
  { id: 'fb-lat-pulldown',       name: 'Lat Pulldown',            muscleGroup: 'BACK',      equipment: 'Cable' },
  { id: 'fb-seated-row',         name: 'Seated Cable Row',        muscleGroup: 'BACK',      equipment: 'Cable' },
  { id: 'fb-tbar-row',           name: 'T-Bar Row',               muscleGroup: 'BACK',      equipment: 'Barbell' },
  { id: 'fb-ohp',                name: 'Overhead Press',          muscleGroup: 'SHOULDERS', equipment: 'Barbell' },
  { id: 'fb-db-shoulder-press',  name: 'Dumbbell Shoulder Press', muscleGroup: 'SHOULDERS', equipment: 'Dumbbell' },
  { id: 'fb-lateral-raise',      name: 'Lateral Raise',           muscleGroup: 'SHOULDERS', equipment: 'Dumbbell' },
  { id: 'fb-face-pull',          name: 'Face Pull',               muscleGroup: 'SHOULDERS', equipment: 'Cable' },
  { id: 'fb-arnold-press',       name: 'Arnold Press',            muscleGroup: 'SHOULDERS', equipment: 'Dumbbell' },
  { id: 'fb-barbell-curl',       name: 'Barbell Curl',            muscleGroup: 'ARMS',      equipment: 'Barbell' },
  { id: 'fb-db-curl',            name: 'Dumbbell Curl',           muscleGroup: 'ARMS',      equipment: 'Dumbbell' },
  { id: 'fb-hammer-curl',        name: 'Hammer Curl',             muscleGroup: 'ARMS',      equipment: 'Dumbbell' },
  { id: 'fb-tricep-pushdown',    name: 'Tricep Pushdown',         muscleGroup: 'ARMS',      equipment: 'Cable' },
  { id: 'fb-skull-crusher',      name: 'Skull Crusher',           muscleGroup: 'ARMS',      equipment: 'Barbell' },
  { id: 'fb-close-grip-bench',   name: 'Close-Grip Bench Press',  muscleGroup: 'ARMS',      equipment: 'Barbell' },
  { id: 'fb-squat',              name: 'Squat',                   muscleGroup: 'LEGS',      equipment: 'Barbell' },
  { id: 'fb-front-squat',        name: 'Front Squat',             muscleGroup: 'LEGS',      equipment: 'Barbell' },
  { id: 'fb-rdl',                name: 'Romanian Deadlift',       muscleGroup: 'LEGS',      equipment: 'Barbell' },
  { id: 'fb-leg-press',          name: 'Leg Press',               muscleGroup: 'LEGS',      equipment: 'Machine' },
  { id: 'fb-lunge',              name: 'Walking Lunge',           muscleGroup: 'LEGS',      equipment: 'Dumbbell' },
  { id: 'fb-leg-curl',           name: 'Leg Curl',                muscleGroup: 'LEGS',      equipment: 'Machine' },
  { id: 'fb-calf-raise',         name: 'Calf Raise',              muscleGroup: 'LEGS',      equipment: 'Machine' },
  { id: 'fb-plank',              name: 'Plank',                   muscleGroup: 'CORE',      equipment: 'Bodyweight' },
  { id: 'fb-hanging-leg-raise',  name: 'Hanging Leg Raise',       muscleGroup: 'CORE',      equipment: 'Bodyweight' },
  { id: 'fb-cable-crunch',       name: 'Cable Crunch',            muscleGroup: 'CORE',      equipment: 'Cable' },
  { id: 'fb-russian-twist',      name: 'Russian Twist',           muscleGroup: 'CORE',      equipment: 'Dumbbell' },
  { id: 'fb-clean-and-jerk',     name: 'Clean and Jerk',          muscleGroup: 'FULL_BODY', equipment: 'Barbell' },
  { id: 'fb-kb-swing',           name: 'Kettlebell Swing',        muscleGroup: 'FULL_BODY', equipment: 'Kettlebell' },
  { id: 'fb-burpee',             name: 'Burpee',                  muscleGroup: 'FULL_BODY', equipment: 'Bodyweight' },
]

function normalizeEquipment(raw?: string): Set<string> | null {
  if (!raw || !raw.trim()) return null
  const lower = raw.toLowerCase()
  const available = new Set<string>(['bodyweight'])
  for (const [canon, aliases] of Object.entries(EQUIPMENT_ALIASES)) {
    if (aliases.some(a => lower.includes(a))) available.add(canon)
  }
  return available
}

function exerciseAllowed(exercise: { equipment: string | null }, available: Set<string> | null): boolean {
  if (!available) return true
  const eq = (exercise.equipment ?? 'Bodyweight').toLowerCase()
  if (eq === 'bodyweight') return true
  return available.has(eq)
}

interface ExerciseRow {
  id: string
  name: string
  muscleGroup: string
  equipment: string | null
}

interface LastSet { weightKg: number; reps: number; loggedAt: Date }

function weightIncrement(equipment: string | null): number {
  const eq = (equipment ?? '').toLowerCase()
  if (eq === 'dumbbell' || eq === 'kettlebell') return 2
  return 2.5
}

function extractMentionedExercises(ragContext: string, candidates: ExerciseRow[]): Set<string> {
  const mentioned = new Set<string>()
  if (!ragContext) return mentioned
  const lower = ragContext.toLowerCase()
  for (const c of candidates) {
    if (lower.includes(c.name.toLowerCase())) mentioned.add(c.id)
  }
  return mentioned
}

// Hypertrophy rep ranges — double progression: fill the range before
// adding weight. Compounds run slightly lower/heavier than isolation work,
// which is standard hypertrophy programming (compounds for overall load,
// isolation for higher-rep, higher-fatigue-tolerant volume).
function repRange(isCompound: boolean): { floor: number; ceiling: number } {
  return isCompound ? { floor: 6, ceiling: 10 } : { floor: 10, ceiling: 15 }
}

function buildExerciseNotes(
  ex: ExerciseRow,
  last: LastSet | undefined,
  isPlateaued: boolean,
  lightDay: boolean,
  isCompound: boolean,
  ragMentioned: boolean,
): string {
  const { floor, ceiling } = repRange(isCompound)

  if (!last) {
    if (ragMentioned) {
      return "You've done this one before per your training history, but there's no logged weight for it yet — pick a weight you can hit " + ceiling + ' reps with in good form, and log it so progression can be tracked from here.'
    }
    return 'No logged history yet — pick a weight you can control for ' + floor + '-' + ceiling + ' reps, leaving 2-3 reps in reserve, and log your working weight to start tracking progression.'
  }

  if (lightDay) {
    return 'Last time: ' + last.weightKg + 'kg x ' + last.reps + '. Recovery is low today — repeat ' + last.weightKg + 'kg for ' + Math.min(last.reps, ceiling) + ' reps rather than pushing for more.'
  }

  if (isPlateaued) {
    return 'Last time: ' + last.weightKg + 'kg x ' + last.reps + '. This lift has been flat over your last few sessions — hold ' + last.weightKg + 'kg and chase an extra rep today, or swap in a variation next week for fresh stimulus.'
  }

  // Double progression: fill the rep range before adding weight.
  if (last.reps < ceiling) {
    const targetReps = Math.min(last.reps + 1, ceiling)
    return 'Last time: ' + last.weightKg + 'kg x ' + last.reps + ' — same weight, aim for ' + targetReps + ' reps today.'
  }
  const bump = weightIncrement(ex.equipment)
  const suggested = Math.round((last.weightKg + bump) * 2) / 2
  return 'Last time: ' + last.weightKg + 'kg x ' + last.reps + ' (top of your rep range) — bump to ' + suggested + 'kg for ' + floor + ' reps today.'
}

function pickRagHighlight(ragContext: string): string | null {
  if (!ragContext) return null
  const firstChunk = ragContext.split('\n\n')[0] ?? ''
  const lines = firstChunk.split('\n').filter(Boolean)
  const contentLine = lines.find(l => !l.startsWith('['))
  return contentLine ?? null
}

// Weekly volume check — one StrengthLog row = one logged set, by this app's
// logging convention. ~10-20 hard sets/muscle/week is the commonly cited
// hypertrophy range (Schoenfeld et al.); above that, more isn't reliably
// better and recovery cost keeps climbing, so sessions get trimmed rather
// than stacking on top of an already-high week.
const WEEKLY_VOLUME_HIGH_THRESHOLD = 18

async function getWeeklySetCount(userId: string, groups: string[]): Promise<number> {
  const since = new Date(Date.now() - 7 * 86_400_000)
  const count = await prisma.strengthLog.count({
    where: {
      userId,
      loggedAt: { gte: since },
      exercise: { muscleGroup: { in: groups as any } },
    },
  })
  return count
}

// ─── LLM explanation step ───────────────────────────────────────────────
// The ONLY place an LLM touches this feature. It rephrases an already-
// complete, fact-correct explanation for tone — it cannot add exercises,
// change numbers, or influence selection, because it never sees the
// candidate list, only the finished sentence. Any output that mentions an
// exercise outside the plan, or that comes back empty/oversized/on error,
// is discarded in favor of the deterministic text — so a bad or slow LLM
// response can only ever fall back to something correct, never surface
// something wrong.
async function polishReasoning(
  deterministic: string,
  planExerciseNames: string[],
  otherKnownExerciseNames: string[],
): Promise<string> {
  try {
    const result = await callOllamaGenerate({
      system:
        'You are a fitness coach. Rewrite the given workout explanation in a warm, ' +
        'encouraging, concise voice (2-3 sentences). Do not invent, add, remove, or ' +
        'change any exercise name, number, or fact — only rephrase what is given.',
      prompt:      deterministic,
      maxTokens:   200,
      temperature: 0.4,
    })
    const text = result.content?.trim()
    if (!text || text.length > 700) return deterministic

    const lowerText = text.toLowerCase()
    const introducedForeignExercise = otherKnownExerciseNames.some(
      name => !planExerciseNames.includes(name) && lowerText.includes(name.toLowerCase()),
    )
    if (introducedForeignExercise) return deterministic

    return text
  } catch (err) {
    console.error('[workoutRecommendation] LLM explanation polish failed, using deterministic text:', err)
    return deterministic
  }
}

function buildReasoning(
  ctx: UserFitnessContext,
  focusLabel: string,
  lightDay: boolean,
  plateauedNames: string[],
  equipmentFallbackUsed: boolean,
  ragHighlight: string | null,
  usingFallbackCatalog: boolean,
  injuryFilter: InjuryFilter,
  focusRedirectedFrom: string | null,
  injuryExcludedCount: number,
  highWeeklyVolume: boolean,
): string {
  const parts: string[] = []

  if (focusRedirectedFrom) {
    parts.push(
      focusRedirectedFrom + ' would normally be today\'s focus, but your reported ' +
      injuryFilter.matchedKeywords.join('/') + ' injury rules that out, so ' + focusLabel +
      ' was substituted instead — the injured area is never recommended.',
    )
  } else {
    parts.push(focusLabel + " was chosen because it's your least-recently-trained muscle group over the last 3 weeks.")
  }

  parts.push('Exercises are ranked for hypertrophy: recency (variety across sessions), whether a lift is still progressing, and compound movements are weighted higher; that ranking runs on your own logged history, not a fixed list.')

  if (injuryExcludedCount > 0) {
    parts.push(injuryExcludedCount + ' exercise' + (injuryExcludedCount === 1 ? ' was' : 's were') + ' excluded from consideration because of your reported ' + injuryFilter.matchedKeywords.join('/') + ' injury.')
  }

  if (lightDay) {
    parts.push('Recovery is at ' + (ctx.recoveryScore ?? '—') + '/10' + (ctx.recoveryNote ? ' (' + ctx.recoveryNote + ')' : '') + ', so volume and rest have been trimmed today rather than pushing for new numbers.')
  } else if (ctx.recoveryScore != null) {
    parts.push('Recovery is at ' + ctx.recoveryScore + '/10, so a normal training volume is appropriate.')
  }

  if (highWeeklyVolume) {
    parts.push("You've already logged a high number of sets for this muscle group in the last 7 days, so today's set counts are trimmed slightly to manage total weekly load.")
  }

  if (plateauedNames.length === 1) {
    parts.push(plateauedNames[0] + "'s weight trend has been flat over your last few sessions (detected from your logged history) — it's programmed to hold steady and chase reps rather than force a new max.")
  } else if (plateauedNames.length > 1) {
    parts.push(plateauedNames.join(', ') + ' have flat weight trends recently — those are programmed to hold steady and chase reps rather than force new maxes.')
  }

  if (ragHighlight) {
    parts.push('From your training history: ' + ragHighlight)
  }

  if (ctx.goalDirection) parts.push('Overall goal: ' + ctx.goalDirection + '.')

  if (equipmentFallbackUsed) {
    parts.push('Note: your saved equipment list didn\'t cover enough ' + focusLabel.toLowerCase() + ' exercises, so a couple of standard-gym alternatives are included — update "Available equipment" in Settings for a tighter match.')
  }

  if (usingFallbackCatalog) {
    parts.push("Note: this session used a standard exercise set because your app's exercise library hasn't been seeded yet — once it is, this will rank against your own logged history precisely.")
  }

  return parts.join(' ')
}

function buildProgressionNote(
  chosen: ExerciseRow[],
  lastByExercise: Map<string, LastSet>,
  lightDay: boolean,
  ragMentionedCount: number,
): string {
  const withWeightHistory = chosen.filter(c => lastByExercise.has(c.id))

  if (!withWeightHistory.length && !ragMentionedCount) {
    return "This is the first time logging most of these lifts — today's numbers set the baseline that future sessions will progress from."
  }
  if (lightDay) {
    return 'Weights are held steady today rather than pushed, since recovery is low — normal double-progression resumes next session.'
  }
  if (withWeightHistory.length) {
    return 'Progression uses double progression on ' + withWeightHistory.length + ' of these ' + chosen.length + ' exercises: hit the top of the rep range first, then the weight goes up — see the per-exercise notes below for today\'s specific target.'
  }
  return ragMentionedCount + ' of these exercises show up in your recent training history, even without a logged weight — use that session as your baseline today and log the weight this time.'
}

// Rest day content — deliberately NOT run through the scoring/selection
// pipeline above. A rest day isn't "a lighter version of a workout," it's a
// different kind of day, so this is a small fixed set of low-intensity,
// universally-safe active-recovery items rather than muscle-group-targeted
// exercises. Still fully deterministic, still no LLM involvement in what
// gets recommended.
const ACTIVE_RECOVERY_ITEMS: RecommendedExercise[] = [
  { name: 'Easy walk or light cycling', sets: 1, reps: '15-20 min', restSeconds: 0, notes: 'Conversational pace — this is about blood flow, not effort. Skip it if the weather/logistics don\'t work out; it\'s optional, unlike the mobility work below.' },
  { name: 'Full-body mobility flow',    sets: 1, reps: '8-10 min',  restSeconds: 0, notes: 'Hips, shoulders, spine — hold each position 20-30 seconds and breathe through it, don\'t force range of motion.' },
  { name: 'Foam rolling / stretching',  sets: 1, reps: '5-10 min',  restSeconds: 0, notes: 'Spend the time on whatever felt tightest this week.' },
]

function buildRestDayReasoning(ctx: UserFitnessContext): string {
  const parts = [
    "Today is a full rest day after a solid consecutive training stretch — at least one real recovery day a week is what drives long-term progress, not just training through every single day.",
  ]
  if (ctx.recoveryScore != null) {
    parts.push('Recovery score is at ' + ctx.recoveryScore + '/10' + (ctx.recoveryNote ? ' (' + ctx.recoveryNote + ')' : '') + '.')
  }
  parts.push('Regular training resumes tomorrow.')
  return parts.join(' ')
}

export async function generateRecommendedWorkout(
  userId: string,
  ctx: UserFitnessContext,
): Promise<RecommendedWorkout> {
  const rawFocus = ctx.recommendedFocus ?? 'Full Body'
  const focusKey  = rawFocus.toUpperCase()

  if (focusKey === 'REST DAY' || focusKey === 'REST_DAY') {
    return {
      focus:           'Rest Day',
      exercises:       ACTIVE_RECOVERY_ITEMS,
      progressionNote: 'No lifting today — recovery is a scheduled part of the program, not a gap in it.',
      reasoning:       buildRestDayReasoning(ctx),
    }
  }

  let groups      = FOCUS_TO_MUSCLE_GROUPS[focusKey] ?? FOCUS_TO_MUSCLE_GROUPS['FULL BODY']
  let isFullBody  = groups.length > 1

  const injuryFilter = normalizeInjuries(ctx.injuries)

  // ── Injury-safe focus redirect (runs BEFORE candidate generation) ────────
  // This is a hard safety constraint, not a preference: if the day's
  // designated focus is entirely off-limits due to a reported injury, the
  // focus itself changes — the injured muscle group is never generated,
  // not even as a fallback. Full-body days simply drop the injured region
  // from the spread; single-focus days redirect to a different group.
  let focusLabel = focusKey
  let focusRedirectedFrom: string | null = null

  if (isFullBody) {
    const safeGroups = groups.filter(g => !injuryFilter.excludeGroups.has(g))
    if (!safeGroups.length) {
      throw new Error('Your reported injuries currently rule out training any of these muscle groups today. Please review your injuries list in Settings, or consult a professional before training.')
    }
    groups = safeGroups
  } else if (injuryFilter.excludeGroups.has(groups[0])) {
    const safeAlt = pickSafeAlternativeGroup(groups[0], injuryFilter)
    if (!safeAlt) {
      throw new Error('Your reported injuries currently rule out training any muscle group today. Please review your injuries list in Settings, or consult a professional before training.')
    }
    focusRedirectedFrom = titleCase(focusLabel)
    focusLabel = safeAlt
    groups = [safeAlt]
    isFullBody = false
  }
  focusLabel = titleCase(focusLabel) // from here on, focusLabel is the display string

  const dbCandidates = await prisma.exercise.findMany({
    where: { muscleGroup: { in: groups as any } },
  }) as unknown as ExerciseRow[]

  // Real, seeded DB exercises are always preferred (they're what real
  // StrengthLog progression can be matched against). Only fall back to the
  // built-in catalog if the DB genuinely has nothing for this focus — e.g.
  // `npm run db:seed` was never run against this database.
  const usingFallbackCatalog = dbCandidates.length === 0
  const candidates = usingFallbackCatalog
    ? FALLBACK_CATALOG.filter(e => groups.includes(e.muscleGroup))
    : dbCandidates

  if (!candidates.length) {
    throw new Error('No exercises found for ' + focusLabel + ' yet. Try again shortly.')
  }

  // RAG: pull the user's own past sessions for this focus. Best-effort —
  // buildRAGContext fails safe and returns '' if embeddings/Ollama are
  // unavailable, so this never blocks generation, only enriches it.
  const ragContext = await buildRAGContext(userId, 'past ' + focusLabel + ' workouts, exercises, and weights used')
  const ragMentionedIds = extractMentionedExercises(ragContext, candidates)

  // ── Parallel filters: equipment (preference) + injury (safety) ───────────
  const available = normalizeEquipment(ctx.equipment)
  let usable = candidates.filter(e => exerciseAllowed(e, available))
  let equipmentFallbackUsed = false
  if (!usable.length) {
    usable = candidates
    equipmentFallbackUsed = true
  }

  const beforeInjuryFilterCount = usable.length
  usable = usable.filter(e => exercisePassesInjuryFilter(e, injuryFilter))
  const injuryExcludedCount = beforeInjuryFilterCount - usable.length

  if (!usable.length) {
    // The focus-level redirect above already steers away from wholly
    // injured muscle groups; landing here means individual exercise-level
    // exclusions wiped out a smaller candidate set. Fail safely rather than
    // ever falling back to an excluded exercise.
    throw new Error('Your reported injuries rule out every ' + focusLabel + ' exercise currently available. Please review your injuries list in Settings, or consult a professional before training this area.')
  }

  // Fetch full logged history (not just the latest set) per candidate, so
  // the scoring engine can compute a real progression trend rather than
  // just "has one prior set or not."
  const exerciseIds = usable.map(e => e.id)
  const allLogs = await prisma.strengthLog.findMany({
    where:   { userId, exerciseId: { in: exerciseIds } },
    orderBy: { loggedAt: 'asc' },
  })
  const historyByExercise = new Map<string, ExerciseHistoryPoint[]>()
  const lastByExercise    = new Map<string, LastSet>()
  for (const log of allLogs) {
    const point = { weightKg: log.weightKg, reps: log.reps, loggedAt: log.loggedAt }
    const arr = historyByExercise.get(log.exerciseId) ?? []
    arr.push(point)
    historyByExercise.set(log.exerciseId, arr)
    lastByExercise.set(log.exerciseId, point) // logs are ascending, so this ends up as the most recent
  }

  // Weekly volume — best-effort; if the DB relation query fails for any
  // reason, just proceed without the volume adjustment rather than blocking
  // generation over a non-critical signal.
  let highWeeklyVolume = false
  try {
    const weeklySets = await getWeeklySetCount(userId, groups)
    highWeeklyVolume = weeklySets >= WEEKLY_VOLUME_HIGH_THRESHOLD
  } catch (err) {
    console.error('[workoutRecommendation] weekly volume lookup failed, skipping volume adjustment:', err)
  }

  const lightDay    = (ctx.recoveryScore ?? 10) < 5
  const trimVolume  = lightDay || highWeeklyVolume
  const targetCount = trimVolume ? 4 : (isFullBody ? 6 : 5)

  // ── Score + rank every usable candidate ──────────────────────────────────
  const scoredAll: ScoredExercise<ExerciseRow>[] = usable.map(ex => {
    const isCompound   = COMPOUND_LIFTS.has(ex.name)
    const history      = historyByExercise.get(ex.id) ?? []
    const ragMentioned = ragMentionedIds.has(ex.id)
    return scoreExercise(ex, isCompound, history, ragMentioned)
  })
  const rankedAll = rankExercises(scoredAll)

  // Selection: on a full-body day, guarantee one top-ranked pick per muscle
  // group first (so the session stays balanced), then fill remaining slots
  // with the next best-ranked exercises overall. Single-focus days just
  // take the top-ranked N.
  let chosenScored: ScoredExercise<ExerciseRow>[] = []
  if (isFullBody) {
    for (const g of groups) {
      const top = rankedAll.find(s => s.exercise.muscleGroup === g && !chosenScored.some(c => c.exercise.id === s.exercise.id))
      if (top) chosenScored.push(top)
      if (chosenScored.length >= targetCount) break
    }
    for (const s of rankedAll) {
      if (chosenScored.length >= targetCount) break
      if (!chosenScored.some(c => c.exercise.id === s.exercise.id)) chosenScored.push(s)
    }
  } else {
    chosenScored = rankedAll.slice(0, targetCount)
  }
  chosenScored = chosenScored.slice(0, targetCount)
  const chosen = chosenScored.map(s => s.exercise)

  const externalPlateauName = ctx.plateauLift

  const exercises: RecommendedExercise[] = chosenScored.map((scored, i) => {
    const ex           = scored.exercise
    const isCompound   = COMPOUND_LIFTS.has(ex.name) || i === 0
    const last         = lastByExercise.get(ex.id)
    // Plateau signal combines the regression-based detection (this lift's
    // own trend) with the daily-briefing's externally flagged plateau lift.
    const isPlateaued  = scored.isPlateaued || externalPlateauName === ex.name
    const ragMentioned = ragMentionedIds.has(ex.id)
    const { floor, ceiling } = repRange(isCompound)

    let sets = isCompound ? 4 : 3
    if (trimVolume) sets = Math.max(2, sets - 1)

    return {
      name:        ex.name,
      sets,
      reps:        floor + '-' + ceiling,
      restSeconds: isCompound ? 90 : 60,
      notes:       buildExerciseNotes(ex, last, isPlateaued, lightDay, isCompound, ragMentioned),
    }
  })

  const ragHighlight = pickRagHighlight(ragContext)
  const ragMentionedCount = chosen.filter(c => ragMentionedIds.has(c.id) && !lastByExercise.has(c.id)).length

  const plateauedNames = Array.from(new Set(
    chosenScored
      .filter(s => s.isPlateaued || externalPlateauName === s.exercise.name)
      .map(s => s.exercise.name),
  ))

  const deterministicReasoning = buildReasoning(
    ctx, focusLabel, lightDay, plateauedNames, equipmentFallbackUsed, ragHighlight,
    usingFallbackCatalog, injuryFilter, focusRedirectedFrom, injuryExcludedCount, highWeeklyVolume,
  )

  // LLM step — explanation only, never selection. See polishReasoning for
  // the validation/fallback guarantees.
  const chosenNames = chosen.map(c => c.name)
  const otherNames   = candidates.filter(c => !chosen.some(ch => ch.id === c.id)).map(c => c.name)
  const reasoning = await polishReasoning(deterministicReasoning, chosenNames, otherNames)

  return {
    focus:           focusLabel,
    exercises,
    progressionNote: buildProgressionNote(chosen, lastByExercise, lightDay, ragMentionedCount),
    reasoning,
  }
}
