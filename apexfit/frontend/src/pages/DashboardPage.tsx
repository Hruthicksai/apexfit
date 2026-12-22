import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Flame, Crown, Sparkles, Calendar, TrendingDown, TrendingUp } from 'lucide-react'
import { StatCard }            from '@/components/ui/StatCard'
import { ActivityRings }       from '@/components/dashboard/ActivityRings'
import { AIInsightsPanel }     from '@/components/dashboard/AIInsightsPanel'
import { WeeklyActivityChart } from '@/components/dashboard/WeeklyChart'
import { DailyBriefingCard }   from '@/components/dashboard/DailyBriefingCard'
import { QuickLog }            from '@/components/dashboard/QuickLog'
import { PremiumGate }         from '@/components/subscription/PremiumGate'
import { useDashboardStats, useUser } from '@/hooks/useApexData'
import { fmt } from '@/utils/formatters'

function getGreeting(name: string) {
  const h      = new Date().getHours()
  const prefix = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
  return `${prefix}, ${name.split(' ')[0]} 👋`
}

// Small trend indicator shown under each stat card
function Trend({ value, unit, positive }: { value: string; unit?: string; positive: boolean }) {
  const Icon = positive ? TrendingUp : TrendingDown
  return (
    <div className={`flex items-center gap-1 text-xs mt-1.5 ${positive ? 'text-apex-accent' : 'text-apex-orange'}`}>
      <Icon className="w-3 h-3" />
      <span>{value}{unit}</span>
      <span className="text-human-muted">this week</span>
    </div>
  )
}

export default function DashboardPage() {
  const { data: stats, isLoading } = useDashboardStats()
  const { data: user }             = useUser()
  const navigate                   = useNavigate()
  const plan                       = user?.plan ?? 'FREE'

  const rings = useMemo(() => [
    { name: 'Training',  value: stats?.rings.training  ?? 0, color: '#C8F135' },
    { name: 'Nutrition', value: stats?.rings.nutrition ?? 0, color: '#2DD882' },
    { name: 'Recovery',  value: stats?.rings.recovery  ?? 0, color: '#35B8FF' },
  ], [stats])

  // Show "no data" state only for users who have NEVER logged anything —
  // uses lifetime totalWorkouts (from useUser), not the now-weekly
  // stats.caloriesBurned, so a returning user who simply had a quiet week
  // doesn't wrongly see "log your first workout."
  const hasData     = (user?.stats?.totalWorkouts ?? 0) > 0
  const weightDelta = user?.stats?.weight && user?.stats?.targetWeight
    ? (user.stats.weight - user.stats.targetWeight).toFixed(1)
    : null

  return (
    <div className="space-y-5 animate-slide-up">

      {/* ── Page header ── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-white tracking-tight">
            {getGreeting(user?.name ?? 'Athlete')}
          </h1>
          <p className="text-human-muted text-sm mt-1">
            {isLoading
              ? 'Loading your stats…'
              : hasData
                ? 'Here\'s your real-time performance overview.'
                : 'Start logging to see your real data here.'}
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Streak badge */}
          <div className="flex items-center gap-2 bg-apex-lime/10 border border-apex-lime/20 rounded-xl px-4 py-2.5">
            <Flame className="w-4 h-4 text-apex-lime" />
            <span className="font-display font-extrabold text-apex-lime text-lg leading-none">
              {user?.stats?.streak ?? 0}
            </span>
            <div>
              <span className="text-human-muted text-sm">day streak</span>
              <p className="text-[10px] text-human-muted leading-none mt-0.5">
                Log a workout to extend
              </p>
            </div>
          </div>

          {/* Quick log CTA — the main data entry point */}
          <QuickLog />

          {/* Upgrade nudge */}
          {plan === 'FREE' && (
            <button
              className="hidden sm:flex items-center gap-2 bg-amber-400/12 border border-amber-400/25
                         text-amber-400 text-sm font-display font-bold px-4 py-2.5 rounded-xl
                         hover:bg-amber-400/20 transition-colors"
              onClick={() => navigate('/pricing')}
            >
              <Crown className="w-4 h-4" /> Upgrade
            </button>
          )}
        </div>
      </div>

      {/* ── Empty state nudge ── */}
      {!hasData && !isLoading && (
        <div className="card border-apex-lime/20 bg-apex-lime/5">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="w-10 h-10 bg-apex-lime/15 rounded-xl flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5 text-apex-lime" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display font-bold text-white">Log your first workout to see live stats</p>
              <p className="text-sm text-human-muted mt-0.5">
                Calories burned, active minutes, streak and heart rate all update automatically when you log.
              </p>
            </div>
            <QuickLog />
          </div>
        </div>
      )}

      {/* ── Rings + Stat cards ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Activity rings */}
        <div className="card flex flex-col gap-4">
          <h3 className="label-xs">Daily Rings</h3>
          <div className="flex items-center gap-6">
            <ActivityRings rings={rings} size={145} />
            <div className="space-y-3">
              {rings.map(r => (
                <div key={r.name} className="flex items-center gap-2.5">
                  <div className="w-2 h-2 rounded-full shrink-0" style={{ background: r.color }} />
                  <span className="text-xs text-human-muted w-16">{r.name}</span>
                  <span className="text-sm font-display font-extrabold" style={{ color: r.color }}>
                    {r.value}%
                  </span>
                </div>
              ))}
            </div>
          </div>
          <p className="text-[10px] text-human-muted text-center">
            Rings update when you log workouts & nutrition
          </p>
        </div>

        {/* Four stat cards — all scoped to THIS WEEK (last 7 days), not all-time */}
        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="card relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 rounded-bl-[2.5rem] opacity-[0.07]"
                 style={{ background: '#FF6B35' }} />
            <p className="label-xs mb-3">Calories Burned</p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-display font-extrabold" style={{ color: '#FF6B35' }}>
                {fmt.number(stats?.caloriesBurned ?? 0)}
              </span>
              <span className="text-sm text-human-muted">kcal</span>
            </div>
            <p className="text-[10px] text-human-muted mt-2">This week</p>
          </div>

          <div className="card relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 rounded-bl-[2.5rem] opacity-[0.07]"
                 style={{ background: '#C8F135' }} />
            <p className="label-xs mb-3">Active Minutes</p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-display font-extrabold" style={{ color: '#C8F135' }}>
                {fmt.number(stats?.activeMinutes ?? 0)}
              </span>
              <span className="text-sm text-human-muted">min</span>
            </div>
            <p className="text-[10px] text-human-muted mt-2">This week</p>
          </div>

          <div className="card relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 rounded-bl-[2.5rem] opacity-[0.07]"
                 style={{ background: '#2DD882' }} />
            <p className="label-xs mb-3">Sessions</p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-display font-extrabold" style={{ color: '#2DD882' }}>
                {stats?.sessions ?? 0}
              </span>
              <span className="text-sm text-human-muted">this week</span>
            </div>
            <p className="text-[10px] text-human-muted mt-2">Workouts completed</p>
          </div>

          <div className="card relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 rounded-bl-[2.5rem] opacity-[0.07]"
                 style={{ background: '#FF6B9D' }} />
            <p className="label-xs mb-3">Avg Heart Rate</p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-display font-extrabold" style={{ color: '#FF6B9D' }}>
                {stats?.avgHeartRate ?? 0}
              </span>
              <span className="text-sm text-human-muted">bpm</span>
            </div>
            <p className="text-[10px] text-human-muted mt-2">
              {stats?.avgHeartRate ? 'This week' : 'Log HR to see data'}
            </p>
          </div>
        </div>
      </div>

      {/* ── Current weight strip ── */}
      {user?.stats?.weight ? (
        <div className="card flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div>
              <p className="label-xs mb-1">Current Weight</p>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-display font-extrabold text-white">
                  {user.stats.weight}
                </span>
                <span className="text-human-muted">kg</span>
                {weightDelta && (
                  <span className={`text-sm font-display font-bold ${Number(weightDelta) > 0 ? 'text-apex-orange' : 'text-apex-accent'}`}>
                    {Number(weightDelta) > 0 ? '+' : ''}{weightDelta} kg to target
                  </span>
                )}
              </div>
            </div>
            <div className="h-10 w-px bg-human-border" />
            <div>
              <p className="label-xs mb-1">Body Fat</p>
              <span className="text-xl font-display font-bold text-white">
                {user.stats.bodyFat ? `${user.stats.bodyFat}%` : '—'}
              </span>
            </div>
            <div className="h-10 w-px bg-human-border" />
            <div>
              <p className="label-xs mb-1">Muscle Mass</p>
              <span className="text-xl font-display font-bold text-white">
                {user.stats.muscleMass ? `${user.stats.muscleMass} kg` : '—'}
              </span>
            </div>
          </div>
          {/* Quick update button */}
          <QuickLog />
        </div>
      ) : null}

      <AIInsightsPanel />
      <WeeklyActivityChart />
      <DailyBriefingCard />

      {/* Premium upsell for free users */}
      {plan === 'FREE' && (
        <div className="card border-amber-400/20 bg-gradient-to-r from-amber-400/6 to-transparent">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <Sparkles className="w-7 h-7 text-amber-400 shrink-0" />
              <div>
                <p className="font-display font-bold text-white">Unlock Advanced Analytics</p>
                <p className="text-sm text-human-muted">
                  Body composition charts, weekly AI report, custom workout plans.
                </p>
              </div>
            </div>
            <button
              className="shrink-0 px-5 py-2.5 bg-amber-400 text-black font-display font-bold text-sm rounded-xl hover:opacity-90 transition-all"
              onClick={() => navigate('/pricing')}
            >
              Upgrade to Pro
            </button>
          </div>
        </div>
      )}
    </div>
  )
}