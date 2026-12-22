import type { Request, Response, NextFunction } from 'express'
import { verifyToken, type JwtPayload } from '../utils/auth'
import { ApiError } from '../utils/apiResponse'
import prisma from '../config/prisma'

// Extend Express Request to carry the authenticated user
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return next(ApiError.unauthorized('Missing or malformed Authorization header'))
  }

  const token = header.slice(7)
  try {
    req.user = verifyToken(token)
    return next()
  } catch {
    return next(ApiError.unauthorized('Invalid or expired token'))
  }
}

// Middleware that requires a specific plan tier.
// NOTE: re-reads the plan from the DB rather than trusting req.user.plan —
// the JWT's `plan` claim is set at login time, so it goes stale the moment
// a user upgrades/cancels mid-session (no re-login happens after checkout).
// Without this, a user who just upgraded to PRO would still get 403s on
// PRO-gated coach routes until their token expired and they logged back in.
export function requirePlan(...plansAndOptions: (string | { message?: string })[]) {
  const message = plansAndOptions.find((p): p is { message?: string } => typeof p === 'object')?.message
  const plans = plansAndOptions.filter((p): p is string => typeof p === 'string')

  return async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized())
    try {
      const user = await prisma.user.findUnique({
        where:  { id: req.user.sub },
        select: { plan: true },
      })
      if (!user) return next(ApiError.unauthorized())
      if (!plans.includes(user.plan)) {
        return next(ApiError.forbidden(message ?? 'Upgrade your plan to access this feature'))
      }
      return next()
    } catch (err) {
      return next(err)
    }
  }
}
