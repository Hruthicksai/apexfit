import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import morgan from 'morgan'
import rateLimit from 'express-rate-limit'
import { config } from './config/env'
import { errorHandler } from './middleware/errorHandler'
import { notFound } from './middleware/notFound'

// ─── Route imports ────────────────────────────────────────────────────────────
import authRoutes         from './routes/auth.routes'
import workoutRoutes      from './routes/workout.routes'
import progressRoutes     from './routes/progress.routes'
import nutritionRoutes    from './routes/nutrition.routes'
import coachRoutes        from './routes/coach.routes'
import userRoutes         from './routes/user.routes'
import subscriptionRoutes from './routes/subscription.routes'

const app = express()

console.log('[ENV] Ollama URL:', config.ollama.baseUrl)
console.log('[ENV] Chat model:', config.ollama.chatModel)
console.log('[ENV] Embed model:', config.ollama.embedModel)

// ─── Security ─────────────────────────────────────────────────────────────────
app.use(helmet())
app.use(cors({
  origin:      config.frontendUrl,
  credentials: true,
  methods:     ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
}))

// ─── Request timeout — must be longer than Ollama's response time ─────────────
// Ollama can take 60-120s on first request (model loading). Without this,
// Express closes the connection before Ollama finishes and the frontend
// shows "connection lost".
const LONG_TIMEOUT_PREFIXES = [
  '/api/coach',                    // chat
  '/api/nutrition/analyze-photo',  // vision model — was missing, caused a 30s
                                    // timeout to fire mid-request and then
                                    // crash when the real response arrived late
  '/api/nutrition/meal-plan',      // also calls Ollama, can retry internally
]
app.use((req, res, next) => {
  const timeoutMs = LONG_TIMEOUT_PREFIXES.some(p => req.path.startsWith(p)) ? 200_000 : 30_000
  res.setTimeout(timeoutMs, () => {
    if (res.headersSent) return // response already sent — nothing to do
    res.status(503).json({ success: false, error: { message: 'Request timed out. Ollama may be loading the model — try again.' } })
  })
  next()
})

// ─── Rate limiting ────────────────────────────────────────────────────────────
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      2000,
  message:  { error: 'Too many requests, please try again later.' },
}))

// Coach: 30 per minute (Ollama is local so no cost concern)
app.use('/api/coach', rateLimit({
  windowMs: 60 * 1000,
  max:      30,
  message:  { error: 'Coach rate limit reached. Please wait a moment.' },
}))

// Payment: strict to prevent brute-force
app.use('/api/subscription/upgrade', rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      10,
  message:  { error: 'Too many upgrade attempts. Please wait.' },
}))

// Food photo analysis: vision inference is heavier — keep it modest
app.use('/api/nutrition/analyze-photo', rateLimit({
  windowMs: 60 * 1000,
  max:      10,
  message:  { error: 'Too many photo scans. Please wait a moment.' },
}))

// ─── Body parsing ─────────────────────────────────────────────────────────────
// 8mb to comfortably fit a base64-encoded food photo (client-side resized
// before upload, but this leaves headroom rather than relying on that alone)
app.use(express.json({ limit: '8mb' }))
app.use(express.urlencoded({ extended: true }))
app.use(compression())

// ─── Logging ──────────────────────────────────────────────────────────────────
if (!config.isProd) app.use(morgan('dev'))
else                app.use(morgan('combined'))

// ─── Health check ─────────────────────────────────────────────────────────────
// /health         — legacy local path
// /api/health     — used by Render's health check (render.yaml → healthCheckPath)
const healthHandler = (_req: express.Request, res: express.Response) => {
  res.json({ status: 'ok', env: config.nodeEnv, ts: new Date().toISOString() })
}
app.get('/health',     healthHandler)
app.get('/api/health', healthHandler)

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',         authRoutes)
app.use('/api/users',        userRoutes)
app.use('/api/workouts',     workoutRoutes)
app.use('/api/progress',     progressRoutes)
app.use('/api/nutrition',    nutritionRoutes)
app.use('/api/coach',        coachRoutes)
app.use('/api/subscription', subscriptionRoutes)

// ─── Error handling ───────────────────────────────────────────────────────────
app.use(notFound)
app.use(errorHandler)

export default app
