import type { Request, Response, NextFunction } from 'express'
import { startOfDay, endOfDay, subDays } from 'date-fns'
import prisma from '../config/prisma'
import { respond, ApiError } from '../utils/apiResponse'
import { chat, generateInsights, generateWeeklyReport } from '../services/anthropic.service'
import { redis } from '../config/redis'
import type { CoachChatInput } from '../utils/schemas'
import type { UserFitnessContext } from '../services/anthropic.service'
import { computeStrengthSummary } from '../utils/strength'
import { getDailyBriefing as getDailyBriefingService, getRecommendedFocus, getRecoveryScore } from '../services/dailyBriefing.service'

// ─── Mifflin-St Jeor TDEE (gender-neutral) ────────────────────────────────────
function calculateTDEE(weight: number, height: number, age: number, activityLevel = 'MODERATE'): number {
  const bmr = 10 * weight + 6.25 * height - 5 * age - 78
  const multipliers: Record<string, number> = {
    SEDENTARY: 1.2, LIGHT: 1.375, MODERATE: 1.55, ACTIVE: 1.725, VERY_ACTIVE: 1.9,
  }
  return Math.round(bmr * (multipliers[activityLevel] ?? 1.55))
}

function calculateCalorieTarget(tdee: number, weight: number, targetWeight: number): number {
  const diff = targetWeight - weight
  if (diff > 1)  return tdee + 300   // bulk
  if (diff < -1) return tdee - 500   // cut
  return tdee                         // maintain
}

// ─── Build full user context for AI ──────────────────────────────────────────
export async function buildContext(userId: string): Promise<UserFitnessContext> {
  const today     = new Date()
  const todayStart = startOfDay(today)
  const todayEnd   = endOfDay(today)
  const weekAgo    = subDays(todayStart, 7)

  // Fetched separately, ahead of the batch below, because getRecommendedFocus
  // needs it as an input — the full `user` (with profile) is fetched inside
  // that same batch for everything else, so it isn't available yet at the
  // point getRecommendedFocus would need to read it.
  const profileInjuries = (await prisma.userProfile.findUnique({
    where:  { userId },
    select: { injuries: true },
  }))?.injuries ?? undefined

  const [user, latestBody, workoutStats, todayNutrition, recentWorkouts, strengthSummary, recommendedFocus, recovery] =
    await Promise.all([
      // User profile
      prisma.user.findUnique({
        where:   { id: userId },
        include: { profile: true },
      }),

      // Latest body log
      prisma.bodyLog.findFirst({
        where:   { userId },
        orderBy: { loggedAt: 'desc' },
      }),

      // Workout summary
      prisma.workout.aggregate({
        where: { userId, completed: true },
        _count: { _all: true },
      }),

      // ── TODAY's nutrition log with actual meals ───────────────────────────
      // This is what the old code was missing — it used _avg instead of today
      prisma.nutritionLog.findFirst({
        where: {
          userId,
          date: { gte: todayStart, lte: todayEnd },
        },
        include: {
          meals: {
            orderBy: { loggedAt: 'asc' },
          },
        },
      }),

      // Recent workouts this week
      prisma.workout.findMany({
        where: { userId, completed: true, completedAt: { gte: weekAgo } },
        orderBy: { completedAt: 'desc' },
        take: 5,
        select: {
          name: true, type: true, durationMin: true,
          caloriesBurned: true, completedAt: true, intensity: true,
        },
      }),

      // Strength PRs + real plateau detection (shared with /progress/strength
      // so the AI coach and the Progress page never disagree)
      computeStrengthSummary(userId),

      // Recommended training focus + recovery score — SAME functions the
      // Daily Briefing card uses, so the coach and the dashboard never
      // recommend something different from each other.
      getRecommendedFocus(userId, profileInjuries),
      getRecoveryScore(userId),
    ])

  // ── Calculate personalised calorie and macro targets ─────────────────────
  const weight       = latestBody?.weight         ?? 75
  const height       = user?.profile?.height      ?? 170
  const age          = user?.profile?.age         ?? 25
  const targetWeight = user?.profile?.targetWeight ?? weight
  const activityLevel = user?.profile?.activityLevel ?? 'MODERATE'

  const tdee           = calculateTDEE(weight, height, age, activityLevel)
  const calorieTarget  = calculateCalorieTarget(tdee, weight, targetWeight)
  const proteinTarget  = Math.round(weight * 2)
  const fatsTarget     = Math.round((calorieTarget * 0.25) / 9)
  const carbsTarget    = Math.round((calorieTarget - proteinTarget * 4 - fatsTarget * 9) / 4)

  // ── Today's actual intake ─────────────────────────────────────────────────
  const caloriesConsumed = todayNutrition?.calories  ?? 0
  const proteinConsumed  = Math.round(todayNutrition?.proteinG ?? 0)
  const carbsConsumed    = Math.round(todayNutrition?.carbsG   ?? 0)
  const fatsConsumed     = Math.round(todayNutrition?.fatsG    ?? 0)

  // Format today's meals for AI context
  const todayMeals = (todayNutrition?.meals ?? []).map(m => ({
    name:    m.name,
    calories: m.calories,
    proteinG: Math.round(m.proteinG),
    carbsG:   Math.round(m.carbsG),
    fatsG:    Math.round(m.fatsG),
    items:    m.items ?? '',
  }))

  // Goal direction label
  const goalDiff = targetWeight - weight
  const goalLabel = goalDiff > 1
    ? `GAIN ${goalDiff.toFixed(1)} kg (CALORIE SURPLUS — eat MORE than ${tdee} kcal TDEE)`
    : goalDiff < -1
      ? `LOSE ${Math.abs(goalDiff).toFixed(1)} kg (CALORIE DEFICIT — eat LESS than ${tdee} kcal TDEE)`
      : 'MAINTAIN / RECOMPOSE'

  // First real plateau (if any), used for the top-level "Plateau detected"
  // line in the system prompt — previously this was never set, so that line
  // never fired even when a lift genuinely stalled.
  const plateauLift = strengthSummary.find(s => s.plateau)?.exerciseName

  return {
    name:          user?.name,
    weight,
    height,
    targetWeight,
    bodyFat:       latestBody?.bodyFat      ?? undefined,
    muscleMass:    latestBody?.muscleMass   ?? undefined,
    totalWorkouts: workoutStats._count._all,
    streak:        undefined, // computed client-side
    equipment:     user?.profile?.equipment ?? undefined,
    injuries:      (user?.profile as any)?.injuries ?? undefined,
    recoveryScore: recovery.score,
    recoveryNote:  recovery.note,
    recommendedFocus,

    // Personalised targets (not hardcoded)
    caloriesTarget: calorieTarget,
    caloriesConsumed,
    proteinTarget,
    proteinToday:  proteinConsumed,
    carbsConsumed,
    carbsTarget,
    fatsConsumed,
    fatsTarget,

    // Goal direction (prevents AI from confusing bulk vs cut)
    goalDirection: goalLabel,

    // Today's meals detail
    todayMeals: todayMeals.length > 0 ? todayMeals : undefined,

    // Recent workouts
    recentWorkouts: recentWorkouts.map(w => ({
      name:      w.name,
      type:      w.type,
      duration:  w.durationMin,
      calories:  w.caloriesBurned,
      completed: true,
      intensity: w.intensity ?? undefined,
    })),

    // Strength PRs — real target/pct/plateau, shared with /progress/strength
    strengthPRs: strengthSummary.map(s => ({
      lift:    s.exerciseName,
      current: s.current,
      target:  s.target,
      pct:     s.pct,
      plateau: s.plateau,
    })),
    plateauLift,
  } as UserFitnessContext & {
    caloriesTarget?: number; carbsConsumed?: number; carbsTarget?: number
    fatsConsumed?: number; fatsTarget?: number; goalDirection?: string
    todayMeals?: typeof todayMeals
  }
}

const FREE_COACH_MESSAGE_LIMIT = 5

// "Per session" = since this JWT was issued (its `iat` claim) — a fresh
// login naturally gets a fresh quota without needing a separate sessions
// table. Redis is used only as a counter; if Redis is down, we fail OPEN
// (allow the message through, just log it) rather than blocking the whole
// coach feature on a caching layer that's explicitly optional elsewhere in
// this app (see config/redis.ts) — a stricter fail-closed policy would be
// more appropriate for a paid product, but isn't worth it for a demo app
// where Redis being down shouldn't take down the AI coach entirely.
async function checkFreeMessageLimit(userId: string, iat: number | undefined): Promise<{ allowed: boolean; remaining: number | null }> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true } })
  if (!user) return { allowed: false, remaining: 0 }
  if (user.plan !== 'FREE') return { allowed: true, remaining: null } // PRO/ELITE = unlimited

  const key = `coach:msgcount:${userId}:${iat ?? 'unknown'}`
  try {
    const count = await redis.incr(key)
    if (count === 1) await redis.expire(key, 60 * 60 * 24) // 24h safety TTL so keys don't accumulate forever
    const remaining = Math.max(0, FREE_COACH_MESSAGE_LIMIT - count)
    return { allowed: count <= FREE_COACH_MESSAGE_LIMIT, remaining }
  } catch (err) {
    console.warn('[CoachLimit] Redis unavailable, failing open (allowing message):', (err as Error).message)
    return { allowed: true, remaining: null }
  }
}

// ─── POST /api/coach/chat ─────────────────────────────────────────────────────
export async function coachChat(req: Request, res: Response, next: NextFunction) {
  try {
    const userId  = req.user!.sub
    const { messages, userContext } = req.body as CoachChatInput

    const limitCheck = await checkFreeMessageLimit(userId, req.user!.iat)
    if (!limitCheck.allowed) {
      return next(ApiError.forbidden(
        `You've reached the Free plan limit of ${FREE_COACH_MESSAGE_LIMIT} AI coach messages per session. Upgrade to Pro for unlimited coaching.`,
        'COACH_LIMIT_REACHED',
      ))
    }

    const dbCtx = await buildContext(userId)

    const latestUserMessage = [...messages]
      .reverse()
      .find(m => m.role === 'user')
      ?.content ?? ''

    const { buildRAGContext } = await import('../services/rag.service')
    const ragContext = await buildRAGContext(userId, latestUserMessage)

    const ctx = {
      ...dbCtx,
      ...(userContext ?? {}),
      ragContext: ragContext || undefined,
    }

    const result = await chat(messages, ctx)

    if (latestUserMessage) {
      prisma.coachMessage.createMany({
        data: [
          { userId, role: 'user',      content: latestUserMessage, tokens: 0 },
          { userId, role: 'assistant', content: result.content,    tokens: result.outputTokens },
        ],
      }).catch(console.error)
    }

    return respond.ok(res, {
      message: result.content,
      rag:     { chunksUsed: ragContext ? ragContext.split('\n\n').length : 0 },
      usage:   { input: result.inputTokens, output: result.outputTokens },
      limit:   { remaining: limitCheck.remaining }, // null = unlimited (PRO/ELITE)
    })
  } catch (err) {
    return next(err)
  }
}

// ─── GET /api/coach/insights ──────────────────────────────────────────────────
export async function getInsights(req: Request, res: Response, next: NextFunction) {
  try {
    const userId   = req.user!.sub
    const cacheKey = `insights:${userId}`

    const cached = await redis.get(cacheKey).catch(() => null)
    if (cached) return respond.ok(res, JSON.parse(cached))

    const ctx  = await buildContext(userId)
    const raw  = await generateInsights(ctx)
    let parsed
    try {
      parsed = JSON.parse(raw.replace(/```json|```/g, '').trim())
    } catch {
      parsed = []
    }
    await redis.setex(cacheKey, 3600, JSON.stringify(parsed)).catch(() => null)
    return respond.ok(res, parsed)
  } catch (err) {
    return next(err)
  }
}

// ─── GET /api/coach/report/weekly ────────────────────────────────────────────
export async function getWeeklyReport(req: Request, res: Response, next: NextFunction) {
  try {
    const userId   = req.user!.sub
    const cacheKey = `weekly-report:${userId}`

    const cached = await redis.get(cacheKey).catch(() => null)
    if (cached) return respond.ok(res, { report: cached })

    const ctx    = await buildContext(userId)
    const report = await generateWeeklyReport(ctx, {})
    await redis.setex(cacheKey, 60 * 60 * 24 * 7, report).catch(() => null)
    return respond.ok(res, { report })
  } catch (err) {
    return next(err)
  }
}

// ─── GET /api/coach/history ───────────────────────────────────────────────────
export async function getChatHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const limit  = parseInt(String(req.query.limit ?? '50'), 10)
    const messages = await prisma.coachMessage.findMany({
      where:   { userId },
      orderBy: { createdAt: 'desc' },
      take:    limit,
    })
    return respond.ok(res, messages.reverse())
  } catch (err) {
    return next(err)
  }
}

// ─── POST /api/coach/recommended-workout ─────────────────────────────────────
// Full flow: Daily Briefing's recommended focus → same full personalized
// context used by chat → RAG-grounded → complete structured workout with
// sets/reps/rest/progression/reasoning. Not chat text — structured JSON the
// frontend renders as a real workout card.
export async function generateRecommendedWorkoutHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const ctx = await buildContext(userId)
    const { generateRecommendedWorkout } = await import('../services/workoutRecommendation.service')
    const workout = await generateRecommendedWorkout(userId, ctx)
    return respond.ok(res, workout)
  } catch (err) {
    console.error('[RecommendedWorkout] Generation failed:', (err as Error).message)
    return next(ApiError.badRequest(
      (err as Error).message || 'Could not generate a workout right now. Try again.',
      'WORKOUT_GEN_FAILED',
    ))
  }
}
// Real data end to end: yesterday's actual logged workout + protein, a
// genuine least-recently-trained-muscle-group recommendation, real protein
// remaining, a USDA-grounded dinner suggestion, and a training-load-based
// recovery heuristic (not biometric data — this app has no HRV/sleep input).
export async function getDailyBriefingHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const proteinTarget = Number(req.query.proteinTarget) || 0
    const profile = await prisma.userProfile.findUnique({ where: { userId }, select: { injuries: true } })
    const briefing = await getDailyBriefingService(userId, proteinTarget, profile?.injuries ?? undefined)
    return respond.ok(res, briefing)
  } catch (err) {
    return next(err)
  }
}
