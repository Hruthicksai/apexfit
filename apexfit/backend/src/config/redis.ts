import Redis from 'ioredis'
import { config } from './env'

export const redis = new Redis(config.redis.url, {
  lazyConnect: true,
  retryStrategy: () => null,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
})

let errorShown = false

redis.on('connect', () => {
  console.log('✅ Redis connected')
})

redis.on('error', () => {
  if (!errorShown) {
    console.log('⚠️ Redis unavailable')
    errorShown = true
  }
})

export default redis