import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Send, Square, Trash2, Bot, User, Zap, Lock, Sparkles } from 'lucide-react'
import { cn } from '@/utils/cn'
import { useCoachChat } from '@/hooks/useCoachChat'
import { useUser, useStrengthPRs, useNutritionToday } from '@/hooks/useApexData'

export function CoachChat() {
  const {
    messages, input, setInput,
    isLoading, streamText,
    sendMessage, abort, clearHistory,
    remaining, limitReached,
  } = useCoachChat()

  const { data: user }      = useUser()
  const { data: prs }       = useStrengthPRs()
  const { data: nutrition } = useNutritionToday()
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streamText])

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() }
  }

  // Dynamic suggestions pulled from live user data
  const plateauLift = prs?.find(p => p.plateau)?.lift
  const proteinToday = nutrition?.protein?.consumed ?? 0
  const suggestions = [
    plateauLift ? `How do I break my ${plateauLift} plateau?` : 'Optimize my training split for this week',
    `I have ${proteinToday}g protein today — am I on track?`,
    `Best workout for tomorrow given my schedule`,
    `Analyze my recovery — 7-day streak, what's the risk?`,
  ]

  return (
    <div className="flex flex-col h-[calc(100vh-100px)]">
      {/* Header */}
      <div className="card mb-4 flex items-center justify-between py-3.5 px-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-apex-lime/12 flex items-center justify-center">
            <Bot className="w-5 h-5 text-apex-lime" />
          </div>
          <div>
            <p className="font-display font-bold text-white text-sm">ApexFit AI Coach</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <div className="w-1.5 h-1.5 rounded-full bg-apex-accent animate-pulse" />
              <span className="text-[11px] text-apex-muted">Online · RAG-powered · Claude</span>
              <span className="ml-1 text-[9px] font-display font-bold tracking-widest text-apex-lime bg-apex-lime/10 px-1.5 py-0.5 rounded-md border border-apex-lime/20">
                LIVE DATA
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {remaining !== null && (
            <span className={cn(
              'text-[10px] font-display font-bold px-2 py-1 rounded-lg border',
              remaining > 0
                ? 'text-apex-muted border-apex-border'
                : 'text-apex-orange border-apex-orange/30 bg-apex-orange/10',
            )}>
              {remaining > 0 ? `${remaining} message${remaining === 1 ? '' : 's'} left` : 'Limit reached'}
            </span>
          )}
          <button onClick={clearHistory} className="btn-ghost flex items-center gap-1.5 text-xs py-1.5">
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-1">
        {messages.map((msg, i) => (
          <div key={i} className={cn('flex gap-3 animate-fade-in', msg.role === 'user' && 'flex-row-reverse')}>
            <div className={cn(
              'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
              msg.role === 'assistant' ? 'bg-apex-lime/12 text-apex-lime' : 'bg-apex-surface text-apex-muted',
            )}>
              {msg.role === 'assistant' ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
            </div>
            <div className={cn(
              'max-w-[78%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap',
              msg.role === 'assistant'
                ? 'bg-apex-card border border-apex-border text-white rounded-tl-sm'
                : 'bg-apex-lime text-apex-dark font-medium rounded-tr-sm',
            )}>
              {msg.content}
            </div>
          </div>
        ))}

        {/* Streaming bubble */}
        {(isLoading || streamText) && (
          <div className="flex gap-3 animate-fade-in">
            <div className="w-8 h-8 rounded-xl bg-apex-lime/12 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-apex-lime" />
            </div>
            <div className="max-w-[78%] px-4 py-3 rounded-2xl rounded-tl-sm bg-apex-card border border-apex-border text-sm text-white leading-relaxed whitespace-pre-wrap">
              {streamText || (
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2].map(i => (
                    <div key={i} className="w-1.5 h-1.5 rounded-full bg-apex-accent"
                         style={{ animation: `pulse 1s ${i * 0.2}s infinite` }} />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Dynamic suggestion chips */}
      {messages.length <= 1 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {suggestions.map(s => (
            <button
              key={s}
              onClick={() => setInput(s)}
              className="text-xs px-3 py-1.5 rounded-xl bg-apex-surface border border-apex-border text-apex-muted hover:text-white hover:border-apex-accent/40 transition-all duration-150 flex items-center gap-1.5"
            >
              <Zap className="w-3 h-3 text-apex-lime" />{s}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      {limitReached ? (
        <div className="flex flex-col items-center gap-3 py-5 px-4 rounded-2xl border border-apex-orange/25 bg-apex-orange/8 text-center">
          <Lock className="w-6 h-6 text-apex-orange" />
          <div>
            <p className="font-display font-bold text-white text-sm">Free plan limit reached</p>
            <p className="text-xs text-apex-muted mt-1">Upgrade to Pro for unlimited AI coach messages every session.</p>
          </div>
          <Link to="/pricing" className="btn-primary flex items-center gap-2 text-sm px-5 py-2.5">
            <Sparkles className="w-4 h-4" /> Upgrade to Pro
          </Link>
        </div>
      ) : (
        <>
          <div className="flex gap-3">
            <textarea
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Ask your AI coach anything…"
              rows={1}
              className="input-field resize-none min-h-[48px] max-h-32 flex-1"
              style={{ paddingTop: '0.75rem', paddingBottom: '0.75rem' }}
            />
            <button
              onClick={isLoading ? abort : sendMessage}
              disabled={!input.trim() && !isLoading}
              className={cn(
                'w-12 h-12 rounded-xl flex items-center justify-center transition-all shrink-0',
                isLoading
                  ? 'bg-apex-orange/20 text-apex-orange hover:bg-apex-orange/30'
                  : input.trim()
                    ? 'bg-apex-lime text-apex-dark hover:opacity-90'
                    : 'bg-apex-surface text-apex-muted cursor-not-allowed',
              )}
            >
              {isLoading ? <Square className="w-4 h-4" fill="currentColor" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[10px] text-apex-muted text-center mt-2">
            Enter to send · Shift+Enter for newline
          </p>
        </>
      )}
    </div>
  )
}
