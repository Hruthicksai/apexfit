import 'dotenv/config'

const FALLBACK_JWT_SECRET = 'dev-secret-change-me'

// ─── Environment Config ───────────────────────────────────────────────────────
export const config = {
  port: parseInt(process.env.PORT ?? '4000', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',

  jwtSecret: process.env.JWT_SECRET ?? FALLBACK_JWT_SECRET,
  // Was 7d — shortened, since a long-lived token combined with a browser
  // that keeps localStorage across separate runs/downloads of this app
  // (localStorage is scoped to origin+port, not to which copy of the code
  // is running) is exactly what makes a "fresh" run silently skip the
  // login screen. Override with your own value in .env if you want it
  // shorter/longer for your use case — express's jwt lib accepts things
  // like '15m', '2h', '1d', '30d'.
  jwtExpires: process.env.JWT_EXPIRES_IN ?? '1d',

  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:3000',

  anthropicKey: process.env.ANTHROPIC_API_KEY ?? '',

  ollama: {
    baseUrl: (process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434').replace(/\/$/, ''),
    embedModel: process.env.OLLAMA_EMBED_MODEL ?? 'nomic-embed-text',
    chatModel: process.env.OLLAMA_CHAT_MODEL ?? 'qwen3:8b',
    // Multimodal model used for food-photo calorie detection. Must be a
    // vision-capable model pulled in Ollama, e.g. `ollama pull llava`.
    visionModel: process.env.OLLAMA_VISION_MODEL ?? 'llava',
  },

  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY ?? '',
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? '',
    proPriceId: process.env.STRIPE_PRO_PRICE_ID ?? '',
  },

  redis: {
    url: process.env.REDIS_URL ?? 'redis://localhost:6379',
  },

  usda: {
    // Free, no-signup key with low rate limits (30/hr, 50/day) — fine for a
    // demo. Get your own free key at https://fdc.nal.usda.gov/api-key-signup
    // and set USDA_API_KEY for anything beyond casual testing.
    apiKey: process.env.USDA_API_KEY ?? 'DEMO_KEY',
    baseUrl: 'https://api.nal.usda.gov/fdc/v1',
  },
} as const

// ─── JWT secret safety check ──────────────────────────────────────────────────
// Every copy of this codebase that doesn't set its own JWT_SECRET shares the
// SAME fallback value — meaning a token signed by ANY instance running on
// the default secret is a valid, verifiable login on every OTHER instance
// running on the same default, indefinitely, until it expires. That's a
// real security issue in production (anyone who has seen this source knows
// the default and can forge a valid login), so this refuses to start rather
// than silently run insecure. In dev it's just a loud warning, since it's
// also directly what causes the confusing "why did a fresh copy of the app
// skip the login screen" symptom — the browser has a still-valid token from
// a previous run in localStorage, and this server (using the same default
// secret) happily accepts it.
if (config.jwtSecret === FALLBACK_JWT_SECRET) {
  if (config.isProd) {
    throw new Error(
      'JWT_SECRET is not set. Refusing to start in production with the default ' +
      'placeholder secret — set a real, random JWT_SECRET in your .env file.',
    )
  }
  console.warn(
    '[SECURITY] JWT_SECRET is not set — using the default development secret. ' +
    'Every copy of this codebase shares this value, so a login token from a ' +
    'previous run stays valid on any other run using the same default. Set a ' +
    'real JWT_SECRET in backend/.env to fix this for good.',
  )
}
