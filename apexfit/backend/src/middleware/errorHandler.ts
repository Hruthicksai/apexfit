import type { Request, Response, NextFunction } from 'express'
import { ApiError } from '../utils/apiResponse'
import { config } from '../config/env'

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  // A response was already sent for this request (e.g. the global timeout
  // middleware fired before this error arrived) — writing again would throw
  // ERR_HTTP_HEADERS_SENT and crash the process. Delegate to Express's
  // built-in final handler instead, which safely just closes the connection.
  if (res.headersSent) {
    console.error('[ErrorHandler] Error arrived after response already sent — ignoring:', err.message)
    return next(err)
  }

  // Known API errors
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        message: err.message,
        code:    err.code,
      },
    })
  }

  // Prisma unique constraint
  if ((err as any).code === 'P2002') {
    return res.status(409).json({
      success: false,
      error: { message: 'A record with that value already exists', code: 'CONFLICT' },
    })
  }

  // Prisma record not found
  if ((err as any).code === 'P2025') {
    return res.status(404).json({
      success: false,
      error: { message: 'Record not found', code: 'NOT_FOUND' },
    })
  }

  // Unhandled — log and return generic 500
  console.error('[Unhandled Error]', err)

  return res.status(500).json({
    success: false,
    error: {
      message: config.isProd ? 'Internal server error' : err.message,
      code:    'INTERNAL_ERROR',
      ...(config.isProd ? {} : { stack: err.stack }),
    },
  })
}
