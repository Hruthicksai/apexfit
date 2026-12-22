export const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api'

export const WORKOUT_TYPES = ['Strength', 'Cardio', 'HIIT', 'Yoga', 'Recovery'] as const
export const INTENSITY_LEVELS = ['Low', 'Moderate', 'High', 'Max'] as const

export const MACRO_TARGETS = {
  protein: 151,
  carbs: 220,
  fats: 65,
  calories: 2200,
} as const

export const COLORS = {
  lime:   '#C8F135',
  accent: '#2DD882',
  orange: '#FF6B35',
  blue:   '#35B8FF',
  pink:   '#FF6B9D',
  muted:  '#445B50',
  border: '#1C2620',
  dark:   '#080C0A',
} as const

export const NAV_ITEMS = [
  { path: '/dashboard', label: 'Dashboard',  icon: 'LayoutDashboard' },
  { path: '/workouts',  label: 'Workouts',   icon: 'Dumbbell' },
  { path: '/progress',  label: 'Progress',   icon: 'TrendingUp' },
  { path: '/nutrition', label: 'Nutrition',  icon: 'Salad' },
  { path: '/coach',     label: 'AI Coach',   icon: 'Bot' },
  { path: '/settings',  label: 'Settings',   icon: 'Settings' },
] as const
