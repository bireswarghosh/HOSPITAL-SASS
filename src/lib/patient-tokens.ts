import 'server-only'

import { createHash, randomBytes } from 'node:crypto'
import { prisma } from '@/lib/prisma'

/**
 * Rotating refresh tokens for the Flutter Booking App.
 *
 * Access tokens are short-lived JWTs (see `encryptPatientSession`). The refresh
 * token is an opaque random string, stored only as a SHA-256 hash, and every
 * use rotates it: the old row is revoked and linked to its successor through
 * `replacedByHash`. A revoked/expired token is rejected, which limits the
 * damage of a leaked token to a single rotation window.
 *
 * Tokens are tenant-aware: `hospital_id` is copied onto the row at issue time
 * so a refresh keeps the patient's hospital after `hospital_code` scoping.
 */

export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60 // 30 days

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

type IssueOptions = {
  deviceId?: string | null
  ipAddress?: string | null
  hospitalId?: number | null
}

export type IssuedRefreshToken = { token: string; expiresIn: number }

export async function issueRefreshToken(
  patientId: number,
  options: IssueOptions = {}
): Promise<IssuedRefreshToken> {
  const token = randomBytes(48).toString('base64url')
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000)
  await prisma.appointment_booking_app_patient_refresh_token.create({
    data: {
      patientId,
      tokenHash: hashRefreshToken(token),
      expiresAt,
      deviceId: options.deviceId ? options.deviceId.slice(0, 120) : null,
      ipAddress: options.ipAddress ? options.ipAddress.slice(0, 50) : null,
      hospital_id: options.hospitalId ?? null,
    },
  })
  return { token, expiresIn: REFRESH_TOKEN_TTL_SECONDS }
}

export type RotatedRefreshToken = {
  patientId: number
  hospitalId: number | null
  token: string
  expiresIn: number
}

/**
 * Validates and rotates a refresh token. Returns `null` when the token is
 * unknown, already rotated, revoked or expired — callers answer 401 in all of
 * those cases so a replayed token reveals nothing.
 */
export async function rotateRefreshToken(
  token: string,
  options: IssueOptions = {}
): Promise<RotatedRefreshToken | null> {
  const tokenHash = hashRefreshToken(token)
  const row = await prisma.appointment_booking_app_patient_refresh_token.findUnique({
    where: { tokenHash },
  })
  if (!row) return null
  if (row.revokedAt) return null
  if (row.expiresAt.getTime() <= Date.now()) return null

  const next = await issueRefreshToken(row.patientId, {
    deviceId: options.deviceId ?? row.deviceId,
    ipAddress: options.ipAddress ?? row.ipAddress,
    hospitalId: row.hospital_id,
  })

  await prisma.appointment_booking_app_patient_refresh_token.update({
    where: { id: row.id },
    data: { revokedAt: new Date(), replacedByHash: hashRefreshToken(next.token) },
  })

  return {
    patientId: row.patientId,
    hospitalId: row.hospital_id ?? null,
    token: next.token,
    expiresIn: next.expiresIn,
  }
}

/** Revokes one refresh token. Idempotent; unknown tokens are silently ignored. */
export async function revokeRefreshToken(token: string): Promise<void> {
  if (!token) return
  await prisma.appointment_booking_app_patient_refresh_token.updateMany({
    where: { tokenHash: hashRefreshToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

/** Revokes every refresh token for a patient (sign-out from all devices). */
export async function revokeAllRefreshTokens(patientId: number): Promise<void> {
  await prisma.appointment_booking_app_patient_refresh_token.updateMany({
    where: { patientId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

/** Revokes the refresh tokens issued to one device (sign-out on that phone only). */
export async function revokeDeviceRefreshTokens(patientId: number, deviceId: string): Promise<void> {
  await prisma.appointment_booking_app_patient_refresh_token.updateMany({
    where: { patientId, deviceId: deviceId.slice(0, 120), revokedAt: null },
    data: { revokedAt: new Date() },
  })
}
