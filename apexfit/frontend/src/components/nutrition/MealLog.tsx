import { Plus, Trash2 } from 'lucide-react'
import type { MealEntry } from './AddMealModal'

const MEAL_EMOJI: Record<string, string> = {
  Breakfast:     '🌅',
  Lunch:         '☀️',
  Dinner:        '🌙',
  Snack:         '🍎',
  'Pre-workout':  '⚡',
  'Post-workout': '🥛',
}

interface Props {
  meals: MealEntry[]
  onAdd: () => void
  onDelete: (id: string) => void
}

export function MealLog({ meals, onAdd, onDelete }: Props) {
  const totalCal  = meals.reduce((s, m) => s + m.calories, 0)

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="label-xs">Today's Meals</h3>
        <div className="flex items-center gap-3">
          <span className="text-xs font-display font-bold text-apex-lime">
            {totalCal.toLocaleString()} kcal total
          </span>
          <button className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5" onClick={onAdd}>
            <Plus className="w-3.5 h-3.5" /> Log Meal
          </button>
        </div>
      </div>

      <div className="divide-y divide-apex-border">
        {meals.map(meal => (
          <div key={meal.id} className="flex items-center gap-3 py-3 group">
            <div className="w-9 h-9 rounded-xl bg-apex-surface flex items-center justify-center text-lg shrink-0">
              {MEAL_EMOJI[meal.name] ?? '🍽️'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-semibold text-white">{meal.name}</p>
              <p className="text-xs text-apex-muted truncate mt-0.5">{meal.items}</p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {/* Macro chips */}
              {(meal.protein > 0 || meal.carbs > 0 || meal.fats > 0) && (
                <div className="hidden sm:flex items-center gap-1.5">
                  {meal.protein > 0 && (
                    <span className="macro-chip bg-[#FF6B9D15] text-[#FF6B9D] border border-[#FF6B9D25]">
                      {meal.protein}p
                    </span>
                  )}
                  {meal.carbs > 0 && (
                    <span className="macro-chip bg-apex-lime/10 text-apex-lime border border-apex-lime/20">
                      {meal.carbs}c
                    </span>
                  )}
                  {meal.fats > 0 && (
                    <span className="macro-chip bg-apex-orange/10 text-apex-orange border border-apex-orange/20">
                      {meal.fats}f
                    </span>
                  )}
                </div>
              )}
              <span className="text-xs text-apex-muted">{meal.time}</span>
              <span className="badge bg-apex-lime/10 text-apex-lime border border-apex-lime/20 font-display">
                {meal.calories} kcal
              </span>
              <button
                className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-[#FF6B3520] text-apex-muted hover:text-apex-orange transition-all"
                onClick={() => onDelete(meal.id)}
                title="Remove meal"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add button */}
      <div className="pt-3">
        <button
          className="w-full py-2.5 rounded-xl border border-dashed border-apex-border text-apex-muted text-sm hover:border-apex-accent hover:text-apex-accent transition-colors flex items-center justify-center gap-2"
          onClick={onAdd}
        >
          <Plus className="w-4 h-4" /> Add another meal
        </button>
      </div>
    </div>
  )
}
