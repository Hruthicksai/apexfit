import { Router } from 'express'
import { authenticate } from '../middleware/authenticate'
import {
  getPlans,
  getStatus,
  upgradePlan,
  cancelPlan,
} from '../controllers/subscription.controller'

const router = Router()

// Public — no auth needed
router.get('/plans', getPlans)

// Protected
router.get('/status',       authenticate, getStatus)
router.post('/upgrade',     authenticate, upgradePlan)
router.post('/cancel',      authenticate, cancelPlan)

export default router
