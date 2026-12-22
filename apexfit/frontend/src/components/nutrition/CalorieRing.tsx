interface CalorieRingProps {
  consumed: number
  target: number
  size?: number
}

export function CalorieRing({ consumed, target, size = 120 }: CalorieRingProps) {
  const pct  = Math.min(consumed / Math.max(target, 1), 1)
  const r    = size / 2 - 10
  const circ = 2 * Math.PI * r
  const dash = pct * circ
  const cx   = size / 2
  const cy   = size / 2
  const over = consumed > target

  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}
      >
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#1C2620" strokeWidth={10} />
        <circle
          cx={cx} cy={cy} r={r} fill="none"
          stroke={over ? '#FF6B35' : '#C8F135'} strokeWidth={10}
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 1s ease' }}
        />
      </svg>
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
      }}>
        <span style={{
          fontSize: size * 0.2, fontWeight: 800,
          color: over ? '#FF6B35' : '#C8F135',
          fontFamily: 'Syne', lineHeight: 1,
        }}>
          {Math.round(pct * 100)}%
        </span>
        <span style={{ fontSize: size * 0.095, color: '#445B50', fontFamily: 'DM Sans', marginTop: 2 }}>
          of goal
        </span>
      </div>
    </div>
  )
}
