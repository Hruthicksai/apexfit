import { config } from './env'

export interface FoodMacros {
  fdcId: number
  description: string
  // All per 100g — Foundation/SR Legacy data is reported this way, which is
  // why we restrict search to those two dataTypes (Branded foods use
  // manufacturer serving sizes instead, which would need different handling).
  kcalPer100g: number
  proteinPer100g: number
  carbsPer100g: number
  fatPer100g: number
}

// Small in-memory cache — the public DEMO_KEY has a 30-req/hour limit, and
// the same handful of foods (chicken breast, rice, eggs…) recur constantly
// across generated meal plans, so this avoids burning through the quota.
const cache = new Map<string, FoodMacros | null>()

function extractNutrient(nutrients: any[], names: string[], expectedUnit: string): number {
  const wantUnit = expectedUnit.toLowerCase()
  for (const n of nutrients) {
    const name = String(n.nutrientName ?? n.nutrient?.name ?? '').toLowerCase()
    const unit = String(n.unitName ?? n.nutrient?.unitName ?? '').toLowerCase()
    // USDA lists "Energy" TWICE per food — once in kcal, once in kJ, both
    // literally named "Energy". Matching on name alone (as this used to)
    // could silently grab the kJ value and treat it as kcal — a ~4.18x
    // overcount. The unit check is what actually disambiguates them.
    if (names.some(target => name === target) && unit === wantUnit) {
      return Number(n.value ?? n.amount ?? 0)
    }
  }
  return 0
}

// Descriptions containing these words are processed derivatives, not the
// whole food someone means when they say "salmon" or "walnuts" — reject them
// UNLESS the query itself asked for that derivative (e.g. "olive oil").
const DERIVATIVE_BLOCKLIST = [
  'oil', 'juice', 'powder', 'extract', 'concentrate', 'syrup',
  'butter', 'sauce', 'paste', 'flour', 'starch',
]

function isSuspiciousMatch(query: string, description: string, macros: { kcalPer100g: number; proteinPer100g: number; carbsPer100g: number; fatPer100g: number }): boolean {
  const descLower = description.toLowerCase()

  // Reject processed derivatives the query didn't ask for.
  const queryMentionsDerivative = DERIVATIVE_BLOCKLIST.some(w => query.includes(w))
  if (!queryMentionsDerivative && DERIVATIVE_BLOCKLIST.some(w => descLower.includes(w))) {
    return true
  }

  // Reject the specific fingerprint of a pure-fat product masquerading as a
  // whole food: very calorie-dense (fat is 9 kcal/g, so ~100g fat ≈ 900
  // kcal/100g) with essentially no protein or carbs — a real fish/meat/nut
  // always has meaningful protein. This is what caught "Fish oil, salmon"
  // and "Oil, walnut" even if the blocklist above somehow missed them.
  const looksLikePureFat = macros.kcalPer100g > 700 && macros.proteinPer100g < 1 && macros.carbsPer100g < 1
  if (looksLikePureFat && !queryMentionsDerivative) return true

  // Category-consistency guard: plant "milks" (almond/soy/oat/coconut milk)
  // are thin or missing entirely from Foundation/SR Legacy (they're mostly
  // Branded-food products, which this search deliberately excludes — see
  // fetchCandidates). That means a search for "almond milk" can fall
  // through to "Almonds" (the whole nut) as the closest text match —
  // roughly 30-40x too calorie-dense for what's actually a beverage. If the
  // query explicitly says "milk" but the match doesn't mention milk or
  // beverage at all, it's the solid form of the ingredient, not the drink —
  // reject it. (A real dairy-milk match like "Milk, whole" still passes,
  // since "milk" appears in both the query and the description.)
  if (query.includes('milk') && !descLower.includes('milk') && !descLower.includes('beverage')) {
    return true
  }

  return false
}

// Meat/poultry entries in USDA's DB are commonly split into "meat only" vs.
// "meat and skin" variants — the skin-on version can have roughly DOUBLE the
// fat of the skinless one for the same food name. When someone (or the meal
// planner) says "chicken breast" they mean the lean, skinless default, not
// whichever variant USDA's text search happens to rank first. This doesn't
// reject skin-on matches outright (a query that actually says "skin" should
// still find it) — it just tries skinless-safe candidates FIRST, falling
// back to a skin-on match only if nothing else is usable.
function rankLeanFirst(query: string, list: any[]): any[] {
  const queryAskedForSkin = query.includes('skin')
  if (queryAskedForSkin) return list

  const isSkinOn = (food: any) => String(food.description ?? '').toLowerCase().includes('skin')
  return [...list].sort((a, b) => Number(isSkinOn(a)) - Number(isSkinOn(b)))
}

async function fetchCandidates(query: string): Promise<any[]> {
  const url = new URL(`${config.usda.baseUrl}/foods/search`)
  url.searchParams.set('api_key', config.usda.apiKey)
  url.searchParams.set('query', query)
  url.searchParams.set('pageSize', '10')
  url.searchParams.set('dataType', 'Foundation,SR Legacy')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  const res = await fetch(url.toString(), { signal: controller.signal })
  clearTimeout(timeout)

  if (res.status === 429) {
    console.warn(`[USDA] Rate limited on "${query}" — DEMO_KEY allows 30/hr, 50/day. Get a free key at https://fdc.nal.usda.gov/api-key-signup and set USDA_API_KEY.`)
    return []
  }
  if (!res.ok) {
    console.warn(`[USDA] Search failed for "${query}": HTTP ${res.status}`)
    return []
  }

  const data = await res.json() as { foods?: any[] }
  return data.foods ?? []
}

// Look up real per-100g macros for a plain-language food name (e.g. "chicken
// breast", "rolled oats"). Returns null if nothing usable was found — callers
// must treat that as "no grounded data available", never fall back to a guess.
export async function lookupFoodMacros(query: string): Promise<FoodMacros | null> {
  const key = query.trim().toLowerCase()
  if (!key) return null
  if (cache.has(key)) return cache.get(key)!

  try {
    const candidates = await fetchCandidates(key)
    if (!candidates.length && !key.includes(' ')) {
      cache.set(key, null)
      return null
    }

    const cookingWords = ['baked', 'grilled', 'steamed', 'roasted', 'boiled', 'fried', 'raw', 'cooked', 'pan-seared', 'sauteed']
    const strippedQuery = key.split(' ').filter(w => !cookingWords.includes(w)).join(' ')

    // Walk primary candidates first; only pay for a second USDA request
    // (stripping cooking-method words like "baked") if none of them pass —
    // keeps this to one call per food in the common case, which matters a
    // lot given DEMO_KEY's 30/hour limit.
    const tryCandidates = async (list: any[]): Promise<FoodMacros | null> => {
      for (const food of rankLeanFirst(key, list)) {
        const nutrients = food.foodNutrients ?? []
        const macros = {
          kcalPer100g:    extractNutrient(nutrients, ['energy'], 'kcal'),
          proteinPer100g: extractNutrient(nutrients, ['protein'], 'g'),
          carbsPer100g:   extractNutrient(nutrients, ['carbohydrate, by difference'], 'g'),
          fatPer100g:     extractNutrient(nutrients, ['total lipid (fat)'], 'g'),
        }
        if (macros.kcalPer100g <= 0) continue // stub/incomplete record, skip
        if (isSuspiciousMatch(key, String(food.description ?? ''), macros)) {
          console.warn(`[USDA] Skipped suspicious match for "${query}": "${food.description}" (${macros.kcalPer100g} kcal, ${macros.proteinPer100g}g protein/100g)`)
          continue
        }
        return { fdcId: food.fdcId, description: food.description ?? query, ...macros }
      }
      return null
    }

    let result = await tryCandidates(candidates)

    if (!result && strippedQuery && strippedQuery !== key) {
      const fallbackCandidates = await fetchCandidates(strippedQuery)
      result = await tryCandidates(fallbackCandidates)
    }

    if (!result) {
      console.warn(`[USDA] No sane match found for "${query}".`)
    }
    cache.set(key, result)
    return result
  } catch (err) {
    console.warn(`[USDA] Lookup failed for "${query}":`, (err as Error).message)
    cache.set(key, null)
    return null
  }
}
