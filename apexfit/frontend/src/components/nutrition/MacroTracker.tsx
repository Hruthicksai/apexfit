import { ProgressBar } from '@/components/ui/ProgressBar'

interface MacroTrackerProps {
  protein: { consumed: number; target: number }
  carbs:   { consumed: number; target: number }
  fats:    { consumed: number; target: number }
}

const MACROS = [
  { key: 'protein' as const, label: 'Protein',      color: '#FF6B9D', unit: 'g', emoji: '🥩' },
  { key: 'carbs'   as const, label: 'Carbohydrates', color: '#C8F135', unit: 'g', emoji: '🌾' },
  { key: 'fats'    as const, label: 'Fats',          color: '#FF6B35', unit: 'g', emoji: '🥑' },
]

export function MacroTracker({ protein, carbs, fats }: MacroTrackerProps) {
  const values = { protein, carbs, fats }

  return (
    <div className="card">
      <h3 className="label-xs mb-5">Macros</h3>
      <div className="space-y-5">
        {MACROS.map(({ key, label, color, emoji }) => {
          const { consumed, target } = values[key]
          const pct = Math.round((consumed / Math.max(target, 1)) * 100)
          return (
            <div key={key}>
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-base leading-none">{emoji}</span>
                  <span className="text-sm font-medium text-white">{label}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-display font-bold" style={{ color }}>
                    {consumed}g
                  </span>
                  <span className="text-xs text-apex-muted">/ {target}g</span>
                  <span
                    className="text-[10px] font-display font-bold px-1.5 py-0.5 rounded-md border"
                    style={{ color, background: `${color}12`, borderColor: `${color}25` }}
                  >
                    {pct}%
                  </span>
                </div>
              </div>
              <ProgressBar value={pct} color={color} size="md" />
            </div>
          )
        })}
      </div>
    </div>
  )
}
