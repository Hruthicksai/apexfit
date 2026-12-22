import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from 'recharts'
import { useWeeklyActivity } from '@/hooks/useApexData'

function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-apex-card border border-apex-border rounded-xl p-3 text-xs">
      <p className="label-xs mb-1.5">{label}</p>
      <p className="font-display font-bold text-apex-lime">{payload[0]?.value} min</p>
    </div>
  )
}

export function WorkoutVolumeChart() {
  const { data } = useWeeklyActivity()

  return (
    <div className="card">
      <h3 className="label-xs mb-5">Workout Duration This Week</h3>
      <ResponsiveContainer width="100%" height={140}>
        <AreaChart data={data ?? []} margin={{ top: 4, right: 0, left: -24, bottom: 0 }}>
          <defs>
            <linearGradient id="volGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%"  stopColor="#C8F135" stopOpacity={0.2} />
              <stop offset="95%" stopColor="#C8F135" stopOpacity={0}   />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1C2620" vertical={false} />
          <XAxis
            dataKey="day"
            axisLine={false} tickLine={false}
            tick={{ fill: '#445B50', fontSize: 11, fontFamily: 'DM Sans' }}
          />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: '#445B50', fontSize: 10 }} />
          <Tooltip content={<ChartTip />} cursor={{ stroke: '#C8F13530', strokeWidth: 1 }} />
          <Area
            type="monotone"
            dataKey="workout"
            name="Duration"
            stroke="#C8F135"
            strokeWidth={2}
            fill="url(#volGrad)"
            dot={false}
            activeDot={{ r: 5, fill: '#C8F135', strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
