import { useState } from 'react'
import { AlertTriangle, HelpCircle, Loader2, TrendingUp, Utensils, Dumbbell } from 'lucide-react'
import { useStrengthPRs } from '@/hooks/useApexData'
import { progressService, unwrap } from '@/services/api'

interface PlateauFinding {
  factor:        'recovery' | 'nutrition' | 'volume'
  flagged:       boolean
  summary:       string
  windowValue:   number
  baselineValue: number
}

interface PlateauAnalysis {
  exerciseName:  string
  muscleGroup:   string
  isPlateaued:   boolean
  hasEnoughData: boolean
  headline:      string
  findings:      PlateauFinding[]
}

const FACTOR_ICON = { recovery: TrendingUp, nutrition: Utensils, volume: Dumbbell } as const

export function StrengthPRsPanel() {
  const { data: prs } = useStrengthPRs()

  // Keyed by exerciseId — on-demand fetch, cached per lift for this page
  // visit so re-toggling doesn't re-hit the API.
  const [analyses, setAnalyses] = useState<Record<string, PlateauAnalysis>>({})
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [errorId, setErrorId]     = useState<string | null>(null)
  const [openId, setOpenId]       = useState<string | null>(null)

  const toggleWhy = async (exerciseId: string) => {
    if (openId === exerciseId) { setOpenId(null); return }
    setOpenId(exerciseId)
    if (analyses[exerciseId]) return // already fetched

    setLoadingId(exerciseId)
    setErrorId(null)
    try {
      const result = unwrap(await progressService.plateauAnalysis(exerciseId)) as PlateauAnalysis
      setAnalyses(prev => ({ ...prev, [exerciseId]: result }))
    } catch (err) {
      console.error('Plateau analysis failed:', err)
      setErrorId(exerciseId)
    } finally {
      setLoadingId(null)
    }
  }

  return (
    <div className="card">
      <h3 className="label-xs mb-5">Strength Personal Records</h3>
      <div className="space-y-5">
        {prs?.map(pr => (
          <div key={pr.lift}>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-display font-semibold text-white">{pr.lift}</span>
                {pr.plateau && (
                  <>
                    <span
                      className="flex items-center gap-1 text-[10px] font-display font-bold text-apex-orange bg-apex-orange/10 px-1.5 py-0.5 rounded-md border border-apex-orange/20"
                      title={`Estimated 1RM trend: ${pr.trendSlope >= 0 ? '+' : ''}${pr.trendSlope} kg/set over your recent sets (accounts for both weight and reps)`}
                    >
                      <AlertTriangle className="w-2.5 h-2.5" /> PLATEAU
                    </span>
                    <button
                      onClick={() => toggleWhy(pr.exerciseId)}
                      className="flex items-center gap-1 text-[10px] font-display font-semibold text-apex-muted hover:text-apex-lime transition-colors"
                    >
                      <HelpCircle className="w-3 h-3" /> Why?
                    </button>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="text-[11px] font-display font-bold px-1.5 py-0.5 rounded-md border"
                  style={{
                    color: pr.plateau ? '#FF6B35' : '#C8F135',
                    background: pr.plateau ? '#FF6B3512' : '#C8F13512',
                    borderColor: pr.plateau ? '#FF6B3525' : '#C8F13525',
                  }}
                >
                  {pr.pct}%
                </span>
                <span className="text-sm font-display font-bold text-white">{pr.current} kg</span>
                <span className="text-human-muted text-sm">→ {pr.target} kg</span>
              </div>
            </div>
            <div className="h-2 bg-human-border rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-1000 ease-out"
                style={{
                  width: `${pr.pct}%`,
                  background: pr.plateau ? '#FF6B35' : '#C8F135',
                }}
              />
            </div>

            {openId === pr.exerciseId && (
              <div className="mt-3 p-3 rounded-xl bg-apex-surface border border-apex-border">
                {loadingId === pr.exerciseId && (
                  <div className="flex items-center gap-2 text-xs text-apex-muted">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cross-referencing recovery, nutrition, and volume history…
                  </div>
                )}
                {errorId === pr.exerciseId && (
                  <p className="text-xs text-apex-orange">Couldn't run the analysis. Try again.</p>
                )}
                {analyses[pr.exerciseId] && (
                  <div className="space-y-2.5">
                    {/* Guard: plateau may have resolved between page-load and the "Why?" click */}
                    {!analyses[pr.exerciseId].isPlateaued ? (
                      <p className="text-xs text-apex-muted italic">
                        This lift is no longer flagged as plateaued — no cause analysis available.
                      </p>
                    ) : (
                      <>
                        <p className="text-xs text-white leading-relaxed">{analyses[pr.exerciseId].headline}</p>
                        {analyses[pr.exerciseId].hasEnoughData && (
                          <div className="space-y-1.5">
                            {analyses[pr.exerciseId].findings.map(f => {
                              const Icon = FACTOR_ICON[f.factor]
                              return (
                                <div key={f.factor} className="flex items-start gap-2">
                                  <Icon
                                    className="w-3 h-3 mt-0.5 shrink-0"
                                    style={{ color: f.flagged ? '#FF6B35' : '#4A5560' }}
                                  />
                                  <p className={'text-[11px] leading-relaxed ' + (f.flagged ? 'text-white' : 'text-apex-muted')}>
                                    {f.summary}
                                  </p>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
