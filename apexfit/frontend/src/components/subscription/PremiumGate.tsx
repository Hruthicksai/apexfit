import { useNavigate } from 'react-router-dom'
import { Lock, Crown, Sparkles } from 'lucide-react'
import { useUser } from '@/hooks/useApexData'
import type { ReactNode } from 'react'

interface PremiumGateProps {
  children: ReactNode
  feature?: string
  requiredPlan?: 'PRO' | 'ELITE'
  compact?: boolean
}

const PLAN_RANK: Record<string, number> = { FREE: 0, PRO: 1, ELITE: 2 }

export function PremiumGate({ children, feature = 'this feature', requiredPlan = 'PRO', compact = false }: PremiumGateProps) {
  const { data: user } = useUser()
  const navigate       = useNavigate()
  const userPlan       = user?.plan ?? 'FREE'
  const hasAccess      = PLAN_RANK[userPlan] >= PLAN_RANK[requiredPlan]

  if (hasAccess) return <>{children}</>

  if (compact) {
    return (
      <div
        className="relative cursor-pointer group"
        onClick={() => navigate('/pricing')}
      >
        <div className="opacity-30 pointer-events-none select-none">{children}</div>
        <div className="absolute inset-0 flex items-center justify-center bg-apex-card/80 backdrop-blur-[2px] rounded-xl border border-amber-400/30 transition-all group-hover:bg-apex-card/90">
          <div className="flex items-center gap-2 bg-amber-400/15 border border-amber-400/30 rounded-full px-3 py-1.5">
            <Lock className="w-3 h-3 text-amber-400" />
            <span className="text-xs font-display font-bold text-amber-400">{requiredPlan}+</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="card border-amber-400/20 bg-gradient-to-br from-amber-400/5 to-transparent flex flex-col items-center justify-center py-10 text-center gap-4">
      <div className="w-14 h-14 rounded-2xl bg-amber-400/15 border border-amber-400/25 flex items-center justify-center">
        <Crown className="w-7 h-7 text-amber-400" />
      </div>
      <div>
        <h3 className="font-display font-bold text-white text-base mb-1">
          Unlock {feature}
        </h3>
        <p className="text-apex-muted text-sm max-w-xs">
          Available on the <span className="text-amber-400 font-semibold">{requiredPlan}</span> plan and above.
        </p>
      </div>
      <button
        className="flex items-center gap-2 bg-amber-400 text-black font-display font-bold text-sm px-5 py-2.5 rounded-xl hover:opacity-90 active:scale-95 transition-all"
        onClick={() => navigate('/pricing')}
      >
        <Sparkles className="w-4 h-4" />
        Upgrade to {requiredPlan}
      </button>
      <p className="text-xs text-apex-muted">
        Current plan: <span className="text-white font-medium">{userPlan}</span>
      </p>
    </div>
  )
}
