interface TooltipProps {
  active?:  boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?:   string
  unit?:    string
}

export function ChartTooltip({ active, payload, label, unit = '' }: TooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-apex-card border border-apex-border rounded-xl px-3 py-2.5 shadow-xl">
      <p className="label-xs mb-2">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="text-xs font-display font-bold flex justify-between gap-4" style={{ color: p.color }}>
          <span className="text-apex-muted font-normal">{p.name}</span>
          <span>{p.value}{unit}</span>
        </p>
      ))}
    </div>
  )
}
