import { cn } from '@/utils/cn'

interface ProgressBarProps {
  value: number      // 0–100
  color?: string
  size?: 'sm' | 'md' | 'lg'
  animated?: boolean
  className?: string
  label?: string
  sublabel?: string
}

const sizeMap = {
  sm: 'h-1',
  md: 'h-1.5',
  lg: 'h-2',
}

export function ProgressBar({
  value,
  color = '#C8F135',
  size = 'md',
  animated = true,
  className,
  label,
  sublabel,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value))

  return (
    <div className={cn('w-full', className)}>
      {(label || sublabel) && (
        <div className="flex justify-between items-center mb-2">
          {label   && <span className="text-sm text-white font-medium">{label}</span>}
          {sublabel && <span className="text-xs text-apex-muted">{sublabel}</span>}
        </div>
      )}
      <div className={cn('w-full rounded-full bg-apex-border overflow-hidden', sizeMap[size])}>
        <div
          className={cn('h-full rounded-full', animated && 'transition-all duration-1000 ease-out')}
          style={{ width: `${clamped}%`, background: color }}
        />
      </div>
    </div>
  )
}
