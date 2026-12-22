import { useState } from 'react'
import { CheckCircle2, Dumbbell, Drumstick, UtensilsCrossed, BatteryCharging, Sparkles, Moon } from 'lucide-react'
import { useDailyBriefing, useUser } from '@/hooks/useApexData'
import { RecommendedWorkoutModal } from '@/components/dashboard/RecommendedWorkoutModal'

function greetingPrefix(timeOfDay: 'morning' | 'afternoon' | 'evening') {
  return timeOfDay === 'morning' ? 'Good morning' : timeOfDay === 'afternoon' ? 'Good afternoon' : 'Good evening'
}

function recoveryColor(score: number) {
  if (score >= 7.5) return '#2DD882'
  if (score >= 5)   return '#C8F135'
  return '#FF6B35'
}

export function DailyBriefingCard() {
  const { data: user } = useUser()
  const { data: briefing, isLoading } = useDailyBriefing()
  const [showWorkoutModal, setShowWorkoutModal] = useState(false)

  const firstName = (user?.name ?? 'Athlete').split(' ')[0]

  if (isLoading || !briefing) {
    return (
      <div className="card animate-pulse">
        <div className="h-4 w-40 bg-apex-surface rounded mb-4" />
        <div className="h-16 bg-apex-surface rounded" />
      </div>
    )
  }

  const { yesterday, today } = briefing

  return (
    <div className="card">
      <h2 className="font-display font-extrabold text-xl text-white tracking-tight mb-4">
        {greetingPrefix(briefing.timeOfDay)}, {firstName}.
      </h2>

      <div className="grid sm:grid-cols-2 gap-4">
        {/* Yesterday */}
        <div className="rounded-xl border border-apex-border/60 p-4">
          <p className="label-xs mb-2.5">Yesterday</p>
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${yesterday.workoutName ? 'text-apex-lime' : 'text-apex-muted'}`} />
              <span className={yesterday.workoutName ? 'text-white' : 'text-apex-muted'}>
                {yesterday.workoutName ?? 'No workout logged'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Drumstick className={`w-4 h-4 shrink-0 ${yesterday.proteinG > 0 ? 'text-apex-lime' : 'text-apex-muted'}`} />
              <span className={yesterday.proteinG > 0 ? 'text-white' : 'text-apex-muted'}>
                {yesterday.proteinG > 0 ? `${yesterday.proteinG}g protein` : 'No meals logged'}
              </span>
            </div>
          </div>
        </div>

        {/* Today */}
        <div className="rounded-xl border border-apex-border/60 p-4">
          <p className="label-xs mb-2.5">Today</p>
          <div className="space-y-2.5 text-sm">
            <div className="flex items-start gap-2">
              {today.recommendedFocus.toUpperCase() === 'REST DAY'
                ? <Moon className="w-4 h-4 shrink-0 text-apex-lime mt-0.5" />
                : <Dumbbell className="w-4 h-4 shrink-0 text-apex-lime mt-0.5" />}
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-white leading-tight">{today.recommendedFocus}</p>
                  <button
                    onClick={() => setShowWorkoutModal(true)}
                    className="flex items-center gap-1 text-[10px] font-display font-semibold text-apex-lime hover:opacity-80 transition-opacity shrink-0"
                  >
                    <Sparkles className="w-3 h-3" /> {today.recommendedFocus.toUpperCase() === 'REST DAY' ? 'View' : 'Generate'}
                  </button>
                </div>
                <p className="text-[10px] text-apex-muted">
                  {today.recommendedFocus.toUpperCase() === 'REST DAY' ? 'Recovery day' : 'Recommended focus'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Drumstick className="w-4 h-4 shrink-0 text-apex-lime mt-0.5" />
              <div>
                <p className="text-white leading-tight">{today.proteinRemainingG}g remaining</p>
                <p className="text-[10px] text-apex-muted">Protein target</p>
              </div>
            </div>

            {today.suggestedDinner && (
              <div className="flex items-start gap-2">
                <UtensilsCrossed className="w-4 h-4 shrink-0 text-apex-lime mt-0.5" />
                <div>
                  <p className="text-white leading-tight capitalize">
                    {today.suggestedDinner.grams}g {today.suggestedDinner.text}
                  </p>
                  <p className="text-[10px] text-apex-muted">Suggested dinner</p>
                </div>
              </div>
            )}

            <div className="flex items-start gap-2">
              <BatteryCharging className="w-4 h-4 shrink-0 mt-0.5" style={{ color: recoveryColor(today.recoveryScore) }} />
              <div>
                <p className="text-white leading-tight">{today.recoveryScore}/10</p>
                <p className="text-[10px] text-apex-muted">{today.recoveryNote}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <RecommendedWorkoutModal
        open={showWorkoutModal}
        onClose={() => setShowWorkoutModal(false)}
        focus={today.recommendedFocus}
      />
    </div>
  )
}
