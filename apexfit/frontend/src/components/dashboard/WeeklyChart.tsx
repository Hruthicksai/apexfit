import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from 'recharts'
import { useWeeklyActivity } from '@/hooks/useApexData'

function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-human-card border border-human-border rounded-xl px-3 py-2.5 shadow-modal text-xs">
      <p className="label-xs mb-2">{label}</p>
      {payload.map((p: any) => (
        <div key={p.name} className="flex justify-between gap-6 mb-0.5" style={{ color: p.fill || p.color }}>
          <span className="text-human-muted">{p.name}</span>
          <span className="font-display font-bold">
            {p.value}{p.name === 'Calories' ? ' kcal' : ' min'}
          </span>
        </div>
      ))}
    </div>
  )
}

export function WeeklyActivityChart() {
  const { data } = useWeeklyActivity()

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-5">
        <h3 className="label-xs">Weekly Activity</h3>
        <div className="flex items-center gap-4">
          {[
            { color: '#C8F135', label: 'Calories' },
            { color: '#2DD882', label: 'Workout min' },
          ].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-1.5">
              <div className="w-2.5 h-2 rounded-sm" style={{ background: color }} />
              <span className="text-xs text-human-muted">{label}</span>
            </div>
          ))}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={160}>
        <BarChart
          data={data ?? []}
          margin={{ top: 0, right: 0, left: -24, bottom: 0 }}
          barGap={3}
          barCategoryGap="28%"
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#202E28" vertical={false} />
          <XAxis
            dataKey="day"
            axisLine={false} tickLine={false}
            tick={{ fill: '#6B8A78', fontSize: 11, fontFamily: 'DM Sans' }}
          />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6B8A78', fontSize: 10 }} />
          <Tooltip content={<ChartTip />} cursor={{ fill: 'rgba(200,241,53,0.05)', radius: 4 }} />
          <Bar dataKey="calories" name="Calories"    fill="#C8F13560" radius={[4, 4, 0, 0]} />
          <Bar dataKey="workout"  name="Workout min" fill="#2DD882"   radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
