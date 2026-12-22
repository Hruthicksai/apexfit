import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Crown, Zap, Star } from 'lucide-react'
import { PLANS } from '@/utils/payment'
import { useUser } from '@/hooks/useApexData'
import { cn } from '@/utils/cn'

export default function PricingPage() {
  const [yearly, setYearly]   = useState(false)
  const { data: user }        = useUser()
  const navigate              = useNavigate()
  const currentPlan           = user?.plan ?? 'FREE'

  const savings = (plan: typeof PLANS[0]) =>
    plan.price > 0 ? Math.round(100 - (plan.yearlyPrice / (plan.price * 12)) * 100) : 0

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="text-center">
        <h1 className="font-display font-black text-3xl text-white tracking-tight mb-3">
          Choose Your Plan
        </h1>
        <p className="text-human-muted text-base max-w-lg mx-auto">
          Start free and upgrade when you're ready. No hidden fees. Cancel anytime.
        </p>

        {/* Billing toggle */}
        <div className="inline-flex items-center gap-3 bg-apex-surface border border-apex-border rounded-2xl p-1.5 mt-6">
          <button
            className={cn('px-5 py-2 rounded-xl text-sm font-display font-semibold transition-all', !yearly ? 'bg-white text-black' : 'text-apex-muted hover:text-white')}
            onClick={() => setYearly(false)}
          >
            Monthly
          </button>
          <button
            className={cn('px-5 py-2 rounded-xl text-sm font-display font-semibold transition-all flex items-center gap-2', yearly ? 'bg-white text-black' : 'text-apex-muted hover:text-white')}
            onClick={() => setYearly(true)}
          >
            Yearly
            <span className="text-[10px] bg-apex-lime text-black px-1.5 py-0.5 rounded-full font-bold">SAVE 25%</span>
          </button>
        </div>
      </div>

      {/* Plan cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {PLANS.map(plan => {
          const isCurrent  = currentPlan === plan.id
          const price      = yearly && plan.price > 0 ? Math.round(plan.yearlyPrice / 12) : plan.price
          const isPopular  = plan.badge === 'Most Popular'
          const isElite    = plan.id === 'ELITE'

          return (
            <div
              key={plan.id}
              className={cn(
                'relative rounded-2xl p-6 flex flex-col gap-5 transition-all duration-200',
                isPopular
                  ? 'border-2 border-apex-lime bg-apex-lime/5 shadow-glow'
                  : isElite
                    ? 'border-2 border-amber-400/50 bg-amber-400/5'
                    : 'border border-apex-border bg-apex-card',
              )}
            >
              {/* Badge */}
              {plan.badge && (
                <div className={cn(
                  'absolute -top-3.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[11px] font-display font-black tracking-wider flex items-center gap-1',
                  isElite ? 'bg-amber-400 text-black' : 'bg-apex-lime text-black'
                )}>
                  {isElite ? <Star className="w-3 h-3" /> : <Zap className="w-3 h-3" />}
                  {plan.badge.toUpperCase()}
                </div>
              )}

              {/* Plan name & price */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <span className="font-display font-black text-lg text-white">{plan.name}</span>
                  {isCurrent && (
                    <span className="text-[10px] font-display font-bold bg-apex-accent/20 text-apex-accent border border-apex-accent/30 px-2 py-0.5 rounded-full">
                      CURRENT
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-display font-black text-white">
                    {plan.price === 0 ? 'Free' : `${plan.currency}${price.toLocaleString()}`}
                  </span>
                  {plan.price > 0 && (
                    <span className="text-apex-muted text-sm">/mo</span>
                  )}
                </div>
                {yearly && plan.price > 0 && (
                  <p className="text-xs text-apex-muted mt-1">
                    {plan.currency}{plan.yearlyPrice.toLocaleString()}/yr · save {savings(plan)}%
                  </p>
                )}
              </div>

              {/* Features */}
              <ul className="flex-1 space-y-2.5">
                {plan.features.map(f => (
                  <li key={f} className="flex items-start gap-2.5 text-sm text-human-body">
                    <Check className="w-4 h-4 mt-0.5 shrink-0" style={{ color: plan.color }} />
                    {f}
                  </li>
                ))}
              </ul>

              {/* CTA */}
              <button
                disabled={isCurrent}
                onClick={() => isCurrent ? null : navigate(`/payment?plan=${plan.id}&billing=${yearly ? 'yearly' : 'monthly'}`)}
                className={cn(
                  'w-full py-3 rounded-xl font-display font-bold text-sm transition-all',
                  isCurrent
                    ? 'bg-apex-surface text-apex-muted cursor-not-allowed border border-apex-border'
                    : isPopular
                      ? 'bg-apex-lime text-black hover:opacity-90 active:scale-95'
                      : isElite
                        ? 'bg-amber-400 text-black hover:opacity-90 active:scale-95'
                        : 'bg-apex-surface text-white border border-apex-border hover:border-apex-muted'
                )}
              >
                {isCurrent ? 'Current Plan' : plan.price === 0 ? 'Get Started' : `Upgrade to ${plan.name}`}
              </button>
            </div>
          )
        })}
      </div>

      {/* FAQ */}
      <div className="card max-w-2xl mx-auto">
        <h3 className="font-display font-bold text-white mb-5 text-center">Frequently Asked</h3>
        <div className="space-y-4">
          {[
            { q: 'Can I cancel anytime?', a: 'Yes — cancel anytime from Settings. You keep Pro access until the billing period ends.' },
            { q: 'Is payment secure?', a: 'All payments are processed via Stripe/PayPal with 256-bit SSL. We never store card details.' },
            { q: 'What happens to my data on downgrade?', a: 'Your logs and history are always preserved. Only premium features are locked.' },
          ].map(({ q, a }) => (
            <div key={q} className="border-b border-apex-border last:border-0 pb-4 last:pb-0">
              <p className="font-display font-semibold text-white text-sm mb-1">{q}</p>
              <p className="text-apex-muted text-sm leading-relaxed">{a}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
