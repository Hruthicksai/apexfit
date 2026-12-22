import 'dotenv/config'
import prisma from './src/config/prisma'
import { config } from './src/config/env'

async function check() {
  try {
    const count = await prisma.$queryRaw`
      SELECT COUNT(*) as count FROM fitness_embeddings
    ` as any[]
    console.log('✅ Table exists. Embeddings count:', count[0].count)
  } catch (e: any) {
    console.log('❌ Table missing or error:', e.message)
  }

  const workouts = await prisma.workout.count({ where: { completed: true } })
  console.log('✅ Completed workouts in DB:', workouts)

  console.log('✅ Anthropic key set:', process.env.ANTHROPIC_API_KEY ? `YES (${process.env.ANTHROPIC_API_KEY.slice(0, 12)}...)` : 'NO ❌')
  console.log('✅ Ollama base URL:', config.ollama.baseUrl)
  console.log('✅ Ollama embed model:', config.ollama.embedModel)

  await prisma.$disconnect()
}

check()
