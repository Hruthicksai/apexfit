/**
 * seedEmbeddings.ts
 * -----------------
 * One-time script to embed all existing completed workouts and body logs
 * into the fitness_embeddings table so the RAG chatbot has historical context.
 *
 * Run once after starting Ollama locally and pulling an embedding model:
 *   ollama pull nomic-embed-text
 *   npm run rag:seed
 */

import 'dotenv/config'
import prisma from '../config/prisma'
import { EMBEDDING_MODEL, EMBEDDING_PROVIDER, EMBEDDING_BASE_URL, storeEmbedding } from '../config/embeddings'
import { format } from 'date-fns'

async function sleep(ms: number) {
  return new Promise(r => setTimeout(r, ms))
}

async function seed() {
  console.log('\n🚀 ApexFit RAG Seed Script')
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
  console.log(`[RAG] Using ${EMBEDDING_PROVIDER} embeddings`)
  console.log(`[RAG] Model: ${EMBEDDING_MODEL}`)
  console.log(`[RAG] Base URL: ${EMBEDDING_BASE_URL}\n`)

  console.log('[RAG] Clearing existing embeddings to avoid mixing model outputs…')
  await prisma.$executeRaw`DELETE FROM fitness_embeddings`

  // ── 1. Seed completed workouts ────────────────────────────────────────────
  const workouts = await prisma.workout.findMany({
    where:   { completed: true },
    orderBy: { completedAt: 'desc' },
    take:    200,
  })

  console.log('📦 Found ' + workouts.length + ' completed workouts to embed\n')

  let wOk = 0
  let wFail = 0

  for (const w of workouts) {
    try {
      const date   = w.completedAt ? format(w.completedAt, 'MMM d, yyyy') : 'unknown date'
      const hrStr  = w.avgHeartRate ? ', avg HR ' + w.avgHeartRate + ' bpm' : ''
      const volStr = w.volumeKg ? '\nVolume: ' + w.volumeKg + ' kg' : ''

      const text = [
        'Completed workout: "' + w.name + '" on ' + date,
        'Type: ' + w.type + ', Intensity: ' + (w.intensity ?? 'N/A'),
        'Duration: ' + w.durationMin + ' minutes',
        'Calories burned: ' + w.caloriesBurned + ' kcal' + hrStr,
        volStr,
        w.notes ? 'Notes: ' + w.notes : '',
      ].filter(Boolean).join('\n')

      const stored = await storeEmbedding(w.userId, 'workout', text, {
        workoutId: w.id,
        type:      w.type,
        date:      w.completedAt?.toISOString(),
      })

      if (stored) {
        wOk++
        process.stdout.write('  ✅ [' + wOk + '/' + workouts.length + '] ' + w.name + ' (' + date + ')\n')
      } else {
        wFail++
        process.stdout.write('  ❌ [' + (wOk + wFail) + '/' + workouts.length + '] ' + w.name + ' (' + date + ')\n')
      }

      await sleep(50)
    } catch (err) {
      wFail++
      console.error('  ❌ Failed: ' + w.name, err)
    }
  }

  // ── 2. Seed body logs ─────────────────────────────────────────────────────
  const bodyLogs = await prisma.bodyLog.findMany({
    orderBy: { loggedAt: 'desc' },
    take:    100,
  })

  console.log('\n📦 Found ' + bodyLogs.length + ' body logs to embed\n')

  let bOk = 0
  let bFail = 0

  for (const b of bodyLogs) {
    try {
      const date = format(b.loggedAt, 'MMM d, yyyy')

      const text = [
        'Body stats recorded on ' + date,
        'Weight: ' + b.weight + ' kg',
        b.bodyFat    ? 'Body fat: ' + b.bodyFat + '%'         : '',
        b.muscleMass ? 'Muscle mass: ' + b.muscleMass + ' kg' : '',
        b.notes      ? 'Notes: ' + b.notes                    : '',
      ].filter(Boolean).join('\n')

      const stored = await storeEmbedding(b.userId, 'body', text, {
        logId:  b.id,
        weight: b.weight,
        date:   b.loggedAt.toISOString(),
      })

      if (stored) {
        bOk++
        process.stdout.write('  ✅ [' + bOk + '/' + bodyLogs.length + '] Body log ' + date + ' — ' + b.weight + ' kg\n')
      } else {
        bFail++
        process.stdout.write('  ❌ [' + (bOk + bFail) + '/' + bodyLogs.length + '] Body log ' + date + ' — ' + b.weight + ' kg\n')
      }

      await sleep(50)
    } catch (err) {
      bFail++
      console.error('  ❌ Failed body log', err)
    }
  }

  // ── 3. Seed meals ──────────────────────────────────────────────────────────
  const meals = await prisma.meal.findMany({
    orderBy: { loggedAt: 'desc' },
    take:    300,
  })

  console.log('\n📦 Found ' + meals.length + ' meals to embed\n')

  let mOk = 0
  let mFail = 0

  for (const meal of meals) {
    try {
      const date = format(meal.loggedAt, 'MMM d, yyyy')

      const text = [
        'Meal logged on ' + date + ': "' + meal.name + '"',
        'Calories: ' + meal.calories + ' kcal',
        'Protein: ' + Math.round(meal.proteinG) + 'g, Carbs: ' + Math.round(meal.carbsG) + 'g, Fats: ' + Math.round(meal.fatsG) + 'g',
        meal.items ? 'Items: ' + meal.items : '',
      ].filter(Boolean).join('\n')

      const stored = await storeEmbedding(meal.userId, 'meal', text, {
        mealId: meal.id,
        nutritionLogId: meal.nutritionLogId,
        date:   meal.loggedAt.toISOString(),
      })

      if (stored) {
        mOk++
        process.stdout.write('  ✅ [' + mOk + '/' + meals.length + '] ' + meal.name + ' (' + date + ')\n')
      } else {
        mFail++
        process.stdout.write('  ❌ [' + (mOk + mFail) + '/' + meals.length + '] ' + meal.name + ' (' + date + ')\n')
      }

      await sleep(50)
    } catch (err) {
      mFail++
      console.error('  ❌ Failed meal', err)
    }
  }

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
  console.log('✅ Workouts embedded:  ' + wOk + ' / ' + workouts.length)
  console.log('✅ Body logs embedded: ' + bOk + ' / ' + bodyLogs.length)
  console.log('✅ Meals embedded:     ' + mOk + ' / ' + meals.length)
  if (wFail + bFail + mFail > 0) {
    console.log('❌ Failures:          ' + (wFail + bFail + mFail))
  }
  console.log('\n🎉 RAG seed complete! Your AI coach now has full historical context.\n')

  await prisma.$disconnect()
}

seed().catch(e => {
  console.error('Seed failed:', e)
  prisma.$disconnect()
  process.exit(1)
})
