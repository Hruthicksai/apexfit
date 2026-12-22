import { useState } from 'react'
import { X, Sparkles, Dumbbell, Clock, Lightbulb, TrendingUp } from 'lucide-react'
import { coachService, unwrap, type RecommendedWorkout } from '@/services/api'

interface Props {
  open: boolean
  onClose: () => void
  focus: string
}

export function RecommendedWorkoutModal({ open, onClose, focus }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')
  const [workout, setWorkout] = useState<RecommendedWorkout | null>(null)

  // Once generated, prefer the workout's own `focus` — if an injury ruled
  // out the originally planned muscle group, the backend redirects to a
  // different one, and the title should reflect what was actually built,
  // not what was planned before that safety check ran.
  const displayFocus = workout?.focus ?? focus

  const generate = async () => {
    setLoading(true); setError(''); setWorkout(null)
    try {
      const res = unwrap(await coachService.recommendedWorkout()) as RecommendedWorkout
      setWorkout(res)
    } catch (err: any) {
      console.error('Recommended workout generation error:', err)
      setError(err?.response?.data?.error?.message ?? 'Could not generate a workout. Try again.')
    } finally {
      setLoading(false)
    }
  }

  const close = () => { onClose(); setWorkout(null); setError('') }

  if (!open) return null

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="card w-full max-w-lg animate-slide-up border-apex-border/60 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-white text-base flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-apex-lime" /> Today's {displayFocus} Workout
          </h2>
          <button onClick={close} className="p-1.5 rounded-lg hover:bg-apex-surface text-apex-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {!workout && !loading && (
          <div className="space-y-4 text-center py-4">
            <p className="text-sm text-apex-muted">
              Generate a complete workout for <span className="text-white">{focus}</span> — personalized to your
              goal, equipment, recovery, and past training history.
            </p>
            {error && <p className="text-red-400 text-xs bg-red-900/20 border border-red-900/30 rounded-lg px-3 py-2">{error}</p>}
            <button onClick={generate} className="btn-primary flex items-center gap-2 mx-auto px-5 py-2.5">
              <Sparkles className="w-4 h-4" /> Generate Workout
            </button>
          </div>
        )}

        {loading && (
          <div className="flex flex-col items-center gap-3 py-10">
            <span className="w-8 h-8 border-2 border-apex-lime/30 border-t-apex-lime rounded-full animate-spin" />
            <p className="text-sm text-apex-muted">Building your workout — this can take up to a minute…</p>
          </div>
        )}

        {workout && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              {workout.exercises.map((ex, i) => (
                <div key={i} className="rounded-xl border border-apex-border/60 p-3">
                  <div className="flex items-center justify-between mb-1">
                    <p className="font-display font-bold text-white text-sm">{i + 1}. {ex.name}</p>
                    <span className="text-xs text-apex-lime font-display font-semibold">{ex.sets} × {ex.reps}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-apex-muted">
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {ex.restSeconds}s rest</span>
                  </div>
                  {ex.notes && <p className="text-[11px] text-apex-muted mt-1.5 leading-relaxed">{ex.notes}</p>}
                </div>
              ))}
            </div>

            {workout.progressionNote && (
              <div className="flex items-start gap-2 bg-apex-lime/8 border border-apex-lime/20 rounded-xl px-3 py-2.5 text-xs text-apex-muted">
                <TrendingUp className="w-3.5 h-3.5 shrink-0 mt-0.5 text-apex-lime" />
                <div><span className="text-white font-display font-semibold">Progression: </span>{workout.progressionNote}</div>
              </div>
            )}

            {workout.reasoning && (
              <div className="flex items-start gap-2 bg-apex-orange/8 border border-apex-orange/15 rounded-xl px-3 py-2.5 text-xs text-apex-muted">
                <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-apex-orange" />
                <div><span className="text-white font-display font-semibold">Why this workout: </span>{workout.reasoning}</div>
              </div>
            )}

            <div className="flex gap-3">
              <button onClick={close} className="flex-1 py-2.5 rounded-xl border border-apex-border text-apex-muted font-display font-semibold text-sm hover:bg-apex-surface transition-colors">
                Close
              </button>
              <button onClick={generate} className="flex-1 py-2.5 rounded-xl border border-apex-border text-apex-muted font-display font-semibold text-sm hover:bg-apex-surface transition-colors">
                Regenerate
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
