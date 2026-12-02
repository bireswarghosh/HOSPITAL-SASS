import 'server-only'

import speakeasy from 'speakeasy'

export function verifyTotp(secret: string, code: string): boolean {
  return speakeasy.totp.verify({
    secret,
    encoding: 'base32',
    token: code,
    window: 1,
  })
}

export function generateSecret(name: string) {
  return speakeasy.generateSecret({ name, length: 20 })
}