// ─── Payment Strategy Pattern ─────────────────────────────────────────────────
// Each payment method is an independent strategy that can be swapped at runtime.

export interface PaymentData {
  planId: string
  amount: number
  currency: string
  email: string
  // Card
  cardNumber?: string
  cardExpiry?: string
  cardCvc?: string
  cardName?: string
  // PayPal
  paypalEmail?: string
}

export interface PaymentResult {
  success: boolean
  transactionId: string
  method: string
  message: string
}

export interface ValidationErrors {
  [field: string]: string
}

export interface PaymentStrategy {
  readonly name: string
  readonly label: string
  readonly icon: string
  validate(data: PaymentData): ValidationErrors
  process(data: PaymentData): Promise<PaymentResult>
}

// ─── Stripe Card Strategy ─────────────────────────────────────────────────────
export class StripeCardStrategy implements PaymentStrategy {
  readonly name  = 'stripe'
  readonly label = 'Credit / Debit Card'
  readonly icon  = '💳'

  validate(data: PaymentData): ValidationErrors {
    const errs: ValidationErrors = {}
    const num = (data.cardNumber ?? '').replace(/\s/g, '')
    if (!num || num.length < 13)            errs.cardNumber = 'Enter a valid card number'
    if (!/^\d{2}\/\d{2}$/.test(data.cardExpiry ?? '')) errs.cardExpiry = 'Format: MM/YY'
    if (!data.cardCvc || data.cardCvc.length < 3)       errs.cardCvc    = 'Enter CVV'
    if (!data.cardName?.trim())                          errs.cardName   = 'Enter cardholder name'
    return errs
  }

  async process(data: PaymentData): Promise<PaymentResult> {
    // In production: call Stripe.js -> create PaymentMethod -> send to backend
    await new Promise(r => setTimeout(r, 1800)) // Simulate network
    const last4 = (data.cardNumber ?? '').replace(/\s/g, '').slice(-4)
    return {
      success: true,
      transactionId: `stripe_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      method: `Card ending ${last4}`,
      message: 'Payment successful via Stripe',
    }
  }
}

// ─── PayPal Strategy ──────────────────────────────────────────────────────────
export class PayPalStrategy implements PaymentStrategy {
  readonly name  = 'paypal'
  readonly label = 'PayPal'
  readonly icon  = '🅿'

  validate(data: PaymentData): ValidationErrors {
    const errs: ValidationErrors = {}
    const email = data.paypalEmail ?? ''
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errs.paypalEmail = 'Enter a valid PayPal email address'
    }
    return errs
  }

  async process(data: PaymentData): Promise<PaymentResult> {
    // In production: redirect to PayPal OAuth -> confirm payment
    await new Promise(r => setTimeout(r, 1500))
    return {
      success: true,
      transactionId: `paypal_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      method: `PayPal (${data.paypalEmail})`,
      message: 'Payment successful via PayPal',
    }
  }
}

// ─── UPI Strategy ─────────────────────────────────────────────────────────────
export class UPIStrategy implements PaymentStrategy {
  readonly name  = 'upi'
  readonly label = 'UPI / GPay'
  readonly icon  = '📱'

  validate(data: PaymentData): ValidationErrors {
    const errs: ValidationErrors = {}
    const upiId = (data as any).upiId ?? ''
    if (!upiId || !/^[\w.\-]+@[\w]+$/.test(upiId)) {
      errs.upiId = 'Enter a valid UPI ID (e.g. name@upi)'
    }
    return errs
  }

  async process(data: PaymentData): Promise<PaymentResult> {
    await new Promise(r => setTimeout(r, 1200))
    return {
      success: true,
      transactionId: `upi_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      method: `UPI (${(data as any).upiId})`,
      message: 'Payment successful via UPI',
    }
  }
}

// ─── Payment Context (the "Context" in Strategy Pattern) ──────────────────────
export class PaymentContext {
  private strategy: PaymentStrategy

  constructor(strategy: PaymentStrategy) {
    this.strategy = strategy
  }

  setStrategy(strategy: PaymentStrategy) {
    this.strategy = strategy
  }

  getStrategy(): PaymentStrategy {
    return this.strategy
  }

  validate(data: PaymentData): ValidationErrors {
    return this.strategy.validate(data)
  }

  async execute(data: PaymentData): Promise<PaymentResult> {
    const errors = this.strategy.validate(data)
    if (Object.keys(errors).length > 0) {
      throw new Error('Validation failed')
    }
    return this.strategy.process(data)
  }
}

// ─── Available Strategies ────────────────────────────────────────────────────
export const PAYMENT_STRATEGIES: PaymentStrategy[] = [
  new StripeCardStrategy(),
  new PayPalStrategy(),
  new UPIStrategy(),
]

// ─── Subscription Plans ────────────────────────────────────────────────────────
export interface Plan {
  id: string
  name: string
  price: number
  yearlyPrice: number
  currency: string
  badge?: string
  color: string
  features: string[]
  limits: {
    aiMessages: number | 'unlimited'
    workoutsPerWeek: number | 'unlimited'
    nutritionLogs: boolean
    advancedCharts: boolean
    weeklyReport: boolean
    prioritySupport: boolean
    customWorkoutPlans: boolean
  }
}

export const PLANS: Plan[] = [
  {
    id: 'FREE',
    name: 'Starter',
    price: 0,
    yearlyPrice: 0,
    currency: '₹',
    color: '#445B50',
    features: [
      'Up to 3 workouts/week',
      '5 AI Coach messages/day',
      'Basic nutrition tracking',
      'Weekly activity chart',
      'Body weight log',
    ],
    limits: {
      aiMessages: 5,
      workoutsPerWeek: 3,
      nutritionLogs: true,
      advancedCharts: false,
      weeklyReport: false,
      prioritySupport: false,
      customWorkoutPlans: false,
    },
  },
  {
    id: 'PRO',
    name: 'Pro',
    price: 999,
    yearlyPrice: 8999,
    currency: '₹',
    badge: 'Most Popular',
    color: '#C8F135',
    features: [
      'Unlimited workouts',
      'Unlimited AI Coach messages',
      'Full macro & nutrition analytics',
      'Body composition charts',
      'AI-generated weekly report',
      'Custom workout plan builder',
      'Strength PR tracking',
    ],
    limits: {
      aiMessages: 'unlimited',
      workoutsPerWeek: 'unlimited',
      nutritionLogs: true,
      advancedCharts: true,
      weeklyReport: true,
      prioritySupport: false,
      customWorkoutPlans: true,
    },
  },
  {
    id: 'ELITE',
    name: 'Elite',
    price: 2499,
    yearlyPrice: 21999,
    currency: '₹',
    badge: 'Best Value',
    color: '#FFD700',
    features: [
      'Everything in Pro',
      'Priority AI responses',
      '1-on-1 coach onboarding',
      'Custom meal plans by AI',
      'Advanced recovery analytics',
      'Export data as PDF/CSV',
      'Priority support (< 2hr)',
    ],
    limits: {
      aiMessages: 'unlimited',
      workoutsPerWeek: 'unlimited',
      nutritionLogs: true,
      advancedCharts: true,
      weeklyReport: true,
      prioritySupport: true,
      customWorkoutPlans: true,
    },
  },
]

export function getPlanById(id: string): Plan {
  return PLANS.find(p => p.id === id) ?? PLANS[0]
}
