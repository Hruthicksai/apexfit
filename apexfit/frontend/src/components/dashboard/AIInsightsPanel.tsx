import { Activity, AlertTriangle, Salad, TrendingUp } from 'lucide-react'
import { useAIInsights } from '@/hooks/useApexData'

const ICONS: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  Activity, AlertTriangle, Salad, TrendingUp,
}

export function AIInsightsPanel() {
  const { data: insights } = useAIInsights()
  if (!insights?.length) return null

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="label-xs">AI Coach Insights</h3>
        <span className="text-[10px] text-apex-accent font-display font-bold bg-apex-accent/10 px-2 py-0.5 rounded-md border border-apex-accent/20">
          LIVE
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {insights.map(ins => {
          const Icon = ICONS[ins.icon] ?? Activity
          return (
            <div
              key={ins.id}
              className="card-surface p-3.5 rounded-xl"
              style={{ borderLeft: `3px solid ${ins.color}` }}
            >
              <div className="flex items-center gap-2 mb-2">
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: ins.color }} />
                <span className="text-[11px] font-display font-bold flex-1" style={{ color: ins.color }}>
                  {ins.title}
                </span>
                <span className="text-sm font-display font-extrabold text-white shrink-0">{ins.value}</span>
              </div>
              <p className="text-[11px] text-human-muted leading-relaxed">{ins.detail}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
