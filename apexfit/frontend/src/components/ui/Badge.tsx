import { cn } from '@/utils/cn'

type BadgeVariant = 'lime' | 'accent' | 'orange' | 'blue' | 'pink' | 'muted' | 'danger' | 'gold'

const variantMap: Record<BadgeVariant, string> = {
  lime:   'bg-apex-lime/10   text-apex-lime   border border-apex-lime/20',
  accent: 'bg-apex-accent/10 text-apex-accent border border-apex-accent/20',
  orange: 'bg-apex-orange/10 text-apex-orange border border-apex-orange/20',
  blue:   'bg-apex-blue/10   text-apex-blue   border border-apex-blue/20',
  pink:   'bg-apex-pink/10   text-apex-pink   border border-apex-pink/20',
  muted:  'bg-human-surface  text-human-muted border border-human-border',
  danger: 'bg-red-900/20     text-red-400     border border-red-900/40',
  gold:   'bg-amber-400/12   text-amber-400   border border-amber-400/30',
}

interface BadgeProps {
  label: string
  variant?: BadgeVariant
  className?: string
}

export function Badge({ label, variant = 'muted', className }: BadgeProps) {
  return (
    <span className={cn('badge font-display text-[11px] font-bold', variantMap[variant], className)}>
      {label}
    </span>
  )
}

export function IntensityBadge({ level }: { level: string }) {
  const map: Record<string, BadgeVariant> = {
    Max: 'orange', High: 'orange', Medium: 'lime', Moderate: 'lime', Low: 'accent', Recovery: 'blue',
  }
  return <Badge label={level} variant={map[level] ?? 'muted'} />
}

export function TypeBadge({ type }: { type: string }) {
  const map: Record<string, BadgeVariant> = {
    Strength: 'lime', Cardio: 'blue', HIIT: 'orange', Yoga: 'pink', Recovery: 'accent',
  }
  return <Badge label={type} variant={map[type] ?? 'muted'} />
}
