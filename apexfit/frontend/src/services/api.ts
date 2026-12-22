import axios, { type AxiosResponse } from 'axios'
import { API_BASE } from '@/utils/constants'
import { clearToken, getToken } from '@/utils/session'

export interface ApiEnvelope<T> {
  success: boolean
  data: T
  meta?: Record<string, unknown>
  error?: { message: string; code?: string }
}

// ─── Axios Instance ───────────────────────────────────────────────────────────
export const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 180000,
})

export function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  return response.data.data
}

// Request interceptor – attach auth token
api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Response interceptor – handle 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !['/login', '/register'].includes(window.location.pathname)) {
      clearToken()
      window.location.href = '/login'
    }
    return Promise.reject(err)
  },
)

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const authService = {
  login:    (email: string, password: string) =>
    api.post<ApiEnvelope<{ user: unknown; token: string }>>('/auth/login', { email, password }),
  register: (data: { name: string; email: string; password: string }) =>
    api.post<ApiEnvelope<{ user: unknown; token: string }>>('/auth/register', data),
  logout:   () => api.post('/auth/logout'),
  me:       () => api.get<ApiEnvelope<unknown>>('/auth/me'),
}

export const userService = {
  me:       () => api.get<ApiEnvelope<unknown>>('/users'),
  updateMe:  (data: unknown) => api.patch<ApiEnvelope<unknown>>('/users', data),
}

// ─── Workouts ─────────────────────────────────────────────────────────────────
export const workoutService = {
  list:   (params?: { limit?: number; page?: number }) =>
    api.get<ApiEnvelope<unknown>>('/workouts', { params }),
  byId:   (id: string) => api.get<ApiEnvelope<unknown>>(`/workouts/${id}`),
  create: (data: unknown) => api.post('/workouts', data),
  update: (id: string, data: unknown) => api.patch(`/workouts/${id}`, data),
  delete: (id: string) => api.delete(`/workouts/${id}`),
  complete: (id: string, stats: unknown) =>
    api.post(`/workouts/${id}/complete`, stats),
}

// ─── Progress ─────────────────────────────────────────────────────────────────
export const progressService = {
  bodyStats: () => api.get<ApiEnvelope<unknown>>('/progress/body'),
  logWeight: (data: { weight: number; date: string }) =>
    api.post('/progress/body', data),
  logBodyStats: (data: {
    weight: number
    bodyFat?:    number
    muscleMass?: number
    notes?:      string
    loggedAt?:   string
  }) => api.post('/progress/body', data),

  strengthPRs: () => api.get<ApiEnvelope<unknown>>('/progress/strength'),
  logStrength: (data: {
    exerciseId: string
    weightKg:   number
    reps:       number
    loggedAt?:  string
  }) => api.post<ApiEnvelope<{ id: string; isPR: boolean }>>('/progress/strength', data),
  exercises: () => api.get<ApiEnvelope<unknown>>('/progress/exercises'),

  weeklyStats: () => api.get<ApiEnvelope<unknown>>('/progress/weekly'),

  plateauAnalysis: (exerciseId: string) =>
    api.get<ApiEnvelope<unknown>>('/progress/plateau-analysis/' + exerciseId),
}

// ─── Nutrition ────────────────────────────────────────────────────────────────
export interface FoodAnalysisResult {
  foodName:   string
  items:      string
  calories:   number
  proteinG:   number
  carbsG:     number
  fatsG:      number
  confidence: number
  notes?:     string
}

export interface GroundedFood {
  name: string; grams: number; grounded: boolean; matchedTo?: string
  kcal: number; proteinG: number; carbsG: number; fatsG: number
}
export interface PlannedMeal {
  name: string
  foods: GroundedFood[]
  totals: { kcal: number; proteinG: number; carbsG: number; fatsG: number }
}
export interface MealPlanResult {
  meals: PlannedMeal[]
  totals: { kcal: number; proteinG: number; carbsG: number; fatsG: number }
  target: { kcal: number; proteinG: number; carbsG: number; fatsG: number }
  ungroundedCount: number
}

export const nutritionService = {
  today:    () => api.get<ApiEnvelope<unknown>>('/nutrition/today'),
  logMeal:  (data: unknown) => api.post('/nutrition/meals', data),
  history:  (days = 7) => api.get<ApiEnvelope<unknown>>('/nutrition/history', { params: { days } }),
  analyzePhoto: (base64Image: string) =>
    api.post<ApiEnvelope<FoodAnalysisResult>>('/nutrition/analyze-photo', { image: base64Image }),
  generateMealPlan: (data: {
    calories: number; proteinG: number; carbsG: number; fatsG: number
    mealsPerDay?: number; dietaryNotes?: string
  }) => api.post<ApiEnvelope<MealPlanResult>>('/nutrition/meal-plan', data),
}

// ─── AI Coach ────────────────────────────────────────────────────────────────
export interface DailyBriefing {
  timeOfDay: 'morning' | 'afternoon' | 'evening'
  yesterday: { workoutName: string | null; proteinG: number }
  today: {
    recommendedFocus: string
    proteinRemainingG: number
    suggestedDinner: { text: string; grams: number; matchedTo: string } | null
    recoveryScore: number
    recoveryNote: string
  }
}

export interface RecommendedExercise {
  name: string; sets: number; reps: string; restSeconds: number; notes: string
}
export interface RecommendedWorkout {
  focus: string
  exercises: RecommendedExercise[]
  progressionNote: string
  reasoning: string
}

export const coachService = {
  chat: (messages: { role: string; content: string }[], userContext: unknown, cfg?: Record<string, unknown>) =>
    api.post<ApiEnvelope<{ message: string; usage: { input: number; output: number } }>>('/coach/chat', {messages: messages.slice(-20), userContext }, cfg),
  insights:    () => api.get<ApiEnvelope<unknown>>('/coach/insights'),
  weeklyReport: () => api.get<ApiEnvelope<{ report: string }>>('/coach/report/weekly'),
  history:     () => api.get<ApiEnvelope<unknown>>('/coach/history'),
  dailyBriefing: (proteinTarget: number) =>
    api.get<ApiEnvelope<DailyBriefing>>('/coach/daily-briefing', { params: { proteinTarget } }),
  recommendedWorkout: () =>
    api.post<ApiEnvelope<RecommendedWorkout>>('/coach/recommended-workout', {}, { timeout: 200_000 }),
}

// ─── Subscription ──────────────────────────────────────────────────────────────
export const subscriptionService = {
  plans:   () => api.get<ApiEnvelope<unknown>>('/subscription/plans'),
  status:  () => api.get<ApiEnvelope<unknown>>('/subscription/status'),
  upgrade: (planId: string, transactionId: string) =>
    api.post<ApiEnvelope<unknown>>('/subscription/upgrade', { planId, transactionId }),
  cancel:  () => api.post<ApiEnvelope<unknown>>('/subscription/cancel'),
}
