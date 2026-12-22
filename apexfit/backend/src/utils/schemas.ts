import { z } from 'zod'

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const registerSchema = z.object({
  name:     z.string().min(2).max(80),
  email:    z.string().email(),
  password: z.string().min(8).max(128),
})

export const loginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(1),
})

// ─── Workout ──────────────────────────────────────────────────────────────────
export const createWorkoutSchema = z.object({
  name:        z.string().min(1).max(120),
  type:        z.enum(['STRENGTH', 'CARDIO', 'HIIT', 'YOGA', 'RECOVERY']),
  intensity:   z.enum(['LOW', 'MODERATE', 'HIGH', 'MAX']).optional(),
  durationMin: z.number().int().min(1).max(600).optional(),
  scheduledAt: z.string().datetime().optional(),
  notes:       z.string().max(1000).optional(),
  exercises:   z.array(z.object({
    exerciseId: z.string().cuid(),
    sets:       z.number().int().min(1).max(20),
    reps:       z.number().int().min(1).max(100),
    weightKg:   z.number().min(0).max(1000),
    restSec:    z.number().int().min(0).max(600).optional(),
    order:      z.number().int().min(0).optional(),
  })).optional(),
})

export const completeWorkoutSchema = z.object({
  durationMin:    z.number().int().min(1),
  caloriesBurned: z.number().int().min(0),
  volumeKg:       z.number().min(0).optional(),
  avgHeartRate:   z.number().int().min(30).max(250).optional(),
  notes:          z.string().max(1000).optional(),
})

// Partial update — scalar fields only (exercises is a relation and must be
// managed through its own endpoints, not a raw PATCH body)
export const updateWorkoutSchema = z.object({
  name:        z.string().min(1).max(120).optional(),
  type:        z.enum(['STRENGTH', 'CARDIO', 'HIIT', 'YOGA', 'RECOVERY']).optional(),
  intensity:   z.enum(['LOW', 'MODERATE', 'HIGH', 'MAX']).optional(),
  durationMin: z.number().int().min(1).max(600).optional(),
  scheduledAt: z.string().datetime().optional(),
  notes:       z.string().max(1000).optional(),
}).strict()

// ─── Body log ─────────────────────────────────────────────────────────────────
export const bodyLogSchema = z.object({
  weight:     z.number().min(20).max(400),
  bodyFat:    z.number().min(1).max(70).optional(),
  muscleMass: z.number().min(0).max(200).optional(),
  notes:      z.string().max(500).optional(),
  loggedAt:   z.string().datetime().optional(),
})

// ─── Meal / nutrition ─────────────────────────────────────────────────────────
export const mealSchema = z.object({
  name:      z.string().min(1).max(120),
  items:     z.string().max(500).optional(),
  calories:  z.number().int().min(0),
  proteinG:  z.number().min(0).optional(),
  carbsG:    z.number().min(0).optional(),
  fatsG:     z.number().min(0).optional(),
  loggedAt:  z.string().datetime().optional(),
})

// ─── Food photo (AI calorie scanner) ───────────────────────────────────────────
export const analyzeFoodPhotoSchema = z.object({
  // Accepts either a raw base64 string or a data: URL (data:image/jpeg;base64,...)
  image: z.string()
    .min(100, 'Image data looks too small to be a real photo')
    .max(12_000_000, 'Image is too large — try a smaller photo')
    .refine(
      v => /^data:image\/(jpeg|jpg|png|webp);base64,/.test(v) || /^[A-Za-z0-9+/]+=*$/.test(v),
      'Must be a base64-encoded JPEG, PNG, or WEBP image',
    ),
})

// ─── Strength PR ──────────────────────────────────────────────────────────────
export const strengthLogSchema = z.object({
  exerciseId: z.string().cuid(),
  weightKg:   z.number().min(0).max(1000),
  reps:       z.number().int().min(1).max(100),
  loggedAt:   z.string().datetime().optional(),
})

// ─── Coach chat ───────────────────────────────────────────────────────────────
export const coachChatSchema = z.object({
  messages: z.array(z.object({
    role:    z.enum(['user', 'assistant']),
    content: z.string().min(1).max(4000),
  })).min(1).max(200),
  userContext: z.record(z.unknown()).optional(),
})

// ─── User profile update ──────────────────────────────────────────────────────
export const updateProfileSchema = z.object({
  name:          z.string().min(2).max(80).optional(),
  height:        z.number().min(50).max(300).optional(),
  targetWeight:  z.number().min(20).max(400).optional(),
  age:           z.number().int().min(10).max(120).optional(),
  activityLevel: z.enum(['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE']).optional(),
  goals:         z.array(z.string()).max(10).optional(),
  equipment:     z.string().max(300).optional(),
  injuries:      z.string().max(300).optional(),
})

// ─── Meal plan generation ─────────────────────────────────────────────────────
export const mealPlanRequestSchema = z.object({
  // These are REMAINING amounts for the rest of today, not full daily
  // targets — min lowered from 500 so a near-the-end-of-day request (e.g.
  // 80 kcal left) reaches the service, which gives a friendly "you've
  // already hit your target" message instead of a generic validation error.
  calories:     z.number().min(0).max(6000),
  proteinG:     z.number().min(0).max(500),
  carbsG:       z.number().min(0).max(1000),
  fatsG:        z.number().min(0).max(400),
  mealsPerDay:  z.number().int().min(1).max(8).default(3),
  dietaryNotes: z.string().max(300).optional(),
})

export type RegisterInput       = z.infer<typeof registerSchema>
export type LoginInput          = z.infer<typeof loginSchema>
export type CreateWorkoutInput  = z.infer<typeof createWorkoutSchema>
export type UpdateWorkoutInput  = z.infer<typeof updateWorkoutSchema>
export type CompleteWorkoutInput = z.infer<typeof completeWorkoutSchema>
export type BodyLogInput        = z.infer<typeof bodyLogSchema>
export type MealInput           = z.infer<typeof mealSchema>
export type AnalyzeFoodPhotoInput = z.infer<typeof analyzeFoodPhotoSchema>
export type MealPlanRequestInput  = z.infer<typeof mealPlanRequestSchema>
export type StrengthLogInput    = z.infer<typeof strengthLogSchema>
export type CoachChatInput      = z.infer<typeof coachChatSchema>
export type UpdateProfileInput  = z.infer<typeof updateProfileSchema>
