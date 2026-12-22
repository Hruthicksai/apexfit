import { useState, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle, ShieldCheck, CreditCard } from 'lucide-react'
import { cn } from '@/utils/cn'
import {
  PaymentContext, PAYMENT_STRATEGIES, PLANS, getPlanById,
  type PaymentData, type ValidationErrors,
} from '@/utils/payment'
import { api } from '@/services/api'
import { useQueryClient } from '@tanstack/react-query'

function formatCard(val: string) {
  return val.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim()
}
function formatExpiry(val: string) {
  const d = val.replace(/\D/g, '').slice(0, 4)
  return d.length >= 3 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
}

export default function PaymentPage() {
  const [params]    = useSearchParams()
  const navigate    = useNavigate()
  const queryClient = useQueryClient()
  const planId      = params.get('plan') ?? 'PRO'
  const billing     = params.get('billing') ?? 'monthly'
  const plan        = getPlanById(planId)

  const [methodIdx,   setMethodIdx]   = useState(0)
  const [cardNumber,  setCardNumber]  = useState('')
  const [cardExpiry,  setCardExpiry]  = useState('')
  const [cardCvc,     setCardCvc]     = useState('')
  const [cardName,    setCardName]    = useState('')
  const [paypalEmail, setPaypalEmail] = useState('')
  const [upiId,       setUpiId]       = useState('')
  const [errors,      setErrors]      = useState<ValidationErrors>({})
  const [loading,     setLoading]     = useState(false)
  const [success,     setSuccess]     = useState(false)

  const context = useMemo(
    () => new PaymentContext(PAYMENT_STRATEGIES[methodIdx]),
    [methodIdx],
  )

  const displayPrice = billing === 'yearly'
    ? `₹${plan.yearlyPrice.toLocaleString()}/year`
    : `₹${plan.price.toLocaleString()}/month`

  const handleSubmit = async () => {
    const data: PaymentData & { upiId?: string } = {
      planId, amount: plan.price, currency: 'INR',
      email: '', cardNumber, cardExpiry, cardCvc, cardName,
      paypalEmail, upiId,
    }
    context.setStrategy(PAYMENT_STRATEGIES[methodIdx])
    const errs = context.validate(data)
    setErrors(errs)
    if (Object.keys(errs).length > 0) return

    setLoading(true)

    // ── Step 1: Run the payment strategy (mock Stripe / PayPal / UPI) ─────────
    let paymentResult
    try {
      paymentResult = await context.execute(data)
    } catch {
      setErrors({ general: 'Payment processing failed. Please try again.' } as any)
      setLoading(false)
      return
    }

    if (!paymentResult?.success) {
      setErrors({ general: 'Payment was not approved. Please check your details.' } as any)
      setLoading(false)
      return
    }

    // ── Step 2: Immediately update the React Query cache (optimistic) ─────────
    // This makes every hook (Sidebar, Header, CoachPage…) show the new plan
    // instantly without waiting for the server round-trip.
    queryClient.setQueryData(['auth', 'me'], (old: any) => {
      if (!old) return old
      // Handle both flat { plan } and nested { data: { plan } } cache shapes
      if (old?.data?.plan !== undefined) {
        return { ...old, data: { ...old.data, plan: planId } }
      }
      return { ...old, plan: planId }
    })

    // ── Step 3: Persist the upgrade to the backend ────────────────────────────
    // This is isolated in its own try/catch so a network error NEVER propagates
    // to the axios 401 interceptor (which would clear the token and redirect to /login).
    let backendOk = false
    try {
      await api.post('/subscription/upgrade', {
        planId,
        transactionId: paymentResult.transactionId,
      })
      backendOk = true
    } catch (err: any) {
      // Log for debugging but don't throw — the optimistic update above is enough
      // for the UI to show the correct plan during this session.
      console.warn('[Payment] Backend upgrade call failed:', err?.response?.status, err?.message)
    }

    // ── Step 4: If backend succeeded, refetch to sync with DB ─────────────────
    // Use refetchType:'active' so only currently-mounted queries are updated.
    // This replaces the optimistic value with the confirmed server value.
    if (backendOk) {
      try {
        await queryClient.refetchQueries({
          queryKey:    ['auth', 'me'],
          type:        'active',
        })
      } catch {
        // Refetch failure is non-critical — cache already has the correct value
      }
    }

    setLoading(false)
    setSuccess(true)
  }

  // ── Success screen ──────────────────────────────────────────────────────────
  if (success) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="card max-w-md w-full text-center py-10 px-8 border-apex-lime/30">
          <div className="w-16 h-16 bg-apex-lime/15 rounded-full flex items-center justify-center mx-auto mb-5">
            <CheckCircle className="w-8 h-8 text-apex-lime" />
          </div>
          <h2 className="font-display font-black text-2xl text-white mb-2">
            You're {plan.name} now! 🎉
          </h2>
          <p className="text-apex-muted mb-2">
            Your account has been upgraded. All {plan.name} features are now unlocked.
          </p>
          <p className="text-xs text-human-muted mb-6">
            Plan:&nbsp;
            <span className="font-display font-bold" style={{ color: plan.color }}>
              {plan.name}
            </span>
            &nbsp;·&nbsp;
            {billing === 'yearly' ? 'Annual billing' : 'Monthly billing'}
          </p>
          <button
            className="btn-primary w-full py-3"
            onClick={() => navigate('/dashboard')}
          >
            Go to Dashboard →
          </button>
        </div>
      </div>
    )
  }

  // ── Payment form ────────────────────────────────────────────────────────────
  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <button
        className="flex items-center gap-2 text-apex-muted hover:text-white transition-colors text-sm"
        onClick={() => navigate('/pricing')}
      >
        <ArrowLeft className="w-4 h-4" /> Back to Plans
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">

        {/* ── Form ── */}
        <div className="lg:col-span-3 space-y-5">
          <div className="card">
            <h2 className="font-display font-bold text-xl text-white mb-5">Complete your order</h2>

            <p className="label-xs mb-3">Payment Method</p>
            <div className="grid grid-cols-3 gap-3 mb-6">
              {PAYMENT_STRATEGIES.map((s, i) => (
                <button
                  key={s.name}
                  onClick={() => { setMethodIdx(i); setErrors({}) }}
                  className={cn(
                    'flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border text-sm font-display font-semibold transition-all',
                    methodIdx === i
                      ? 'border-apex-lime bg-apex-lime/10 text-white'
                      : 'border-apex-border text-apex-muted hover:border-apex-muted hover:text-white',
                  )}
                >
                  <span className="text-xl">{s.icon}</span>
                  <span className="text-xs leading-tight text-center">{s.label}</span>
                </button>
              ))}
            </div>

            {/* Card */}
            {PAYMENT_STRATEGIES[methodIdx].name === 'stripe' && (
              <div className="space-y-4">
                <div>
                  <label className="label-xs block mb-1.5">Card Number</label>
                  <div className="relative">
                    <CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-apex-muted" />
                    <input
                      className={cn('input-field pl-10', errors.cardNumber && 'border-red-400/60')}
                      placeholder="1234 5678 9012 3456"
                      value={cardNumber}
                      onChange={e => setCardNumber(formatCard(e.target.value))}
                    />
                  </div>
                  {errors.cardNumber && <p className="text-red-400 text-xs mt-1">{errors.cardNumber}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label-xs block mb-1.5">Expiry</label>
                    <input
                      className={cn('input-field', errors.cardExpiry && 'border-red-400/60')}
                      placeholder="MM/YY"
                      value={cardExpiry}
                      onChange={e => setCardExpiry(formatExpiry(e.target.value))}
                    />
                    {errors.cardExpiry && <p className="text-red-400 text-xs mt-1">{errors.cardExpiry}</p>}
                  </div>
                  <div>
                    <label className="label-xs block mb-1.5">CVV</label>
                    <input
                      type="password"
                      className={cn('input-field', errors.cardCvc && 'border-red-400/60')}
                      placeholder="•••"
                      maxLength={4}
                      value={cardCvc}
                      onChange={e => setCardCvc(e.target.value.replace(/\D/g, ''))}
                    />
                    {errors.cardCvc && <p className="text-red-400 text-xs mt-1">{errors.cardCvc}</p>}
                  </div>
                </div>
                <div>
                  <label className="label-xs block mb-1.5">Cardholder Name</label>
                  <input
                    className={cn('input-field', errors.cardName && 'border-red-400/60')}
                    placeholder="Alex Chen"
                    value={cardName}
                    onChange={e => setCardName(e.target.value)}
                  />
                  {errors.cardName && <p className="text-red-400 text-xs mt-1">{errors.cardName}</p>}
                </div>
              </div>
            )}

            {/* PayPal */}
            {PAYMENT_STRATEGIES[methodIdx].name === 'paypal' && (
              <div>
                <label className="label-xs block mb-1.5">PayPal Email</label>
                <input
                  type="email"
                  className={cn('input-field', errors.paypalEmail && 'border-red-400/60')}
                  placeholder="your-paypal@email.com"
                  value={paypalEmail}
                  onChange={e => setPaypalEmail(e.target.value)}
                />
                {errors.paypalEmail && <p className="text-red-400 text-xs mt-1">{errors.paypalEmail}</p>}
                <p className="text-apex-muted text-xs mt-2">You'll be redirected to PayPal to confirm payment.</p>
              </div>
            )}

            {/* UPI */}
            {PAYMENT_STRATEGIES[methodIdx].name === 'upi' && (
              <div>
                <label className="label-xs block mb-1.5">UPI ID</label>
                <input
                  className={cn('input-field', errors.upiId && 'border-red-400/60')}
                  placeholder="yourname@upi"
                  value={upiId}
                  onChange={e => setUpiId(e.target.value)}
                />
                {errors.upiId && <p className="text-red-400 text-xs mt-1">{errors.upiId}</p>}
                <p className="text-apex-muted text-xs mt-2">Supports GPay, PhonePe, Paytm, BHIM, and all UPI apps.</p>
              </div>
            )}

            {(errors as any).general && (
              <p className="text-red-400 text-sm bg-red-900/20 border border-red-900/40 rounded-xl px-4 py-2.5 mt-4">
                {(errors as any).general}
              </p>
            )}

            <button
              className="btn-primary w-full mt-6 py-3.5 flex items-center justify-center gap-2 text-base"
              onClick={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  Processing…
                </>
              ) : (
                <>{PAYMENT_STRATEGIES[methodIdx].icon} Pay {displayPrice}</>
              )}
            </button>

            <div className="flex items-center justify-center gap-2 mt-4">
              <ShieldCheck className="w-4 h-4 text-apex-muted" />
              <span className="text-xs text-apex-muted">256-bit SSL encrypted. We never store card data.</span>
            </div>
          </div>
        </div>

        {/* ── Order summary ── */}
        <div className="lg:col-span-2 space-y-4">
          <div className="card" style={{ borderColor: plan.color + '40', background: plan.color + '08' }}>
            <p className="label-xs mb-4">Order Summary</p>
            <div className="flex items-center gap-3 mb-5">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ background: plan.color + '20', border: `1px solid ${plan.color}30` }}
              >
                <span className="font-display font-black text-sm" style={{ color: plan.color }}>
                  {plan.name[0]}
                </span>
              </div>
              <div>
                <p className="font-display font-bold text-white">{plan.name} Plan</p>
                <p className="text-xs text-apex-muted">
                  {billing === 'yearly' ? 'Annual billing' : 'Monthly billing'}
                </p>
              </div>
            </div>
            <div className="space-y-2 text-sm">
              {plan.features.slice(0, 4).map(f => (
                <div key={f} className="flex items-center gap-2 text-apex-muted">
                  <CheckCircle className="w-3.5 h-3.5 shrink-0" style={{ color: plan.color }} />
                  {f}
                </div>
              ))}
            </div>
            <div className="border-t border-apex-border mt-5 pt-4 flex items-center justify-between">
              <span className="text-apex-muted text-sm">Total</span>
              <span className="font-display font-black text-white text-lg" style={{ color: plan.color }}>
                {displayPrice}
              </span>
            </div>
          </div>
          <div className="card-surface rounded-xl p-4 text-center">
            <p className="text-xs text-apex-muted">🔒 Cancel anytime · No hidden fees · Instant access</p>
          </div>
        </div>
      </div>
    </div>
  )
}