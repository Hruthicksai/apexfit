import { cn } from '@/utils/cn'

interface StatCardProps {
  label: string
  value: string | number
  unit?: string
  change?: string
  changeDir?: 'up' | 'down' | 'neutral'
  accentColor?: string
  className?: string
}

export function StatCard({
  label, value, unit, change, changeDir = 'neutral', accentColor, className,
}: StatCardProps) {
  const changeColor =
    changeDir === 'up'   ? 'text-apex-accent' :
    changeDir === 'down' ? 'text-red-400'      : 'text-human-muted'

  return (
    <div className={cn('card relative overflow-hidden', className)}>
      <div
        className="absolute top-0 right-0 w-20 h-20 rounded-bl-[2.5rem] opacity-[0.07]"
        style={{ background: accentColor }}
      />
      <p className="label-xs mb-3">{label}</p>
      <div className="flex items-baseline gap-1.5">
        <span
          className="text-2xl font-display font-extrabold leading-none"
          style={accentColor ? { color: accentColor } : { color: 'white' }}
        >
          {value}
        </span>
        {unit && <span className="text-sm text-human-muted">{unit}</span>}
      </div>
      {change && <p className={cn('text-xs mt-2', changeColor)}>{change}</p>}
    </div>
  )
}
