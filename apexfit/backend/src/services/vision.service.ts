import { config } from '../config/env'

const VISION_MODEL = config.ollama.visionModel
const BASE_URL      = config.ollama.baseUrl

// 90s timeout — vision models are slower than text models and may need to
// load on first request, but this still has to feel responsive in a chat UI.
const VISION_TIMEOUT_MS = 90_000

// ─── Types ────────────────────────────────────────────────────────────────────
export interface FoodAnalysisResult {
  foodName:   string
  items:      string
  calories:   number
  proteinG:   number
  carbsG:     number
  fatsG:      number
  confidence: number   // 0–1, model's own estimate of how sure it is
  notes?:     string
}

const SYSTEM_PROMPT = [
  'You are a nutrition vision analyst for a fitness app.',
  'Look at the photo of food and estimate its nutrition.',
  'Respond with ONLY a single raw JSON object — no markdown fences, no commentary, no extra text.',
  'Use exactly this shape:',
  '{"foodName": string, "items": string, "calories": number, "proteinG": number, "carbsG": number, "fatsG": number, "confidence": number, "notes": string}',
  '',
  '- "foodName": a short title for the meal (e.g. "Grilled chicken bowl")',
  '- "items": comma-separated list of what you can identify on the plate',
  '- calories/proteinG/carbsG/fatsG: your best numeric estimate for the WHOLE portion shown',
  '- "confidence": 0 to 1 — how confident you are in this estimate given photo clarity/angle',
  '- "notes": one short sentence flagging anything that affects accuracy (e.g. hidden sauces, unclear portion size). Empty string if nothing notable.',
  'If you cannot identify any food in the image, set foodName to "Unrecognized" and confidence to 0.',
].join('\n')

// ─── Ollama vision call ───────────────────────────────────────────────────────
async function callOllamaVision(base64Image: string): Promise<string> {
  const controller = new AbortController()
  const timeout = setTimeout(() => {
    controller.abort()
    console.warn('[VISION] Request aborted after ' + VISION_TIMEOUT_MS / 1000 + 's')
  }, VISION_TIMEOUT_MS)

  try {
    console.log('[VISION] Analyzing photo with', VISION_MODEL, 'at', BASE_URL)

    const response = await fetch(BASE_URL + '/api/generate', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      signal:  controller.signal,
      body: JSON.stringify({
        model:  VISION_MODEL,
        system: SYSTEM_PROMPT,
        prompt: 'Analyze this food photo and return the JSON estimate now.',
        images: [base64Image],
        stream: false,
        format: 'json',
        options: { temperature: 0.2, num_predict: 400 },
      }),
    })

    clearTimeout(timeout)

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error('Vision model error ' + response.status + ': ' + (detail || response.statusText))
    }

    const data = (await response.json()) as { response?: string }
    return (data.response ?? '').trim()
  } catch (err: any) {
    clearTimeout(timeout)
    if (err?.name === 'AbortError') {
      throw new Error('Photo analysis timed out. The vision model may still be loading — try again in a moment.')
    }
    if (err?.cause?.code === 'ECONNREFUSED' || err?.code === 'ECONNREFUSED') {
      throw new Error('Could not reach the local AI model. Make sure Ollama is running.')
    }
    throw err
  }
}

// ─── Parse + sanitize the model's JSON response ───────────────────────────────
function parseFoodAnalysis(raw: string): FoodAnalysisResult {
  const cleaned = raw.replace(/```json|```/g, '').trim()
  const match   = cleaned.match(/\{[\s\S]*\}/)
  if (!match) {
    throw new Error('Vision model did not return a recognizable result. Try a clearer, well-lit photo.')
  }

  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(match[0])
  } catch {
    throw new Error('Vision model returned malformed data. Try again with a clearer photo.')
  }

  const num = (v: unknown, max = 5000) => {
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0) return 0
    return Math.min(n, max)
  }

  const result: FoodAnalysisResult = {
    foodName:   String(parsed.foodName ?? 'Unidentified meal').slice(0, 120) || 'Unidentified meal',
    items:      String(parsed.items ?? '').slice(0, 300),
    calories:   Math.round(num(parsed.calories, 5000)),
    proteinG:   Math.round(num(parsed.proteinG, 500)),
    carbsG:     Math.round(num(parsed.carbsG, 500)),
    fatsG:      Math.round(num(parsed.fatsG, 500)),
    confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
    notes:      parsed.notes ? String(parsed.notes).slice(0, 300) : undefined,
  }

  return result
}

// ─── Public entry point ───────────────────────────────────────────────────────
export async function analyzeFoodPhoto(base64Image: string): Promise<FoodAnalysisResult> {
  const raw = await callOllamaVision(base64Image)
  return parseFoodAnalysis(raw)
}
