/**
 * Real-world nutrition target calculator
 * Uses Mifflin-St Jeor BMR + TDEE + goal-based adjustment
 */

export interface UserStats {
  weight:       number   // kg
  height:       number   // cm
  age:          number   // years
  targetWeight: number   // kg
  activityLevel?: string // 'SEDENTARY'|'LIGHT'|'MODERATE'|'ACTIVE'|'VERY_ACTIVE'
}

export interface NutritionTargets {
  calories: number
  proteinG: number
  carbsG:   number
  fatsG:    number
  bmr:      number
  tdee:     number
  goal:     'cut' | 'bulk' | 'maintain'
}

const ACTIVITY_MULTIPLIERS: Record<string, number> = {
  SEDENTARY:  1.20,
  LIGHT:      1.375,
  MODERATE:   1.55,
  ACTIVE:     1.725,
  VERY_ACTIVE: 1.90,
}

/**
 * Calculate personalised daily nutrition targets from body stats.
 * Formula: Mifflin-St Jeor (gender-neutral average) × activity × goal adjustment
 */
export function calculateNutritionTargets(stats: Partial<UserStats>): NutritionTargets {
  const weight  = stats?.weight       ?? 75
  const height  = stats?.height       ?? 170
  const age     = stats?.age          ?? 25
  const target  = stats?.targetWeight ?? weight
  const activity = (stats?.activityLevel ?? 'MODERATE').toUpperCase()

  // ── BMR: Mifflin-St Jeor gender-neutral average ────────────────────────────
  // Male:   10W + 6.25H - 5A + 5
  // Female: 10W + 6.25H - 5A - 161
  // Avg:    10W + 6.25H - 5A - 78
  const bmr = Math.round(10 * weight + 6.25 * height - 5 * age - 78)

  // ── TDEE = BMR × activity multiplier ─────────────────────────────────────
  const multiplier = ACTIVITY_MULTIPLIERS[activity] ?? 1.55
  const tdee       = Math.round(bmr * multiplier)

  // ── Goal direction & calorie adjustment ───────────────────────────────────
  const diff = target - weight
  let calories: number
  let goal: 'cut' | 'bulk' | 'maintain'

  if (diff > 1) {
    // Lean bulk: small surplus to minimise fat gain
    calories = tdee + 300
    goal     = 'bulk'
  } else if (diff < -1) {
    // Cut: 500 kcal deficit ≈ 0.5 kg/week loss
    calories = tdee - 500
    goal     = 'cut'
  } else {
    // Maintenance / recomposition
    calories = tdee
    goal     = 'maintain'
  }

  // ── Macro targets ─────────────────────────────────────────────────────────
  // Protein: 2g/kg — supports muscle retention in cut, growth in bulk
  const proteinG = Math.round(weight * 2)
  // Fats: 25% of total calories
  const fatsG    = Math.round((calories * 0.25) / 9)
  // Carbs: fill remaining calories
  const carbsG   = Math.round((calories - proteinG * 4 - fatsG * 9) / 4)

  return {
    calories: Math.max(calories, 1200),  // never below 1200 kcal floor
    proteinG: Math.max(proteinG, 50),
    carbsG:   Math.max(carbsG, 50),
    fatsG:    Math.max(fatsG, 20),
    bmr,
    tdee,
    goal,
  }
}
