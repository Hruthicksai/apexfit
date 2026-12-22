import { startOfWeek, endOfWeek, isWithinInterval, format } from 'date-fns'
import { useAchievements, useUser, useWorkouts } from '@/hooks/useApexData'
import { cn } from '@/utils/cn'

export function AchievementsGrid() {
  const { data: achievements } = useAchievements()
  const { data: user }         = useUser()
  const { data: workouts }     = useWorkouts()
  const s = user?.stats

  // Real count of distinct calendar days this week with a completed workout
  // (previously hardcoded as "6 / 7 days" regardless of actual activity).
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 })
  const weekEnd   = endOfWeek(new Date(),   { weekStartsOn: 1 })
  const daysThisWeek = new Set(
    (workouts ?? [])
      .filter(w => w.completed && w.completedAt &&
        isWithinInterval(new Date(w.completedAt), { start: weekStart, end: weekEnd }))
      .map(w => format(new Date(w.completedAt as string), 'yyyy-MM-dd')),
  ).size

  const summary = [
    { label: 'All-time sessions', value: s?.totalWorkouts ?? 0,                            color: '#C8F135' },
    { label: 'This week',         value: `${daysThisWeek} / 7 days`,                       color: '#2DD882' },
    { label: 'kcal burned',       value: (s?.caloriesBurned ?? 0).toLocaleString(),         color: '#FF6B35' },
  ]

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="label-xs">Achievements</h3>
        <span className="text-xs text-human-muted font-display">
          {achievements?.filter(a => a.earned).length ?? 0}/{achievements?.length ?? 0} earned
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {achievements?.map(a => (
          <div
            key={a.id}
            className={cn(
              'rounded-xl p-3.5 text-center border transition-all duration-200',
              a.earned
                ? 'border-apex-lime/20 bg-apex-lime/8 shadow-glow-sm'
                : 'border-human-border bg-human-surface opacity-40 grayscale',
            )}
          >
            <div className="text-2xl mb-2">{a.emoji}</div>
            <p className="text-xs font-display font-bold text-white leading-tight">{a.label}</p>
            <p className="text-[10px] text-human-muted mt-0.5">{a.desc}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3 pt-4 border-t border-human-border">
        {summary.map(({ label, value, color }) => (
          <div key={label} className="text-center">
            <p className="text-base font-display font-extrabold leading-none" style={{ color }}>
              {value}
            </p>
            <p className="text-[10px] text-human-muted mt-1">{label}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
