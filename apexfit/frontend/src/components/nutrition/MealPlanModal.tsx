import { useState } from 'react'
import { X, Sparkles, CheckCircle2, AlertTriangle, Plus } from 'lucide-react'
import { nutritionService, unwrap, type MealPlanResult } from '@/services/api'

interface Props {
  open: boolean
  onClose: () => void
  // What's left to eat today (target minus what's already logged) — NOT
  // the full daily target. Generating from the full target would happily
  // plan a whole day's food on top of meals already eaten.
  remaining: { calories: number; proteinG: number; carbsG: number; fatsG: number }
  // Lets the user save a generated meal straight into today's log, reusing
  // the exact same path as manually logging a meal.
  onLogMeal: (meal: { name: string; items: string; calories: number; protein: number; carbs: number; fats: number }) => void
}

export function MealPlanModal({ open, onClose, remaining, onLogMeal }: Props) {
  const [mealsPerDay, setMealsPerDay] = useState('3')
  const [dietaryNotes, setDietaryNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')
  const [plan, setPlan]       = useState<MealPlanResult | null>(null)

  const reset = () => { setPlan(null); setError(''); setLoading(false) }
  const close = () => { onClose(); reset() }

  // Nothing meaningful left to plan for — don't even offer the form.
  const nothingLeft = remaining.calories < 50

  const generate = async () => {
    setLoading(true); setError(''); setPlan(null)
    try {
      const res = unwrap(await nutritionService.generateMealPlan({
        calories: remaining.calories,
        proteinG: remaining.proteinG,
        carbsG:   remaining.carbsG,
        fatsG:    remaining.fatsG,
        mealsPerDay: Number(mealsPerDay) || 3,
        dietaryNotes: dietaryNotes.trim() || undefined,
      })) as MealPlanResult
      setPlan(res)
    } catch (err: any) {
      console.error('Meal plan generation error:', err)
      setError(err?.response?.data?.error?.message ?? 'Could not generate a meal plan. Try again.')
    } finally {
      setLoading(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="card w-full max-w-lg animate-slide-up border-apex-border/60 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-white text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-apex-lime" /> Generate Meal Plan
          </h2>
          <button onClick={close} className="p-1.5 rounded-lg hover:bg-apex-surface text-apex-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {nothingLeft && !plan && (
          <div className="space-y-3">
            <div className="bg-apex-lime/8 border border-apex-lime/20 rounded-xl px-3 py-3 text-sm text-white text-center">
              🎉 You've already hit today's targets — nothing left to plan for. Nice work!
            </div>
            <button onClick={close} className="w-full py-2.5 rounded-xl border border-apex-border text-apex-muted font-display font-semibold text-sm hover:bg-apex-surface transition-colors">
              Close
            </button>
          </div>
        )}

        {!plan && !nothingLeft && (
          <div className="space-y-3">
            <p className="text-xs text-apex-muted">
              Remaining today: <span className="text-white">{Math.round(remaining.calories)} kcal</span> · {Math.round(remaining.proteinG)}g protein · {Math.round(remaining.carbsG)}g carbs · {Math.round(remaining.fatsG)}g fats
            </p>
            <div>
              <label className="label-xs block mb-1.5">Meals per day</label>
              <select className="input-field" value={mealsPerDay} onChange={e => setMealsPerDay(e.target.value)}>
                {[2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <label className="label-xs block mb-1.5">Dietary notes (optional)</label>
              <input
                className="input-field"
                placeholder="e.g. vegetarian, no dairy, no peanuts"
                value={dietaryNotes}
                onChange={e => setDietaryNotes(e.target.value)}
              />
            </div>

            <div className="bg-apex-orange/8 border border-apex-orange/15 rounded-xl px-3 py-2.5 text-xs text-human-muted">
              🔬 Every food's calories/macros below are looked up from the USDA nutrition database, not guessed by the AI — foods it can't find a match for will say so honestly.
            </div>

            {error && <p className="text-red-400 text-xs bg-red-900/20 border border-red-900/30 rounded-lg px-3 py-2">{error}</p>}

            <div className="flex gap-3 mt-2">
              <button onClick={close} className="flex-1 py-2.5 rounded-xl border border-apex-border text-apex-muted font-display font-semibold text-sm hover:bg-apex-surface transition-colors">
                Cancel
              </button>
              <button
                onClick={generate}
                disabled={loading}
                className="flex-[2] btn-primary flex items-center justify-center gap-2 py-2.5 disabled:opacity-50"
              >
                {loading
                  ? <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  : <Sparkles className="w-4 h-4" />}
                {loading ? 'Generating…' : 'Generate'}
              </button>
            </div>
          </div>
        )}

        {plan && (
          <div className="space-y-4">
            {/* Totals vs target */}
            <div className="card-surface rounded-xl p-3">
              <p className="label-xs mb-1.5">Plan totals vs. target</p>
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'kcal',    actual: plan.totals.kcal,     target: plan.target.kcal    },
                  { label: 'Protein', actual: plan.totals.proteinG, target: plan.target.proteinG },
                  { label: 'Carbs',   actual: plan.totals.carbsG,   target: plan.target.carbsG   },
                  { label: 'Fats',    actual: plan.totals.fatsG,    target: plan.target.fatsG    },
                ].map(row => (
                  <div key={row.label}>
                    <p className="text-sm font-display font-bold text-white">{Math.round(row.actual)}</p>
                    <p className="text-[10px] text-apex-muted">/ {Math.round(row.target)} {row.label}</p>
                  </div>
                ))}
              </div>
            </div>

            {plan.ungroundedCount > 0 && (
              <div className="flex items-start gap-2 bg-amber-900/20 border border-amber-800/30 rounded-xl px-3 py-2.5 text-xs text-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                {plan.ungroundedCount} item{plan.ungroundedCount > 1 ? 's' : ''} couldn't be matched to real nutrition data (shown with 0s below) — try renaming that food more generically if you want it grounded.
              </div>
            )}

            {plan.meals.map((meal, i) => (
              <div key={i} className="card-surface rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="font-display font-bold text-white text-sm">{meal.name}</p>
                  <button
                    onClick={() => onLogMeal({
                      name: meal.name,
                      items: meal.foods.map(f => `${f.name} (${f.grams}g)`).join(', '),
                      calories: Math.round(meal.totals.kcal),
                      protein:  Math.round(meal.totals.proteinG),
                      carbs:    Math.round(meal.totals.carbsG),
                      fats:     Math.round(meal.totals.fatsG),
                    })}
                    disabled={meal.foods.length === 0}
                    className="flex items-center gap-1 text-[11px] font-display font-semibold text-apex-lime hover:opacity-80 transition-opacity disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3 h-3" /> Log this
                  </button>
                </div>
                <div className="space-y-1.5">
                  {meal.foods.length === 0 && (
                    <p className="text-xs text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      The model didn't propose any foods for this meal — try regenerating.
                    </p>
                  )}
                  {meal.foods.map((f, j) => (
                    <div key={j} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-apex-muted">
                        {f.grounded
                          ? <CheckCircle2 className="w-3 h-3 text-apex-lime shrink-0" />
                          : <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />}
                        {f.name} <span className="text-apex-muted/60">({f.grams}g)</span>
                      </span>
                      <span className="text-white">
                        {f.grounded ? `${f.kcal} kcal · ${f.proteinG}g P` : 'no data'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            <button onClick={close} className="w-full py-2.5 rounded-xl border border-apex-border text-apex-muted font-display font-semibold text-sm hover:bg-apex-surface transition-colors">
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
