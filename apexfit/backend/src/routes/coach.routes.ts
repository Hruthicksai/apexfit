import { Router } from 'express'
import {
  coachChat,
  getInsights,
  getWeeklyReport,
  getChatHistory,
  getDailyBriefingHandler,
  generateRecommendedWorkoutHandler,
} from '../controllers/coach.controller'
import { authenticate } from '../middleware/authenticate'
import { requirePlan } from '../middleware/authenticate'
import { validate } from '../middleware/validate'
import { coachChatSchema } from '../utils/schemas'

const router = Router()

router.use(authenticate)

// Chat available to all plans; insights and report require PRO+
router.post('/chat',                validate(coachChatSchema), coachChat)
router.get('/insights',             requirePlan('PRO', 'ELITE'), getInsights)
router.get('/report/weekly',        requirePlan('PRO', 'ELITE'), getWeeklyReport)
router.get('/history',              getChatHistory)
router.get('/daily-briefing',       getDailyBriefingHandler)
router.post('/recommended-workout', generateRecommendedWorkoutHandler)

export default router
