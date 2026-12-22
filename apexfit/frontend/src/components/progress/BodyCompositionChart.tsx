import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from 'recharts'
import { useBodyProgress } from '@/hooks/useApexData'

function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-human-card border border-human-border rounded-xl px-3 py-2.5 shadow-modal text-xs">
      <p className="label-xs mb-2">{label}</p>
      {payload.map((p: any) => (
        <div key={p.name} className="flex justify-between gap-6 mb-0.5" style={{ color: p.stroke }}>
          <span className="text-human-muted">{p.name}</span>
          <span className="font-display font-bold">{p.value}</span>
        </div>
      ))}
    </div>
  )
}

const LINES = [
  { key: 'weight',     name: 'Weight (kg)',  color: '#C8F135' },
  { key: 'muscleMass', name: 'Muscle (kg)',  color: '#2DD882' },
  { key: 'bodyFat',    name: 'Body Fat (%)', color: '#FF6B35' },
]

export function BodyCompositionChart() {
  const { data } = useBodyProgress()

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-5">
        <h3 className="label-xs">6-Week Body Composition</h3>
        <div className="flex items-center gap-4">
          {LINES.map(({ name, color }) => (
            <div key={name} className="flex items-center gap-1.5">
              <div className="w-3 h-0.5 rounded-full" style={{ background: color }} />
              <span className="text-[11px] text-human-muted hidden sm:block">{name}</span>
            </div>
          ))}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={data ?? []} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <defs>
            {LINES.map(({ key, color }) => (
              <linearGradient key={key} id={`grad_${key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor={color} stopOpacity={0.18} />
                <stop offset="95%" stopColor={color} stopOpacity={0}    />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#202E28" vertical={false} />
          <XAxis dataKey="week" axisLine={false} tickLine={false}
                 tick={{ fill: '#6B8A78', fontSize: 11, fontFamily: 'DM Sans' }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6B8A78', fontSize: 10 }} />
          <Tooltip content={<ChartTip />} />
          {LINES.map(({ key, name, color }) => (
            <Area key={key} type="monotone" dataKey={key} name={name}
              stroke={color} strokeWidth={2.5} fill={`url(#grad_${key})`}
              dot={{ fill: color, r: 3.5, strokeWidth: 0 }}
              activeDot={{ r: 5, strokeWidth: 2, stroke: color, fill: '#0E1512' }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
