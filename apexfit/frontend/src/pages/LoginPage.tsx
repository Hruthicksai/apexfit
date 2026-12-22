import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Zap, LogIn, Shield, Activity, Brain, TrendingUp, Sun, Moon } from 'lucide-react'
import { authService, unwrap } from '@/services/api'
import { setToken } from '@/utils/session'
import { useQueryClient } from '@tanstack/react-query'
import { useTheme } from '@/hooks/useTheme'
import { cn } from '@/utils/cn'

const FEATURES = [
  { icon: Activity,   text: 'Workout & nutrition tracking'      },
  { icon: Brain,      text: 'AI Coach powered by local LLM + RAG' },
  { icon: TrendingUp, text: 'Body composition analytics'         },
  { icon: Shield,     text: 'Your data, fully private'           },
]

export default function LoginPage({ onLogin }: { onLogin?: () => void }) {
  const [email,    setEmail]    = useState('alex@apexfit.io')
  const [password, setPassword] = useState('password123')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)
  const navigate                = useNavigate()
  const location                = useLocation() as { state?: { from?: { pathname?: string } } }
  const queryClient             = useQueryClient()
  const { isDark, toggleTheme } = useTheme()

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res     = await authService.login(email, password)
      const payload = unwrap(res) as { user: unknown; token: string }
      setToken(payload.token)
      onLogin?.()
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
      await queryClient.invalidateQueries({ queryKey: ['coach', 'daily-briefing'] })
      navigate(location.state?.from?.pathname ?? '/dashboard', { replace: true })
    } catch (err: any) {
      setError(err?.response?.data?.error?.message ?? 'Incorrect email or password.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-bg">
      {/* Theme toggle — top right */}
      <button
        onClick={toggleTheme}
        className="fixed top-4 right-4 btn-icon z-50"
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="auth-card grid grid-cols-1 lg:grid-cols-2 w-full">

        {/* ── Left branding panel ── */}
        <div className="auth-panel-left p-8 lg:p-10 flex flex-col">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-10 h-10 rounded-xl bg-apex-lime flex items-center justify-center shadow-glow-sm">
              <Zap className="w-5 h-5 text-apex-dark" fill="currentColor" />
            </div>
            <div>
              <h1 className="font-display font-black text-xl leading-none text-human-text">
                APEX<span className="text-apex-lime">FIT</span>
              </h1>
              <p className="text-[10px] text-human-muted tracking-widest mt-0.5 font-display">
                AI FITNESS PLATFORM
              </p>
            </div>
          </div>

          <h2 className="font-display font-black text-3xl text-human-text leading-tight mb-3">
            Train smarter.<br />
            <span className="text-gradient-lime">Powered by AI.</span>
          </h2>
          <p className="text-human-muted text-sm leading-relaxed mb-8">
            Every rep, every meal, every milestone — tracked and analysed by your personal AI coach.
          </p>

          <div className="space-y-3.5 mb-auto">
            {FEATURES.map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-apex-lime/15 flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5 text-apex-lime" />
                </div>
                <span className="text-sm text-human-body">{text}</span>
              </div>
            ))}
          </div>

          <div className="mt-8 demo-box">
            <p className="text-[10px] font-display font-bold tracking-widest text-apex-lime mb-2">
              DEMO CREDENTIALS
            </p>
            <p className="text-sm text-human-text font-mono">alex@apexfit.io</p>
            <p className="text-sm text-human-muted font-mono">password123</p>
          </div>
        </div>

        {/* ── Right form panel ── */}
        <div className="p-8 lg:p-10 flex flex-col justify-center bg-human-card">
          <h3 className="font-display font-extrabold text-2xl text-human-text mb-1">Welcome back</h3>
          <p className="text-human-muted text-sm mb-8">
            Don't have an account?{' '}
            <Link to="/register" className="text-apex-lime hover:underline font-medium">
              Create one free
            </Link>
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label-xs block mb-2">Email address</label>
              <input
                className="input-field"
                type="email"
                placeholder="you@example.com"
                value={email}
                autoComplete="email"
                onChange={e => setEmail(e.target.value)}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="label-xs">Password</label>
                <a href="#" className="text-xs text-human-muted hover:text-apex-lime transition-colors">
                  Forgot?
                </a>
              </div>
              <input
                className="input-field"
                type="password"
                placeholder="••••••••"
                value={password}
                autoComplete="current-password"
                onChange={e => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 text-sm text-red-500 dark:text-red-300 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 rounded-xl px-4 py-2.5">
                <span className="shrink-0">✕</span> {error}
              </div>
            )}

            <button
              type="submit"
              className="btn-primary w-full gap-2 py-3 mt-1"
              disabled={loading}
            >
              {loading
                ? <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                : <LogIn className="w-4 h-4" />}
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-xs text-human-muted mt-6">
            By signing in you agree to our{' '}
            <a href="#" className="hover:text-human-text transition-colors">Terms</a>
            {' '}&amp;{' '}
            <a href="#" className="hover:text-human-text transition-colors">Privacy Policy</a>.
          </p>
        </div>
      </div>
    </div>
  )
}
