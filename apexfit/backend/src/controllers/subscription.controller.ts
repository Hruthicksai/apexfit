import type { Request, Response, NextFunction } from 'express'
import prisma from '../config/prisma'

// ─── GET /api/subscription/plans ─────────────────────────────────────────────
export async function getPlans(_req: Request, res: Response) {
  res.json({
    success: true,
    data: [
      {
        id: 'FREE',
        name: 'Starter',
        price: 0,
        yearlyPrice: 0,
        currency: '₹',
        features: ['3 workouts/week', '5 AI messages/day', 'Basic nutrition tracking'],
      },
      {
        id: 'PRO',
        name: 'Pro',
        price: 999,
        yearlyPrice: 8999,
        currency: '₹',
        badge: 'Most Popular',
        features: ['Unlimited workouts', 'Unlimited AI Coach', 'Full nutrition analytics', 'Body composition charts'],
      },
      {
        id: 'ELITE',
        name: 'Elite',
        price: 2499,
        yearlyPrice: 21999,
        currency: '₹',
        badge: 'Best Value',
        features: ['Everything in Pro', 'Priority AI', 'Custom meal plans', 'Export data', 'Priority support'],
      },
    ],
  })
}

// ─── GET /api/subscription/status ────────────────────────────────────────────
export async function getStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).user?.sub          // ← was user?.id
    if (!userId) {
      res.status(401).json({ success: false, error: { message: 'Unauthorized' } })
      return
    }

    const user = await prisma.user.findUnique({
      where:  { id: userId },
      select: { plan: true },
    })
    if (!user) {
      res.status(404).json({ success: false, error: { message: 'User not found' } })
      return
    }

    res.json({ success: true, data: { plan: user.plan, active: true } })
  } catch (err) {
    next(err)
  }
}

// ─── POST /api/subscription/upgrade ──────────────────────────────────────────
export async function upgradePlan(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).user?.sub          // ← was user?.id
    if (!userId) {
      res.status(401).json({ success: false, error: { message: 'Unauthorized' } })
      return
    }

    const { planId, transactionId } = req.body as { planId?: string; transactionId?: string }
    const allowed = ['FREE', 'PRO', 'ELITE']

    if (!planId || !allowed.includes(planId)) {
      res.status(400).json({
        success: false,
        error: { message: `Invalid planId. Must be one of: ${allowed.join(', ')}` },
      })
      return
    }

    const updated = await prisma.user.update({
      where:  { id: userId },
      data:   { plan: planId as any },
      select: { id: true, email: true, name: true, plan: true },
    })

    console.log(
      `[Subscription] ${updated.email} upgraded to ${planId} | txn: ${transactionId ?? 'mock'}`
    )

    res.json({
      success: true,
      data: { user: updated, plan: updated.plan, transactionId },
    })
  } catch (err) {
    next(err)
  }
}

// ─── POST /api/subscription/cancel ───────────────────────────────────────────
export async function cancelPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).user?.sub          // ← was user?.id
    if (!userId) {
      res.status(401).json({ success: false, error: { message: 'Unauthorized' } })
      return
    }

    const updated = await prisma.user.update({
      where:  { id: userId },
      data:   { plan: 'FREE' as any },
      select: { id: true, email: true, plan: true },
    })

    res.json({
      success: true,
      data: {
        plan:    updated.plan,
        message: 'Subscription cancelled. Reverted to FREE plan.',
      },
    })
  } catch (err) {
    next(err)
  }
}