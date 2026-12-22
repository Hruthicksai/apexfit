import { Router } from 'express'
import { getMe, updateMe, deleteMe } from '../controllers/user.controller'
import { authenticate } from '../middleware/authenticate'
import { validate } from '../middleware/validate'
import { updateProfileSchema } from '../utils/schemas'

const router = Router()

router.use(authenticate)

router.get('/',    getMe)
router.patch('/',  validate(updateProfileSchema), updateMe)
router.delete('/', deleteMe)

export default router
