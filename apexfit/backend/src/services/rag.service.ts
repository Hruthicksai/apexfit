import { searchRelevantChunks, storeProfileSnapshot, listPlateauCauseExerciseIds, deletePlateauCauseEmbedding, upsertPlateauCauseEmbedding } from '../config/embeddings'
import prisma from '../config/prisma'
import { computeStrengthSummary, type StrengthSummary } from '../utils/strength'
import { analyzePlateauCause, computeAdaptiveWindow } from './plateauAnalysis.service'

// ─── Profile snapshot: everything RAG-searchable about the user's CURRENT
// state, in one place ─────────────────────────────────────────────────────
// Individual logged events (a workout, a meal, a body-weight entry) were
// already embedded as episodic chunks — that part existed. What was
// missing: body stats, goals, equipment, injuries, and currently-plateaued
// lifts were never embedded at all, so a RAG search could never surface
// them — they only ever reached the coach chat through the direct system
// context (formatContext), never through retrieval. This fixes that by
// maintaining one consolidated, always-current "profile" chunk per user.
//
// A second gap lived one level deeper: even once "Currently plateaued
// lifts: Bench Press" was embedded, that line names the lift but never says
// *why* — the root-cause correlation (analyzePlateauCause) only ran
// on-demand from the Progress page's "Why?" button, and its output was
// never persisted anywhere. So "why is my bench plateaued" in the coach
// chat could confirm the plateau but had nothing to say about the cause,
// even though the app had already computed it — just not for RAG. This
// closes that gap the same way: for every currently-plateaued lift, run
// the SAME analyzePlateauCause used by the "Why?" button and embed its
// headline + per-factor findings as their own retrievable chunk, so a RAG
// search for the cause of a specific lift's plateau can actually find one.
// Reusing that exact function (not a re-derived summary) is what keeps the
// chat's answer and the Progress page's "Why?" panel from ever disagreeing.
//
// Like the profile chunk, plateau-cause chunks represent CURRENT state, not
// history — a resolved plateau's stale cause must not keep surfacing to
// RAG once the lift is moving again. Unlike the profile chunk (one row,
// always fully replaced), each lift has its own chunk with its own
// lifecycle: created the moment a plateau is first detected, updated in
// place while the cause shifts, and deleted the moment that specific lift's
// plateau resolves — see refreshPlateauCauseSnapshots below for the diff
// that drives create/update/delete per exercise, rather than wiping every
// plateaued lift's chunk on every single refresh regardless of whether
// anything about it changed.
//
// Call sites (fire-and-forget, same pattern as every other embedding call
// in this app — never blocks or fails the caller's response):
//   - user.controller.ts's updateMe        (equipment/injuries/goals/stats change)
//   - progress.controller.ts's body log    (weight/body-fat/muscle change)
//   - nutrition.controller.ts's logMeal    (protein swings feed the cause analysis)
//   - workout.controller.ts's completeWorkout (a plateau can newly appear/resolve)
export async function refreshProfileSnapshot(userId: string): Promise<void> {
  try {
    const [user, latestBody, strengthSummary] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, include: { profile: true } }),
      prisma.bodyLog.findFirst({ where: { userId }, orderBy: { loggedAt: 'desc' } }),
      computeStrengthSummary(userId),
    ])
    if (!user) return

    const plateauedLifts = strengthSummary.filter(s => s.plateau)
    const plateaued = plateauedLifts.map(s => s.exerciseName)

    const lines = [
      `Profile snapshot for ${user.name} (as of ${new Date().toISOString().slice(0, 10)}):`,
      `Weight: ${latestBody?.weight ?? '—'} kg` +
        (user.profile?.targetWeight ? ` (target: ${user.profile.targetWeight} kg)` : '') +
        `  Height: ${user.profile?.height ?? '—'} cm  Age: ${user.profile?.age ?? '—'}`,
      latestBody?.bodyFat != null || latestBody?.muscleMass != null
        ? `Body fat: ${latestBody?.bodyFat ?? '—'}%  Muscle mass: ${latestBody?.muscleMass ?? '—'} kg`
        : '',
      `Goals: ${user.profile?.goals?.length ? user.profile.goals.join(', ') : 'not specified'}`,
      `Activity level: ${user.profile?.activityLevel ?? 'not specified'}`,
      `Available equipment: ${user.profile?.equipment ?? 'not specified'}`,
      `Reported injuries / areas to avoid: ${user.profile?.injuries ?? 'none reported'}`,
      `Currently plateaued lifts: ${plateaued.length ? plateaued.join(', ') : 'none currently'}`,
    ].filter(Boolean)

    await storeProfileSnapshot(userId, lines.join('\n'), {
      weight: latestBody?.weight ?? null,
      plateauedLifts: plateaued,
      hasInjuries: Boolean(user.profile?.injuries),
    })

    await refreshPlateauCauseSnapshots(userId, plateauedLifts, strengthSummary)
  } catch (err) {
    console.error('[RAG] refreshProfileSnapshot failed:', err)
  }
}

// ─── Plateau root-cause chunks ─────────────────────────────────────────────
// One chunk per currently-plateaued lift, phrased so a question like "why is
// my bench plateaued" or "what's causing my squat to stall" lands close to
// it in embedding space — unlike the single dense profile chunk, which is
// optimized for broad "what's my current state" queries, not a targeted
// per-lift "why" question.
//
// This is event-driven per exercise, not a blanket wipe-and-rebuild:
//   - A lift that just became plateaued  → its cause chunk is CREATED.
//   - A lift that's still plateaued      → its cause chunk is UPDATED IN
//     PLACE only if the underlying cause actually changed (upsertPlateau-
//     CauseEmbedding no-ops otherwise, so an unchanged conclusion doesn't
//     pay for a new embedding call every single refresh).
//   - A lift that just resolved          → its cause chunk is DELETED —
//     and ONLY that exercise's; every other lift's chunk is left alone.
async function refreshPlateauCauseSnapshots(
  userId: string,
  plateauedLifts: StrengthSummary[],
  precomputedSummary: StrengthSummary[],
): Promise<void> {
  const currentIds  = new Set(plateauedLifts.map(l => l.exerciseId))
  const existingIds = await listPlateauCauseExerciseIds(userId)

  // Plateau resolved since the last refresh — remove just those chunks so a
  // stale cause never keeps surfacing to RAG for a lift that's moving again.
  const resolvedIds = existingIds.filter(id => !currentIds.has(id))
  await Promise.all(resolvedIds.map(id => deletePlateauCauseEmbedding(userId, id)))

  if (!plateauedLifts.length) return

  // Account-wide, not per-exercise — computed once here rather than once
  // per lift below (analyzePlateauCause would otherwise re-run the same
  // three "how much history does this user have" queries per plateaued lift).
  const adaptiveWindow = await computeAdaptiveWindow(userId)

  // Newly plateaued lifts get created; still-plateaued lifts get updated in
  // place if the cause changed, or left untouched if it didn't.
  for (const lift of plateauedLifts) {
    try {
      const analysis = await analyzePlateauCause(userId, lift.exerciseId, precomputedSummary, adaptiveWindow)
      if (!analysis.isPlateaued) {
        // Disagrees with the summary that put it in plateauedLifts in the
        // first place (shouldn't happen) — don't leave a contradictory
        // chunk behind, and don't create one either.
        await deletePlateauCauseEmbedding(userId, lift.exerciseId)
        continue
      }

      const factorLines = analysis.findings
        .filter(f => f.flagged)
        .map(f => `- ${f.summary}`)

      const content = [
        `Plateau cause analysis for ${analysis.exerciseName} (${analysis.muscleGroup}):`,
        `Estimated 1RM trend: ${lift.trendSlope >= 0 ? '+' : ''}${lift.trendSlope} kg/set over recent sets (regression on Epley e1RM — accounts for both weight and reps; plateau detected).`,
        analysis.headline,
        ...factorLines,
      ].join('\n')

      await upsertPlateauCauseEmbedding(userId, lift.exerciseId, content, {
        exerciseName: analysis.exerciseName,
        flaggedFactors: analysis.findings.filter(f => f.flagged).map(f => f.factor),
      })
    } catch (err) {
      console.error(`[RAG] Failed to refresh plateau cause for ${lift.exerciseName}:`, err)
    }
  }
}

// ─── Build RAG context string from retrieved chunks ───────────────────────────
// Threshold: was 0.35, dropped to 0.25 (searchRelevantChunks's own default).
// 0.35 was filtering out genuinely relevant matches — a query like "past
// SHOULDERS workouts" or "meals eaten, favorite foods" is a short, abstract
// phrase, and cosine similarity against a concrete logged chunk ("Meal
// logged on 2026-07-10: 'Chicken Salad'. Calories: 450 kcal...") with a
// small embedding model routinely lands in the 0.25-0.35 band even for a
// clearly on-topic match. At 0.35 that was silently returning zero results
// most of the time — which is why RAG-on and RAG-off could look identical:
// there was often nothing coming back to make a difference in the first
// place, not a wiring problem.
export async function buildRAGContext(
  userId: string,
  userQuestion: string,
): Promise<string> {
  try {
    const chunks = await searchRelevantChunks(userId, userQuestion, 4, 0.25)
    if (!chunks.length) {
      console.log('[RAG] buildRAGContext: 0 chunks for query "' + userQuestion + '" — context will be empty.')
      return ''
    }

    const context = chunks
      .map(c => {
        const label = c.chunk_type.toUpperCase()
        const simPct = Math.round(c.similarity * 100)
        return '[' + label + ' · ' + simPct + '% match]\n' + c.content
      })
      .join('\n\n')

    console.log('[RAG] buildRAGContext: ' + chunks.length + ' chunks (' + context.length + ' chars) for query "' + userQuestion + '"')
    return context
  } catch (err) {
    console.error('[RAG] buildRAGContext failed:', err)
    return ''
  }
}
