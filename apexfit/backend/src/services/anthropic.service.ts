import { config } from '../config/env'

const MODEL    = config.ollama.chatModel
const BASE_URL = config.ollama.baseUrl

// ─── Types ────────────────────────────────────────────────────────────────────
export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface UserFitnessContext {
  name?:             string
  weight?:           number
  height?:           number
  targetWeight?:     number
  bodyFat?:          number
  muscleMass?:       number
  streak?:           number
  totalWorkouts?:    number
  caloriesAvg?:      number
  caloriesConsumed?: number
  caloriesTarget?:   number
  proteinAvg?:       number
  proteinToday?:     number
  proteinTarget?:    number
  carbsConsumed?:    number
  carbsTarget?:      number
  fatsConsumed?:     number
  fatsTarget?:       number
  plateauExercise?:  string
  plateauLift?:      string
  recoveryScore?:    number
  recoveryNote?:     string
  recommendedFocus?: string
  equipment?:        string
  injuries?:         string
  summary?:          string
  goalDirection?:    string
  ragContext?:       string
  todayMeals?: Array<{
    name: string; calories: number; proteinG: number; carbsG: number; fatsG: number; items: string
  }>
  recentWorkouts?: Array<{
    name: string; type: string; duration: number
    calories: number; completed: boolean; intensity?: string
  }>
  strengthPRs?: Array<{
    lift: string; current: number; target: number; pct: number; plateau: boolean
  }>
}

// ─── Format structured profile ────────────────────────────────────────────────
export function formatContext(ctx: UserFitnessContext): string {
  const plateau = ctx.plateauLift ?? ctx.plateauExercise

  // Goal direction so model never confuses bulk vs cut
  let goalLine = ''
  if (ctx.weight && ctx.targetWeight) {
    const diff = ctx.targetWeight - ctx.weight
    if (diff > 1)       goalLine = 'GOAL: GAIN ' + diff.toFixed(1) + ' kg (needs CALORIE SURPLUS > TDEE)'
    else if (diff < -1) goalLine = 'GOAL: LOSE ' + Math.abs(diff).toFixed(1) + ' kg (needs CALORIE DEFICIT < TDEE)'
    else                goalLine = 'GOAL: MAINTAIN / RECOMPOSE'
  }

  const lines = [
    'Name: '        + (ctx.name ?? 'the user'),
    'Weight: '      + (ctx.weight ?? '—') + ' kg   Height: ' + (ctx.height ?? '—') + ' cm   Target weight (already set by the user in their profile — this is a saved fact, not something you are deciding): ' + (ctx.targetWeight ?? '—') + ' kg',
    goalLine,
    'Body fat: '    + (ctx.bodyFat ?? '—') + '%   Muscle: ' + (ctx.muscleMass ?? '—') + ' kg',
    'Sessions: '    + (ctx.totalWorkouts ?? 0) + '   Streak: ' + (ctx.streak ?? 0) + ' days',
    'Available equipment: ' + (ctx.equipment ?? 'not specified — assume bodyweight + commonly available gym equipment'),
    'Reported injuries / areas to avoid: ' + (ctx.injuries ?? 'none reported') +
      (ctx.injuries ? ' — NEVER recommend exercises that load these areas, even if asked directly. Suggest a safe alternative instead and say why.' : ''),
    '',
    "== TODAY'S NUTRITION ==",
    'Calories consumed: ' + (ctx.caloriesConsumed ?? 0) + ' / ' + (ctx.caloriesTarget ?? '—') + ' kcal target',
    'Protein:  ' + (ctx.proteinToday ?? ctx.proteinAvg ?? 0) + 'g / ' + (ctx.proteinTarget ?? '—') + 'g target',
    'Carbs:    ' + (ctx.carbsConsumed ?? 0) + 'g / ' + (ctx.carbsTarget ?? '—') + 'g target',
    'Fats:     ' + (ctx.fatsConsumed ?? 0) + 'g / ' + (ctx.fatsTarget ?? '—') + 'g target',
  ]

  if ((ctx as any).todayMeals?.length) {
    lines.push('Meals logged:')
    ;(ctx as any).todayMeals.forEach((m: any) =>
      lines.push('  - ' + m.name + ': ' + m.calories + 'kcal | P:' + m.proteinG + 'g C:' + m.carbsG + 'g F:' + m.fatsG + 'g' + (m.items ? ' (' + m.items + ')' : ''))
    )
  } else {
    lines.push('No meals logged yet today.')
  }

  if (plateau) lines.push('', 'Plateau detected: ' + plateau)
  else lines.push('', 'Plateau detected: none — no lift is currently flagged as plateaued (regression-based detection, computed from complete history).')
  if (ctx.recoveryScore) lines.push('Recovery score: ' + ctx.recoveryScore + '/10' + (ctx.recoveryNote ? ' (' + ctx.recoveryNote + ')' : ''))
  if (ctx.recommendedFocus) lines.push("Today's recommended training focus: " + ctx.recommendedFocus + ' (based on least-recently-trained muscle group)')

  if (ctx.recentWorkouts?.length) {
    lines.push('', '== RECENT WORKOUTS ==')
    ctx.recentWorkouts.forEach(w =>
      lines.push('  - ' + w.name + ' [' + w.type + '] ' + w.duration + 'min, ' + w.calories + 'kcal')
    )
  }

  if (ctx.strengthPRs?.length) {
    lines.push('', '== STRENGTH PRs ==')
    ctx.strengthPRs.forEach(pr =>
      lines.push('  - ' + pr.lift + ': ' + pr.current + 'kg / target ' + pr.target + 'kg (' + pr.pct + '%)' + (pr.plateau ? ' PLATEAU' : ''))
    )
  }

  return lines.filter(l => l !== undefined && l !== null).join('\n')
}

// ─── Build RAG section ────────────────────────────────────────────────────────
function buildRAGSection(ragContext: string | undefined): string {
  if (!ragContext) return ''
  return [
    '━━ RETRIEVED HISTORY (RAG) ━━',
    'The entries below were retrieved from the user\'s fitness history using vector search.',
    'They are the most relevant records for the user\'s current question.',
    '',
    ragContext,
    '',
    'When using retrieved history:',
    '- Reference specific dates and numbers ("On Jun 5 you burned 420 kcal in 55 min")',
    '- Spot patterns (weights going up/down, calorie trends, HR changes) for NARRATIVE color only',
    '- Do NOT judge plateau status from these snippets yourself, even if two entries look similar. ' +
      'Retrieved history is a partial, similarity-ranked sample — never the full session history — so ' +
      'eyeballing a couple of retrieved numbers WILL produce false positives (e.g. a genuine PR next to ' +
      'an older heavier single misread as "no progress"). Plateau status is already computed above from ' +
      'COMPLETE history using a regression trend, in the STRENGTH PRs list and the "Plateau detected" ' +
      'line — that is the ONLY source of truth for which lifts are plateaued. If a retrieved entry is ' +
      'explicitly labeled a new personal record, do not describe it as part of a plateau.',
    '',
  ].join('\n')
}

// ─── Build full system prompt (USED IN EVERY CHAT CALL) ──────────────────────
function buildSystemPrompt(ctx: UserFitnessContext): string {
  const ragSection = buildRAGSection(ctx.ragContext)

  // ── Pre-compute goal direction so smaller models can't get it wrong ──────
  let goalLine = ''
  if (ctx.weight && ctx.targetWeight) {
    const diff = ctx.targetWeight - ctx.weight
    if (diff > 1) {
      goalLine = '\n⚠️ GOAL DIRECTION (for calorie/diet ADVICE questions only): User wants to GAIN ' + diff.toFixed(1) + ' kg. ' +
                 'They need a CALORIE SURPLUS (eat MORE than maintenance). ' +
                 'Do NOT suggest a calorie deficit. Do NOT say they want to lose weight.'
    } else if (diff < -1) {
      goalLine = '\n⚠️ GOAL DIRECTION (for calorie/diet ADVICE questions only): User wants to LOSE ' + Math.abs(diff).toFixed(1) + ' kg. ' +
                 'They need a CALORIE DEFICIT (eat LESS than maintenance). This is a goal the user set themselves in their profile — ' +
                 'it is already saved and already appropriate to reference; do not treat stating it as if you were the one recommending it.'
    } else {
      goalLine = '\n⚠️ GOAL DIRECTION (for calorie/diet ADVICE questions only): User is near their target weight. ' +
                 'Focus on body recomposition — build muscle, reduce body fat.'
    }
  }

  return [
    'You are ApexFit, an elite AI fitness coach and exercise science expert.',
    'Read the user profile carefully before answering. Always check the goal direction.',
    '',
    '━━ USER PROFILE ━━',
    formatContext(ctx),
    goalLine,
    '',
    ragSection,
    '━━ COACHING RULES ━━',
    '- FACTUAL PROFILE QUESTIONS: if the user asks you to recall/state a value already shown in USER PROFILE above (target weight, current weight, streak, injuries, equipment, etc.), just answer with that exact number/value. That data was entered and saved by the user themselves — stating it back is NOT you recommending or endorsing a number, so never refuse, gate, or add conditions to a simple factual lookup. Example: "what is my target weight" -> answer with the Target weight value shown above, plainly.',
    '- Read GOAL DIRECTION above before answering anything about CALORIES or DIET STRATEGY specifically — it does not apply to simple factual lookups (see rule above).',
    '- Answer the user\'s question FIRST, then provide context.',
    '- If they ask about calories, always check if they need surplus or deficit based on goal.',
    '- If RAG history is available, reference specific dates and numbers.',
    '- PLATEAU STATUS: only ever call a lift "plateaued" if it says so in "Plateau detected" or is tagged PLATEAU under STRENGTH PRs above. That is computed from the user\'s complete logged history via a regression trend — never infer a plateau yourself from a couple of retrieved RAG entries that happen to look similar.',
    '- Give practical, actionable advice.',
    '- End EVERY response with: "Next action: <one specific thing they should do today>"',
  ].join('\n')
}
// ─── Ollama API call ──────────────────────────────────────────────────────────
type OllamaGenerateResult = {
  response?: string
  prompt_eval_count?: number
  eval_count?: number
}

export async function callOllamaGenerate(params: {
  system:       string
  prompt:       string
  maxTokens?:   number
  temperature?: number
  format?:      'json' | Record<string, unknown>
}): Promise<{ content: string; inputTokens: number; outputTokens: number }> {
  const controller = new AbortController()

  // 180 second timeout — Ollama may need to load the model on first request
  const timeout = setTimeout(() => {
    controller.abort()
    console.warn('[OLLAMA] Request aborted after 180s — model may still be loading')
  }, 180_000)

  try {
    console.log('[OLLAMA] Calling', MODEL, 'at', BASE_URL)

    const response = await fetch(`${BASE_URL}/api/generate`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      signal:  controller.signal,
      body: JSON.stringify({
        model:  MODEL,
        system: params.system,
        prompt: params.prompt,
        stream: false,
        format: params.format ?? undefined,
        options: {
          temperature: params.temperature ?? 0.4,
          num_predict: params.maxTokens   ?? 1024,
        },
      }),
    })

    clearTimeout(timeout)

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error('Ollama API error ' + response.status + ': ' + (detail || response.statusText))
    }

    const data = (await response.json()) as OllamaGenerateResult
    console.log('[OLLAMA] Response received, tokens:', data.eval_count)

    return {
      content:      (data.response ?? '').trim(),
      inputTokens:  data.prompt_eval_count ?? 0,
      outputTokens: data.eval_count        ?? 0,
    }
  } catch (err: any) {
    clearTimeout(timeout)
    if (err?.name === 'AbortError') {
      throw new Error('Ollama timed out after 180s. The model may still be loading — try again.')
    }
    throw err
  }
}

// ─── Warm up Ollama on server start ──────────────────────────────────────────
// Sends a tiny request so the model is loaded before the first user message.
export async function warmupOllama(): Promise<void> {
  try {
    console.log('[OLLAMA] Warming up model:', MODEL)
    await fetch(`${BASE_URL}/api/generate`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model:  MODEL,
        prompt: 'hi',
        stream: false,
        options: { num_predict: 1 },
      }),
    })
    console.log('[OLLAMA] ✅ Model warmed up and ready')
  } catch (err) {
    console.warn('[OLLAMA] Warmup failed (Ollama may not be running):', (err as Error).message)
  }
}

// ─── Fallback replies (when Ollama is unavailable) ────────────────────────────
function fallbackCoachReply(messages: ChatMessage[], ctx: UserFitnessContext): string {
  const lastUser = [...messages].reverse().find(m => m.role === 'user')?.content?.toLowerCase() ?? ''
  const w    = ctx.weight        ?? 79
  const tw   = ctx.targetWeight  ?? 75
  const st   = ctx.streak        ?? 7
  const s    = ctx.totalWorkouts ?? 0
  const pr   = ctx.proteinToday  ?? ctx.proteinAvg ?? 0
  const prt  = ctx.proteinTarget ?? Math.round(w * 2)
  const name = ctx.name?.split(' ')[0] ?? 'there'
  const ragSnippet = ctx.ragContext
    ? '\n\nFrom your recent history:\n' + ctx.ragContext.split('\n\n')[0]
    : ''

  if (/gain|bulk|muscle|mass|build/.test(lastUser)) {
    return 'To gain muscle from ' + w + ' kg, aim for ' + Math.round(w * 33 + 500) + ' kcal/day with ' + Math.round(w * 2) + 'g protein. Focus on progressive overload in compound lifts.' + ragSnippet + '\n\nNext action: Log your next strength session and track working weights.'
  }
  if (/lose|cut|fat|lean|deficit/.test(lastUser)) {
    return 'To reach ' + tw + ' kg from ' + w + ' kg, aim for ' + Math.round(w * 33 - 400) + ' kcal/day. Keep protein at ' + Math.round(w * 1.8) + 'g to preserve muscle.' + ragSnippet + '\n\nNext action: Track today\'s meals and hit protein target first.'
  }
  if (/how long|last.*workout|last.*session|my last/.test(lastUser)) {
    if (ctx.ragContext) return 'Based on your history:\n\n' + ctx.ragContext.split('\n\n')[0] + '\n\nNext action: Log today\'s session to keep your streak going.'
    return 'Log a workout first using the Log Today button, then I can answer this precisely.\n\nNext action: Click Log Today on the dashboard.'
  }
  return 'Hi ' + name + '! You have ' + s + ' sessions logged and a ' + st + '-day streak. ' + (pr > 0 ? 'Protein today: ' + pr + '/' + prt + 'g. ' : '') + ragSnippet + '\n\nNext action: What do you want to work on — training, nutrition, or recovery?'
}

// ─── Fallback insights ────────────────────────────────────────────────────────
function fallbackInsights(ctx: UserFitnessContext): string {
  const proteinPct = ctx.proteinAvg && ctx.proteinAvg > 0
    ? Math.min(100, Math.round((ctx.proteinAvg / (ctx.proteinTarget ?? 150)) * 100))
    : 88
  const recovery = ctx.recoveryScore
    ?? Math.max(62, Math.min(96, 100 - Math.max(0, (ctx.streak ?? 0) - 3) * 2))
  const plateau = ctx.plateauLift ?? ctx.plateauExercise

  return JSON.stringify([
    { id: 'ins1', title: 'Recovery Score', value: recovery + '%',
      detail: 'Your consistency supports another quality session today.',
      type: 'recovery', color: '#2DD882', icon: 'Activity' },
    { id: 'ins2', title: 'Progress Signal', value: plateau ?? 'Stable',
      detail: plateau ? plateau + ' needs a stimulus change this week.' : 'No obvious stalls. Keep progressive overload going.',
      type: 'plateau', color: plateau ? '#FF6B35' : '#35B8FF', icon: plateau ? 'AlertTriangle' : 'TrendingUp' },
    { id: 'ins3', title: 'Nutrition', value: proteinPct + '%',
      detail: 'Protein adherence at ' + proteinPct + '%. Tightening intake is the easiest lever.',
      type: 'nutrition', color: '#C8F135', icon: 'Salad' },
  ])
}

function extractJsonArray(raw: string): string {
  const trimmed = raw.trim()
  const first   = trimmed.indexOf('[')
  const last    = trimmed.lastIndexOf(']')
  if (first !== -1 && last !== -1 && last > first) return trimmed.slice(first, last + 1)
  return trimmed
}

// ─── Chat completion — uses full RAG-augmented system prompt ──────────────────
export async function chat(
  messages: ChatMessage[],
  ctx:      UserFitnessContext,
): Promise<{ content: string; inputTokens: number; outputTokens: number }> {
  try {
    // Build the conversation history (last 8 messages for context)
    const history = messages
      .slice(-3)
      .map(m => (m.role === 'user' ? 'User: ' : 'Assistant: ') + m.content)
      .join('\n\n')

    const result = await callOllamaGenerate({
      system:      buildSystemPrompt(ctx),   // ← FULL RAG-AWARE SYSTEM PROMPT
      prompt:      history,
      maxTokens:   300,                     // ← enough for detailed responses
      temperature: 0.4,
    })

    return {
      content:      result.content || fallbackCoachReply(messages, ctx),
      inputTokens:  result.inputTokens,
      outputTokens: result.outputTokens,
    }
  } catch (err) {
    console.error('[OLLAMA] Chat failed:', (err as Error).message)
    return { content: fallbackCoachReply(messages, ctx), inputTokens: 0, outputTokens: 0 }
  }
}

// ─── Insights generation ──────────────────────────────────────────────────────
export async function generateInsights(ctx: UserFitnessContext): Promise<string> {
  try {
    const result = await callOllamaGenerate({
      system: [
        'You are ApexFit, a fitness analytics assistant.',
        'Analyze athlete data and return exactly 3 insights as a JSON array.',
        'Each object: { id, title, value, detail, type, color, icon }',
        'type: "recovery"|"plateau"|"nutrition"|"performance"',
        'icon: "Activity"|"AlertTriangle"|"Salad"|"TrendingUp"',
        'Return ONLY raw JSON array, no markdown.',
      ].join('\n'),
      prompt:      'DATA: ' + JSON.stringify(ctx),
      maxTokens:   512,
      temperature: 0.2,
      format:      'json',
    })
    return extractJsonArray(result.content)
  } catch {
    return fallbackInsights(ctx)
  }
}

// ─── Weekly AI report ─────────────────────────────────────────────────────────
export async function generateWeeklyReport(
  ctx:         UserFitnessContext,
  weekSummary: Record<string, unknown>,
): Promise<string> {
  try {
    const result = await callOllamaGenerate({
      system: 'You are ApexFit, an elite AI fitness coach. Write practical, personalized weekly fitness reports. Be specific, not generic.',
      prompt: 'Write a weekly fitness report (3-5 paragraphs) for ' + (ctx.name ?? 'this athlete') +
              '.\nCover highlights, areas to improve, and focus for next week.\nUSER DATA: ' +
              JSON.stringify(ctx) + '\nWEEK SUMMARY: ' + JSON.stringify(weekSummary),
      maxTokens:   800,
      temperature: 0.45,
    })
    return result.content || 'Weekly report: ' + (ctx.totalWorkouts ?? 0) + ' workouts, ' + (ctx.streak ?? 0) + '-day streak.'
  } catch {
    return 'Weekly report for ' + (ctx.name ?? 'the user') + ': ' + (ctx.totalWorkouts ?? 0) + ' workouts logged, ' + (ctx.streak ?? 0) + '-day streak. Keep pushing!'
  }
}
