import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, Search, Flame, Crown, Sun, Moon, ChevronDown } from 'lucide-react'
import { useUser } from '@/hooks/useApexData'
import { useTheme } from '@/hooks/useTheme'
import { format } from 'date-fns'
import { cn } from '@/utils/cn'

const PAGE_META: Record<string, { title: string; sub: string }> = {
  '/dashboard': { title: 'Dashboard',  sub: 'Overview'         },
  '/workouts':  { title: 'Workouts',   sub: 'Plan & Track'     },
  '/progress':  { title: 'Progress',   sub: 'Body & Strength'  },
  '/nutrition': { title: 'Nutrition',  sub: "Today's Fuel"     },
  '/coach':     { title: 'AI Coach',   sub: 'RAG-Powered'      },
  '/settings':  { title: 'Settings',   sub: 'Account'          },
  '/profile':   { title: 'Profile',    sub: 'Your Stats'       },
  '/pricing':   { title: 'Upgrade',    sub: 'Plans & Billing'  },
  '/payment':   { title: 'Checkout',   sub: 'Secure Payment'   },
}

export default function Header() {
  const location         = useLocation()
  const navigate         = useNavigate()
  const { data: user }   = useUser()
  const { isDark, toggleTheme } = useTheme()
  const meta             = PAGE_META[location.pathname] ?? { title: 'ApexFit', sub: '' }
  const today            = format(new Date(), 'EEE, MMM d')
  const plan             = user?.plan ?? 'FREE'
  const initials         = (user?.name ?? 'U').split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()

  return (
    <header
      className={cn(
        'fixed top-0 z-30 flex items-center px-6 border-b',
        'glass border-human-border',
        'transition-colors duration-200',
      )}
      style={{
        left: 'var(--sidebar-width)',
        right: 0,
        height: 'var(--header-height)',
      }}
    >
      {/* Page title */}
      <div className="flex-1 min-w-0 flex items-center gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-display font-extrabold text-[15px] text-human-text leading-none">
              {meta.title}
            </h2>
            {meta.sub && (
              <span className="hidden sm:inline text-[10px] font-display font-bold tracking-widest text-human-muted bg-human-surface border border-human-border px-2 py-0.5 rounded-md">
                {meta.sub.toUpperCase()}
              </span>
            )}
          </div>
          <p className="text-[11px] text-human-muted mt-0.5">{today}</p>
        </div>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1.5">

        {/* Search */}
        <button className="hidden md:flex items-center gap-2 bg-human-surface border border-human-border rounded-xl px-3 py-2 text-human-muted hover:text-human-text hover:border-human-muted/40 transition-all duration-150">
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span className="text-xs hidden lg:inline">Search…</span>
          <kbd className="hidden lg:inline text-[10px] bg-human-hover border border-human-border px-1.5 py-0.5 rounded-md ml-3 font-mono">
            ⌘K
          </kbd>
        </button>

        {/* Streak */}
        <div className="flex items-center gap-1.5 bg-human-surface border border-human-border rounded-xl px-3 py-2 select-none">
          <Flame className="w-3.5 h-3.5 text-apex-orange" />
          <span className="text-sm font-display font-extrabold text-human-text">{user?.stats?.streak ?? 0}</span>
          <span className="text-xs text-human-muted hidden sm:inline">streak</span>
        </div>

        {/* ── Theme toggle ─────────────────────────────────────── */}
        <button
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className={cn(
            'relative flex items-center justify-center w-[68px] h-[34px] rounded-full border transition-all duration-300 select-none',
            isDark
              ? 'bg-human-surface border-human-border'
              : 'bg-human-surface border-human-border',
          )}
          title={isDark ? 'Light mode' : 'Dark mode'}
        >
          {/* Track icons */}
          <Sun  className={cn('absolute left-2 w-3.5 h-3.5 transition-all duration-300', isDark  ? 'text-human-muted opacity-50' : 'text-amber-500 opacity-100')} />
          <Moon className={cn('absolute right-2 w-3.5 h-3.5 transition-all duration-300', isDark ? 'text-apex-lime opacity-100' : 'text-human-muted opacity-50')} />

          {/* Sliding thumb */}
          <span
            className={cn(
              'absolute top-[3px] w-[26px] h-[26px] rounded-full shadow-md transition-all duration-300',
              isDark ? 'translate-x-[15px] bg-human-hover border border-apex-lime/30' : '-translate-x-[15px] bg-white border border-amber-200',
            )}
          />
        </button>

        {/* Notifications */}
        <button className="btn-icon relative" title="Notifications">
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-apex-lime animate-pulse-dot" />
        </button>

        {/* Avatar */}
        <button
          onClick={() => navigate('/profile')}
          className={cn(
            'w-9 h-9 rounded-full border-2 flex items-center justify-center',
            'font-display font-black text-sm transition-all hover:scale-105 ml-1',
            plan === 'ELITE' ? 'border-amber-400/50 text-amber-400 bg-amber-400/15' :
            plan === 'PRO'   ? 'border-apex-lime/40 text-apex-lime bg-apex-lime/15' :
                               'border-human-border text-apex-lime bg-human-surface',
          )}
          title="View profile"
        >
          {initials}
        </button>

        {/* Upgrade CTA */}
        {plan === 'FREE' && (
          <button
            onClick={() => navigate('/pricing')}
            className="hidden lg:flex items-center gap-1.5 bg-amber-400/12 border border-amber-400/30 text-amber-500 dark:text-amber-400 text-xs font-display font-bold px-3 py-2 rounded-xl hover:bg-amber-400/20 transition-colors ml-1"
          >
            <Crown className="w-3.5 h-3.5" /> Upgrade
          </button>
        )}
      </div>
    </header>
  )
}
