import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Zap, UserPlus, CheckCircle, Sun, Moon } from 'lucide-react'
import { authService, unwrap } from '@/services/api'
import { setToken } from '@/utils/session'
import { useQueryClient } from '@tanstack/react-query'
import { useTheme } from '@/hooks/useTheme'

const PERKS = [
  '7-day free Pro trial on sign-up',
  'Track unlimited workouts',
  'AI Coach available instantly',
  'Body & nutrition analytics',
]

function PasswordStrength({ password }: { password: string }) {
  if (!password.length) return null
  const strength = [
    password.length >= 3,
    password.length >= 6,
    password.length >= 9,
    /[^a-zA-Z0-9]/.test(password) || /[A-Z]/.test(password),
  ]
  const colors = ['#FF6B35', '#FF6B35', '#C8F135', '#2DD882']
  return (
    <div className="flex gap-1 mt-2">
      {strength.map((met, i) => (
        <div
          key={i}
          className="flex-1 h-1 rounded-full transition-all duration-300"
          style={{ background: met ? colors[i] : 'rgb(var(--h-border))' }}
        />
      ))}
    </div>
  )
}

export default function RegisterPage({ onLogin }: { onLogin?: () => void }) {
  const [name,     setName]     = useState('')
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)
  const navigate                = useNavigate()
  const queryClient             = useQueryClient()
  const { isDark, toggleTheme } = useTheme()

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return }
    setLoading(true)
    try {
      const res     = await authService.register({ name, email, password })
      const payload = unwrap(res) as { user: unknown; token: string }
      setToken(payload.token)
      onLogin?.()
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
      navigate('/dashboard', { replace: true })
    } catch (err: any) {
      setError(err?.response?.data?.error?.message ?? 'Registration failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-bg">
      {/* Theme toggle */}
      <button
        onClick={toggleTheme}
        className="fixed top-4 right-4 btn-icon z-50"
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="auth-card grid grid-cols-1 lg:grid-cols-2 w-full">

        {/* ── Left panel ── */}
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
            Start your<br />
            <span className="text-gradient-lime">fitness journey.</span>
          </h2>
          <p className="text-human-muted text-sm leading-relaxed mb-8">
            Join thousands of athletes who train smarter with AI-powered coaching and real-time analytics.
          </p>

          <div className="space-y-3 mb-auto">
            {PERKS.map(perk => (
              <div key={perk} className="flex items-center gap-3">
                <CheckCircle className="w-4 h-4 text-apex-lime shrink-0" />
                <span className="text-sm text-human-body">{perk}</span>
              </div>
            ))}
          </div>

          <div className="mt-8 card-surface rounded-xl px-4 py-3">
            <p className="text-xs text-human-muted">
              🔒 Your data is encrypted and never sold. Cancel anytime.
            </p>
          </div>
        </div>

        {/* ── Right form panel ── */}
        <div className="p-8 lg:p-10 flex flex-col justify-center bg-human-card">
          <h3 className="font-display font-extrabold text-2xl text-human-text mb-1">
            Create your account
          </h3>
          <p className="text-human-muted text-sm mb-8">
            Already have one?{' '}
            <Link to="/login" className="text-apex-lime hover:underline font-medium">Sign in</Link>
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label-xs block mb-2">Full Name</label>
              <input
                className="input-field"
                placeholder="Alex Chen"
                value={name}
                autoComplete="name"
                onChange={e => setName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label-xs block mb-2">Email address</label>
              <input
                className="input-field"
                type="email"
                placeholder="you@example.com"
                value={email}
                autoComplete="email"
                onChange={e => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label-xs block mb-2">Password</label>
              <input
                className="input-field"
                type="password"
                placeholder="Min. 8 characters"
                value={password}
                autoComplete="new-password"
                onChange={e => setPassword(e.target.value)}
                required
              />
              <PasswordStrength password={password} />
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
                : <UserPlus className="w-4 h-4" />}
              {loading ? 'Creating account…' : 'Create Free Account'}
            </button>
          </form>

          <p className="text-center text-xs text-human-muted mt-6">
            By signing up you agree to our{' '}
            <a href="#" className="hover:text-human-text transition-colors">Terms</a>
            {' '}&amp;{' '}
            <a href="#" className="hover:text-human-text transition-colors">Privacy Policy</a>.
          </p>
        </div>
      </div>
    </div>
  )
}
