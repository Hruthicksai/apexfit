import { useState } from 'react'
import { ChevronDown, CheckCircle, Circle, Play, Trash2 } from 'lucide-react'
import { cn } from '@/utils/cn'
import { TypeBadge, IntensityBadge } from '@/components/ui/Badge'
import { fmt } from '@/utils/formatters'

interface Workout {
  id: string
  name: string
  type: string
  duration: number
  calories: number
  intensity: string
  completed: boolean
  exercises: number
  volume?: number
  avgHR?: number
}

interface WorkoutCardProps {
  workout: Workout
  onComplete?: (id: string) => void
  onDelete?: (id: string) => void
}

const TYPE_EMOJI: Record<string, string> = {
  Strength: '💪', Cardio: '🏃', HIIT: '⚡', Yoga: '🧘', Recovery: '🌿',
}

export function WorkoutCard({ workout, onComplete, onDelete }: WorkoutCardProps) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div
      className={cn(
        'card cursor-pointer transition-all duration-200 hover:-translate-y-0.5',
        expanded && 'border-apex-accent/40',
      )}
      onClick={() => setExpanded(v => !v)}
    >
      {/* Main row */}
      <div className="flex items-center gap-4">
        <div className={cn(
          'w-11 h-11 rounded-xl flex items-center justify-center text-xl shrink-0',
          workout.completed ? 'bg-apex-accent/10' : 'bg-apex-surface',
        )}>
          {TYPE_EMOJI[workout.type] ?? '🏋️'}
        </div>

        <div className="flex-1 min-w-0">
          <p className="font-display font-semibold text-white text-sm truncate">{workout.name}</p>
          <div className="flex items-center gap-2 mt-1">
            <TypeBadge type={workout.type} />
            <span className="text-xs text-apex-muted">{workout.exercises} exercises</span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-display font-bold text-white">{fmt.duration(workout.duration)}</p>
            <p className="text-xs text-apex-muted">{fmt.calories(workout.calories)}</p>
          </div>
          <IntensityBadge level={workout.intensity} />
          <div className={cn('w-6 h-6 flex items-center justify-center', workout.completed ? 'text-apex-lime' : 'text-apex-border')}>
            {workout.completed ? <CheckCircle className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
          </div>
          <ChevronDown className={cn('w-4 h-4 text-apex-muted transition-transform duration-200', expanded && 'rotate-180')} />
        </div>
      </div>

      {/* Expanded */}
      {expanded && (
        <div
          className="mt-4 pt-4 border-t border-apex-border animate-fade-in"
          onClick={e => e.stopPropagation()}
        >
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[
              { label: 'Volume',   value: workout.volume  ? `${fmt.number(workout.volume)} kg` : '—' },
              { label: 'Avg HR',   value: workout.avgHR   ? `${workout.avgHR} bpm`            : '—' },
              { label: 'Duration', value: fmt.duration(workout.duration) },
            ].map(({ label, value }) => (
              <div key={label} className="card-surface rounded-xl p-3">
                <p className="label-xs mb-1.5">{label}</p>
                <p className="text-sm font-display font-bold text-apex-accent">{value}</p>
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <button
              className={cn(
                'flex-1 py-2.5 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-2 transition-all',
                workout.completed ? 'bg-apex-surface text-apex-muted' : 'btn-primary',
              )}
              onClick={() => onComplete?.(workout.id)}
            >
              {workout.completed
                ? <><CheckCircle className="w-4 h-4" /> Completed</>
                : <><Play className="w-4 h-4" fill="currentColor" /> Start Workout</>}
            </button>

            {onDelete && (
              <button
                className="px-3 py-2.5 rounded-xl border border-apex-border text-apex-muted hover:bg-[#FF6B3515] hover:border-apex-orange/40 hover:text-apex-orange transition-all"
                onClick={() => onDelete(workout.id)}
                title="Remove workout"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
