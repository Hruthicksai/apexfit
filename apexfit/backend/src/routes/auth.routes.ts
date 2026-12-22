import { Router } from 'express'
import { register, login, me, logout } from '../controllers/auth.controller'
import { authenticate } from '../middleware/authenticate'
import { validate } from '../middleware/validate'
import { registerSchema, loginSchema } from '../utils/schemas'

const router = Router()

router.post('/register', validate(registerSchema), register)
router.post('/login',    validate(loginSchema),    login)
router.post('/logout',   authenticate,             logout)
router.get('/me',        authenticate,             me)

export default router
