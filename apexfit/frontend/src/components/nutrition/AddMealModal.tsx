import { useState } from 'react'
import { X, Plus } from 'lucide-react'

export interface MealEntry {
  id: string
  name: string
  time: string
  calories: number
  protein: number
  carbs: number
  fats: number
  items: string
}

interface Props {
  open: boolean
  onClose: () => void
  onAdd: (m: MealEntry) => void
}

const uid = () => `m_${Math.random().toString(36).slice(2, 8)}`
const MEAL_TYPES = ['Breakfast','Lunch','Dinner','Snack','Pre-workout','Post-workout']

export function AddMealModal({ open, onClose, onAdd }: Props) {
  const [name, setName]       = useState('Lunch')
  const [time, setTime]       = useState('')
  const [calories, setCal]    = useState('')
  const [protein, setProt]    = useState('')
  const [carbs, setCarbs]     = useState('')
  const [fats, setFats]       = useState('')
  const [items, setItems]     = useState('')

  const reset = () => {
    setName('Lunch'); setTime(''); setCal(''); setProt(''); setCarbs(''); setFats(''); setItems('')
  }

  const submit = () => {
    if (!calories) return
    const now   = new Date()
    const h     = ((now.getHours() + 11) % 12 + 1)
    const m     = now.getMinutes().toString().padStart(2, '0')
    const ampm  = now.getHours() >= 12 ? 'PM' : 'AM'
    onAdd({
      id: uid(),
      name,
      time: time || `${h}:${m} ${ampm}`,
      calories: Number(calories),
      protein: Number(protein) || 0,
      carbs: Number(carbs) || 0,
      fats: Number(fats) || 0,
      items: items || name,
    })
    reset()
    onClose()
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="card w-full max-w-md animate-slide-up">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-white text-base">Log a Meal</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-apex-surface text-apex-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-xs block mb-1.5">Meal Type</label>
              <select className="input-field" value={name} onChange={e => setName(e.target.value)}>
                {MEAL_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="label-xs block mb-1.5">Time</label>
              <input className="input-field" placeholder="e.g. 1:00 PM" value={time} onChange={e => setTime(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="label-xs block mb-1.5">Food & Items</label>
            <input className="input-field" placeholder="Chicken, rice, broccoli…" value={items} onChange={e => setItems(e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-xs block mb-1.5">Calories (kcal)</label>
              <input type="number" className="input-field" placeholder="500" value={calories} onChange={e => setCal(e.target.value)} />
            </div>
            <div>
              <label className="label-xs block mb-1.5">Protein (g)</label>
              <input type="number" className="input-field" placeholder="40" value={protein} onChange={e => setProt(e.target.value)} />
            </div>
            <div>
              <label className="label-xs block mb-1.5">Carbs (g)</label>
              <input type="number" className="input-field" placeholder="60" value={carbs} onChange={e => setCarbs(e.target.value)} />
            </div>
            <div>
              <label className="label-xs block mb-1.5">Fats (g)</label>
              <input type="number" className="input-field" placeholder="15" value={fats} onChange={e => setFats(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="flex gap-3 mt-5">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-apex-border text-apex-muted font-display font-semibold text-sm hover:bg-apex-surface transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            className="flex-[2] btn-primary flex items-center justify-center gap-2 py-2.5"
          >
            <Plus className="w-4 h-4" /> Log Meal
          </button>
        </div>
      </div>
    </div>
  )
}
