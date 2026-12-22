import { format, isSameDay, parseISO, startOfDay, subDays } from 'date-fns'

export type BackendWorkoutType = 'STRENGTH' | 'CARDIO' | 'HIIT' | 'YOGA' | 'RECOVERY'
export type BackendIntensity = 'LOW' | 'MODERATE' | 'HIGH' | 'MAX'

export interface ApiWorkoutExercise {
  id: string
  exerciseId: string
  exercise?: { name: string }
  sets: number
  reps: number
  weightKg: number
  restSec: number
  order: number
}

export interface ApiWorkout {
  id: string
  name: string
  type: BackendWorkoutType
  intensity: BackendIntensity
  durationMin: number
  caloriesBurned: number
  volumeKg: number
  avgHeartRate?: number | null
  notes?: string | null
  completed: boolean
  completedAt?: string | Date | null
  scheduledAt?: string | Date | null
  createdAt: string | Date
  exercises?: ApiWorkoutExercise[]
}

export interface ApiBodyLog {
  id: string
  weight: number
  bodyFat?: number | null
  muscleMass?: number | null
  loggedAt: string | Date
}

export interface ApiNutritionMeal {
  id: string
  name: string
  items?: string | null
  calories: number
  proteinG: number
  carbsG: number
  fatsG: number
  loggedAt: string | Date
}

export interface ApiNutritionLog {
  id: string
  date: string | Date
  calories: number
  proteinG: number
  carbsG: number
  fatsG: number
  meals?: ApiNutritionMeal[]
}

export interface ApiPR {
  exercise: { id: string; name: string; muscleGroup: string }
  maxWeight: number | null
  maxReps: number | null
  // Computed server-side (single source of truth — see backend/src/utils/strength.ts
  // and backend/src/utils/regression.ts) so the Progress page, the AI coach,
  // and the workout ranking never disagree on plateau status.
  target?: number
  pct?: number
  plateau?: boolean
  trendSlope?: number
}

export interface FrontendWorkout {
  id: string
  name: string
  type: 'Strength' | 'Cardio' | 'HIIT' | 'Yoga' | 'Recovery'
  duration: number
  calories: number
  intensity: 'Low' | 'Moderate' | 'High' | 'Max'
  completed: boolean
  exercises: number
  volume: number
  avgHR: number
  scheduledAt?: string
  completedAt?: string
}

export interface FrontendMeal {
  id: string
  name: string
  time: string
  calories: number
  items?: string
}

export interface FrontendNutrition {
  calories: { consumed: number; target: number }
  protein: { consumed: number; target: number }
  carbs: { consumed: number; target: number }
  fats: { consumed: number; target: number }
  meals: FrontendMeal[]
}

export interface FrontendBodyPoint {
  week: string
  weight: number
  muscleMass: number
  bodyFat: number
}

export interface FrontendPR {
  lift: string
  exerciseId: string
  current: number
  target: number
  unit: string
  pct: number
  plateau: boolean
  trendSlope: number
}

export interface FrontendInsight {
  id: string
  title: string
  value: string
  detail: string
  color: string
  icon: string
}

export interface FrontendUser {
  id: string
  name: string
  email: string
  plan: string
  avatarUrl?: string | null
  profile?: {
    height?: number | null
    targetWeight?: number | null
    age?: number | null
    activityLevel?: string | null
    goals?: string[]
  } | null
  stats: {
    weight: number
    height: number
    age: number
    bodyFat: number
    muscleMass: number
    targetWeight: number
    streak: number
    totalWorkouts: number
    caloriesBurned: number
    activeMinutes: number
    avgHeartRate: number
  }
}

const TYPE_MAP: Record<BackendWorkoutType, FrontendWorkout['type']> = {
  STRENGTH: 'Strength',
  CARDIO: 'Cardio',
  HIIT: 'HIIT',
  YOGA: 'Yoga',
  RECOVERY: 'Recovery',
}

const INTENSITY_MAP: Record<BackendIntensity, FrontendWorkout['intensity']> = {
  LOW: 'Low',
  MODERATE: 'Moderate',
  HIGH: 'High',
  MAX: 'Max',
}

export function capitalizeWord(value: string | undefined | null) {
  if (!value) return ''
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase()
}

export function toWorkout(workout: ApiWorkout): FrontendWorkout {
  return {
    id: workout.id,
    name: workout.name,
    type: TYPE_MAP[workout.type] ?? 'Strength',
    duration: workout.durationMin ?? 0,
    calories: workout.caloriesBurned ?? 0,
    intensity: INTENSITY_MAP[workout.intensity] ?? 'Moderate',
    completed: workout.completed,
    exercises: workout.exercises?.length ?? 0,
    volume: workout.volumeKg ?? 0,
    avgHR: workout.avgHeartRate ?? 0,
    scheduledAt: typeof workout.scheduledAt === 'string' ? workout.scheduledAt : workout.scheduledAt?.toISOString(),
    completedAt: typeof workout.completedAt === 'string' ? workout.completedAt : workout.completedAt?.toISOString(),
  }
}

export function toBodySeries(logs: ApiBodyLog[]): FrontendBodyPoint[] {
  const sorted = [...logs].sort((a, b) => new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime())
  const lastSix = sorted.slice(-6)
  return lastSix.map((log, idx) => ({
    week: `Wk ${idx + 1}`,
    weight: Number(log.weight.toFixed(1)),
    muscleMass: Number((log.muscleMass ?? 0).toFixed(1)),
    bodyFat: Number((log.bodyFat ?? 0).toFixed(1)),
  }))
}

export function toNutrition(
  log?: ApiNutritionLog | null,
  targets?: { calories: number; proteinG: number; carbsG: number; fatsG: number }
): FrontendNutrition {
  const meals = (log?.meals ?? []).map((meal: any) => ({
    id:       meal.id,
    name:     meal.name,
    time:     meal.loggedAt ? (() => { try { return format(new Date(meal.loggedAt), 'h:mm a') } catch { return '' } })() : '',
    calories: meal.calories  ?? 0,
    protein:  meal.proteinG  ?? meal.protein ?? 0,
    carbs:    meal.carbsG    ?? meal.carbs   ?? 0,
    fats:     meal.fatsG     ?? meal.fats    ?? 0,
    items:    meal.items     ?? '',
  }))

  return {
    calories: { consumed: log?.calories ?? 0, target: targets?.calories ?? 2200 },
    protein:  { consumed: log?.proteinG ?? 0, target: targets?.proteinG ?? 151 },
    carbs:    { consumed: log?.carbsG   ?? 0, target: targets?.carbsG   ?? 220 },
    fats:     { consumed: log?.fatsG    ?? 0, target: targets?.fatsG    ?? 65  },
    meals,
  }
}

export function toStrengthPRs(prs: ApiPR[]): FrontendPR[] {
  return prs.map((pr) => {
    const current = Number(pr.maxWeight ?? 0)

    // Prefer the backend's real computation (based on actual session-over-
    // session history). Only fall back to a rough client-side estimate if
    // the API response is missing these fields — and note the old fallback
    // formula (current / (current*1.1) ≈ 0.909, always < 0.95) made every
    // single lift show as "plateaued" regardless of real progress, so the
    // fallback here intentionally does NOT guess at plateau status.
    const target = pr.target ?? (Math.ceil((current || 0) * 1.1 / 2.5) * 2.5 || 1)
    const pct    = pr.pct    ?? Math.min(100, Math.round((current / target) * 100))
    const plateau = pr.plateau ?? false
    const trendSlope = pr.trendSlope ?? 0

    return {
      lift: pr.exercise.name,
      exerciseId: pr.exercise.id,
      current,
      target,
      unit: 'kg',
      pct,
      plateau,
      trendSlope,
    }
  })
}

export function toInsights(raw: unknown): FrontendInsight[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item, index) => {
      if (!item || typeof item !== 'object') return null
      const obj = item as Record<string, unknown>
      const title = typeof obj.title === 'string' ? obj.title : `Insight ${index + 1}`
      const value = typeof obj.value === 'string' ? obj.value : '—'
      const detail = typeof obj.detail === 'string' ? obj.detail : ''
      const type = typeof obj.type === 'string' ? obj.type : 'performance'
      const colorMap: Record<string, string> = {
        recovery: '#2DD882',
        plateau: '#FF6B35',
        nutrition: '#35B8FF',
        performance: '#C8F135',
      }
      const iconMap: Record<string, string> = {
        recovery: 'Activity',
        plateau: 'AlertTriangle',
        nutrition: 'Salad',
        performance: 'TrendingUp',
      }
      return {
        id: `${type}-${index}`,
        title,
        value,
        detail,
        color: colorMap[type] ?? '#C8F135',
        icon: iconMap[type] ?? 'Activity',
      }
    })
    .filter(Boolean) as FrontendInsight[]
}

export function computeStreak(workouts: FrontendWorkout[]) {
  const completedDates = new Set(
    workouts
      .filter((w) => w.completed)
      .map((w) => (w.completedAt ? format(new Date(w.completedAt), 'yyyy-MM-dd') : null))
      .filter(Boolean) as string[],
  )

  let streak = 0
  let cursor = startOfDay(new Date())
  while (streak < 365) {
    const key = format(cursor, 'yyyy-MM-dd')
    if (!completedDates.has(key)) {
      if (streak === 0 && completedDates.has(format(subDays(cursor, 1), 'yyyy-MM-dd'))) {
        cursor = subDays(cursor, 1)
        continue
      }
      break
    }
    streak += 1
    cursor = subDays(cursor, 1)
  }
  return streak
}

export function sumWeeklyCalories(series: Array<{ calories: number }>) {
  return series.reduce((sum, item) => sum + (item.calories ?? 0), 0)
}

export function sumWeeklyMinutes(series: Array<{ workout: number }>) {
  return series.reduce((sum, item) => sum + (item.workout ?? 0), 0)
}

export function averageHeartRate(series: Array<{ hr: number }>) {
  const values = series.map((s) => s.hr).filter((v) => v > 0)
  if (!values.length) return 0
  return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length)
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}
