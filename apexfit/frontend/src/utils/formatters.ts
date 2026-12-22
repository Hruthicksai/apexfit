export const fmt = {
  number: (n: number, decimals = 0) =>
    new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n),
  kg: (n: number) => `${n.toFixed(1)} kg`,
  percent: (n: number) => `${Math.round(n)}%`,
  duration: (minutes: number) => {
    if (minutes < 60) return `${minutes}m`
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return m > 0 ? `${h}h ${m}m` : `${h}h`
  },
  calories: (n: number) => `${Math.round(n)} kcal`,
  date: (d: Date | string) =>
    new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  time: (d: Date | string) =>
    new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
}
