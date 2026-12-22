import type { Request, Response, NextFunction } from 'express'
import prisma from '../config/prisma'
import { hashPassword, verifyPassword, signToken, sanitizeUser } from '../utils/auth'
import { ApiError, respond } from '../utils/apiResponse'
import type { RegisterInput, LoginInput } from '../utils/schemas'

// ─── POST /api/auth/register ──────────────────────────────────────────────────
export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, email, password } = req.body as RegisterInput

    const exists = await prisma.user.findUnique({ where: { email } })
    if (exists) return next(ApiError.conflict('An account with that email already exists'))

    const passwordHash = await hashPassword(password)

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        profile: { create: {} },  // Empty profile row
      },
      include: { profile: true },
    })

    const token = signToken({ sub: user.id, email: user.email, plan: user.plan })

    return respond.created(res, { user: sanitizeUser(user), token })
  } catch (err) {
    return next(err)
  }
}

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body as LoginInput

    const user = await prisma.user.findUnique({
      where:   { email },
      include: { profile: true },
    })

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return next(ApiError.unauthorized('Invalid email or password'))
    }

    const token = signToken({ sub: user.id, email: user.email, plan: user.plan })

    return respond.ok(res, { user: sanitizeUser(user), token })
  } catch (err) {
    return next(err)
  }
}

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await prisma.user.findUnique({
      where:   { id: req.user!.sub },
      include: { profile: true },
    })
    if (!user) return next(ApiError.notFound('User not found'))

    return respond.ok(res, sanitizeUser(user))
  } catch (err) {
    return next(err)
  }
}

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
// JWT is stateless — client discards the token; server-side blacklist optional
export async function logout(_req: Request, res: Response) {
  return respond.ok(res, { message: 'Logged out successfully' })
}
