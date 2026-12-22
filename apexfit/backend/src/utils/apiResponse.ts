import type { Response } from 'express'

// ─── Typed API Error ──────────────────────────────────────────────────────────
export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }

  static badRequest(msg: string, code?: string) {
    return new ApiError(400, msg, code)
  }
  static unauthorized(msg = 'Unauthorized') {
    return new ApiError(401, msg, 'UNAUTHORIZED')
  }
  static forbidden(msg = 'Forbidden') {
    return new ApiError(403, msg, 'FORBIDDEN')
  }
  static notFound(msg = 'Resource not found') {
    return new ApiError(404, msg, 'NOT_FOUND')
  }
  static conflict(msg: string) {
    return new ApiError(409, msg, 'CONFLICT')
  }
  static internal(msg = 'Internal server error') {
    return new ApiError(500, msg, 'INTERNAL_ERROR')
  }
}

// ─── Consistent response helpers ──────────────────────────────────────────────
// Every helper checks res.headersSent first — if the global request-timeout
// middleware (app.ts) already responded before a slow operation (e.g. an
// Ollama call) finished, writing again would throw ERR_HTTP_HEADERS_SENT and
// crash the process. Silently no-op in that case; the client already got a
// timeout response and moved on.
export const respond = {
  ok<T>(res: Response, data: T, meta?: Record<string, unknown>) {
    if (res.headersSent) return
    return res.status(200).json({ success: true, data, ...(meta && { meta }) })
  },
  created<T>(res: Response, data: T) {
    if (res.headersSent) return
    return res.status(201).json({ success: true, data })
  },
  noContent(res: Response) {
    if (res.headersSent) return
    return res.status(204).send()
  },
  error(res: Response, err: ApiError) {
    if (res.headersSent) return
    return res.status(err.statusCode).json({
      success: false,
      error:   { message: err.message, code: err.code },
    })
  },
}
