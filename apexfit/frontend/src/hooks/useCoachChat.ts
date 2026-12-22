import { useEffect, useRef, useState, useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { streamCoachResponse, type ChatMessage } from '@/services/anthropic'
import { coachService, unwrap } from '@/services/api'
import { useNutritionToday, useUser, useWorkouts, useStrengthPRs } from '@/hooks/useApexData'

export function useCoachChat() {
  const [messages, setMessages]   = useState<ChatMessage[]>([])
  const [input, setInput]         = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [streamText, setStreamText] = useState('')
  const [remaining, setRemaining] = useState<number | null>(null) // null = unlimited (PRO/ELITE) or unknown yet
  const [limitReached, setLimitReached] = useState(false)
  const abortRef                  = useRef(false)
  const queryClient               = useQueryClient()

  const user      = useUser()
  const nutrition = useNutritionToday()
  const workouts  = useWorkouts()
  const prs       = useStrengthPRs()

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const res = await coachService.history()
        const history = unwrap(res) as any[]
        if (!mounted) return
        if (Array.isArray(history) && history.length > 0) {
          setMessages(history.map(m => ({ role: m.role, content: m.content })))
          return
        }
      } catch {}

      if (!mounted) return
      setMessages([{
        role: 'assistant',
        content: `Hey ${user.data?.name?.split(' ')[0] ?? 'there'}! I have your full fitness profile loaded — workouts, nutrition, PRs, and body stats. Ask me anything specific and I'll give you data-driven advice.`,
      }])
    })()
    return () => { mounted = false }
  }, [user.data?.name])

  const sendMessage = useCallback(async () => {
    const text = input.trim()
    if (!text || isLoading || limitReached) return

    setInput('')
    setIsLoading(true)
    setStreamText('')
    abortRef.current = false

    const userMsg: ChatMessage = { role: 'user', content: text }
    setMessages(prev => [...prev, userMsg])

    // ─── Rich RAG context: real workout, nutrition, PR, and body data ───────
    const plateu = prs.data?.find(p => p.plateau)
    const userContext = {
      name:           user.data?.name,
      weight:         user.data?.stats?.weight,
      targetWeight:   user.data?.stats?.targetWeight,
      bodyFat:        user.data?.stats?.bodyFat,
      muscleMass:     user.data?.stats?.muscleMass,
      streak:         user.data?.stats?.streak,
      totalWorkouts:  user.data?.stats?.totalWorkouts,
      caloriesTarget: nutrition.data?.calories?.target ?? 2200,
      caloriesConsumed: nutrition.data?.calories?.consumed ?? 0,
      proteinToday:   nutrition.data?.protein?.consumed ?? 0,
      proteinTarget:  nutrition.data?.protein?.target ?? 151,
      recentWorkouts: workouts.data?.slice(0, 4).map(w => ({
        name: w.name, type: w.type, duration: w.duration,
        calories: w.calories, completed: w.completed,
      })),
      strengthPRs: prs.data?.map(pr => ({
        lift: pr.lift, current: pr.current, target: pr.target,
        pct: pr.pct, plateau: pr.plateau,
      })),
      plateauLift: plateu?.lift ?? null,
    }

    let streamed = ''
    try {
      await streamCoachResponse(
        [...messages, userMsg],
        userContext,
        chunk => {
          if (abortRef.current) return
          streamed = chunk
          setStreamText(chunk)
        },
        async (meta) => {
          const finalText = streamed || 'Could not generate a response. Please try again.'
          setMessages(prev => [...prev, { role: 'assistant', content: finalText }])
          setStreamText('')
          setIsLoading(false)
          if (meta) {
            setRemaining(meta.remaining)
            if (meta.limitReached) setLimitReached(true)
          }
          await queryClient.invalidateQueries({ queryKey: ['coach', 'history'] })
        },
      )
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Connection issue — please try again.' }])
      setIsLoading(false)
      setStreamText('')
    }
  }, [input, isLoading, limitReached, messages, nutrition.data, prs.data, queryClient, user.data, workouts.data])

  const abort = useCallback(() => {
    abortRef.current = true
    setIsLoading(false)
    setStreamText('')
  }, [])

  const clearHistory = useCallback(() => {
    setMessages([{ role: 'assistant', content: 'Chat cleared. What do you want to work on?' }])
  }, [])

  return { messages, input, setInput, isLoading, streamText, sendMessage, abort, clearHistory, remaining, limitReached }
}
