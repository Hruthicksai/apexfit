import { useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Dumbbell, TrendingUp, Salad, Bot,
  Settings, Zap, Crown, Flame, User, Tag,
} from 'lucide-react'
import { cn } from '@/utils/cn'
import { useUser } from '@/hooks/useApexData'

const NAV = [
  { path: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { path: '/workouts',  label: 'Workouts',  Icon: Dumbbell        },
  { path: '/progress',  label: 'Progress',  Icon: TrendingUp      },
  { path: '/nutrition', label: 'Nutrition', Icon: Salad           },
  { path: '/coach',     label: 'AI Coach',  Icon: Bot, ai: true   },
]
const BOTTOM_NAV = [
  { path: '/pricing',  label: 'Upgrade',  Icon: Tag      },
  { path: '/settings', label: 'Settings', Icon: Settings },
]

const PLAN_COLOR: Record<string, string> = {
  FREE: '#5A786C', PRO: '#C8F135', ELITE: '#FFD700',
}

export default function Sidebar() {
  const location       = useLocation()
  const navigate       = useNavigate()
  const { data: user } = useUser()
  const plan           = user?.plan ?? 'FREE'
  const planColor      = PLAN_COLOR[plan] ?? '#5A786C'
  const initials       = (user?.name ?? 'U').split(' ').filter(Boolean).map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()

  return (
    <aside
      className="fixed left-0 top-0 h-screen bg-human-card border-r border-human-border flex flex-col z-40 select-none transition-colors duration-200"
      style={{ width: 'var(--sidebar-width)' }}
    >
      {/* ── Logo ── */}
      <div className="px-5 py-5 border-b border-human-border">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-apex-lime flex items-center justify-center shrink-0 shadow-glow-sm">
            <Zap className="w-5 h-5 text-apex-dark" fill="currentColor" />
          </div>
          <div>
            <h1 className="font-display font-black text-lg leading-none tracking-tight text-human-text">
              APEX<span className="text-apex-lime">FIT</span>
            </h1>
            <p className="text-[9px] text-human-muted font-display tracking-[0.14em] mt-0.5">AI FITNESS PLATFORM</p>
          </div>
        </div>
      </div>

      {/* ── Main nav ── */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        <p className="label-xs px-3 mb-2.5">Main Menu</p>

        {NAV.map(({ path, label, Icon, ai }) => {
          const active = location.pathname === path
          return (
            <button
              key={path}
              onClick={() => navigate(path)}
              className={cn(
                'nav-item',
                active && 'active',
                ai && !active && 'text-apex-lime border border-apex-lime/20 bg-apex-lime/5 hover:bg-apex-lime/10',
                ai && active  && 'text-apex-lime',
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="flex-1 text-left text-[13.5px]">{label}</span>
              {ai && (
                <span className="text-[9px] font-display font-black tracking-widest text-apex-lime bg-apex-lime/12 px-1.5 py-0.5 rounded-md border border-apex-lime/20">
                  AI
                </span>
              )}
            </button>
          )
        })}

        {/* ── Account section ── */}
        <div className="pt-4 mt-3 border-t border-human-border">
          <p className="label-xs px-3 mb-2.5">Account</p>
          {BOTTOM_NAV.map(({ path, label, Icon }) => {
            const active    = location.pathname === path
            const isUpgrade = path === '/pricing'
            return (
              <button
                key={path}
                onClick={() => navigate(path)}
                className={cn(
                  'nav-item',
                  active && 'active',
                  isUpgrade && !active && plan === 'FREE' && 'text-amber-500 dark:text-amber-400 border border-amber-400/20 bg-amber-400/5 hover:bg-amber-400/10',
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="flex-1 text-left text-[13.5px]">{label}</span>
                {isUpgrade && plan === 'FREE' && (
                  <span className="text-[9px] font-display font-bold text-amber-500 dark:text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded-md border border-amber-400/20">
                    PRO
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </nav>

      {/* ── Footer: plan + user ── */}
      <div className="px-4 py-4 border-t border-human-border space-y-2.5">

        {/* Plan pill */}
        <div
          className="rounded-xl px-3 py-2.5 flex items-center justify-between"
          style={{ background: planColor + '12', border: `1px solid ${planColor}28` }}
        >
          <div className="flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5" style={{ color: planColor }} />
            <span className="text-xs font-display font-bold" style={{ color: planColor }}>
              {plan} Plan
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-apex-orange" />
            <span className="text-xs font-display font-bold text-human-text">{user?.stats?.streak ?? 0}</span>
            <span className="text-[11px] text-human-muted">days</span>
          </div>
        </div>

        {/* User row */}
        <button
          onClick={() => navigate('/profile')}
          className="w-full flex items-center gap-3 hover:bg-human-surface rounded-xl px-2 py-2 -mx-2 transition-colors"
        >
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-apex-lime/25 to-apex-accent/15 border border-apex-lime/25 flex items-center justify-center font-display font-black text-xs text-apex-lime shrink-0">
            {initials}
          </div>
          <div className="min-w-0 text-left flex-1">
            <p className="text-[13px] font-display font-semibold text-human-text truncate leading-tight">
              {user?.name ?? 'Loading…'}
            </p>
            <p className="text-[11px] text-human-muted truncate">{user?.email ?? ''}</p>
          </div>
          <User className="w-3.5 h-3.5 text-human-muted shrink-0" />
        </button>
      </div>
    </aside>
  )
}
