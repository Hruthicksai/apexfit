interface Ring { name: string; value: number; color: string }

interface ActivityRingsProps {
  rings: Ring[]
  size?: number
}

export function ActivityRings({ rings, size = 140 }: ActivityRingsProps) {
  const cx = size / 2
  const cy = size / 2
  const radii   = [size * 0.37, size * 0.28, size * 0.19]
  const stroke  = Math.max(7, size * 0.065)

  return (
    <svg
      width={size}
      height={size}
      style={{ filter: 'drop-shadow(0 0 10px rgba(200,241,53,0.12))' }}
    >
      {rings.map((r, i) => {
        const radius = radii[i]
        const circ   = 2 * Math.PI * radius
        const dash   = Math.min(r.value / 100, 1) * circ
        return (
          <g key={r.name}>
            <circle
              cx={cx} cy={cy} r={radius}
              fill="none"
              stroke={`${r.color}18`}
              strokeWidth={stroke}
            />
            <circle
              cx={cx} cy={cy} r={radius}
              fill="none"
              stroke={r.color}
              strokeWidth={stroke}
              strokeDasharray={`${dash} ${circ}`}
              strokeLinecap="round"
              transform={`rotate(-90 ${cx} ${cy})`}
              style={{ transition: 'stroke-dasharray 1.2s cubic-bezier(0.16,1,0.3,1)' }}
            />
          </g>
        )
      })}
    </svg>
  )
}
