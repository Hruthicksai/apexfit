import { Router } from 'express'
import {
  getBodyStats,
  logBodyStats,
  getStrengthPRs,
  logStrength,
  listExercises,
  getWeeklyStats,
  getPlateauAnalysis,
} from '../controllers/progress.controller'
import { authenticate } from '../middleware/authenticate'
import { validate } from '../middleware/validate'
import { bodyLogSchema, strengthLogSchema } from '../utils/schemas'

const router = Router()

router.use(authenticate)

router.get('/body',      getBodyStats)
router.post('/body',     validate(bodyLogSchema), logBodyStats)
router.get('/strength',  getStrengthPRs)
router.post('/strength', validate(strengthLogSchema), logStrength)
router.get('/exercises', listExercises)
router.get('/weekly',    getWeeklyStats)
router.get('/plateau-analysis/:exerciseId', getPlateauAnalysis)

export default router
