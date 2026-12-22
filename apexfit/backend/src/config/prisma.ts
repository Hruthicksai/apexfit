import { PrismaClient } from '@prisma/client'
import { config } from './env'

// Prevent multiple instances in development (hot reload)
declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined
}

export const prisma =
  global.__prisma ??
  new PrismaClient({
    log: config.isProd ? ['error'] : ['query', 'warn', 'error'],
  })

if (!config.isProd) global.__prisma = prisma

export default prisma
