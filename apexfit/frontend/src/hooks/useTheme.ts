import { useState, useEffect, useCallback } from 'react'

export type Theme = 'dark' | 'light'

const STORAGE_KEY = 'apex_theme'
const DEFAULT: Theme = 'dark'

function applyTheme(theme: Theme) {
  const root = document.documentElement
  // Prevent transition flash during apply
  root.classList.add('no-transition')
  if (theme === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
  // Re-enable transitions after a paint
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.classList.remove('no-transition')
    })
  })
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window === 'undefined') return DEFAULT
    return (localStorage.getItem(STORAGE_KEY) as Theme) ?? DEFAULT
  })

  // Apply on mount and whenever theme changes
  useEffect(() => {
    applyTheme(theme)
    localStorage.setItem(STORAGE_KEY, theme)
  }, [theme])

  const setTheme = useCallback((t: Theme) => setThemeState(t), [])

  const toggleTheme = useCallback(() => {
    setThemeState(prev => prev === 'dark' ? 'light' : 'dark')
  }, [])

  return { theme, setTheme, toggleTheme, isDark: theme === 'dark' }
}
