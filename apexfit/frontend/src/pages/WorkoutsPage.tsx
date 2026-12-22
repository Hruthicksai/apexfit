import { useState, useMemo } from 'react'
import { Plus, CheckCircle, Zap, Flame } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { startOfWeek, endOfWeek, isWithinInterval } from 'date-fns'
import { WorkoutCard } from '@/components/workouts/WorkoutCard'
import { WorkoutVolumeChart } from '@/components/workouts/WorkoutVolumeChart'
import { AddWorkoutModal } from '@/components/workouts/AddWorkoutModal'
import { useWorkouts, useCompleteWorkout, useDeleteWorkout, useUser } from '@/hooks/useApexData'

export default function WorkoutsPage() {
  const { data: allWorkouts = [] } = useWorkouts()
  const { data: user }             = useUser()
  const completeWorkout            = useCompleteWorkout()
  const deleteWorkout              = useDeleteWorkout()
  const [showAdd, setShowAdd]      = useState(false)
  const qc = useQueryClient()

  // "This Week's Plan" should show only this week — a completed workout is
  // dated by when it happened, a scheduled/planned one by when it's due.
  const workouts = useMemo(() => {
    const start = startOfWeek(new Date(), { weekStartsOn: 1 })
    const end   = endOfWeek(new Date(),   { weekStartsOn: 1 })
    return allWorkouts.filter(w => {
      const dateStr = w.completed ? w.completedAt : w.scheduledAt
      if (!dateStr) return false
      return isWithinInterval(new Date(dateStr), { start, end })
    })
  }, [allWorkouts])

  const completed  = workouts.filter(w => w.completed).length
  const totalCal   = workouts.filter(w => w.completed).reduce((s, w) => s + w.calories, 0)
  const streak     = user?.stats?.streak ?? 0

  // Only forward to the API when the workout isn't already completed —
  // there's no "un-complete" endpoint, so a second click on an already
  // completed card is a no-op rather than an error.
  const handleToggle = (id: string) => {
    const workout = workouts.find(w => w.id === id)
    if (!workout || workout.completed) return
    completeWorkout.mutate({
      id,
      stats: {
        durationMin:    workout.duration || 1,
        caloriesBurned: workout.calories || 0,
      },
    })
  }

  const handleDelete = (id: string) => deleteWorkout.mutate(id)

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-white tracking-tight">
            This Week's Plan
          </h1>
          <p className="text-apex-muted text-sm mt-1">
            {completed} of {workouts.length} sessions · {totalCal.toLocaleString()} kcal burned
          </p>
        </div>
        <button className="btn-primary flex items-center gap-2" onClick={() => setShowAdd(true)}>
          <Plus className="w-4 h-4" />
          New Workout
        </button>
      </div>

      {/* Summary pills */}
      <div className="flex gap-3 flex-wrap">
        {[
          { label: 'Completed',      value: `${completed}/${workouts.length}`,   icon: CheckCircle, color: '#2DD882' },
          { label: 'Calories',       value: `${totalCal.toLocaleString()} kcal`, icon: Zap,         color: '#C8F135' },
          { label: 'Workout Streak', value: `${streak} day${streak === 1 ? '' : 's'} ${streak > 0 ? '🔥' : ''}`, icon: Flame, color: '#FF6B35' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="card-surface flex items-center gap-2.5 px-4 py-3 rounded-xl">
            <Icon className="w-4 h-4 shrink-0" style={{ color }} />
            <div>
              <p className="label-xs">{label}</p>
              <p className="text-sm font-display font-bold text-white leading-tight mt-0.5">{value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Workout cards */}
      <div className="space-y-3">
        {workouts.map(w => (
          <WorkoutCard
            key={w.id}
            workout={w as any}
            onComplete={handleToggle}
            onDelete={handleDelete}
          />
        ))}
        {workouts.length === 0 && (
          <div className="card text-center py-10">
            <p className="text-apex-muted text-sm">No workouts logged this week yet — add your first session!</p>
          </div>
        )}
      </div>

      <WorkoutVolumeChart />

      <AddWorkoutModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        onLogged={() => {
          qc.invalidateQueries({ queryKey: ['workouts'] })
          qc.invalidateQueries({ queryKey: ['progress', 'strength'] })
          qc.invalidateQueries({ queryKey: ['coach', 'daily-briefing'] })
        }}
      />
    </div>
  )
}
