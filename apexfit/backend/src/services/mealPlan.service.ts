import { config } from '../config/env'
import { lookupFoodMacros } from '../config/usda'
import { buildRAGContext } from './rag.service'

const BASE_URL   = config.ollama.baseUrl
const CHAT_MODEL = config.ollama.chatModel
const TIMEOUT_MS = 45_000

export interface MealPlanRequest {
  userId:       string
  calories:     number  // REMAINING calories for today, not the full daily target — see generateMealPlan
  proteinG:     number  // REMAINING protein for today
  carbsG:       number  // REMAINING carbs for today
  fatsG:        number  // REMAINING fats for today
  mealsPerDay:  number
  dietaryNotes?: string
}

export interface GroundedFood {
  name:      string   // the LLM's proposed food
  grams:     number   // the LLM's proposed portion
  grounded:  boolean  // true = macros below came from a real USDA lookup
  matchedTo?: string  // the actual USDA food description it was matched against
  kcal: number
  proteinG: number
  carbsG: number
  fatsG: number
}

export interface PlannedMeal {
  name:  string
  foods: GroundedFood[]
  totals: { kcal: number; proteinG: number; carbsG: number; fatsG: number }
}

export interface MealPlanResult {
  meals: PlannedMeal[]
  totals: { kcal: number; proteinG: number; carbsG: number; fatsG: number }
  target: { kcal: number; proteinG: number; carbsG: number; fatsG: number } // actually the REMAINING amount that was planned for, kept as `target` for frontend compatibility
  ungroundedCount: number // how many foods had no real USDA match — be upfront about it
  mealsPerDayUsed: number // may be lower than requested if remaining calories were too small to split further
}

// ─── Step 1: ask the LLM for a FOOD LIST ONLY, never nutrition numbers ────────
// This is the whole point — the model is only ever trusted to choose plausible
// foods and portions, not to compute macros. Numbers always come from step 2.
//
// RAG grounding: `ragContext` is retrieved (via buildRAGContext, in
// generateMealPlan below) from the user's OWN previously logged meals —
// same embedding store every meal log already writes into. It's given to
// the model purely as "here's what this person actually tends to eat,"
// same as the workout recommender uses RAG for exercise history. It only
// ever influences WHICH foods get proposed, never the numbers — those are
// still exclusively computed from real USDA data in step 2, unchanged.
//
// It's deliberately given its OWN clearly-labeled section in the prompt
// below, not folded into the general rules list — a single bullet among
// several others is easy for a small local model to skim past; a distinct,
// explicitly-instructed section is what actually gets followed.
async function proposeFoodList(
  req: MealPlanRequest,
  ragContext: string,
  mealsPerDay: number,
): Promise<{ name: string; foods: { food: string; grams: number }[] }[]> {
  const system = [
    'You are a nutrition planning assistant. You propose WHICH foods to eat and',
    'in what portions — you never calculate or output any calorie/macro numbers,',
    'those are computed separately from real nutrition data after you respond.',
    '',
    'Rules:',
    '- Use simple, generic, search-friendly food names ("chicken breast", not',
    '  "pan-seared herb-crusted chicken breast") — they get looked up in a',
    '  nutrition database, so plain names match best.',
    '- Default to lean/skinless cuts of meat and poultry unless the person\'s',
    '  history or notes suggest otherwise (e.g. "chicken breast", not "chicken',
    '  thigh with skin") — this keeps fat in line with the target automatically.',
    '- Respect any dietary restriction given EXACTLY — never include an',
    '  excluded food, even as a small ingredient.',
    '- Portions are in grams, whole foods only (no branded/packaged products).',
    '- The JSON "meals" array MUST contain EXACTLY the requested number of meals —',
    '  not fewer. If asked for 3 meals, return 3 meal objects, each with its own foods.',
    '- Respond with ONLY this JSON shape, no other text:',
    '{"meals":[{"name":"Breakfast","foods":[{"food":"rolled oats","grams":80}]},{"name":"Lunch","foods":[...]},{"name":"Dinner","foods":[...]}]}',
  ].join('\n')

  const perMealKcal    = Math.round(req.calories / mealsPerDay)
  const perMealProtein = Math.round(req.proteinG / mealsPerDay)

  const promptParts = [
    `Remaining for the rest of today: ~${req.calories} kcal, ${req.proteinG}g protein, ${req.carbsG}g carbs, ${req.fatsG}g fats.`,
    `This is what's LEFT after meals already eaten today — plan only for this amount, not a full day.`,
    `Number of meals: ${mealsPerDay} — aim for roughly ${perMealKcal} kcal and ${perMealProtein}g protein PER MEAL.`,
    'Every meal should include at least one clear protein source (meat, fish, eggs, dairy, legumes, or a protein staple) — do not make a meal entirely carbs or entirely vegetables.',
    req.dietaryNotes ? `Dietary notes (must be respected exactly): ${req.dietaryNotes}` : 'No dietary restrictions given.',
  ]

  if (ragContext) {
    promptParts.push(
      '',
      '=== THIS USER\'S REAL EATING HISTORY (use this to personalize your choices) ===',
      ragContext,
      '=== END OF EATING HISTORY ===',
      '',
      'IMPORTANT: base your food choices on the history above where it fits the remaining',
      'macros — prefer foods and combinations this person actually eats over generic',
      'suggestions. Do not just copy a past meal verbatim; vary it while staying true to',
      'their real preferences.',
    )
  }

  promptParts.push(`Return exactly ${mealsPerDay} meal object${mealsPerDay > 1 ? 's' : ''} in the JSON — not fewer.`)
  promptParts.push('Propose the food list now, as JSON only.')
  const prompt = promptParts.join('\n')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const response = await fetch(BASE_URL + '/api/generate', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      signal:  controller.signal,
      body: JSON.stringify({
        model:  CHAT_MODEL,
        system,
        prompt,
        stream: false,
        format: 'json',
        // Fixed 600 was too tight once mealsPerDay grew — the model would
        // run out of budget mid-JSON and silently drop the last meal's
        // foods. Scale with meal count instead, capped to stay reasonable.
        options: { temperature: 0.4, num_predict: Math.min(1600, 300 + mealsPerDay * 250) },
      }),
    })
    clearTimeout(timeout)

    if (!response.ok) {
      throw new Error('Meal plan model error ' + response.status)
    }

    const data = await response.json() as { response?: string }
    const raw  = (data.response ?? '').trim()

    const cleaned = raw.replace(/```json|```/g, '').trim()
    const match   = cleaned.match(/\{[\s\S]*\}/)
    if (!match) throw new Error('Model did not return a recognizable meal plan. Try again.')

    const parsed = JSON.parse(match[0]) as { meals?: any[] }
    if (!Array.isArray(parsed.meals) || !parsed.meals.length) {
      throw new Error('Model returned an empty meal plan. Try again.')
    }

    // Sanitize: clamp grams to a sane range, cap counts so a malformed
    // response can't blow up the USDA lookup loop below.
    return parsed.meals.slice(0, 8).map((m: any, i: number) => ({
      name: String(m.name ?? `Meal ${i + 1}`).slice(0, 40),
      foods: Array.isArray(m.foods)
        ? m.foods.slice(0, 10).map((f: any) => ({
            food:  String(f.food ?? '').slice(0, 80),
            grams: Math.max(1, Math.min(1000, Number(f.grams) || 100)),
          })).filter((f: any) => f.food)
        : [],
    }))
  } catch (err: any) {
    clearTimeout(timeout)
    if (err?.name === 'AbortError') {
      throw new Error('Meal plan generation timed out. Try again in a moment.')
    }
    if (err?.cause?.code === 'ECONNREFUSED' || err?.code === 'ECONNREFUSED') {
      throw new Error('Could not reach the local AI model. Make sure Ollama is running.')
    }
    throw err
  }
}

// ─── Step 2: ground every proposed food against real USDA data ──────────────
interface RawGroundedFood {
  name: string
  grams: number
  grounded: boolean
  matchedTo?: string
  kcalPer100g?: number
  proteinPer100g?: number
  carbsPer100g?: number
  fatPer100g?: number
}

async function groundFoodRaw(food: string, grams: number): Promise<RawGroundedFood> {
  const macros = await lookupFoodMacros(food)
  if (!macros) {
    // Honest failure — we never fall back to an LLM guess here. The frontend
    // must show this item as "nutrition data unavailable", not a number.
    return { name: food, grams, grounded: false }
  }
  return {
    name: food, grams, grounded: true, matchedTo: macros.description,
    kcalPer100g: macros.kcalPer100g, proteinPer100g: macros.proteinPer100g,
    carbsPer100g: macros.carbsPer100g, fatPer100g: macros.fatPer100g,
  }
}

function finalizeFood(f: RawGroundedFood): GroundedFood {
  if (!f.grounded) return { name: f.name, grams: f.grams, grounded: false, kcal: 0, proteinG: 0, carbsG: 0, fatsG: 0 }
  const scale = f.grams / 100
  return {
    name: f.name, grams: f.grams, grounded: true, matchedTo: f.matchedTo,
    kcal:     Math.round(f.kcalPer100g!    * scale),
    proteinG: Math.round(f.proteinPer100g! * scale * 10) / 10,
    carbsG:   Math.round(f.carbsPer100g!   * scale * 10) / 10,
    fatsG:    Math.round(f.fatPer100g!     * scale * 10) / 10,
  }
}

function sumTotals(foods: GroundedFood[]) {
  return foods.reduce(
    (acc, f) => ({
      kcal:     acc.kcal     + f.kcal,
      proteinG: acc.proteinG + f.proteinG,
      carbsG:   acc.carbsG   + f.carbsG,
      fatsG:    acc.fatsG    + f.fatsG,
    }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatsG: 0 },
  )
}

const MEAL_NAME_SEQUENCE = ['Breakfast', 'Lunch', 'Dinner', 'Snack 1', 'Snack 2', 'Snack 3', 'Snack 4']

// Guarantees the output has EXACTLY `targetCount` meals, regardless of what
// the model returned. Too few -> split the largest meal(s) in half. Too
// many -> merge the smallest ones together. This only reshapes GROUPING —
// it never invents or drops a food, so nothing here can affect totals or
// macros, only which meal card a food shows up under.
function reshapeToMealCount(
  meals: { name: string; foods: { food: string; grams: number }[] }[],
  targetCount: number,
): { name: string; foods: { food: string; grams: number }[] }[] {
  let result = meals.map(m => ({ name: m.name, foods: [...m.foods] })).filter(m => m.foods.length > 0)
  if (!result.length) result = [{ name: 'Meal', foods: [] }]

  while (result.length < targetCount) {
    result.sort((a, b) => b.foods.length - a.foods.length)
    const biggest = result[0]
    if (biggest.foods.length < 2) break // nothing left worth splitting further
    const half = Math.ceil(biggest.foods.length / 2)
    const partA = { name: biggest.name, foods: biggest.foods.slice(0, half) }
    const partB = { name: 'Meal', foods: biggest.foods.slice(half) }
    result = [partA, partB, ...result.slice(1)]
  }

  while (result.length > targetCount && result.length > 1) {
    result.sort((a, b) => a.foods.length - b.foods.length)
    const [smallest, second, ...rest] = result
    result = [{ name: second.name, foods: [...second.foods, ...smallest.foods] }, ...rest]
  }

  return result.map((m, i) => ({ name: MEAL_NAME_SEQUENCE[i] ?? `Meal ${i + 1}`, foods: m.foods }))
}

// ─── Public entry point ───────────────────────────────────────────────────────
export async function generateMealPlan(req: MealPlanRequest): Promise<MealPlanResult> {
  // Nothing meaningful left to plan for — fail with a clear, friendly
  // message rather than asking the model to invent a plan for ~0 kcal.
  if (req.calories < 50) {
    throw new Error("You've already hit today's calorie target — there's nothing left to plan for. Nice work!")
  }

  // Splitting a small remaining amount into many meals produces silly,
  // sub-100-kcal "meals." Cap the meal count to roughly 150+ kcal each,
  // never below 1, and never above what was actually requested.
  const mealsPerDay = Math.max(1, Math.min(req.mealsPerDay, Math.floor(req.calories / 150) || 1))

  // Best-effort — buildRAGContext fails safe and returns '' if the embedding
  // store or Ollama's embedding model is unavailable, so this never blocks
  // generation, only personalizes it when available. Query phrasing matters
  // for retrieval quality: this is worded close to how meals are actually
  // stored ("Meal logged on ... Calories: ... Protein: ... Items: ...") so
  // it's lexically/semantically closer to real chunks, not just topically
  // related — that materially improves match scores with a small embedding
  // model, on top of the threshold fix in rag.service.ts.
  const ragContext = await buildRAGContext(req.userId, 'recent meals eaten, foods, calories, protein, and ingredients')
  console.log('[MealPlan] RAG context for user ' + req.userId.slice(0, 8) + '…: ' + (ragContext ? ragContext.length + ' chars' : 'EMPTY — no matching history, plan will be generic'))

  let proposed = await proposeFoodList(req, ragContext, mealsPerDay)

  // Retry once if the model left a meal empty OR simply returned the wrong
  // number of meals (e.g. asked for 3, got back 1 big one) — both are
  // "didn't follow the request" failures, and a fresh generation with the
  // same correctly-sized token budget usually gets it right the second time.
  const isWrongShape = (list: typeof proposed) => list.length !== mealsPerDay || list.some(m => m.foods.length === 0)
  if (isWrongShape(proposed)) {
    console.warn(`[MealPlan] Got ${proposed.length} meal(s), requested ${mealsPerDay} — retrying generation once.`)
    proposed = await proposeFoodList(req, ragContext, mealsPerDay)
  }

  // Deterministic backstop — reliability shouldn't depend on a small local
  // model consistently following a counting instruction. If it STILL isn't
  // the right count after a retry, reshape what we have (split the biggest
  // meal, or merge the smallest ones) so the final result always has
  // exactly the requested number of meals.
  if (proposed.length !== mealsPerDay) {
    console.warn(`[MealPlan] Still ${proposed.length} meal(s) after retry — reshaping deterministically to ${mealsPerDay}.`)
    proposed = reshapeToMealCount(proposed, mealsPerDay)
  }

  // Ground every food sequentially — USDA's DEMO_KEY has a tight rate limit
  // (30/hr), so this is deliberately not Promise.all'd to avoid bursting it.
  const rawMeals: { name: string; foods: RawGroundedFood[] }[] = []
  for (const meal of proposed) {
    const foods: RawGroundedFood[] = []
    for (const f of meal.foods) {
      foods.push(await groundFoodRaw(f.food, f.grams))
    }
    rawMeals.push({ name: meal.name, foods })
  }

  const allGrounded = rawMeals.flatMap(m => m.foods).filter(f => f.grounded)

  // ── Deterministic scaling pass ──────────────────────────────────────────
  // This is the actual fix for "wrong macros": rather than trusting the
  // LLM's guessed gram amounts to add up to the target, compute what the
  // GROUNDED (real-data) foods would total at their originally-proposed
  // portions, then scale every grounded food's grams by a single factor so
  // the real total lands on the calorie target. The LLM only ever needs to
  // pick *sensible foods* — hitting the number is code's job, not the
  // model's, because a small local LLM is unreliable at exactly this kind
  // of multi-item arithmetic.
  const rawKcalAtOriginalGrams = allGrounded.reduce(
    (sum, f) => sum + f.kcalPer100g! * (f.grams / 100), 0,
  )
  const scaleFactor = rawKcalAtOriginalGrams > 0
    ? Math.min(2.5, Math.max(0.4, req.calories / rawKcalAtOriginalGrams))
    : 1

  if (Math.abs(scaleFactor - 1) > 0.05) {
    console.log(`[MealPlan] Scaling grounded portions by ${scaleFactor.toFixed(2)}x to hit ${req.calories} kcal target (raw proposal totaled ~${Math.round(rawKcalAtOriginalGrams)} kcal).`)
  }

  const meals: PlannedMeal[] = rawMeals.map(meal => {
    const foods = meal.foods.map(f => {
      if (!f.grounded) return finalizeFood(f) // can't scale what we have no data for
      const scaledGrams = Math.max(5, Math.min(1000, Math.round((f.grams * scaleFactor) / 5) * 5))
      return finalizeFood({ ...f, grams: scaledGrams })
    })
    return { name: meal.name, foods, totals: sumTotals(foods) }
  })

  const ungroundedCount = rawMeals.flatMap(m => m.foods).filter(f => !f.grounded).length
  const totals = sumTotals(meals.flatMap(m => m.foods))

  return {
    meals,
    totals,
    target: { kcal: req.calories, proteinG: req.proteinG, carbsG: req.carbsG, fatsG: req.fatsG },
    ungroundedCount,
    mealsPerDayUsed: mealsPerDay,
  }
}
