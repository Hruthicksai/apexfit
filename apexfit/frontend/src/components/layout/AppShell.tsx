import type { ReactNode } from 'react'
import Sidebar from './Sidebar'
import Header  from './Header'
import { useTheme } from '@/hooks/useTheme'

export default function AppShell({ children }: { children: ReactNode }) {
  // useTheme keeps the `dark` class on <html> in sync — calling it here
  // ensures the theme is active for the entire authenticated shell
  useTheme()

  return (
    <div className="min-h-screen bg-human-bg transition-colors duration-200">
      <Sidebar />
      <Header />
      <main
        className="min-h-screen"
        style={{
          marginLeft: 'var(--sidebar-width)',
          paddingTop: 'var(--header-height)',
        }}
      >
        {/* Subtle decorative radial — lime tint in top-right, visible in both modes */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-0"
          style={{
            marginLeft: 'var(--sidebar-width)',
            background:
              'radial-gradient(ellipse 60% 40% at 70% 0%, rgba(200,241,53,0.04) 0%, transparent 55%),' +
              'radial-gradient(ellipse 40% 50% at 10% 100%, rgba(45,216,130,0.025) 0%, transparent 50%)',
          }}
        />
        <div className="relative z-10 p-6 max-w-[1240px] animate-slide-up">
          {children}
        </div>
      </main>
    </div>
  )
}
