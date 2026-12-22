import { Router } from 'express'
import { getToday, getHistory, logMeal, deleteMeal, analyzeFoodPhoto, generateMealPlanHandler } from '../controllers/nutrition.controller'
import { authenticate, requirePlan } from '../middleware/authenticate'
import { validate } from '../middleware/validate'
import { mealSchema, analyzeFoodPhotoSchema, mealPlanRequestSchema } from '../utils/schemas'

const router = Router()

router.use(authenticate)

router.get('/today',       getToday)
router.get('/history',     getHistory)
router.post('/meals',      validate(mealSchema), logMeal)
router.delete('/meals/:id', deleteMeal)
router.post('/analyze-photo', requirePlan('PRO', 'ELITE', { message: 'The AI food scanner is a Pro feature. Upgrade to scan meals from a photo.' }), validate(analyzeFoodPhotoSchema), analyzeFoodPhoto)
router.post('/meal-plan',     validate(mealPlanRequestSchema), generateMealPlanHandler)

export default router
