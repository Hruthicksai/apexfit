import { useNavigate } from 'react-router-dom'
import { Settings, Crown, Flame, Dumbbell, Calendar, Target, Scale, Activity, Trophy, Edit } from 'lucide-react'
import { useUser, useAchievements, useStrengthPRs, useWorkouts } from '@/hooks/useApexData'
import { fmt } from '@/utils/formatters'
import { cn } from '@/utils/cn'
import { PLANS } from '@/utils/payment'

export default function ProfilePage() {
  const navigate              = useNavigate()
  const { data: user }        = useUser()
  const { data: achievements }= useAchievements()
  const { data: prs }         = useStrengthPRs()
  const { data: workouts }    = useWorkouts()
  const s                     = user?.stats

  const plan        = PLANS.find(p => p.id === (user?.plan ?? 'FREE')) ?? PLANS[0]
  const isPro       = user?.plan === 'PRO' || user?.plan === 'ELITE'
  const completedWk = workouts?.filter(w => w.completed).length ?? 0
  const initials    = (user?.name ?? 'U').split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()

  const bodyStats = [
    { label: 'Height',       value: s?.height      ? `${s.height} cm`       : '—',         icon: Activity  },
    { label: 'Weight',       value: s?.weight       ? `${s.weight} kg`       : '—',         icon: Scale     },
    { label: 'Body Fat',     value: s?.bodyFat      ? `${s.bodyFat}%`        : '—',         icon: Target    },
    { label: 'Muscle Mass',  value: s?.muscleMass   ? `${s.muscleMass} kg`   : '—',         icon: Dumbbell  },
    { label: 'Target Wt.',   value: s?.targetWeight ? `${s.targetWeight} kg` : '—',         icon: Target    },
    { label: 'Age',          value: s?.age          ? `${s.age} yrs`         : '—',         icon: Calendar  },
  ]

  const activityStats = [
    { label: 'Total Sessions', value: s?.totalWorkouts ?? 0,           color: '#C8F135', suffix: '' },
    { label: 'Active Minutes', value: fmt.number(s?.activeMinutes ?? 0), color: '#2DD882', suffix: ' min' },
    { label: 'Calories Burned',value: fmt.number(s?.caloriesBurned ?? 0), color: '#FF6B35', suffix: ' kcal' },
    { label: 'Current Streak', value: s?.streak ?? 0,                  color: '#35B8FF', suffix: ' days' },
  ]

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Profile hero */}
      <div className="card relative overflow-hidden"
           style={{ background: 'linear-gradient(135deg, rgba(200,241,53,0.06) 0%, transparent 50%)' }}>
        <div className="flex items-start gap-5">
          {/* Avatar */}
          <div className="relative shrink-0">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-apex-lime/30 to-apex-accent/20 border-2 border-apex-lime/30 flex items-center justify-center font-display font-black text-2xl text-apex-lime">
              {initials}
            </div>
            <div className={cn(
              'absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-lg flex items-center justify-center border-2 border-apex-card',
              isPro ? 'bg-amber-400' : 'bg-apex-surface'
            )}>
              <Crown className={cn('w-3.5 h-3.5', isPro ? 'text-black' : 'text-apex-muted')} />
            </div>
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="font-display font-black text-2xl text-white">{user?.name ?? '—'}</h1>
              <span
                className="text-xs font-display font-black px-2.5 py-1 rounded-full border"
                style={{ color: plan.color, background: plan.color + '15', borderColor: plan.color + '40' }}
              >
                {plan.name.toUpperCase()}
              </span>
            </div>
            <p className="text-apex-muted text-sm mb-3">{user?.email}</p>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 bg-apex-surface border border-apex-border rounded-full px-3 py-1">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                <span className="text-xs font-display font-bold text-white">{s?.streak ?? 0} day streak</span>
              </div>
              <div className="flex items-center gap-1.5 bg-apex-surface border border-apex-border rounded-full px-3 py-1">
                <Dumbbell className="w-3.5 h-3.5 text-apex-lime" />
                <span className="text-xs font-display font-bold text-white">{s?.totalWorkouts ?? 0} workouts</span>
              </div>
            </div>
          </div>

          {/* Edit */}
          <button
            className="btn-ghost flex items-center gap-2 text-sm border border-apex-border rounded-xl shrink-0"
            onClick={() => navigate('/settings')}
          >
            <Edit className="w-4 h-4" /> Edit
          </button>
        </div>
      </div>

      {/* Activity stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {activityStats.map(({ label, value, color, suffix }) => (
          <div key={label} className="card text-center py-4">
            <p className="text-2xl font-display font-black leading-none mb-1" style={{ color }}>
              {value}{suffix}
            </p>
            <p className="text-xs text-apex-muted">{label}</p>
          </div>
        ))}
      </div>

      {/* Body stats */}
      <div className="card">
        <div className="flex items-center justify-between mb-5">
          <h3 className="label-xs flex items-center gap-2"><Scale className="w-3.5 h-3.5" /> Body Stats</h3>
          <button className="text-xs text-apex-lime hover:underline flex items-center gap-1" onClick={() => navigate('/settings')}>
            <Settings className="w-3.5 h-3.5" /> Update
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {bodyStats.map(({ label, value, icon: Icon }) => (
            <div key={label} className="card-surface rounded-xl p-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-apex-lime/10 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-apex-lime" />
              </div>
              <div>
                <p className="text-[10px] text-apex-muted font-display uppercase tracking-wider">{label}</p>
                <p className="text-sm font-display font-bold text-white mt-0.5">{value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Achievements */}
      <div className="card">
        <div className="flex items-center gap-2 mb-5">
          <Trophy className="w-4 h-4 text-amber-400" />
          <h3 className="label-xs">Achievements</h3>
          <span className="text-xs text-apex-muted ml-auto">
            {achievements?.filter(a => a.earned).length ?? 0} / {achievements?.length ?? 0} earned
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {achievements?.map(a => (
            <div
              key={a.id}
              className={cn(
                'rounded-xl p-4 text-center border transition-all',
                a.earned
                  ? 'bg-apex-lime/8 border-apex-lime/25 shadow-sm'
                  : 'bg-apex-surface border-apex-border opacity-40 grayscale'
              )}
            >
              <div className="text-3xl mb-2">{a.emoji}</div>
              <p className="text-xs font-display font-bold text-white leading-tight">{a.label}</p>
              <p className="text-[10px] text-apex-muted mt-1">{a.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Strength PRs */}
      {prs && prs.length > 0 && (
        <div className="card">
          <h3 className="label-xs mb-5">Strength PRs</h3>
          <div className="space-y-3">
            {prs.map(pr => (
              <div key={pr.lift} className="flex items-center gap-3">
                <span className="text-sm font-medium text-white w-28 shrink-0">{pr.lift}</span>
                <div className="flex-1 h-2 rounded-full bg-apex-border overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-1000"
                    style={{
                      width: `${pr.pct}%`,
                      background: pr.plateau ? '#FF6B35' : '#C8F135',
                    }}
                  />
                </div>
                <span className="text-sm font-display font-bold text-white w-20 text-right">{pr.current} kg</span>
                {pr.plateau && (
                  <span className="text-[9px] font-bold text-orange-400 bg-orange-400/10 px-1.5 py-0.5 rounded-md border border-orange-400/20 shrink-0">PLATEAU</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Plan upgrade */}
      {!isPro && (
        <div className="card border-amber-400/25 bg-gradient-to-r from-amber-400/8 to-transparent">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <Crown className="w-8 h-8 text-amber-400 shrink-0" />
              <div>
                <p className="font-display font-bold text-white">You're on the Free plan</p>
                <p className="text-sm text-apex-muted">Upgrade to Pro for unlimited AI coaching, advanced charts & more.</p>
              </div>
            </div>
            <button
              className="shrink-0 px-5 py-2.5 rounded-xl bg-amber-400 text-black font-display font-bold text-sm hover:opacity-90 active:scale-95 transition-all"
              onClick={() => navigate('/pricing')}
            >
              Upgrade Now
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
