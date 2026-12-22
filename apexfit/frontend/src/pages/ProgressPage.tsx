import { StatCard }              from '@/components/ui/StatCard'
import { BodyCompositionChart }  from '@/components/progress/BodyCompositionChart'
import { StrengthPRsPanel }      from '@/components/progress/StrengthPRsPanel'
import { PremiumGate }           from '@/components/subscription/PremiumGate'
import { useUser }               from '@/hooks/useApexData'
import { fmt }                   from '@/utils/formatters'

export default function ProgressPage() {
  const { data: user } = useUser()
  const s  = user?.stats
  const kg = (s?.weight ?? 0) - (s?.targetWeight ?? 0)
  const toGoLabel = kg > 0 ? `${kg.toFixed(1)} kg to goal` : kg < 0 ? `${Math.abs(kg).toFixed(1)} kg over goal` : 'Goal reached! 🎉'

  return (
    <div className="space-y-5 animate-slide-up">
      <div>
        <h1 className="font-display font-extrabold text-2xl text-white tracking-tight">Progress</h1>
        <p className="text-human-muted text-sm mt-1">Body composition & strength — 6-week snapshot</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Current Weight"  value={s?.weight      ?? 0}      unit="kg"  accentColor="#C8F135" change={toGoLabel} changeDir="up" />
        <StatCard label="Body Fat"        value={`${s?.bodyFat      ?? 0}%`} unit=""   accentColor="#FF6B35" />
        <StatCard label="Muscle Mass"     value={`${s?.muscleMass   ?? 0}`}  unit="kg" accentColor="#2DD882" />
        <StatCard label="Target Weight"   value={`${s?.targetWeight ?? 0}`}  unit="kg" accentColor="#35B8FF" />
      </div>

      {/* Body composition chart — PRO feature */}
      <PremiumGate feature="Body Composition Charts" requiredPlan="PRO">
        <BodyCompositionChart />
      </PremiumGate>

      <StrengthPRsPanel />
    </div>
  )
}
