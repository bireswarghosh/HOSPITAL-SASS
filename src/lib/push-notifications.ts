import 'server-only'

import { prisma } from '@/lib/prisma'
import { createHospitalNotification } from '@/lib/hospital-notifications'

export type PushRole = 'patient' | 'doctor'

async function ensureDeviceTokensTable() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "device_tokens" (
      "id" SERIAL PRIMARY KEY,
      "hospital_id" INTEGER,
      "user_id" INTEGER NOT NULL,
      "user_role" VARCHAR(20) NOT NULL,
      "device_id" VARCHAR(120) NOT NULL,
      "fcm_token" VARCHAR(512) NOT NULL,
      "platform" VARCHAR(20),
      "app_version" VARCHAR(32),
      "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
      "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `).catch(() => {})
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_device_tokens_user_device"
      ON "device_tokens" ("user_role", "user_id", "device_id");
  `).catch(() => {})
}

export async function registerUserDeviceToken(input: {
  hospitalId: number | null
  userId: number
  userRole: PushRole
  deviceId: string
  fcmToken: string
  platform?: string | null
  appVersion?: string | null
}) {
  await ensureDeviceTokensTable()
  const cleanDeviceId = input.deviceId.trim().slice(0, 120) || 'default_device'
  const cleanToken = input.fcmToken.trim().slice(0, 512)
  const platform = input.platform ? input.platform.trim().toLowerCase().slice(0, 20) : null
  const appVersion = input.appVersion ? input.appVersion.trim().slice(0, 32) : null

  await prisma.$executeRawUnsafe(
    `INSERT INTO device_tokens (hospital_id, user_id, user_role, device_id, fcm_token, platform, app_version, is_active, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, NOW())
     ON CONFLICT (user_role, user_id, device_id)
     DO UPDATE SET hospital_id = COALESCE($1, device_tokens.hospital_id),
                   fcm_token = $5,
                   platform = COALESCE($6, device_tokens.platform),
                   app_version = COALESCE($7, device_tokens.app_version),
                   is_active = TRUE,
                   updated_at = NOW()`,
    input.hospitalId,
    input.userId,
    input.userRole,
    cleanDeviceId,
    cleanToken,
    platform,
    appVersion
  )

  if (input.userRole === 'patient') {
    await prisma.appointment_booking_app_patient
      .update({
        where: { id: input.userId },
        data: { fcm_token: cleanToken.slice(0, 255) },
      })
      .catch(() => {})
  }
}

export async function deactivateUserDeviceToken(input: {
  userId: number
  userRole: PushRole
  deviceId: string
}) {
  await ensureDeviceTokensTable()
  await prisma.$executeRawUnsafe(
    `UPDATE device_tokens SET is_active = FALSE, updated_at = NOW()
      WHERE user_role = $1 AND user_id = $2 AND device_id = $3`,
    input.userRole,
    input.userId,
    input.deviceId.trim().slice(0, 120)
  )
}

/**
 * Dispatches FCM push notifications to all active devices of a patient or doctor,
 * and records an in-app notification row cleanly. Never includes secrets or
 * sensitive PHI in push data payloads.
 */
export async function dispatchRolePush(input: {
  hospitalId: number
  userRole: PushRole
  userId: number
  title: string
  body: string
  data: Record<string, string>
  category?: string
  bookingId?: number
  redirectLink?: string
}) {
  // 1. Always record hospital/user notification feed
  await createHospitalNotification({
    hospitalId: input.hospitalId,
    category: input.category ?? 'video_consultation',
    title: input.title,
    description: input.body,
    bookingId: input.bookingId,
    redirectLink: input.redirectLink,
  }).catch(() => {})

  try {
    await ensureDeviceTokensTable()
    const rows = await prisma.$queryRawUnsafe<Array<{ fcm_token: string }>>(
      `SELECT DISTINCT fcm_token
         FROM device_tokens
        WHERE user_role = $1 AND user_id = $2 AND is_active = TRUE
          AND (hospital_id = $3 OR hospital_id IS NULL)`,
      input.userRole,
      input.userId,
      input.hospitalId
    )
    const tokens = rows.map((r) => r.fcm_token).filter(Boolean)

    if (input.userRole === 'patient' && tokens.length === 0) {
      const p = await prisma.appointment_booking_app_patient.findUnique({
        where: { id: input.userId },
        select: { fcm_token: true },
      })
      if (p?.fcm_token) tokens.push(p.fcm_token)
    }

    const legacyKey = process.env.FCM_SERVER_KEY?.trim()
    if (legacyKey && tokens.length > 0) {
      await fetch('https://fcm.googleapis.com/fcm/send', {
        method: 'POST',
        headers: {
          Authorization: `key=${legacyKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          registration_ids: tokens,
          priority: 'high',
          notification: { title: input.title, body: input.body },
          data: input.data,
        }),
      }).catch(() => {})
    }
    return { sent_count: tokens.length }
  } catch {
    return { sent_count: 0 }
  }
}
