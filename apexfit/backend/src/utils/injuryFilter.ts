// ─── Shared injury filter ───────────────────────────────────────────────
// Used by BOTH dailyBriefing.service.ts (so an injured muscle group is
// never even shown as "today's recommended focus") and
// workoutRecommendation.service.ts (so it's also enforced at exercise
// selection, as a second, independent safety check). One source of truth
// so the two layers can't drift out of sync with each other.
//
// Matching is dynamic in the sense that it covers a broad vocabulary per
// muscle group (not just the group's own name) and uses word-boundary
// matching, not a rigid fixed phrase list — "legs", "knee", "hamstring",
// and "quad" all correctly exclude LEGS, for example. It is still fully
// deterministic and keyword-based (no LLM, no fuzzy/ML matching) on
// purpose: this is a safety constraint, and a deterministic miss is
// something you can read and fix in this file, where a model's judgment
// call would not be.

export const ALL_MUSCLE_GROUPS = ['LEGS', 'BACK', 'CHEST', 'SHOULDERS', 'ARMS', 'CORE']

// Layer 1 — direct muscle-group vocabulary. ANY of these words appearing
// in the injuries text excludes the WHOLE group. Deliberately broad and
// safety-first: if there's ambiguity about how much of a group is
// affected, exclude the entire group rather than guess which exercises
// within it are "probably still fine."
const MUSCLE_GROUP_SYNONYMS: Record<string, string[]> = {
  LEGS:      ['leg', 'legs', 'knee', 'knees', 'quad', 'quads', 'quadriceps', 'hamstring', 'hamstrings', 'calf', 'calves', 'thigh', 'thighs', 'ankle', 'ankles', 'hip', 'hips', 'groin'],
  BACK:      ['back', 'lat', 'lats', 'spine', 'spinal'],
  CHEST:     ['chest', 'pec', 'pecs', 'pectoral'],
  SHOULDERS: ['shoulder', 'shoulders', 'delt', 'delts', 'deltoid', 'rotator cuff'],
  ARMS:      ['arm', 'arms', 'bicep', 'biceps', 'tricep', 'triceps', 'elbow', 'elbows', 'wrist', 'wrists', 'forearm', 'forearms'],
  CORE:      ['core', 'abs', 'ab', 'abdominal', 'abdomen', 'oblique', 'obliques'],
}

// Layer 2 — cross-group exercise exclusions for specific joints. On TOP of
// whole-group exclusion above, also strikes exercises in OTHER groups that
// still load that joint (e.g. Bench Press is tagged CHEST, not SHOULDERS,
// but still loads the shoulder joint heavily).
const CROSS_GROUP_EXERCISE_EXCLUSIONS: Record<string, string[]> = {
  shoulder:     ['Bench Press', 'Incline Bench Press', 'Dumbbell Bench Press', 'Overhead Press', 'Dumbbell Shoulder Press', 'Arnold Press', 'Dip', 'Pull-up', 'Clean and Jerk'],
  wrist:        ['Barbell Curl', 'Push-up', 'Bench Press', 'Front Squat'],
  elbow:        ['Skull Crusher', 'Close-Grip Bench Press', 'Barbell Curl', 'Tricep Pushdown'],
  knee:         ['Squat', 'Front Squat', 'Leg Press', 'Walking Lunge'],
  ankle:        ['Calf Raise', 'Walking Lunge', 'Squat', 'Leg Press'],
  hip:          ['Squat', 'Front Squat', 'Romanian Deadlift', 'Walking Lunge', 'Deadlift'],
  'lower back': ['Deadlift', 'Romanian Deadlift', 'Squat', 'Front Squat', 'Barbell Row', 'T-Bar Row', 'Clean and Jerk'],
}

export interface InjuryFilter {
  excludeGroups:    Set<string>
  excludeExercises: Set<string>
  matchedKeywords:  string[]
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Word-boundary match, not substring — "arm" must not fire on "warm" or
// "pharmacy". Multi-word phrases like "lower back" match as a literal
// phrase via the same boundary rule.
function matchesKeyword(lowerText: string, keyword: string): boolean {
  return new RegExp('\\b' + escapeRegExp(keyword) + '\\b', 'i').test(lowerText)
}

export function normalizeInjuries(raw?: string): InjuryFilter {
  const excludeGroups    = new Set<string>()
  const excludeExercises = new Set<string>()
  const matchedKeywords: string[] = []
  if (!raw || !raw.trim()) return { excludeGroups, excludeExercises, matchedKeywords }

  const lower = raw.toLowerCase()

  for (const [group, synonyms] of Object.entries(MUSCLE_GROUP_SYNONYMS)) {
    for (const syn of synonyms) {
      if (matchesKeyword(lower, syn)) {
        excludeGroups.add(group)
        if (!matchedKeywords.includes(syn)) matchedKeywords.push(syn)
        break // one matched synonym is enough to exclude this group
      }
    }
  }

  for (const [keyword, exercises] of Object.entries(CROSS_GROUP_EXERCISE_EXCLUSIONS)) {
    if (matchesKeyword(lower, keyword)) {
      if (!matchedKeywords.includes(keyword)) matchedKeywords.push(keyword)
      exercises.forEach(e => excludeExercises.add(e))
    }
  }

  return { excludeGroups, excludeExercises, matchedKeywords }
}

// Safety constraint, not a preference — never relaxed or fallen back from.
export function exercisePassesInjuryFilter(exercise: { name: string; muscleGroup: string }, injuries: InjuryFilter): boolean {
  if (injuries.excludeGroups.has(exercise.muscleGroup)) return false
  if (injuries.excludeExercises.has(exercise.name)) return false
  return true
}

// Pick a safe alternative muscle group when the intended one is entirely
// ruled out by injuries. Deterministic: first non-excluded group in the
// canonical order, so the same injury list always redirects the same way.
export function pickSafeAlternativeGroup(excludeGroup: string, injuries: InjuryFilter): string | null {
  return ALL_MUSCLE_GROUPS.find(g => g !== excludeGroup && !injuries.excludeGroups.has(g)) ?? null
}
