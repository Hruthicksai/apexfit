import type { Request, Response, NextFunction } from 'express'
import type { ZodSchema } from 'zod'
import { ApiError } from '../utils/apiResponse'

type Source = 'body' | 'query' | 'params'

export function validate(schema: ZodSchema, source: Source = 'body') {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source])
    if (!result.success) {
      const message = result.error.errors
        .map((e) => `${e.path.join('.')}: ${e.message}`)
        .join('; ')
      return next(ApiError.badRequest(message, 'VALIDATION_ERROR'))
    }
    req[source] = result.data
    return next()
  }
}
