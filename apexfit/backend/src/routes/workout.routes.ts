import { Router } from 'express'
import {
  listWorkouts,
  getWorkout,
  createWorkout,
  updateWorkout,
  deleteWorkout,
  completeWorkout,
} from '../controllers/workout.controller'
import { authenticate } from '../middleware/authenticate'
import { validate } from '../middleware/validate'
import { createWorkoutSchema, completeWorkoutSchema, updateWorkoutSchema } from '../utils/schemas'

const router = Router()

router.use(authenticate)

router.get('/',    listWorkouts)
router.get('/:id', getWorkout)
router.post('/',   validate(createWorkoutSchema), createWorkout)
router.patch('/:id', validate(updateWorkoutSchema), updateWorkout)
router.delete('/:id', deleteWorkout)
router.post('/:id/complete', validate(completeWorkoutSchema), completeWorkout)

export default router
