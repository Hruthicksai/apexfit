import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Camera, ImagePlus, Sparkles, CheckCircle2, AlertTriangle,
  RotateCcw, Flame, Loader2, Lock,
} from 'lucide-react'
import { cn } from '@/utils/cn'
import { resizeImageToBase64 } from '@/utils/image'
import { nutritionService, unwrap, type FoodAnalysisResult } from '@/services/api'
import { useSubscription } from '@/hooks/useApexData'

type Stage = 'idle' | 'analyzing' | 'result' | 'logged' | 'error'

const CONFIDENCE_STYLE = {
  high: { label: 'High confidence',          color: '#2DD882' },
  mid:  { label: 'Moderate confidence',      color: '#C8F135' },
  low:  { label: 'Low confidence — review',  color: '#FF6B35' },
}

function confidenceTier(c: number) {
  if (c >= 0.7) return CONFIDENCE_STYLE.high
  if (c >= 0.4) return CONFIDENCE_STYLE.mid
  return CONFIDENCE_STYLE.low
}

export function FoodPhotoScanner() {
  const { isPro } = useSubscription()

  const [stage,    setStage]    = useState<Stage>('idle')
  const [preview,  setPreview]  = useState<string | null>(null)
  const [result,   setResult]   = useState<FoodAnalysisResult | null>(null)
  const [error,    setError]    = useState('')
  const [logging,  setLogging]  = useState(false)

  // Editable fields, pre-filled from the AI estimate so the user can
  // correct anything before it's saved as a real meal
  const [name,     setName]     = useState('')
  const [calories, setCalories] = useState('')
  const [protein,  setProtein]  = useState('')
  const [carbs,    setCarbs]    = useState('')
  const [fats,     setFats]     = useState('')

  const fileInputRef   = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const qc = useQueryClient()

  const reset = () => {
    setStage('idle'); setPreview(null); setResult(null); setError('')
    setName(''); setCalories(''); setProtein(''); setCarbs(''); setFats('')
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setError('')
    try {
      const base64 = await resizeImageToBase64(file)
      setPreview(base64)
      setStage('analyzing')

      const res = unwrap(await nutritionService.analyzePhoto(base64))

      setResult(res)
      setName(res.foodName)
      setCalories(String(res.calories))
      setProtein(String(res.proteinG))
      setCarbs(String(res.carbsG))
      setFats(String(res.fatsG))
      setStage('result')
    } catch (err: any) {
      setError(
        err?.response?.data?.error?.message ??
        'Could not analyze that photo. Try a clearer, well-lit shot.',
      )
      setStage('error')
    }
  }

  const logMeal = async () => {
    setLogging(true)
    try {
      await nutritionService.logMeal({
        name:     name.trim() || 'Scanned meal',
        items:    result?.items,
        calories: Math.max(0, Math.round(Number(calories) || 0)),
        proteinG: Math.max(0, Math.round(Number(protein)  || 0)),
        carbsG:   Math.max(0, Math.round(Number(carbs)    || 0)),
        fatsG:    Math.max(0, Math.round(Number(fats)     || 0)),
        loggedAt: new Date().toISOString(),
      })
      await qc.invalidateQueries({ queryKey: ['nutrition', 'today'] })
      await qc.invalidateQueries({ queryKey: ['coach', 'daily-briefing'] })
      setStage('logged')
      setTimeout(reset, 2200)
    } catch (err: any) {
      setError(err?.response?.data?.error?.message ?? 'Failed to log this meal. Try again.')
    } finally {
      setLogging(false)
    }
  }

  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-1">
        <Sparkles className="w-3.5 h-3.5 text-apex-lime" />
        <h3 className="label-xs">AI Food Scanner</h3>
      </div>
      <p className="text-[11px] text-human-muted leading-relaxed mb-3.5">
        Snap or upload a photo — the vision model estimates calories and macros instantly.
      </p>

      {!isPro ? (
        <div className="flex flex-col items-center gap-3 py-6 rounded-xl border border-apex-orange/25 bg-apex-orange/8 text-center px-4">
          <Lock className="w-6 h-6 text-apex-orange" />
          <div>
            <p className="font-display font-bold text-white text-sm">Pro feature</p>
            <p className="text-[11px] text-human-muted mt-1">
              The AI food scanner is available on Pro. Upgrade to scan meals from a photo instead of logging manually.
            </p>
          </div>
          <Link to="/pricing" className="btn-primary flex items-center gap-2 text-xs px-4 py-2">
            <Sparkles className="w-3.5 h-3.5" /> Upgrade to Pro
          </Link>
        </div>
      ) : (
      <>
      {/* Hidden inputs: camera capture + file picker */}
      <input
        ref={cameraInputRef} type="file" accept="image/*" capture="environment"
        className="hidden" onChange={e => handleFile(e.target.files?.[0])}
      />
      <input
        ref={fileInputRef} type="file" accept="image/*"
        className="hidden" onChange={e => handleFile(e.target.files?.[0])}
      />

      {/* ── IDLE: capture buttons ── */}
      {stage === 'idle' && (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => cameraInputRef.current?.click()}
            className="flex flex-col items-center justify-center gap-1.5 py-4 rounded-xl border border-apex-lime/20 bg-apex-lime/6 hover:bg-apex-lime/12 transition-colors"
          >
            <Camera className="w-4.5 h-4.5 text-apex-lime" />
            <span className="text-[11px] font-display font-bold text-white">Take Photo</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center gap-1.5 py-4 rounded-xl border border-human-border bg-human-surface hover:bg-human-surface/70 transition-colors"
          >
            <ImagePlus className="w-4.5 h-4.5 text-human-muted" />
            <span className="text-[11px] font-display font-bold text-white">Upload</span>
          </button>
        </div>
      )}

      {/* ── ANALYZING ── */}
      {stage === 'analyzing' && (
        <div className="space-y-3">
          {preview && (
            <div className="relative rounded-xl overflow-hidden border border-human-border">
              <img src={preview} alt="Food preview" className="w-full h-32 object-cover opacity-60" />
              <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                <Loader2 className="w-6 h-6 text-apex-lime animate-spin" />
              </div>
            </div>
          )}
          <p className="text-[11px] text-human-muted text-center flex items-center justify-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin shrink-0" />
            Analyzing your photo…
          </p>
        </div>
      )}

      {/* ── RESULT: editable estimate ── */}
      {stage === 'result' && result && (
        <div className="space-y-3">
          {preview && (
            <img src={preview} alt="Food preview" className="w-full h-28 object-cover rounded-xl border border-human-border" />
          )}

          <div className="flex items-center justify-between">
            <span
              className="text-[10px] font-display font-bold px-2 py-0.5 rounded-full border"
              style={{
                color:        confidenceTier(result.confidence).color,
                borderColor:  confidenceTier(result.confidence).color + '35',
                background:   confidenceTier(result.confidence).color + '15',
              }}
            >
              {confidenceTier(result.confidence).label}
            </span>
            <span className="flex items-center gap-1 text-[11px] text-human-muted">
              <Flame className="w-3 h-3 text-apex-lime" /> {calories || 0} kcal
            </span>
          </div>

          {result.notes && (
            <p className="text-[10px] text-human-muted italic leading-relaxed">{result.notes}</p>
          )}

          <div>
            <label className="label-xs block mb-1">Meal name</label>
            <input className="input-field text-sm" value={name} onChange={e => setName(e.target.value)} />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {([
              { label: 'Cal',  value: calories, set: setCalories },
              { label: 'Prot', value: protein,  set: setProtein  },
              { label: 'Carb', value: carbs,    set: setCarbs    },
              { label: 'Fat',  value: fats,     set: setFats     },
            ]).map(({ label, value, set }) => (
              <div key={label}>
                <label className="label-xs block mb-1">{label}</label>
                <input
                  type="number" className="input-field text-sm px-2"
                  value={value} onChange={e => set(e.target.value)}
                />
              </div>
            ))}
          </div>

          {error && (
            <p className="text-red-400 text-[11px] bg-red-900/20 border border-red-900/30 rounded-lg px-2.5 py-1.5">{error}</p>
          )}

          <div className="flex gap-2">
            <button
              onClick={reset}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-human-border text-human-muted text-xs font-display font-semibold hover:bg-human-surface transition-colors"
            >
              <RotateCcw className="w-3 h-3" /> Retake
            </button>
            <button
              onClick={logMeal}
              disabled={logging || !calories}
              className="flex-[1.4] btn-primary flex items-center justify-center gap-1.5 py-2 text-xs disabled:opacity-50"
            >
              {logging
                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : <CheckCircle2 className="w-3.5 h-3.5" />}
              {logging ? 'Logging…' : 'Log This Meal'}
            </button>
          </div>
        </div>
      )}

      {/* ── LOGGED ── */}
      {stage === 'logged' && (
        <div className="flex flex-col items-center py-5 gap-2">
          <CheckCircle2 className="w-9 h-9 text-apex-lime" />
          <p className="font-display font-bold text-white text-sm">Meal logged!</p>
          <p className="text-human-muted text-[11px]">Your nutrition totals just updated.</p>
        </div>
      )}

      {/* ── ERROR ── */}
      {stage === 'error' && (
        <div className="space-y-3">
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl border border-amber-400/25 bg-amber-400/8">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-200 leading-relaxed">{error}</p>
          </div>
          <button
            onClick={reset}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-human-border text-human-muted text-xs font-display font-semibold hover:bg-human-surface transition-colors"
          >
            <RotateCcw className="w-3 h-3" /> Try Again
          </button>
        </div>
      )}
      </>
      )}
    </div>
  )
}
