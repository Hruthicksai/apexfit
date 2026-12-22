import { useNavigate } from 'react-router-dom'
import { Dumbbell, Salad, Activity, AlertTriangle, Database, Crown, Sparkles } from 'lucide-react'
import { CoachChat } from '@/components/coach/CoachChat'
import { FoodPhotoScanner } from '@/components/coach/FoodPhotoScanner'
import { useAIInsights, useUser, useStrengthPRs, useWorkouts, useNutritionToday } from '@/hooks/useApexData'
import { PLANS } from '@/utils/payment'

const PLAN_RANK: Record<string, number> = { FREE: 0, PRO: 1, ELITE: 2 }

export default function CoachPage() {
  const { data: insights  } = useAIInsights()
  const { data: user      } = useUser()
  const { data: prs       } = useStrengthPRs()
  const { data: workouts  } = useWorkouts()
  const { data: nutrition } = useNutritionToday()
  const navigate            = useNavigate()

  const plan      = user?.plan ?? 'FREE'
  const isPro     = PLAN_RANK[plan] >= 1
  const plateau   = prs?.find(p => p.plateau)
  const completed = workouts?.filter(w => w.completed).length ?? 0
  const planData  = PLANS.find(p => p.id === plan) ?? PLANS[0]
  const msgLimit  = planData.limits.aiMessages

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

      {/* ── Chat (left 2/3) ── */}
      <div className="lg:col-span-2">
        {/* Free-plan message-limit banner */}
        {!isPro && (
          <div className="mb-4 flex items-center gap-3 px-4 py-3 rounded-xl border border-amber-400/25 bg-amber-400/8">
            <Crown className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="text-sm text-amber-200 flex-1">
              Free plan: <span className="font-semibold">{msgLimit} messages/day</span>.
              Upgrade for unlimited AI coaching.
            </p>
            <button
              className="text-xs font-display font-bold text-black bg-amber-400 px-3 py-1.5 rounded-lg hover:opacity-90 transition-all shrink-0"
              onClick={() => navigate('/pricing')}
            >
              Upgrade
            </button>
          </div>
        )}
        <CoachChat />
      </div>

      {/* ── Sidebar (right 1/3) ── */}
      <div className="space-y-4">

        {/* AI Food Scanner */}
        <FoodPhotoScanner />

        {/* Profile snapshot */}
        <div className="card">
          <h3 className="label-xs mb-4">Your Profile</h3>
          <div className="space-y-2">
            {[
              { label: 'Weight',   value: `${user?.stats?.weight      ?? 0} kg`  },
              { label: 'Goal',     value: `${user?.stats?.targetWeight ?? 0} kg`  },
              { label: 'Body Fat', value: `${user?.stats?.bodyFat      ?? 0}%`    },
              { label: 'Muscle',   value: `${user?.stats?.muscleMass   ?? 0} kg`  },
              { label: 'Streak',   value: `${user?.stats?.streak       ?? 0} days 🔥` },
              { label: 'Sessions', value: String(user?.stats?.totalWorkouts ?? 0) },
            ].map(({ label, value }) => (
              <div key={label} className="flex justify-between py-1.5 border-b border-human-border last:border-0">
                <span className="text-xs text-human-muted">{label}</span>
                <span className="text-xs font-display font-bold text-white">{value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Context loaded */}
        <div className="card">
          <h3 className="label-xs mb-4">Context Loaded</h3>
          <div className="space-y-2.5">
            {[
              { Icon: Dumbbell,      label: 'Workouts',  value: `${workouts?.length ?? 0} this week`,        color: '#C8F135' },
              { Icon: Activity,      label: 'Completed', value: `${completed} sessions done`,                 color: '#2DD882' },
              { Icon: Salad,         label: 'Calories',  value: `${nutrition?.calories?.consumed ?? 0} today`, color: '#35B8FF' },
              { Icon: AlertTriangle, label: 'Plateaus',  value: plateau ? plateau.lift : 'None detected',     color: plateau ? '#FF6B35' : '#445B50' },
            ].map(({ Icon, label, value, color }) => (
              <div key={label}
                   className="flex items-center gap-2.5 p-2.5 rounded-xl border"
                   style={{ background: `${color}08`, borderColor: `${color}20` }}>
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color }} />
                <div>
                  <p className="text-[10px] text-human-muted font-display uppercase tracking-wider">{label}</p>
                  <p className="text-xs font-display font-bold text-white mt-0.5">{value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live AI insights */}
        {insights && insights.length > 0 && (
          <div className="card">
            <h3 className="label-xs mb-4">Live Insights</h3>
            <div className="space-y-2.5">
              {insights.map(ins => (
                <div key={ins.id} className="card-surface p-3 rounded-xl"
                     style={{ borderLeft: `2px solid ${ins.color}` }}>
                  <div className="flex justify-between items-center mb-1">
                    <p className="text-[11px] font-display font-bold" style={{ color: ins.color }}>{ins.title}</p>
                    <span className="text-[11px] font-bold text-white">{ins.value}</span>
                  </div>
                  <p className="text-[11px] text-human-muted leading-relaxed">{ins.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* RAG architecture badge */}
        <div className="rounded-xl p-3.5 border border-apex-lime/15 bg-apex-lime/5">
          <div className="flex items-center gap-2 mb-1.5">
            <Database className="w-3.5 h-3.5 text-apex-lime" />
            <span className="text-[10px] font-display font-bold text-apex-lime tracking-widest">RAG ARCHITECTURE</span>
          </div>
          <p className="text-[11px] text-human-muted leading-relaxed">
            Your live workouts, meals, PRs and body stats are injected as retrieval context into every AI call.
          </p>
        </div>

        {/* Upgrade nudge for free users */}
        {!isPro && (
          <div className="rounded-xl p-4 border border-amber-400/25 bg-amber-400/6">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-display font-bold text-amber-400">PRO FEATURES</span>
            </div>
            <ul className="space-y-1.5 mb-3">
              {['Unlimited AI messages', 'Custom workout plans', 'Weekly AI report'].map(f => (
                <li key={f} className="flex items-center gap-2 text-xs text-human-muted">
                  <span className="w-1 h-1 rounded-full bg-amber-400 shrink-0" /> {f}
                </li>
              ))}
            </ul>
            <button
              className="w-full py-2 bg-amber-400 text-black font-display font-bold text-xs rounded-lg hover:opacity-90 transition-all"
              onClick={() => navigate('/pricing')}
            >
              Upgrade to Pro →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
