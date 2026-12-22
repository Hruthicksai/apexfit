import type { Request, Response, NextFunction } from 'express'
import { startOfDay } from 'date-fns'
import prisma from '../config/prisma'
import { ApiError, respond } from '../utils/apiResponse'
import type { MealInput, AnalyzeFoodPhotoInput, MealPlanRequestInput } from '../utils/schemas'
import { analyzeFoodPhoto as analyzeFoodPhotoVision } from '../services/vision.service'
import { generateMealPlan as generateMealPlanService } from '../services/mealPlan.service'

// Upsert today's nutrition log, return it with meals
async function getOrCreateTodayLog(userId: string) {
  const today = startOfDay(new Date())
  return prisma.nutritionLog.upsert({
    where:  { userId_date: { userId, date: today } },
    create: { userId, date: today },
    update: {},
    include: { meals: { orderBy: { loggedAt: 'asc' } } },
  })
}

// ─── GET /api/nutrition/today ─────────────────────────────────────────────────
export async function getToday(req: Request, res: Response, next: NextFunction) {
  try {
    const log = await getOrCreateTodayLog(req.user!.sub)
    return respond.ok(res, log)
  } catch (err) {
    return next(err)
  }
}

// ─── GET /api/nutrition/history ───────────────────────────────────────────────
export async function getHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const days   = Math.min(parseInt(String(req.query.days ?? '30'), 10), 365)

    const logs = await prisma.nutritionLog.findMany({
      where:   { userId },
      include: { meals: true },
      orderBy: { date: 'desc' },
      take:    days,
    })

    return respond.ok(res, logs)
  } catch (err) {
    return next(err)
  }
}

// ─── POST /api/nutrition/meals ────────────────────────────────────────────────
export async function logMeal(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.sub
    const { name, items, calories, proteinG, carbsG, fatsG, loggedAt } =
      req.body as MealInput

    // Ensure today's log exists
    const log = await getOrCreateTodayLog(userId)

    const meal = await prisma.meal.create({
      data: {
        userId,
        nutritionLogId: log.id,
        name,
        items,
        calories,
        proteinG:  proteinG ?? 0,
        carbsG:    carbsG   ?? 0,
        fatsG:     fatsG    ?? 0,
        loggedAt:  loggedAt ? new Date(loggedAt) : new Date(),
      },
    })

    // Recompute daily totals
    const allMeals = await prisma.meal.findMany({ where: { nutritionLogId: log.id } })
    const totals = allMeals.reduce(
      (acc, m) => ({
        calories: acc.calories + m.calories,
        proteinG: acc.proteinG + m.proteinG,
        carbsG:   acc.carbsG   + m.carbsG,
        fatsG:    acc.fatsG    + m.fatsG,
      }),
      { calories: 0, proteinG: 0, carbsG: 0, fatsG: 0 },
    )

    await prisma.nutritionLog.update({
      where: { id: log.id },
      data:  totals,
    })

    // ── RAG: embed this meal so the AI can retrieve it later ──────────────────
    // Fire-and-forget — does NOT block the HTTP response
    ;(async () => {
      try {
        const { storeEmbedding } = await import('../config/embeddings')
        const { format: fmt }    = await import('date-fns')

        const dateStr = fmt(new Date(), 'MMM d, yyyy')

        const chunkText = [
          `Meal logged on ${dateStr}: "${meal.name}"`,
          `Calories: ${meal.calories} kcal`,
          `Protein: ${Math.round(meal.proteinG)}g, Carbs: ${Math.round(meal.carbsG)}g, Fats: ${Math.round(meal.fatsG)}g`,
          meal.items ? `Items: ${meal.items}` : '',
        ].filter(Boolean).join('\n')

        await storeEmbedding(userId, 'meal', chunkText, {
          mealId: meal.id,
          nutritionLogId: log.id,
          date:   new Date().toISOString(),
        })
      } catch (embeddingErr) {
        // Never crash the main request — RAG is best-effort
        console.error('[RAG] Meal embedding failed:', embeddingErr)
      }
    })()

    // ── RAG: protein intake feeds the plateau root-cause analysis, so a
    // logged meal can change which factor(s) currently explain a plateau
    // (e.g. a protein dip resolving mid-window). Refresh so that stays
    // current instead of citing a stale cause. Fire-and-forget.
    import('../services/rag.service')
      .then(({ refreshProfileSnapshot }) => refreshProfileSnapshot(userId))
      .catch(err => console.error('[RAG] profile snapshot refresh (addMeal) failed:', err))

    return respond.created(res, meal)
  } catch (err) {
    return next(err)
  }
}

// ─── DELETE /api/nutrition/meals/:id ─────────────────────────────────────────
export async function deleteMeal(req: Request, res: Response, next: NextFunction) {
  try {
    const meal = await prisma.meal.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
    })
    if (!meal) return next(ApiError.notFound('Meal not found'))

    await prisma.meal.delete({ where: { id: req.params.id } })

    // Recompute daily totals so they stay in sync with the remaining meals
    const remaining = await prisma.meal.findMany({ where: { nutritionLogId: meal.nutritionLogId } })
    const totals = remaining.reduce(
      (acc, m) => ({
        calories: acc.calories + m.calories,
        proteinG: acc.proteinG + m.proteinG,
        carbsG:   acc.carbsG   + m.carbsG,
        fatsG:    acc.fatsG    + m.fatsG,
      }),
      { calories: 0, proteinG: 0, carbsG: 0, fatsG: 0 },
    )
    await prisma.nutritionLog.update({
      where: { id: meal.nutritionLogId },
      data:  totals,
    })

    return respond.noContent(res)
  } catch (err) {
    return next(err)
  }
}

// ─── POST /api/nutrition/meal-plan ───────────────────────────────────────────
// Returns a GENERATED meal plan only — does NOT write to the database. Every
// food's calorie/macro numbers come from a real USDA lookup (see
// mealPlan.service.ts), not from the LLM's own guess. The frontend can log
// any individual meal from the plan via the normal POST /api/nutrition/meals
// endpoint if the user wants to keep it.
export async function generateMealPlanHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { calories, proteinG, carbsG, fatsG, mealsPerDay, dietaryNotes } =
      req.body as MealPlanRequestInput

    const plan = await generateMealPlanService({
      userId: req.user!.sub,
      calories, proteinG, carbsG, fatsG, mealsPerDay, dietaryNotes,
    })

    return respond.ok(res, plan)
  } catch (err) {
    console.error('[MealPlan] Generation failed:', (err as Error).message)
    return next(ApiError.badRequest(
      (err as Error).message || 'Could not generate a meal plan right now. Try again.',
      'MEAL_PLAN_FAILED',
    ))
  }
}
// Returns an AI estimate only — does NOT write to the database. The frontend
// shows the result for the user to review/edit, then logs it via the normal
// POST /api/nutrition/meals endpoint (so it goes through the same validation,
// daily-totals recompute, and RAG embedding as any other meal).
export async function analyzeFoodPhoto(req: Request, res: Response, next: NextFunction) {
  try {
    const { image } = req.body as AnalyzeFoodPhotoInput
    // Ollama wants raw base64 — strip a data: URL prefix if present
    const base64 = image.includes(',') ? image.split(',')[1] : image

    const result = await analyzeFoodPhotoVision(base64)
    return respond.ok(res, result)
  } catch (err) {
    console.error('[Vision] Food photo analysis failed:', (err as Error).message)
    return next(ApiError.badRequest(
      (err as Error).message || 'Could not analyze that photo. Try a clearer, well-lit shot.',
      'VISION_ANALYSIS_FAILED',
    ))
  }
}
