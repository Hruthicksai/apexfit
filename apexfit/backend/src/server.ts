import app from './app'
import { config } from './config/env'
import prisma from './config/prisma'
import { redis } from './config/redis'
import { warmupOllama } from './services/anthropic.service'

async function bootstrap() {
  try {
    // PostgreSQL
    await prisma.$connect()
    console.log('✅ PostgreSQL connected')

    // Redis (optional)
    try {
      await redis.connect()
      console.log('✅ Redis connected')
    } catch {
      console.log('⚠️  Redis unavailable, continuing without Redis')
    }

    const server = app.listen(config.port, () => {
      console.log('🚀 ApexFit API running on http://localhost:' + config.port)
      console.log('🌍 Environment: ' + config.nodeEnv)
    })

    // Warm up Ollama in background so model is ready for first user message
    // This prevents the "connection lost" on the very first chat request
    warmupOllama().catch(() => {
      console.warn('⚠️  Ollama warmup skipped — make sure Ollama is running')
    })

    const shutdown = async (signal: string) => {
      console.log('\n' + signal + ' received — shutting down gracefully...')
      server.close(async () => {
        try {
          await prisma.$disconnect()
          console.log('✅ PostgreSQL disconnected')
        } catch (err) {
          console.error('PostgreSQL disconnect error:', err)
        }
        try {
          if (redis.status === 'ready' || redis.status === 'connect' || redis.status === 'connecting') {
            await redis.quit()
          }
        } catch {}
        console.log('✅ Shutdown complete')
        process.exit(0)
      })
    }

    process.on('SIGTERM', () => shutdown('SIGTERM'))
    process.on('SIGINT',  () => shutdown('SIGINT'))
  } catch (err) {
    console.error('❌ Startup failed:', err)
    process.exit(1)
  }
}

bootstrap()
