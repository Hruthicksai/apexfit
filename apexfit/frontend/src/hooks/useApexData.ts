import { useMemo, useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  authService, coachService, nutritionService,
  progressService, workoutService, unwrap,
} from '@/services/api'
import {
  clamp, computeStreak, sumWeeklyCalories, sumWeeklyMinutes,
  averageHeartRate, toBodySeries, toInsights, toNutrition,
  toStrengthPRs, toWorkout, type FrontendWorkout,
} from '@/utils/fitness'
import { getToken } from '@/utils/session'
import { calculateNutritionTargets } from '@/utils/nutrition'

// ── Evaluated each render so it always reads the live token ──────────────────
function isAuthed() { return Boolean(getToken()) }

// ── Neutral fallback nutrition (population-average formula, NOT a fake persona)
// Used only while the real /nutrition/today query is loading — never shown as
// if it were the user's actual data, since consumed is always 0 here.
const NEUTRAL_TARGETS = calculateNutritionTargets({})
const FALLBACK_NUTRITION = {
  calories: { consumed: 0, target: NEUTRAL_TARGETS.calories },
  protein:  { consumed: 0, target: NEUTRAL_TARGETS.proteinG },
  carbs:    { consumed: 0, target: NEUTRAL_TARGETS.carbsG   },
  fats:     { consumed: 0, target: NEUTRAL_TARGETS.fatsG    },
  meals:    [] as unknown[],
}

// ── Shared query defaults ─────────────────────────────────────────────────────
// NOTE: 'enabled' is NOT in Q — it must be set per-query so it evaluates
// isAuthed() on every render (not just once at module load).
// If enabled were static in Q, queries would stay disabled after login
// because the module loaded before the user had a token.
const Q = {
  retry:                false,
  refetchOnMount:       false,
  refetchOnWindowFocus: false,
  refetchOnReconnect:   false,
} as const

// ─── useUser ──────────────────────────────────────────────────────────────────
export function useUser() {
  const auth = useQuery({
    ...Q,
    enabled:   isAuthed(),
    queryKey:  ['auth', 'me'],
    queryFn:   async () => unwrap(await authService.me()) as any,
    staleTime: 1000 * 60 * 5,
  })

  const body = useQuery({
    ...Q,
    enabled:   isAuthed(),
    queryKey:  ['progress', 'body'],
    queryFn:   async () => unwrap(await progressService.bodyStats()) as any,
    staleTime: 1000 * 60 * 2,
  })

  const workoutsQ = useQuery({
    ...Q,
    enabled:   isAuthed(),
    queryKey:  ['workouts', 'summary'],
    staleTime: 1000 * 60 * 2,
    queryFn:   async () => {
      const res  = await workoutService.list({ limit: 100 })
      const data = unwrap(res) as any
      const list = Array.isArray(data) ? data : (data?.workouts ?? data ?? [])
      return list.map((w: any) => toWorkout(w)) as FrontendWorkout[]
    },
  })

  return useMemo(() => {
    const user        = auth.data as any | undefined
    const logs        = (body.data as any)?.logs ?? []
    const latest      = (body.data as any)?.summary?.latest
                     ?? (logs.length ? logs[logs.length - 1] : undefined)
    const workoutList = workoutsQ.data ?? []
    const completed   = workoutList.filter((w: FrontendWorkout) => w.completed)
    const streak      = computeStreak(workoutList)

    return {
      data: user ? {
        ...user,
        profile: user.profile ?? null,
        stats: {
          // Real data only — 0/null when the user hasn't logged it yet,
          // never a fabricated placeholder. UI should render an
          // "add your stats" prompt for null profile fields.
          weight:         latest?.weight             != null ? Number(latest.weight)             : null,
          height:         user.profile?.height       != null ? Number(user.profile.height)       : null,
          age:            user.profile?.age          != null ? Number(user.profile.age)          : null,
          bodyFat:        latest?.bodyFat             != null ? Number(latest.bodyFat)             : null,
          muscleMass:     latest?.muscleMass          != null ? Number(latest.muscleMass)          : null,
          targetWeight:   user.profile?.targetWeight  != null ? Number(user.profile.targetWeight)  : null,
          streak,
          totalWorkouts:  workoutList.length,
          caloriesBurned: completed.reduce((s: number, w: FrontendWorkout) => s + (w.calories ?? 0), 0),
          activeMinutes:  completed.reduce((s: number, w: FrontendWorkout) => s + (w.duration ?? 0), 0),
          avgHeartRate:   averageHeartRate(workoutList.map((w: FrontendWorkout) => ({ hr: w.avgHR }))),
        },
      } : undefined,
      isLoading: auth.isLoading || body.isLoading || workoutsQ.isLoading,
      error:     auth.error     ?? body.error     ?? workoutsQ.error,
    }
  }, [
    auth.data,      auth.error,      auth.isLoading,
    body.data,      body.error,      body.isLoading,
    workoutsQ.data, workoutsQ.error, workoutsQ.isLoading,
  ])
}

// ─── useWeeklyActivity ────────────────────────────────────────────────────────
export function useWeeklyActivity() {
  return useQuery({
    ...Q,
    enabled:   isAuthed(),
    queryKey:  ['progress', 'weekly'],
    staleTime: 1000 * 60 * 5,
    queryFn:   async () => {
      try {
        const raw = unwrap(await progressService.weeklyStats()) as any
        return Array.isArray(raw) ? raw : (raw?.days ?? raw?.data ?? [])
      } catch (err) {
        console.error('useWeeklyActivity failed:', err)
        return []
      }
    },
  })
}

// ─── useDashboardStats ────────────────────────────────────────────────────────
// All 4 dashboard stat cards (calories burned, active minutes, sessions,
// avg heart rate) are THIS WEEK only, not all-time — sourced from
// progressService.weeklyStats(), which the backend already scopes to the
// last 7 days server-side. This used to instead fetch up to 200 workouts
// total and sum ALL of them, which is why "Sessions" showed an ever-growing
// all-time count on what's meant to be a day-to-day dashboard. Deriving
// everything from the same 7-day series also means "today" is just that
// series' last entry, so the separate all-time workout fetch this hook used
// to make isn't needed at all anymore.
export function useDashboardStats() {
  const user      = useUser()
  const weekly    = useWeeklyActivity()
  const nutrition = useNutritionToday()

  return useMemo(() => {
    const week = (weekly.data ?? []) as Array<{ day: string; calories: number; workout: number; hr: number; count: number }>

    const caloriesBurned = week.reduce((s, d) => s + (d.calories ?? 0), 0)
    const activeMinutes  = week.reduce((s, d) => s + (d.workout  ?? 0), 0)
    const sessions       = week.reduce((s, d) => s + (d.count    ?? 0), 0)
    const hrDays         = week.filter(d => (d.hr ?? 0) > 0)
    const avgHr          = hrDays.length
      ? Math.round(hrDays.reduce((s, d) => s + d.hr, 0) / hrDays.length)
      : 0

    // Today is just the last entry in the same 7-day series (the backend
    // builds it oldest-to-newest, today last) — no separate fetch needed.
    const todayCal = week.length ? (week[week.length - 1].calories ?? 0) : 0

    const nutr             = nutrition.data ?? FALLBACK_NUTRITION
    const caloriesTarget   = nutr.calories?.target   ?? 2200
    const caloriesConsumed = nutr.calories?.consumed  ?? 0
    const proteinTarget    = nutr.protein?.target     ?? 151
    const proteinConsumed  = nutr.protein?.consumed   ?? 0

    const movePct      = clamp(Math.round((todayCal    / 600)          * 100), 0, 100)
    const nutritionPct = proteinTarget > 0
      ? clamp(Math.round((proteinConsumed / proteinTarget) * 100), 0, 100) : 0
    const recoveryPct  = avgHr > 0
      ? clamp(Math.round(100 - Math.max(0, avgHr - 60) * 1.4), 10, 100) : 75

    return {
      data: {
        caloriesBurned, activeMinutes, sessions, avgHeartRate: avgHr,
        streak: user.data?.stats?.streak ?? 0,
        rings:  { training: movePct, nutrition: nutritionPct, recovery: recoveryPct },
        caloriesConsumed, caloriesTarget,
        proteinConsumed,  proteinTarget,
        weeklyData: week,
      },
      isLoading: user.isLoading || weekly.isLoading || nutrition.isLoading,
    }
  }, [
    nutrition.data, nutrition.isLoading,
    user.data,      user.isLoading,
    weekly.data,    weekly.isLoading,
  ])
}

// ─── useWorkouts ──────────────────────────────────────────────────────────────
export function useWorkouts() {
  return useQuery({
    ...Q,
    enabled:   isAuthed(),
    queryKey:  ['workouts'],
    staleTime: 1000 * 60,
    queryFn:   async () => {
      try {
        const res    = await workoutService.list({ limit: 50 })
        const data   = unwrap(res) as any
        const list   = Array.isArray(data) ? data : (data?.workouts ?? data ?? [])
        return list.map((w: any) => toWorkout(w)) as FrontendWorkout[]
      } catch (err) {
        console.error('useWorkouts failed:', err)
        return [] as FrontendWorkout[]
      }
    },
  })
}

// ─── useCompleteWorkout ───────────────────────────────────────────────────────
export function useCompleteWorkout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, stats }: { id: string; stats: unknown }) =>
      workoutService.complete(id, stats),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workouts'] })
      qc.invalidateQueries({ queryKey: ['progress', 'strength'] })
      qc.invalidateQueries({ queryKey: ['coach', 'daily-briefing'] })
    },
  })
}

// ─── useDeleteWorkout ─────────────────────────────────────────────────────────
export function useDeleteWorkout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => workoutService.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workouts'] })
      qc.invalidateQueries({ queryKey: ['coach', 'daily-briefing'] })
    },
  })
}

// ─── useBodyProgress ──────────────────────────────────────────────────────────
export function useBodyProgress() {
  return useQuery({
    ...Q,
    enabled:   isAuthed(),
    queryKey:  ['progress', 'body-series'],
    staleTime: 1000 * 60 * 5,
    queryFn:   async () => {
      try {
        const data = unwrap(await progressService.bodyStats()) as any
        return toBodySeries(data?.logs ?? [])
      } catch (err) {
        console.error('useBodyProgress failed:', err)
        return []
      }
    },
  })
}

// ─── useStrengthPRs ───────────────────────────────────────────────────────────
export function useStrengthPRs() {
  return useQuery({
    ...Q,
    enabled:   isAuthed(),
    queryKey:  ['progress', 'strength'],
    staleTime: 1000 * 60 * 5,
    queryFn:   async () => {
      try {
        const raw = unwrap(await progressService.strengthPRs()) as any
        return toStrengthPRs(raw ?? [])
      } catch (err) {
        console.error('useStrengthPRs failed:', err)
        return []
      }
    },
  })
}

// ─── useExercises ─────────────────────────────────────────────────────────────
// Powers the exercise picker in the "Log Strength" form.
export interface FrontendExercise { id: string; name: string; muscleGroup: string }

export function useExercises() {
  return useQuery({
    ...Q,
    enabled:   isAuthed(),
    queryKey:  ['progress', 'exercises'],
    staleTime: 1000 * 60 * 30, // exercise catalog rarely changes
    queryFn:   async () => {
      try {
        const raw = unwrap(await progressService.exercises()) as any
        return (Array.isArray(raw) ? raw : []) as FrontendExercise[]
      } catch { return [] as FrontendExercise[] }
    },
  })
}

// ─── useDailyBriefing ─────────────────────────────────────────────────────────
export function useDailyBriefing() {
  const nutrition = useNutritionToday()
  const proteinTarget = nutrition.data?.protein?.target ?? 0

  return useQuery({
    ...Q,
    // Wait for the REAL protein target (derived from actual body stats) —
    // see useNutritionToday below for why this matters. Firing this query
    // before nutrition has finished resolving would bake in a placeholder
    // target and show a "Xg remaining" number that then jumps once the
    // real target loads.
    enabled:   isAuthed() && proteinTarget > 0 && !nutrition.isLoading,
    queryKey:  ['coach', 'daily-briefing', proteinTarget],
    staleTime: 1000 * 60 * 15, // recomputing hits USDA + several DB queries — don't refetch too eagerly
    queryFn:   async () => {
      try {
        return unwrap(await coachService.dailyBriefing(proteinTarget)) as import('@/services/api').DailyBriefing
      } catch (err) {
        console.error('useDailyBriefing failed:', err)
        return null
      }
    },
  })
}

// ─── useNutritionToday ────────────────────────────────────────────────────────
// Raw log fetch is a plain, stable query — the server's numbers for today,
// nothing else. Kept separate (below) from the personalised-target
// calculation on purpose.
//
// BUG THIS FIXES: the old version computed personalised targets (Mifflin-St
// Jeor + TDEE) *inside* the query's queryFn, closing over whatever `user`
// object happened to exist at the moment that fetch ran. `useUser()` itself
// depends on 3 parallel requests (auth/me, body stats, workouts), so on any
// given page load there's a race between "user profile has loaded" and
// "nutrition/today has loaded". Whichever finished first is what got baked
// into the cached result:
//   - user loads first  -> real weight/height/age used -> correct target
//   - nutrition loads first -> user is still undefined -> falls back to
//     population-average defaults (75kg/170cm/25) -> a DIFFERENT, wrong
//     target, cached for up to a minute (staleTime)
// Because network timing isn't guaranteed, this could show a different
// "Xg remaining" / calorie ring on every refresh even though the user's
// actual data never changed.
//
// Fix: fetch the log with a plain query, then derive targets in a useMemo
// from the *current* `user` value on every render. That makes the result a
// pure function of real, current inputs — same inputs always produce the
// same output, and it updates immediately (not "eventually, if you're
// lucky") once the real body stats load.
function useNutritionRaw() {
  return useQuery({
    ...Q,
    enabled:   isAuthed(),
    queryKey:  ['nutrition', 'today', 'raw'],
    staleTime: 1000 * 60,
    queryFn:   async () => {
      try {
        return unwrap(await nutritionService.today()) as any
      } catch (err) {
        console.error('useNutritionRaw failed:', err)
        return null
      }
    },
  })
}

export function useNutritionToday() {
  const { data: user, isLoading: userLoading } = useUser()
  const raw = useNutritionRaw()

  return useMemo(() => {
    const stats = user?.stats ?? (user as any)?.profile
    const targets = calculateNutritionTargets({
      weight:        stats?.weight       ?? undefined,
      height:        stats?.height       ?? undefined,
      age:           stats?.age          ?? undefined,
      targetWeight:  stats?.targetWeight ?? undefined,
      activityLevel: (user as any)?.profile?.activityLevel ?? 'MODERATE',
    })

    const data = raw.data
      ? toNutrition(raw.data, targets)
      : {
          ...FALLBACK_NUTRITION,
          calories: { consumed: 0, target: targets.calories },
          protein:  { consumed: 0, target: targets.proteinG },
          carbs:    { consumed: 0, target: targets.carbsG   },
          fats:     { consumed: 0, target: targets.fatsG    },
        }

    return {
      data,
      // Still loading while we don't yet know the user's REAL stats, even
      // if the raw log itself already came back — dependents (like
      // useDailyBriefing) should wait for this before using the target.
      isLoading: raw.isLoading || userLoading,
      error:     raw.error,
    }
  }, [raw.data, raw.isLoading, raw.error, user, userLoading])
}

// ─── useAIInsights ────────────────────────────────────────────────────────────
export function useAIInsights() {
  return useQuery({
    ...Q,
    enabled:   isAuthed(),
    queryKey:  ['coach', 'insights'],
    staleTime: 1000 * 60 * 30,
    queryFn:   async () => {
      try {
        const raw = unwrap(await coachService.insights()) as any
        return toInsights(raw)
      } catch (err) {
        console.error('useAIInsights failed:', err)
        return []
      }
    },
  })
}

// ─── useAchievements ─────────────────────────────────────────────────────────
export function useAchievements() {
  const user      = useUser()
  const prs       = useStrengthPRs()
  const nutrition = useNutritionToday()

  return useMemo(() => {
    const streak       = user.data?.stats?.streak        ?? 0
    const workoutCount = user.data?.stats?.totalWorkouts ?? 0
    const nutr         = nutrition.data ?? FALLBACK_NUTRITION
    const proteinPct   = nutr.protein?.target
      ? Math.round((nutr.protein.consumed / nutr.protein.target) * 100) : 0
    const achievedPR   = (prs.data ?? []).length > 0

    return {
      data: [
        { id: 'streak',   label: `${Math.min(30, streak)}-Day Streak`, desc: 'Consistency is building',   emoji: '🔥', earned: streak >= 7        },
        { id: 'workouts', label: 'Workout Tracker',  desc: `${workoutCount} sessions logged`, emoji: '🏋️', earned: workoutCount >= 10  },
        { id: 'protein',  label: 'Protein Target',   desc: `${proteinPct}% of daily goal`,    emoji: '🥗', earned: proteinPct >= 90    },
        { id: 'pr',       label: 'PR Breaker',       desc: 'New personal bests recorded',     emoji: '⚡', earned: achievedPR          },
      ],
      isLoading: user.isLoading || prs.isLoading || nutrition.isLoading,
    }
  }, [
    nutrition.data, nutrition.isLoading,
    prs.data,       prs.isLoading,
    user.data,      user.isLoading,
  ])
}

// ─── useDisclosure ────────────────────────────────────────────────────────────
export function useDisclosure(initial = false) {
  const [isOpen, setIsOpen] = useState(initial)
  const open   = useCallback(() => setIsOpen(true),        [])
  const close  = useCallback(() => setIsOpen(false),       [])
  const toggle = useCallback(() => setIsOpen(s => !s), [])
  return { isOpen, open, close, toggle }
}

// ─── useSubscription ─────────────────────────────────────────────────────────
export function useSubscription() {
  const { data: user } = useUser()
  const plan    = user?.plan ?? 'FREE'
  const isPro   = plan === 'PRO'  || plan === 'ELITE'
  const isElite = plan === 'ELITE'
  const PLAN_RANK: Record<string, number> = { FREE: 0, PRO: 1, ELITE: 2 }
  return {
    plan, isPro, isElite,
    hasFeature: (requiredPlan: 'PRO' | 'ELITE') =>
      PLAN_RANK[plan] >= PLAN_RANK[requiredPlan],
  }
}
