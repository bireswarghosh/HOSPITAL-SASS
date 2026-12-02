import 'server-only'

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { env } from '@/lib/env'

/**
 * Encrypt provider API keys at rest (AES-256-GCM).
 *
 * The 32-byte key is derived deterministically from the app's JWT secret with
 * an app-namespaced label, so no new environment variable is required and the
 * keys remain unreadable in database dumps or logs. Real security still rests
 * on the app secret being a long, random value; this layer protects against a
 * plain-text leak of a key value at rest.
 *
 * `decryptSecret` returns null on any tamper or format issue rather than
 * throwing, so callers degrade to "re-enter the key" instead of crashing.
 */

const ENCRYPTION_ALGO = 'aes-256-gcm'
const KEY_LABEL = 'lords:ai-provider:v1'
const ENCRYPTION_KEY = createHash('sha256').update(`${KEY_LABEL}:${env.jwtSecret}`).digest()

function pack(iv: Buffer, tag: Buffer, ct: Buffer): string {
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${ct.toString('base64')}`
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv(ENCRYPTION_ALGO, ENCRYPTION_KEY, iv)
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return pack(iv, cipher.getAuthTag(), ct)
}

export function decryptSecret(payload: string): string | null {
  try {
    const [version, ivB64, tagB64, ctB64] = payload.split(':')
    if (version !== 'v1' || !ivB64 || !tagB64 || !ctB64) return null
    const decipher = createDecipheriv(ENCRYPTION_ALGO, ENCRYPTION_KEY, Buffer.from(ivB64, 'base64'))
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'))
    const plain = Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()])
    return plain.toString('utf8')
  } catch {
    return null
  }
}