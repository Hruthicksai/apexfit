import type { Request, Response, NextFunction } from 'express'
import prisma from '../config/prisma'
import { ApiError, respond } from '../utils/apiResponse'
import { sanitizeUser } from '../utils/auth'
import type { UpdateProfileInput } from '../utils/schemas'

// ─── GET /api/users/me ────────────────────────────────────────────────────────
export async function getMe(req: Request, res: Response, next: NextFunction) {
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

// ─── PATCH /api/users/me ──────────────────────────────────────────────────────
export async function updateMe(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const { name, height, targetWeight, age, activityLevel, goals, equipment, injuries } =
      req.body as UpdateProfileInput

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(name && { name }),
        profile: {
          upsert: {
            create: { height, targetWeight, age, activityLevel, goals, equipment, injuries },
            update: {
              ...(height        !== undefined && { height }),
              ...(targetWeight  !== undefined && { targetWeight }),
              ...(age           !== undefined && { age }),
              ...(activityLevel !== undefined && { activityLevel }),
              ...(goals         !== undefined && { goals }),
              ...(equipment     !== undefined && { equipment }),
              ...(injuries      !== undefined && { injuries }),
            },
          },
        },
      },
      include: { profile: true },
    })

    // Fire-and-forget — equipment/injuries/goals/stats just changed, so the
    // RAG-searchable profile snapshot is stale. Never blocks or fails this
    // response if it errors.
    import('../services/rag.service')
      .then(({ refreshProfileSnapshot }) => refreshProfileSnapshot(userId))
      .catch(err => console.error('[RAG] profile snapshot refresh (updateMe) failed:', err))

    return respond.ok(res, sanitizeUser(user))
  } catch (err) {
    return next(err)
  }
}

// ─── DELETE /api/users/me ─────────────────────────────────────────────────────
export async function deleteMe(req: Request, res: Response, next: NextFunction) {
  try {
    await prisma.user.delete({ where: { id: req.user!.sub } })
    return respond.noContent(res)
  } catch (err) {
    return next(err)
  }
}
