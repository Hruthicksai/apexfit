import { useState, useEffect, useRef } from 'react'
import { Plus, Sparkles } from 'lucide-react'
import { CalorieRing }   from '@/components/nutrition/CalorieRing'
import { MacroTracker }  from '@/components/nutrition/MacroTracker'
import { MealLog }       from '@/components/nutrition/MealLog'
import { AddMealModal, type MealEntry } from '@/components/nutrition/AddMealModal'
import { MealPlanModal } from '@/components/nutrition/MealPlanModal'
import { useNutritionToday }    from '@/hooks/useApexData'
import { nutritionService }     from '@/services/api'
import { useQueryClient }       from '@tanstack/react-query'

export default function NutritionPage() {
  const { data: nutrition }   = useNutritionToday()
  const [meals, setMeals]     = useState<MealEntry[]>([])
  const initialized           = useRef(false)
  const [showAdd, setShowAdd] = useState(false)
  const [showPlan, setShowPlan] = useState(false)
  const [saving, setSaving]   = useState(false)
  const qc                    = useQueryClient()

  // Seed local state from server data (once)
  useEffect(() => {
    if (initialized.current) return
    if (!nutrition) return
    if (nutrition.meals?.length) {
      setMeals(nutrition.meals as MealEntry[])
      initialized.current = true
    }
  }, [nutrition])

  // Derive totals from local state (updates instantly on add)
  const totalCal     = meals.reduce((s, m) => s + (m.calories ?? 0), 0)
  const totalProtein = meals.reduce((s, m) => s + (m.protein  ?? 0), 0)
  const totalCarbs   = meals.reduce((s, m) => s + (m.carbs    ?? 0), 0)
  const totalFats    = meals.reduce((s, m) => s + (m.fats     ?? 0), 0)

  // Use personalised targets from body stats (calculated in useNutritionToday)
  const calTarget     = nutrition?.calories?.target ?? 2200
  const proteinTarget = nutrition?.protein?.target  ?? 151
  const carbsTarget   = nutrition?.carbs?.target    ?? 220
  const fatsTarget    = nutrition?.fats?.target     ?? 65

  // What's actually left to plan for — the meal plan generator should only
  // ever see this, not the full daily target, or it'll happily plan a full
  // day's worth of food on top of what's already been eaten.
  const remainingCal     = Math.max(0, calTarget     - totalCal)
  const remainingProtein = Math.max(0, proteinTarget - totalProtein)
  const remainingCarbs   = Math.max(0, carbsTarget   - totalCarbs)
  const remainingFats    = Math.max(0, fatsTarget    - totalFats)

  // handleAdd: optimistic UI update + persist to backend
  const handleAdd = async (m: MealEntry) => {
    // Show immediately in UI
    setMeals(prev => [...prev, m])
    setSaving(true)

    try {
      await nutritionService.logMeal({
        name:      m.name,
        items:     m.items,
        calories:  m.calories,
        proteinG:  m.protein ?? 0,  // map frontend field → backend field
        carbsG:    m.carbs   ?? 0,
        fatsG:     m.fats    ?? 0,
        loggedAt:  new Date().toISOString(),
      })
      // Invalidate so server totals (consumed) stay in sync
      await qc.invalidateQueries({ queryKey: ['nutrition', 'today'] })
      await qc.invalidateQueries({ queryKey: ['coach', 'daily-briefing'] })
    } catch (err) {
      console.error('[Nutrition] Failed to save meal to backend:', err)
      // Keep in local state even if API fails — UX continuity
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = (id: string) => setMeals(prev => prev.filter(m => m.id !== id))

  // Bridge a plan-generated meal into the exact same log path as manual entry
  const handleLogFromPlan = (m: { name: string; items: string; calories: number; protein: number; carbs: number; fats: number }) => {
    handleAdd({
      id: 'plan_' + Date.now(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      ...m,
    })
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-white tracking-tight">Nutrition</h1>
          <p className="text-apex-muted text-sm mt-1">
            {meals.length} meals logged today
            {saving && <span className="ml-2 text-apex-lime text-xs animate-pulse">● Saving…</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-apex-border text-white font-display font-semibold text-sm hover:bg-apex-surface transition-colors"
            onClick={() => setShowPlan(true)}
          >
            <Sparkles className="w-4 h-4 text-apex-lime" /> Generate Meal Plan
          </button>
          <button className="btn-primary flex items-center gap-2" onClick={() => setShowAdd(true)}>
            <Plus className="w-4 h-4" /> Log Meal
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Calorie ring */}
        <div className="card flex items-center gap-8">
          <CalorieRing consumed={totalCal} target={calTarget} size={130} />
          <div>
            <p className="label-xs mb-3">Daily Target</p>
            <div className="flex items-baseline gap-1.5 mb-1">
              <span className="stat-value text-apex-lime">{calTarget.toLocaleString()}</span>
              <span className="text-apex-muted text-sm">kcal</span>
            </div>
            <p className="text-sm text-apex-muted">{totalCal.toLocaleString()} consumed</p>
            <p className="text-sm font-display font-bold mt-1"
               style={{ color: calTarget - totalCal > 0 ? '#2DD882' : '#FF6B35' }}>
              {calTarget - totalCal > 0
                ? `${(calTarget - totalCal).toLocaleString()} kcal left`
                : `${(totalCal - calTarget).toLocaleString()} over target`}
            </p>
          </div>
        </div>

        {/* Macros — use local state totals for instant update */}
        <MacroTracker
          protein={{ consumed: totalProtein, target: proteinTarget }}
          carbs={{   consumed: totalCarbs,   target: carbsTarget   }}
          fats={{    consumed: totalFats,     target: fatsTarget    }}
        />
      </div>

      <MealLog
        meals={meals}
        onAdd={() => setShowAdd(true)}
        onDelete={handleDelete}
      />

      <AddMealModal open={showAdd} onClose={() => setShowAdd(false)} onAdd={handleAdd} />

      <MealPlanModal
        open={showPlan}
        onClose={() => setShowPlan(false)}
        remaining={{ calories: remainingCal, proteinG: remainingProtein, carbsG: remainingCarbs, fatsG: remainingFats }}
        onLogMeal={handleLogFromPlan}
      />
    </div>
  )
}
