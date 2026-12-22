import { coachService } from '@/services/api'
import axios from 'axios'

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export async function streamCoachResponse(
  messages:    ChatMessage[],
  userContext: unknown,
  onChunk:     (text: string) => void,
  onDone:      (meta?: { remaining: number | null; limitReached?: boolean }) => void,
): Promise<void> {
  try {
    // 180 second timeout to match Ollama's model loading time
    const res = await coachService.chat(messages, userContext, { timeout: 180_000 })
    const data = res.data as any
    const text = data?.data?.message ?? data?.message ?? 'I could not generate a response. Please try again.'
    const remaining = data?.data?.limit?.remaining ?? null

    // Simulate streaming word by word
    const words = text.split(' ')
    let output = ''
    for (let i = 0; i < words.length; i++) {
      output += (i === 0 ? '' : ' ') + words[i]
      onChunk(output)
      await new Promise(r => setTimeout(r, 15))
    }
    onDone({ remaining })
  } catch (err: any) {
    const isLimitReached = err?.response?.status === 403 && err?.response?.data?.error?.code === 'COACH_LIMIT_REACHED'
    const isTimeout  = err?.code === 'ECONNABORTED' || err?.message?.includes('timeout') || err?.message?.includes('abort')
    const isOffline  = err?.code === 'ERR_NETWORK'  || err?.message?.includes('Network Error')
    const isOllama   = err?.response?.status === 502 || err?.response?.status === 503

    let message: string
    if (isLimitReached) {
      message = err.response.data.error.message // backend's own upgrade-CTA copy
    } else if (isTimeout) {
      message = 'Ollama is loading the model — this takes 30-60 seconds on first use. Please wait a moment and try again.'
    } else if (isOffline || isOllama) {
      message = 'Cannot reach the AI service. Make sure Ollama is running (`ollama serve`) and try again.'
    } else {
      message = 'Something went wrong. Please try again in a moment.'
    }

    onChunk(message)
    onDone({ remaining: isLimitReached ? 0 : null, limitReached: isLimitReached })
  }
}

export async function getAIInsights(userContext: unknown): Promise<string> {
  try {
    const res  = await coachService.insights()
    const data = res.data as any
    return JSON.stringify(data?.data ?? data)
  } catch {
    return '[]'
  }
}
