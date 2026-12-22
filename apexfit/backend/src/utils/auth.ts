import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { config } from '../config/env'

// ─── JWT ──────────────────────────────────────────────────────────────────────
export interface JwtPayload {
  sub:   string  // userId
  email: string
  plan:  string
  iat?:  number
  exp?:  number
}

export function signToken(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtExpires as jwt.SignOptions['expiresIn'],
  })
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, config.jwtSecret) as JwtPayload
}

// ─── Password ─────────────────────────────────────────────────────────────────
const SALT_ROUNDS = 12

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS)
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash)
}

// ─── Safe user (strip sensitive fields) ──────────────────────────────────────
export function sanitizeUser<T extends { passwordHash: string }>(user: T) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...safe } = user
  return safe
}
