import { useState } from 'react'
import { X, Plus, Trash2, Trophy } from 'lucide-react'
import { workoutService, unwrap } from '@/services/api'
import { useExercises } from '@/hooks/useApexData'

// ── Must match backend Zod enum exactly ──────────────────────────────────────
const TYPE_MAP: Record<string, string> = {
  Strength: 'STRENGTH',
  HIIT:     'HIIT',
  Cardio:   'CARDIO',
  Recovery: 'RECOVERY',
  Yoga:     'YOGA',
}

const INTENSITY_MAP: Record<string, string> = {
  Low:    'LOW',
  Medium: 'MODERATE',
  High:   'HIGH',
  Max:    'MAX',
}

const WORKOUT_TYPES    = Object.keys(TYPE_MAP)
const INTENSITY_LEVELS = Object.keys(INTENSITY_MAP)

interface ExerciseRow { id: string; exerciseId: string; sets: string; reps: string; weightKg: string }
const newRow = (): ExerciseRow => ({ id: Math.random().toString(36).slice(2), exerciseId: '', sets: '3', reps: '8', weightKg: '' })

interface Props {
  open: boolean
  onClose: () => void
  // Fired after the workout is successfully created + completed on the server.
  // The parent is responsible for refetching (useWorkouts / query invalidation)
  // rather than us pushing a locally-fabricated object into its state.
  onLogged: () => void
}

export function AddWorkoutModal({ open, onClose, onLogged }: Props) {
  const { data: exercises } = useExercises()

  const [name,       setName]       = useState('')
  const [type,       setType]       = useState('Strength')
  const [intensity,  setIntensity]  = useState('Medium')
  const [duration,   setDuration]   = useState('')
  const [calories,   setCalories]   = useState('')
  const [rows,        setRows]       = useState<ExerciseRow[]>([newRow()])

  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')
  const [done,   setDone]   = useState(false)
  const [prCount, setPRCount] = useState(0)

  const reset = () => {
    setName(''); setDuration(''); setCalories('')
    setType('Strength'); setIntensity('Medium')
    setRows([newRow()])
    setSaving(false); setError(''); setDone(false); setPRCount(0)
  }

  const close = () => { onClose(); reset() }

  const updateRow = (id: string, patch: Partial<ExerciseRow>) =>
    setRows(prev => prev.map(r => (r.id === id ? { ...r, ...patch } : r)))

  const addRow    = () => setRows(prev => [...prev, newRow()])
  const removeRow = (id: string) => setRows(prev => prev.length > 1 ? prev.filter(r => r.id !== id) : prev)

  const submit = async () => {
    if (!name.trim() || !duration) { setError('Name and duration are required.'); return }
    setSaving(true); setError('')

    try {
      // Only rows where the user actually picked an exercise + weight count —
      // this is what feeds StrengthLog / PR detection on completion.
      const validRows = rows.filter(r => r.exerciseId && r.weightKg)

      // Step 1 — create the workout (with any real exercises attached)
      const createRes = await workoutService.create({
        name:        name.trim(),
        type:        TYPE_MAP[type],
        intensity:   INTENSITY_MAP[intensity],
        durationMin: Number(duration) || 1,
        scheduledAt: new Date().toISOString(),
        exercises: validRows.length
          ? validRows.map((r, i) => ({
              exerciseId: r.exerciseId,
              sets:       Number(r.sets) || 1,
              reps:       Number(r.reps) || 1,
              weightKg:   Number(r.weightKg) || 0,
              order:      i,
            }))
          : undefined,
      })

      const created = unwrap(createRes) as any
      if (!created?.id) throw new Error('No workout ID returned')

      // Step 2 — mark it completed now (this is a *log*, not a schedule),
      // which is what triggers PR + plateau detection server-side for
      // every attached exercise.
      await workoutService.complete(created.id, {
        durationMin:    Number(duration) || 1,
        caloriesBurned: Number(calories) || 0,
      })

      setPRCount(validRows.length)
      onLogged()
      setDone(true)
      setTimeout(close, 1400)
    } catch (err: any) {
      console.error('Log workout error:', err)
      setError(err?.response?.data?.error?.message ?? 'Failed to log workout. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="card w-full max-w-md animate-slide-up border-apex-border/60 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-white text-base">Log New Workout</h2>
          <button onClick={close} className="p-1.5 rounded-lg hover:bg-apex-surface text-apex-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="flex flex-col items-center py-8 gap-3">
            {prCount > 0
              ? <Trophy className="w-12 h-12 text-apex-lime" />
              : <Plus className="w-12 h-12 text-apex-lime" />}
            <p className="font-display font-bold text-white text-lg">
              {prCount > 0 ? `Logged! ${prCount} lift${prCount > 1 ? 's' : ''} recorded 🏆` : 'Workout Logged!'}
            </p>
            <p className="text-apex-muted text-sm">Checking for PRs & updating dashboard…</p>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              <div>
                <label className="label-xs block mb-1.5">Workout Name</label>
                <input
                  className="input-field"
                  placeholder="e.g. Push Day, HIIT Sprints…"
                  value={name}
                  onChange={e => setName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-xs block mb-1.5">Type</label>
                  <select className="input-field" value={type} onChange={e => setType(e.target.value)}>
                    {WORKOUT_TYPES.map(t => <option key={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label-xs block mb-1.5">Intensity</label>
                  <select className="input-field" value={intensity} onChange={e => setIntensity(e.target.value)}>
                    {INTENSITY_LEVELS.map(t => <option key={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label-xs block mb-1.5">Duration (min)</label>
                  <input
                    type="number" className="input-field" placeholder="45"
                    value={duration} onChange={e => setDuration(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label-xs block mb-1.5">Est. Calories</label>
                  <input
                    type="number" className="input-field" placeholder="400"
                    value={calories} onChange={e => setCalories(e.target.value)}
                  />
                </div>
              </div>

              {/* ── Exercises: real exerciseId + weight/reps, not just a count ── */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="label-xs">Exercises</label>
                  <span className="text-[10px] text-apex-muted">Weighted sets count toward PRs 🏆</span>
                </div>
                <div className="space-y-2">
                  {rows.map(row => (
                    <div key={row.id} className="flex gap-2 items-center">
                      <select
                        className="input-field flex-[2]"
                        value={row.exerciseId}
                        onChange={e => updateRow(row.id, { exerciseId: e.target.value })}
                      >
                        <option value="">Exercise…</option>
                        {exercises?.map(ex => (
                          <option key={ex.id} value={ex.id}>{ex.name}</option>
                        ))}
                      </select>
                      <input
                        type="number" className="input-field w-16" placeholder="Sets"
                        value={row.sets} onChange={e => updateRow(row.id, { sets: e.target.value })}
                      />
                      <input
                        type="number" className="input-field w-16" placeholder="Reps"
                        value={row.reps} onChange={e => updateRow(row.id, { reps: e.target.value })}
                      />
                      <input
                        type="number" step="0.5" className="input-field w-20" placeholder="kg"
                        value={row.weightKg} onChange={e => updateRow(row.id, { weightKg: e.target.value })}
                      />
                      <button
                        onClick={() => removeRow(row.id)}
                        className="p-2 rounded-lg text-apex-muted hover:bg-[#FF6B3515] hover:text-apex-orange transition-colors shrink-0"
                        title="Remove exercise"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={addRow}
                  className="mt-2 flex items-center gap-1.5 text-xs font-display font-semibold text-apex-lime hover:opacity-80 transition-opacity"
                >
                  <Plus className="w-3.5 h-3.5" /> Add exercise
                </button>
              </div>

              {error && <p className="text-red-400 text-xs bg-red-900/20 border border-red-900/30 rounded-lg px-3 py-2">{error}</p>}
            </div>

            <div className="flex gap-3 mt-5">
              <button
                onClick={close}
                className="flex-1 py-2.5 rounded-xl border border-apex-border text-apex-muted font-display font-semibold text-sm hover:bg-apex-surface transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={submit}
                disabled={saving || !name.trim() || !duration}
                className="flex-[2] btn-primary flex items-center justify-center gap-2 py-2.5 disabled:opacity-50"
              >
                {saving
                  ? <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  : <Plus className="w-4 h-4" />}
                {saving ? 'Saving…' : 'Log Workout'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
