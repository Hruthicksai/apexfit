import { User, Bell, Shield, Zap, LogOut, Crown, Check, ExternalLink } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { authService, userService } from '@/services/api'
import { clearToken } from '@/utils/session'
import { useUser } from '@/hooks/useApexData'
import { useEffect, useState } from 'react'
import { PLANS } from '@/utils/payment'
import { cn } from '@/utils/cn'

function Toggle({ on, onToggle }: { on: boolean; onToggle?: () => void }) {
  return (
    <button
      onClick={onToggle}
      style={{
        position: 'relative', width: 44, height: 24, borderRadius: 12,
        background: on ? '#C8F135' : 'rgb(var(--h-surface))', border: 'none', cursor: 'pointer',
        transition: 'background 0.2s', flexShrink: 0,
      }}
    >
      <span style={{
        position: 'absolute', top: 3, width: 18, height: 18, borderRadius: '50%',
        background: on ? '#080C0A' : 'rgb(var(--h-muted) / 0.4)',
        left: on ? 23 : 3, transition: 'left 0.2s',
      }} />
    </button>
  )
}

const PLAN_COLOR: Record<string, string> = { FREE: '#6B8A78', PRO: '#C8F135', ELITE: '#FFD700' }

export default function SettingsPage() {
  const { data: user }              = useUser()
  const [name, setName]             = useState('')
  const [height, setHeight]         = useState('')
  const [targetWeight, setTW]       = useState('')
  const [age, setAge]               = useState('')
  const [activityLevel, setActivityLevel] = useState('MODERATE')
  const [equipment, setEquipment]   = useState('')
  const [injuries, setInjuries]     = useState('')
  const [saving, setSaving]         = useState(false)
  const [saved, setSaved]           = useState(false)
  const [notifs, setNotifs]         = useState([true, true, true, false])
  const queryClient                 = useQueryClient()
  const navigate                    = useNavigate()

  const currentPlan  = user?.plan ?? 'FREE'
  const planColor    = PLAN_COLOR[currentPlan] ?? '#6B8A78'
  const planData     = PLANS.find(p => p.id === currentPlan) ?? PLANS[0]
  const isPro        = currentPlan === 'PRO' || currentPlan === 'ELITE'

  useEffect(() => {
    setName(user?.name ?? '')
    setHeight(user?.stats?.height   ? String(user.stats.height)   : '')
    setTW(user?.stats?.targetWeight  ? String(user.stats.targetWeight) : '')
    setAge(user?.stats?.age          ? String(user.stats.age)          : '')
    setActivityLevel(user?.profile?.activityLevel ?? 'MODERATE')
    setEquipment(user?.profile?.equipment ?? '')
    setInjuries((user?.profile as any)?.injuries ?? '')
  }, [user])

  const save = async () => {
    setSaving(true)
    try {
      await userService.updateMe({
        name,
        height:        height       ? Number(height)       : undefined,
        targetWeight:  targetWeight ? Number(targetWeight) : undefined,
        age:           age          ? Number(age)          : undefined,
        activityLevel,
        equipment: equipment.trim() || undefined,
        injuries: injuries.trim() || undefined,
      } as any)
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
      await queryClient.invalidateQueries({ queryKey: ['nutrition', 'today'] })
      await queryClient.invalidateQueries({ queryKey: ['coach', 'daily-briefing'] })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } finally {
      setSaving(false)
    }
  }

  const logout = async () => {
    try { await authService.logout() } catch {}
    clearToken()
    queryClient.clear()
    navigate('/login', { replace: true })
  }

  const notifLabels = [
    { label: 'Workout reminders',   sub: 'Daily push at your scheduled time'  },
    { label: 'AI Coach insights',   sub: 'Weekly analysis and recommendations' },
    { label: 'Progress milestones', sub: 'Celebrate your achievements'         },
    { label: 'Marketing emails',    sub: 'Product updates and tips'            },
  ]

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="font-display font-extrabold text-2xl text-white tracking-tight">Settings</h1>
        <p className="text-human-muted text-sm mt-1">Manage your account and preferences</p>
      </div>

      {/* ── Current Plan ── */}
      <div
        className="card flex flex-col sm:flex-row sm:items-center gap-4"
        style={{ borderColor: planColor + '30', background: planColor + '08' }}
      >
        <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
             style={{ background: planColor + '18', border: `1px solid ${planColor}30` }}>
          <Crown className="w-5 h-5" style={{ color: planColor }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <p className="font-display font-bold text-white">{planData.name} Plan</p>
            <span className="text-[10px] font-display font-black px-2 py-0.5 rounded-full border"
                  style={{ color: planColor, background: planColor + '18', borderColor: planColor + '35' }}>
              ACTIVE
            </span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
            {planData.features.slice(0, 3).map(f => (
              <span key={f} className="flex items-center gap-1 text-xs text-human-muted">
                <Check className="w-3 h-3 shrink-0" style={{ color: planColor }} /> {f}
              </span>
            ))}
          </div>
        </div>
        {!isPro ? (
          <button
            className="shrink-0 flex items-center gap-2 px-4 py-2 bg-amber-400 text-black font-display font-bold text-sm rounded-xl hover:opacity-90 transition-all"
            onClick={() => navigate('/pricing')}
          >
            <Zap className="w-4 h-4" /> Upgrade to Pro
          </button>
        ) : (
          <button
            className="shrink-0 flex items-center gap-2 btn-ghost text-sm border border-human-border rounded-xl"
            onClick={() => navigate('/pricing')}
          >
            <ExternalLink className="w-3.5 h-3.5" /> Manage
          </button>
        )}
      </div>

      {/* ── Profile & Body Stats ── */}
      <div className="card space-y-4">
        <div className="flex items-center gap-2 mb-1">
          <User className="w-4 h-4 text-human-muted" />
          <h3 className="label-xs">Profile & Body Stats</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { label: 'Display Name',  value: name, setter: setName, type: 'text' },
            { label: 'Email',         value: user?.email ?? '', setter: null, type: 'email', disabled: true },
            { label: 'Height (cm)',   value: height, setter: setHeight, type: 'number' },
            { label: 'Age',           value: age, setter: setAge, type: 'number' },
            { label: 'Target Weight', value: targetWeight, setter: setTW, type: 'number' },
          ].map(({ label, value, setter, type, disabled }) => (
            <div key={label}>
              <label className="label-xs block mb-1.5">{label}</label>
              <input
                type={type}
                value={value}
                onChange={e => setter && (setter as any)(e.target.value)}
                disabled={!!disabled}
                className={cn('input-field', disabled && 'opacity-40 cursor-not-allowed')}
              />
            </div>
          ))}
          <div>
            <label className="label-xs block mb-1.5">Activity Level</label>
            <select
              value={activityLevel}
              onChange={e => setActivityLevel(e.target.value)}
              className="input-field"
            >
              <option value="SEDENTARY">Sedentary — little/no exercise</option>
              <option value="LIGHT">Light — 1–3 days/week</option>
              <option value="MODERATE">Moderate — 3–5 days/week</option>
              <option value="ACTIVE">Active — 6–7 days/week</option>
              <option value="VERY_ACTIVE">Very Active — hard daily training</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label-xs block mb-1.5">Available Equipment</label>
            <input
              type="text"
              value={equipment}
              onChange={e => setEquipment(e.target.value)}
              placeholder="e.g. dumbbells, barbell, pull-up bar, resistance bands"
              className="input-field"
            />
            <p className="text-[11px] text-apex-muted mt-1.5">
              Used to personalize AI-generated workouts — it won't suggest equipment you don't have.
            </p>
          </div>
          <div className="sm:col-span-2">
            <label className="label-xs block mb-1.5">Injuries / areas to avoid</label>
            <input
              type="text"
              value={injuries}
              onChange={e => setInjuries(e.target.value)}
              placeholder="e.g. left shoulder, lower back"
              className="input-field"
            />
            <p className="text-[11px] text-apex-muted mt-1.5">
              Recommended workouts will exclude exercises that load these areas. This doesn't replace medical advice — when in doubt, check with a professional.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn-primary flex items-center gap-2" onClick={save} disabled={saving}>
            {saving ? <><span className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" /> Saving…</> : 'Save Changes'}
          </button>
          {saved && <span className="text-sm text-apex-accent flex items-center gap-1.5"><Check className="w-4 h-4" /> Saved!</span>}
        </div>
      </div>

      {/* ── Notifications ── */}
      <div className="card">
        <div className="flex items-center gap-2 mb-5">
          <Bell className="w-4 h-4 text-human-muted" />
          <h3 className="label-xs">Notifications</h3>
        </div>
        <div>
          {notifLabels.map(({ label, sub }, i) => (
            <div key={label} className="flex items-center justify-between py-3.5 border-b border-human-border last:border-0">
              <div>
                <p className="text-sm font-medium text-white">{label}</p>
                <p className="text-xs text-human-muted mt-0.5">{sub}</p>
              </div>
              <Toggle on={notifs[i]} onToggle={() => setNotifs(prev => prev.map((v, j) => j === i ? !v : v))} />
            </div>
          ))}
        </div>
      </div>

      {/* ── Danger Zone ── */}
      <div className="card border-red-900/25">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Shield className="w-4 h-4 text-red-400" />
              <h3 className="label-xs text-red-400">Danger Zone</h3>
            </div>
            <p className="text-xs text-human-muted max-w-xs">
              Logging out ends your session on this device. Account deletion is permanent.
            </p>
          </div>
          <button onClick={logout} className="btn-danger flex items-center gap-2 text-sm shrink-0">
            <LogOut className="w-4 h-4" /> Log Out
          </button>
        </div>
      </div>
    </div>
  )
}
