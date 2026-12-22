import { useState } from 'react'
import { Plus, Dumbbell, Scale, X, CheckCircle, Flame, Clock, Heart, Activity, Trophy } from 'lucide-react'
import { cn } from '@/utils/cn'
import { useQueryClient } from '@tanstack/react-query'
import { workoutService, progressService, unwrap } from '@/services/api'
import { useExercises } from '@/hooks/useApexData'

type Tab = 'workout' | 'body' | 'strength'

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
  Medium: 'MODERATE',   // 'Medium' → 'MODERATE' (not 'MEDIUM')
  High:   'HIGH',
  Max:    'MAX',
}

const WORKOUT_TYPES    = Object.keys(TYPE_MAP)
const INTENSITY_LEVELS = Object.keys(INTENSITY_MAP)

interface Props { onLogged?: () => void }

export function QuickLog({ onLogged }: Props) {
  const [open,    setOpen]    = useState(false)
  const [tab,     setTab]     = useState<Tab>('workout')
  const [saving,  setSaving]  = useState(false)
  const [done,    setDone]    = useState(false)
  const [error,   setError]   = useState('')
  const [newPR,   setNewPR]   = useState(false)
  const qc = useQueryClient()

  const { data: exercises } = useExercises()

  // Workout fields
  const [wName,      setWName]      = useState('')
  const [wType,      setWType]      = useState('Strength')
  const [wIntensity, setWIntensity] = useState('Medium')
  const [wDuration,  setWDuration]  = useState('')
  const [wCalories,  setWCalories]  = useState('')
  const [wHR,        setWHR]        = useState('')

  // Body fields
  const [bWeight,  setBWeight]  = useState('')
  const [bBodyFat, setBBodyFat] = useState('')
  const [bMuscle,  setBMuscle]  = useState('')
  const [bNotes,   setBNotes]   = useState('')

  // Strength fields
  const [sExerciseId, setSExerciseId] = useState('')
  const [sWeight,      setSWeight]     = useState('')
  const [sReps,         setSReps]       = useState('')

  const resetAll = () => {
    setWName(''); setWDuration(''); setWCalories(''); setWHR('')
    setWType('Strength'); setWIntensity('Medium')
    setBWeight(''); setBBodyFat(''); setBMuscle(''); setBNotes('')
    setSExerciseId(''); setSWeight(''); setSReps('')
    setDone(false); setError(''); setNewPR(false)
  }

  const close = () => { setOpen(false); resetAll() }


  const refreshAll = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['workouts']          }),
    qc.invalidateQueries({ queryKey: ['progress', 'weekly']}),
    qc.invalidateQueries({ queryKey: ['auth',     'me']    }),
    qc.invalidateQueries({ queryKey: ['coach', 'daily-briefing'] }),
  ])

  // ── Step 1: create  →  Step 2: complete (with calories + HR) ───────────────
  const saveWorkout = async () => {
    if (!wDuration && !wCalories) { setError('Enter at least duration or calories.'); return }
    setSaving(true); setError('')
    try {
      // Step 1 — create skeleton (schema only accepts these fields)
      const createRes = await workoutService.create({
        name:        wName.trim() || `${wType} Session`,
        type:        TYPE_MAP[wType],
        intensity:   INTENSITY_MAP[wIntensity],
        durationMin: Number(wDuration) || 1,
        scheduledAt: new Date().toISOString(),
      })

      const created = unwrap(createRes) as any
      if (!created?.id) throw new Error('No workout ID returned')

      // Step 2 — mark complete, attach calories + heart rate
      await workoutService.complete(created.id, {
        durationMin:    Number(wDuration)  || 1,
        caloriesBurned: Number(wCalories)  || 0,
        avgHeartRate:   wHR ? Number(wHR)  : undefined,
      })

      await refreshAll()
      setDone(true)
      onLogged?.()
      setTimeout(close, 1400)
    } catch (err: any) {
      console.error('Log workout error:', err)
      setError(err?.response?.data?.error?.message ?? 'Failed to log workout. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  // ── Log body stats ──────────────────────────────────────────────────────────
  const saveBody = async () => {
    if (!bWeight) { setError('Weight is required.'); return }
    setSaving(true); setError('')
    try {
      await progressService.logBodyStats({
        weight:     Number(bWeight),
        bodyFat:    bBodyFat ? Number(bBodyFat) : undefined,
        muscleMass: bMuscle  ? Number(bMuscle)  : undefined,
        notes:      bNotes   || undefined,
        loggedAt:   new Date().toISOString(),
      })

      await Promise.all([
        qc.invalidateQueries({ queryKey: ['progress', 'body']        }),
        qc.invalidateQueries({ queryKey: ['progress', 'body-series'] }),
        qc.invalidateQueries({ queryKey: ['auth',     'me']          }),
        qc.invalidateQueries({ queryKey: ['nutrition', 'today']      }),
        qc.invalidateQueries({ queryKey: ['coach', 'daily-briefing'] }),
      ])

      setDone(true)
      onLogged?.()
      setTimeout(close, 1400)
    } catch (err: any) {
      console.error('Log body stats error:', err)
      setError(err?.response?.data?.error?.message ?? 'Failed to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  // ── Log strength set ────────────────────────────────────────────────────────
  const saveStrength = async () => {
    if (!sExerciseId) { setError('Pick an exercise.'); return }
    if (!sWeight)     { setError('Weight is required.'); return }
    if (!sReps)       { setError('Reps is required.'); return }
    setSaving(true); setError('')
    try {
      const res = unwrap(await progressService.logStrength({
        exerciseId: sExerciseId,
        weightKg:   Number(sWeight),
        reps:       Number(sReps),
        loggedAt:   new Date().toISOString(),
      })) as { isPR?: boolean } | undefined

      await Promise.all([
        qc.invalidateQueries({ queryKey: ['progress', 'strength'] }),
        qc.invalidateQueries({ queryKey: ['auth',     'me']       }),
        qc.invalidateQueries({ queryKey: ['coach', 'daily-briefing'] }),
      ])

      setNewPR(Boolean(res?.isPR))
      setDone(true)
      onLogged?.()
      setTimeout(close, 1400)
    } catch (err: any) {
      console.error('Log strength error:', err)
      setError(err?.response?.data?.error?.message ?? 'Failed to log set. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="btn-primary flex items-center gap-2 shadow-glow"
      >
        <Plus className="w-4 h-4" /> Log Today
      </button>

      {open && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="card w-full max-w-md animate-slide-up">

            {/* Header */}
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display font-bold text-white text-base">Log Today's Data</h2>
              <button onClick={close} className="p-1.5 rounded-lg hover:bg-human-surface text-human-muted transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Success */}
            {done ? (
              <div className="flex flex-col items-center py-8 gap-3">
                {newPR
                  ? <Trophy className="w-12 h-12 text-apex-lime" />
                  : <CheckCircle className="w-12 h-12 text-apex-lime" />}
                <p className="font-display font-bold text-white text-lg">
                  {newPR ? 'New Personal Record! 🏆' : 'Logged!'}
                </p>
                <p className="text-human-muted text-sm">Dashboard is updating…</p>
              </div>
            ) : (
              <>
                {/* Tabs */}
                <div className="flex gap-1 bg-human-surface rounded-xl p-1 mb-5">
                  {([
                    { id: 'workout'  as Tab, label: 'Workout',    Icon: Dumbbell },
                    { id: 'strength' as Tab, label: 'Strength',   Icon: Trophy   },
                    { id: 'body'     as Tab, label: 'Body Stats', Icon: Scale    },
                  ]).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      onClick={() => { setTab(id); setError('') }}
                      className={cn(
                        'flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-display font-semibold transition-all',
                        tab === id ? 'bg-apex-card text-white shadow-sm' : 'text-human-muted hover:text-white',
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" /> {label}
                    </button>
                  ))}
                </div>

                {/* ── WORKOUT TAB ── */}
                {tab === 'workout' && (
                  <div className="space-y-3">
                    <div>
                      <label className="label-xs block mb-1.5">Session Name (optional)</label>
                      <input className="input-field" placeholder="e.g. Push Day, Morning Run…"
                        value={wName} onChange={e => setWName(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="label-xs block mb-1.5">Type</label>
                        <select className="input-field" value={wType} onChange={e => setWType(e.target.value)}>
                          {WORKOUT_TYPES.map(t => <option key={t}>{t}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="label-xs block mb-1.5">Intensity</label>
                        <select className="input-field" value={wIntensity} onChange={e => setWIntensity(e.target.value)}>
                          {INTENSITY_LEVELS.map(t => <option key={t}>{t}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="label-xs block mb-1.5 flex items-center gap-1"><Clock className="w-3 h-3" /> Minutes</label>
                        <input type="number" className="input-field" placeholder="45"
                          value={wDuration} onChange={e => setWDuration(e.target.value)} />
                      </div>
                      <div>
                        <label className="label-xs block mb-1.5 flex items-center gap-1"><Flame className="w-3 h-3" /> Calories</label>
                        <input type="number" className="input-field" placeholder="400"
                          value={wCalories} onChange={e => setWCalories(e.target.value)} />
                      </div>
                      <div>
                        <label className="label-xs block mb-1.5 flex items-center gap-1"><Heart className="w-3 h-3" /> Avg HR</label>
                        <input type="number" className="input-field" placeholder="142"
                          value={wHR} onChange={e => setWHR(e.target.value)} />
                      </div>
                    </div>

                    <div className="bg-apex-lime/8 border border-apex-lime/15 rounded-xl px-3 py-2.5 text-xs text-human-muted">
                      ✅ Updates <span className="text-white">Calories, Minutes, Sessions, Streak</span> on your dashboard automatically.
                    </div>

                    {error && <p className="text-red-400 text-xs bg-red-900/20 border border-red-900/30 rounded-lg px-3 py-2">{error}</p>}

                    <div className="flex gap-3 mt-2">
                      <button onClick={close} className="flex-1 py-2.5 rounded-xl border border-human-border text-human-muted font-display font-semibold text-sm hover:bg-human-surface transition-colors">
                        Cancel
                      </button>
                      <button
                        onClick={saveWorkout}
                        disabled={saving || (!wDuration && !wCalories)}
                        className="flex-[2] btn-primary flex items-center justify-center gap-2 py-2.5 disabled:opacity-50"
                      >
                        {saving
                          ? <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                          : <Dumbbell className="w-4 h-4" />}
                        {saving ? 'Saving…' : 'Log Workout'}
                      </button>
                    </div>
                  </div>
                )}

                {/* ── STRENGTH TAB ── */}
                {tab === 'strength' && (
                  <div className="space-y-3">
                    <div>
                      <label className="label-xs block mb-1.5">Exercise <span className="text-red-400">*</span></label>
                      <select className="input-field" value={sExerciseId} onChange={e => setSExerciseId(e.target.value)}>
                        <option value="">Select an exercise…</option>
                        {exercises?.map(ex => (
                          <option key={ex.id} value={ex.id}>{ex.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="label-xs block mb-1.5">Weight (kg) <span className="text-red-400">*</span></label>
                        <input type="number" step="0.5" className="input-field" placeholder="100"
                          value={sWeight} onChange={e => setSWeight(e.target.value)} />
                      </div>
                      <div>
                        <label className="label-xs block mb-1.5">Reps <span className="text-red-400">*</span></label>
                        <input type="number" className="input-field" placeholder="5"
                          value={sReps} onChange={e => setSReps(e.target.value)} />
                      </div>
                    </div>

                    <div className="bg-apex-orange/8 border border-apex-orange/15 rounded-xl px-3 py-2.5 text-xs text-human-muted">
                      🏆 Auto-detects <span className="text-white">Personal Records</span> and feeds your <span className="text-white">Strength PRs</span> panel and AI coach's plateau detection.
                    </div>

                    {error && <p className="text-red-400 text-xs bg-red-900/20 border border-red-900/30 rounded-lg px-3 py-2">{error}</p>}

                    <div className="flex gap-3 mt-2">
                      <button onClick={close} className="flex-1 py-2.5 rounded-xl border border-human-border text-human-muted font-display font-semibold text-sm hover:bg-human-surface transition-colors">
                        Cancel
                      </button>
                      <button
                        onClick={saveStrength}
                        disabled={saving || !sExerciseId || !sWeight || !sReps}
                        className="flex-[2] btn-primary flex items-center justify-center gap-2 py-2.5 disabled:opacity-50"
                      >
                        {saving
                          ? <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                          : <Trophy className="w-4 h-4" />}
                        {saving ? 'Saving…' : 'Log Set'}
                      </button>
                    </div>
                  </div>
                )}

                {/* ── BODY STATS TAB ── */}
                {tab === 'body' && (
                  <div className="space-y-3">
                    <div>
                      <label className="label-xs block mb-1.5">Weight (kg) <span className="text-red-400">*</span></label>
                      <input type="number" step="0.1" className="input-field" placeholder="79.5"
                        value={bWeight} onChange={e => setBWeight(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="label-xs block mb-1.5">Body Fat %</label>
                        <input type="number" step="0.1" className="input-field" placeholder="19.3"
                          value={bBodyFat} onChange={e => setBBodyFat(e.target.value)} />
                      </div>
                      <div>
                        <label className="label-xs block mb-1.5">Muscle Mass (kg)</label>
                        <input type="number" step="0.1" className="input-field" placeholder="40.0"
                          value={bMuscle} onChange={e => setBMuscle(e.target.value)} />
                      </div>
                    </div>
                    <div>
                      <label className="label-xs block mb-1.5">Notes (optional)</label>
                      <input className="input-field" placeholder="Morning reading, post-workout…"
                        value={bNotes} onChange={e => setBNotes(e.target.value)} />
                    </div>

                    <div className="bg-apex-blue/8 border border-apex-blue/15 rounded-xl px-3 py-2.5 text-xs text-human-muted">
                      📈 Updates your <span className="text-white">Weight, Body Fat %</span> and <span className="text-white">Progress Charts</span> in real time.
                    </div>

                    {error && <p className="text-red-400 text-xs bg-red-900/20 border border-red-900/30 rounded-lg px-3 py-2">{error}</p>}

                    <div className="flex gap-3 mt-2">
                      <button onClick={close} className="flex-1 py-2.5 rounded-xl border border-human-border text-human-muted font-display font-semibold text-sm hover:bg-human-surface transition-colors">
                        Cancel
                      </button>
                      <button
                        onClick={saveBody}
                        disabled={saving || !bWeight}
                        className="flex-[2] btn-primary flex items-center justify-center gap-2 py-2.5 disabled:opacity-50"
                      >
                        {saving
                          ? <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                          : <Activity className="w-4 h-4" />}
                        {saving ? 'Saving…' : 'Update Stats'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}