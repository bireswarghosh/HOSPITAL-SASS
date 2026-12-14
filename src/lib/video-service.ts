import 'server-only'

import { randomBytes, randomUUID } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { resolveVideoProviders, type ResolvedVideoProvider, type VideoProviderKey } from '@/lib/video-providers'
import { generateZegoToken04 } from '@/lib/zego-token'
import { recordMeetingMinutes } from '@/lib/video-usage'
import { dispatchRolePush } from '@/lib/push-notifications'

export type PublicProviderName = 'jitsi' | '100ms' | 'zegocloud' | 'agora' | 'google_meet'

export function normalizeProviderToInternal(raw: string | null | undefined): VideoProviderKey | null {
  const s = (raw ?? '').trim().toLowerCase()
  if (s === 'zegocloud' || s === 'zego') return 'zego'
  if (s === '100ms' || s === 'hundredms') return 'hundredms'
  if (s === 'jitsi' || s === 'jitsi_meet') return 'jitsi'
  if (s === 'agora') return 'agora'
  if (s === 'google_meet' || s === 'meet') return 'google_meet'
  return null
}

export function toPublicProviderName(internal: string | null | undefined): PublicProviderName {
  const s = (internal ?? '').trim().toLowerCase()
  if (s === 'zego' || s === 'zegocloud') return 'zegocloud'
  if (s === 'hundredms' || s === '100ms') return '100ms'
  if (s === 'agora') return 'agora'
  if (s === 'google_meet') return 'google_meet'
  return 'jitsi'
}

export type VideoSettingsRow = {
  id: number
  hospital_id: number
  enabled: boolean
  default_provider: string
  fallback_provider: string | null
  max_call_duration_minutes: number
  join_before_minutes: number
  waiting_timeout_seconds: number
  recording_enabled: boolean
  updated_at?: Date
}

export type VideoSessionRow = {
  id: number
  session_id: string
  appointment_id: number
  hospital_id: number
  doctor_id: number
  patient_id: number
  provider: string
  room_id: string
  status: string
  doctor_joined: boolean
  patient_joined: boolean
  started_at: Date | null
  connected_at: Date | null
  ended_at: Date | null
  duration_seconds: number
  end_reason: string | null
  connection_meta: Record<string, unknown> | null
  created_at: Date
  updated_at: Date
}

let schemaEnsured = false
export async function ensureVideoTables() {
  if (schemaEnsured) return
  const stmts = [
    `CREATE TABLE IF NOT EXISTS "video_settings" (
      "id" SERIAL PRIMARY KEY,
      "hospital_id" INTEGER NOT NULL UNIQUE,
      "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
      "default_provider" VARCHAR(40) NOT NULL DEFAULT 'jitsi',
      "fallback_provider" VARCHAR(40),
      "max_call_duration_minutes" INTEGER NOT NULL DEFAULT 30,
      "join_before_minutes" INTEGER NOT NULL DEFAULT 5,
      "waiting_timeout_seconds" INTEGER NOT NULL DEFAULT 120,
      "recording_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
      "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "video_sessions" (
      "id" SERIAL PRIMARY KEY,
      "session_id" VARCHAR(64) NOT NULL UNIQUE,
      "appointment_id" INTEGER NOT NULL,
      "hospital_id" INTEGER NOT NULL,
      "doctor_id" INTEGER NOT NULL,
      "patient_id" INTEGER NOT NULL,
      "provider" VARCHAR(40) NOT NULL,
      "room_id" VARCHAR(200) NOT NULL,
      "status" VARCHAR(32) NOT NULL DEFAULT 'scheduled',
      "doctor_joined" BOOLEAN NOT NULL DEFAULT FALSE,
      "patient_joined" BOOLEAN NOT NULL DEFAULT FALSE,
      "started_at" TIMESTAMP(0),
      "connected_at" TIMESTAMP(0),
      "ended_at" TIMESTAMP(0),
      "duration_seconds" INTEGER NOT NULL DEFAULT 0,
      "end_reason" VARCHAR(100),
      "connection_meta" JSONB,
      "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS "idx_video_sessions_hospital_created" ON "video_sessions" ("hospital_id", "created_at" DESC)`,
    `CREATE INDEX IF NOT EXISTS "idx_video_sessions_appointment" ON "video_sessions" ("hospital_id", "appointment_id")`,
    `CREATE TABLE IF NOT EXISTS "video_participants" (
      "id" SERIAL PRIMARY KEY,
      "session_id" VARCHAR(64) NOT NULL,
      "hospital_id" INTEGER NOT NULL,
      "user_id" INTEGER NOT NULL,
      "role" VARCHAR(20) NOT NULL,
      "joined_at" TIMESTAMP(0),
      "left_at" TIMESTAMP(0),
      "connection_status" VARCHAR(32) NOT NULL DEFAULT 'invited',
      "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "uq_video_participants_session_role" ON "video_participants" ("session_id", "role", "user_id")`,
    `CREATE TABLE IF NOT EXISTS "video_call_logs" (
      "id" SERIAL PRIMARY KEY,
      "session_id" VARCHAR(64),
      "hospital_id" INTEGER NOT NULL,
      "appointment_id" INTEGER,
      "event_type" VARCHAR(64) NOT NULL,
      "user_id" INTEGER,
      "role" VARCHAR(20),
      "provider" VARCHAR(40),
      "event_data" JSONB,
      "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS "idx_video_call_logs_hospital_created" ON "video_call_logs" ("hospital_id", "created_at" DESC)`,
  ]
  for (const s of stmts) {
    await prisma.$executeRawUnsafe(s).catch(() => {})
  }
  schemaEnsured = true
}

export async function getHospitalVideoSettings(hospitalId: number): Promise<VideoSettingsRow> {
  await ensureVideoTables()
  const rows = await prisma.$queryRawUnsafe<VideoSettingsRow[]>(
    `SELECT * FROM video_settings WHERE hospital_id = $1 LIMIT 1`,
    hospitalId
  )
  if (rows[0]) {
    return {
      ...rows[0],
      default_provider: toPublicProviderName(rows[0].default_provider),
      fallback_provider: rows[0].fallback_provider ? toPublicProviderName(rows[0].fallback_provider) : null,
    }
  }
  const providers = await resolveVideoProviders(hospitalId)
  const inferredDefault = providers[0]?.key ? toPublicProviderName(providers[0].key) : 'jitsi'
  const inferredFallback = providers[1]?.key ? toPublicProviderName(providers[1].key) : null
  return {
    id: 0,
    hospital_id: hospitalId,
    enabled: true,
    default_provider: inferredDefault,
    fallback_provider: inferredFallback,
    max_call_duration_minutes: 30,
    join_before_minutes: 5,
    waiting_timeout_seconds: 120,
    recording_enabled: false,
  }
}

export async function upsertHospitalVideoSettings(
  hospitalId: number,
  input: Partial<{
    enabled: boolean
    default_provider: string
    fallback_provider: string | null
    max_call_duration_minutes: number
    join_before_minutes: number
    waiting_timeout_seconds: number
    recording_enabled: boolean
  }>
): Promise<VideoSettingsRow> {
  await ensureVideoTables()
  const cur = await getHospitalVideoSettings(hospitalId)
  const enabled = input.enabled !== undefined ? Boolean(input.enabled) : cur.enabled
  const defKey = input.default_provider ? toPublicProviderName(normalizeProviderToInternal(input.default_provider) ?? input.default_provider) : cur.default_provider
  const fbKey =
    input.fallback_provider === null
      ? null
      : input.fallback_provider !== undefined
        ? toPublicProviderName(normalizeProviderToInternal(input.fallback_provider) ?? input.fallback_provider)
        : cur.fallback_provider
  const maxDur = Number.isFinite(Number(input.max_call_duration_minutes))
    ? Math.max(1, Math.min(240, Math.trunc(Number(input.max_call_duration_minutes))))
    : cur.max_call_duration_minutes
  const joinBefore = Number.isFinite(Number(input.join_before_minutes))
    ? Math.max(0, Math.min(60, Math.trunc(Number(input.join_before_minutes))))
    : cur.join_before_minutes
  const waitSec = Number.isFinite(Number(input.waiting_timeout_seconds))
    ? Math.max(15, Math.min(600, Math.trunc(Number(input.waiting_timeout_seconds))))
    : cur.waiting_timeout_seconds
  const recEnabled = input.recording_enabled !== undefined ? Boolean(input.recording_enabled) : cur.recording_enabled

  const saved = await prisma.$queryRawUnsafe<VideoSettingsRow[]>(
    `INSERT INTO video_settings (
       hospital_id, enabled, default_provider, fallback_provider,
       max_call_duration_minutes, join_before_minutes, waiting_timeout_seconds, recording_enabled, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     ON CONFLICT (hospital_id)
     DO UPDATE SET
       enabled = $2,
       default_provider = $3,
       fallback_provider = $4,
       max_call_duration_minutes = $5,
       join_before_minutes = $6,
       waiting_timeout_seconds = $7,
       recording_enabled = $8,
       updated_at = NOW()
     RETURNING *`,
    hospitalId,
    enabled,
    defKey,
    fbKey,
    maxDur,
    joinBefore,
    waitSec,
    recEnabled
  )
  return saved[0]
}

export async function logVideoEvent(input: {
  sessionId?: string | null
  hospitalId: number
  appointmentId?: number | null
  eventType: string
  userId?: number | null
  role?: 'doctor' | 'patient' | 'admin' | 'webhook' | null
  provider?: string | null
  eventData?: Record<string, unknown> | null
}) {
  await ensureVideoTables()
  await prisma.$executeRawUnsafe(
    `INSERT INTO video_call_logs (session_id, hospital_id, appointment_id, event_type, user_id, role, provider, event_data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
    input.sessionId ?? null,
    input.hospitalId,
    input.appointmentId ?? null,
    input.eventType,
    input.userId ?? null,
    input.role ?? null,
    input.provider ?? null,
    JSON.stringify(input.eventData ?? {})
  ).catch(() => {})
}

async function resolveProviderForSession(
  hospitalId: number,
  preferredPublicName?: string | null,
  fallbackPublicName?: string | null
): Promise<ResolvedVideoProvider> {
  const all = await resolveVideoProviders(hospitalId)
  const prefKey = normalizeProviderToInternal(preferredPublicName)
  const fbKey = normalizeProviderToInternal(fallbackPublicName)

  const candidates: ResolvedVideoProvider[] = []
  if (prefKey) {
    const match = all.find((p) => p.key === prefKey)
    if (match) candidates.push(match)
  }
  if (fbKey && fbKey !== prefKey) {
    const fbMatch = all.find((p) => p.key === fbKey)
    if (fbMatch) candidates.push(fbMatch)
  }
  for (const p of all) {
    if (!candidates.some((c) => c.key === p.key)) candidates.push(p)
  }

  // Prefer configured SDK / Jitsi providers while honouring caller priority order
  const chosen =
    candidates.find(
      (p) => p.key === 'agora' || p.key === 'zego' || p.key === 'hundredms' || p.key === 'jitsi'
    ) ?? candidates[0]
  if (!chosen) {
    throw new Error('No enabled video provider configured for this hospital')
  }
  return chosen
}

async function mintHundredMsRoom(provider: ResolvedVideoProvider, hospitalId: number, appointmentId: number): Promise<string> {
  let host = (provider.config.apiHost || 'api.100ms.live').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '').toLowerCase()
  if (!host || /\.app\.100ms\.live$/.test(host)) host = 'api.100ms.live'
  const res = await fetch(`https://${host}/v2/rooms`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${provider.config.managementToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: `appst-${hospitalId}-${appointmentId}-${randomBytes(3).toString('hex')}`,
      description: `Consultation ${appointmentId}`,
      template_id: provider.config.templateId,
    }),
    cache: 'no-store',
  })
  const json = (await res.json().catch(() => ({}))) as { id?: string; data?: { id?: string }; room?: { id?: string }; message?: string }
  const roomId = json?.id ?? json?.data?.id ?? json?.room?.id
  if (!res.ok || !roomId) {
    throw new Error(json?.message ?? `100ms room creation failed (${res.status})`)
  }
  return roomId
}

async function mintConnectionForParticipant(input: {
  provider: ResolvedVideoProvider
  roomId: string
  userId: string
  userName: string
  role: 'doctor' | 'patient'
  ttlSeconds: number
}): Promise<{ connection: Record<string, unknown>; joinUrl?: string; expiresAt: string }> {
  const { provider, roomId, userId, userName, role, ttlSeconds } = input
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString()

  if (provider.key === 'agora') {
    const appId = (provider.config.appId || '').trim()
    const appCertificate = (provider.config.appCertificate || '').trim()
    if (!appId || !appCertificate) {
      throw new Error('Agora App ID and App Certificate are required')
    }
    const { RtcRole, RtcTokenBuilder } = await import('agora-token')
    const baseNum = Number(String(userId).replace(/\D+/g, '')) || 1
    const uid = role === 'doctor' ? 900000 + (baseNum % 800000) : 100000 + (baseNum % 800000)
    const ttl = Math.max(60, Math.trunc(ttlSeconds))
    const token = RtcTokenBuilder.buildTokenWithUid(
      appId,
      appCertificate,
      roomId,
      uid,
      RtcRole.PUBLISHER,
      ttl,
      ttl
    )
    return {
      expiresAt,
      connection: {
        app_id: appId,
        channel_name: roomId,
        room_id: roomId,
        uid,
        user_id: userId,
        user_name: userName,
        token,
      },
    }
  }

  if (provider.key === 'zego') {
    const appId = Number(provider.config.appId)
    const serverSecret = (provider.config.serverSecret || '').trim()
    const token = generateZegoToken04({
      appId,
      userId,
      serverSecret,
      effectiveTimeInSeconds: ttlSeconds,
      roomId,
    })
    return {
      expiresAt,
      connection: {
        app_id: appId,
        room_id: roomId,
        user_id: userId,
        user_name: userName,
        token,
      },
    }
  }

  if (provider.key === 'hundredms') {
    const accessKey = (provider.config.appAccessKey || '').trim()
    const secret = (provider.config.appSecret || '').trim()
    const roleName =
      role === 'doctor'
        ? (provider.config.doctorRole || 'host').trim() || 'host'
        : (provider.config.patientRole || 'guest').trim() || 'guest'
    const { SignJWT } = await import('jose')
    const now = Math.floor(Date.now() / 1000)
    const token = await new SignJWT({
      access_key: accessKey,
      room_id: roomId,
      user_id: userId,
      role: roleName,
      type: 'app',
      version: 2,
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuedAt(now)
      .setNotBefore(now - 10)
      .setExpirationTime(now + ttlSeconds)
      .setJti(randomUUID())
      .sign(new TextEncoder().encode(secret))

    return {
      expiresAt,
      connection: {
        room_id: roomId,
        role: roleName,
        user_id: userId,
        user_name: userName,
        token,
      },
    }
  }

  // Jitsi Meet (JaaS JWT or self-hosted)
  const mode = (provider.config.mode || (provider.config.appId ? 'jaas' : 'self_hosted')).toLowerCase()
  const domain = (provider.config.domain || (mode === 'jaas' ? '8x8.vc' : 'meet.jit.si'))
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '')

  if (mode === 'jaas' && provider.config.privateKey && provider.config.appId) {
    const { SignJWT, importPKCS8 } = await import('jose')
    const key = await importPKCS8(provider.config.privateKey.replace(/\\n/g, '\n'), 'RS256')
    const now = Math.floor(Date.now() / 1000)
    const jwt = await new SignJWT({
      aud: 'jitsi',
      iss: 'chat',
      sub: provider.config.appId,
      room: roomId,
      context: {
        user: { id: userId, name: userName, moderator: role === 'doctor' },
        features: { livestreaming: false, recording: false },
      },
    })
      .setProtectedHeader({ alg: 'RS256', kid: provider.config.kid, typ: 'JWT' })
      .setIssuedAt(now)
      .setNotBefore(now - 10)
      .setExpirationTime(now + ttlSeconds)
      .sign(key)

    const url = `https://${domain}/${provider.config.appId}/${roomId}?jwt=${encodeURIComponent(jwt)}`
    return {
      expiresAt,
      joinUrl: url,
      connection: {
        server_url: `https://${domain}`,
        domain,
        room_name: `${provider.config.appId}/${roomId}`,
        jwt,
        url,
      },
    }
  }

  const url = `https://${domain}/${roomId}`
  return {
    expiresAt,
    joinUrl: url,
    connection: {
      server_url: `https://${domain}`,
      domain,
      room_name: roomId,
      jwt: null,
      url,
    },
  }
}

export async function getActiveSessionForAppointment(appointmentId: number, hospitalId: number): Promise<VideoSessionRow | null> {
  await ensureVideoTables()
  const rows = await prisma.$queryRawUnsafe<VideoSessionRow[]>(
    `SELECT * FROM video_sessions
      WHERE appointment_id = $1 AND hospital_id = $2
      ORDER BY id DESC
      LIMIT 1`,
    appointmentId,
    hospitalId
  )
  return rows[0] ?? null
}

/**
 * Starts (or idempotently returns the active) video session for an appointment,
 * stores the selected provider & room_id cleanly so admin switches never interrupt
 * an ongoing session, notifies the patient, and returns role-specific credentials.
 */
export async function startDoctorVideoSession(input: {
  appointmentId: number
  hospitalId: number
  doctorId: number
  doctorName: string
}) {
  const settings = await getHospitalVideoSettings(input.hospitalId)
  if (!settings.enabled) {
    throw new Error('Video consultation is currently disabled by hospital admin')
  }

  const appt = await prisma.appointment_booking_app_appointments.findFirst({
    where: { id: input.appointmentId, hospital_id: input.hospitalId, doctor_id: input.doctorId },
    include: { appointment_booking_app_patient: { select: { id: true, fullName: true } } },
  })
  if (!appt) {
    throw new Error('Appointment not found for this doctor')
  }
  const st = String(appt.status ?? 'pending').toLowerCase()
  if (st === 'cancelled' || st === 'canceled' || st === 'rejected' || st === 'completed') {
    throw new Error(`Cannot start video call on a ${st} appointment`)
  }
  if (!/video|online/i.test(appt.appointment_type ?? '')) {
    throw new Error('This is not a Video Consultation appointment')
  }

  const ttlSeconds = Math.max(15 * 60, (settings.max_call_duration_minutes || 30) * 60)

  // Return existing active session idempotently
  let session = await getActiveSessionForAppointment(input.appointmentId, input.hospitalId)
  const isAlreadyActive =
    session &&
    ['scheduled', 'waiting', 'ringing', 'accepted', 'started', 'ongoing', 'disconnected', 'reconnecting'].includes(
      session.status
    )

  let chosenProvider: ResolvedVideoProvider
  if (!isAlreadyActive) {
    chosenProvider = await resolveProviderForSession(
      input.hospitalId,
      settings.default_provider,
      settings.fallback_provider
    )
    const roomId =
      chosenProvider.key === 'hundredms'
        ? await mintHundredMsRoom(chosenProvider, input.hospitalId, input.appointmentId)
        : `consult_${input.hospitalId}_${input.appointmentId}_${randomBytes(4).toString('hex')}`
    const sessionId = `VS_${input.appointmentId}_${Date.now().toString(36).toUpperCase()}`
    const publicProvider = toPublicProviderName(chosenProvider.key)

    const inserted = await prisma.$queryRawUnsafe<VideoSessionRow[]>(
      `INSERT INTO video_sessions (
         session_id, appointment_id, hospital_id, doctor_id, patient_id,
         provider, room_id, status, doctor_joined, started_at, connection_meta
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'started', TRUE, NOW(), $8::jsonb)
       RETURNING *`,
      sessionId,
      input.appointmentId,
      input.hospitalId,
      input.doctorId,
      appt.patient_id,
      publicProvider,
      roomId,
      JSON.stringify({ max_call_duration_minutes: settings.max_call_duration_minutes })
    )
    session = inserted[0]

    await prisma.$executeRawUnsafe(
      `UPDATE appointment_booking_app_appointments
          SET video_provider = $1, video_room_id = $2, "updatedAt" = NOW()
        WHERE id = $3 AND hospital_id = $4`,
      publicProvider,
      roomId,
      input.appointmentId,
      input.hospitalId
    )

    await prisma.$executeRawUnsafe(
      `INSERT INTO video_participants (session_id, hospital_id, user_id, role, joined_at, connection_status)
       VALUES ($1, $2, $3, 'doctor', NOW(), 'connected')
       ON CONFLICT (session_id, role, user_id)
       DO UPDATE SET joined_at = COALESCE(video_participants.joined_at, NOW()), connection_status = 'connected', updated_at = NOW()`,
      session.session_id,
      input.hospitalId,
      input.doctorId
    )

    await logVideoEvent({
      sessionId: session.session_id,
      hospitalId: input.hospitalId,
      appointmentId: input.appointmentId,
      eventType: 'video.call.started',
      userId: input.doctorId,
      role: 'doctor',
      provider: publicProvider,
      eventData: { room_id: roomId },
    })

    await dispatchRolePush({
      hospitalId: input.hospitalId,
      userRole: 'patient',
      userId: appt.patient_id,
      title: 'Incoming Video Consultation',
      body: `${input.doctorName} has started your video consultation. Tap to join.`,
      category: 'incoming_video_call',
      bookingId: input.appointmentId,
      data: {
        type: 'incoming_video_call',
        appointment_id: String(input.appointmentId),
        session_id: session.session_id,
        provider: publicProvider,
        doctor_id: String(input.doctorId),
        doctor_name: input.doctorName,
        call_type: 'video',
      },
    })
  } else {
    const providerKey = normalizeProviderToInternal(session!.provider) ?? 'jitsi'
    const all = await resolveVideoProviders(input.hospitalId)
    chosenProvider = all.find((p) => p.key === providerKey) ?? (await resolveProviderForSession(input.hospitalId, session!.provider))
  }

  const minted = await mintConnectionForParticipant({
    provider: chosenProvider,
    roomId: session!.room_id,
    userId: `doctor_${input.doctorId}`,
    userName: input.doctorName,
    role: 'doctor',
    ttlSeconds,
  })

  return {
    appointment_id: input.appointmentId,
    session_id: session!.session_id,
    provider: toPublicProviderName(session!.provider),
    room_id: session!.room_id,
    user_id: `doctor_${input.doctorId}`,
    user_name: input.doctorName,
    role: 'doctor' as const,
    video_status: session!.status,
    can_join: true,
    connection: minted.connection,
    token_expires_at: minted.expiresAt,
  }
}

export async function joinParticipantVideoSession(input: {
  appointmentId: number
  hospitalId: number
  userId: number
  userName: string
  role: 'doctor' | 'patient'
  action?: 'join' | 'rejoin' | 'refresh'
}) {
  const settings = await getHospitalVideoSettings(input.hospitalId)
  if (!settings.enabled) {
    throw new Error('Video consultation is disabled for this hospital')
  }

  const session = await getActiveSessionForAppointment(input.appointmentId, input.hospitalId)
  if (!session) {
    throw new Error('Doctor has not started the video consultation yet')
  }
  if (['completed', 'cancelled', 'rejected', 'missed', 'timeout', 'failed'].includes(session.status)) {
    throw new Error(`Video session has already ended (${session.status})`)
  }
  if (input.role === 'doctor' && session.doctor_id !== input.userId) {
    throw new Error('Only the assigned doctor can join this video session')
  }
  if (input.role === 'patient' && session.patient_id !== input.userId) {
    throw new Error('Only the booked patient can join this video session')
  }

  const providerKey = normalizeProviderToInternal(session.provider)
  const all = await resolveVideoProviders(input.hospitalId)
  const chosenProvider = all.find((p) => p.key === providerKey)
  if (!chosenProvider) {
    throw new Error(`Provider ${session.provider} credentials are no longer configured`)
  }

  const ttlSeconds = Math.max(15 * 60, (settings.max_call_duration_minutes || 30) * 60)
  const minted = await mintConnectionForParticipant({
    provider: chosenProvider,
    roomId: session.room_id,
    userId: `${input.role}_${input.userId}`,
    userName: input.userName,
    role: input.role,
    ttlSeconds,
  })

  if (input.action !== 'refresh') {
    const bothJoined =
      (input.role === 'doctor' ? true : session.doctor_joined) &&
      (input.role === 'patient' ? true : session.patient_joined)
    const nextStatus = bothJoined ? 'ongoing' : session.status === 'reconnecting' ? 'ongoing' : session.status

    await prisma.$executeRawUnsafe(
      `UPDATE video_sessions
          SET ${input.role === 'doctor' ? 'doctor_joined = TRUE' : 'patient_joined = TRUE'},
              status = $1,
              connected_at = COALESCE(connected_at, CASE WHEN $2 THEN NOW() ELSE NULL END),
              updated_at = NOW()
        WHERE session_id = $3`,
      nextStatus,
      bothJoined,
      session.session_id
    )

    await prisma.$executeRawUnsafe(
      `INSERT INTO video_participants (session_id, hospital_id, user_id, role, joined_at, connection_status)
       VALUES ($1, $2, $3, $4, NOW(), 'connected')
       ON CONFLICT (session_id, role, user_id)
       DO UPDATE SET joined_at = COALESCE(video_participants.joined_at, NOW()), connection_status = 'connected', updated_at = NOW()`,
      session.session_id,
      input.hospitalId,
      input.userId,
      input.role
    )

    await logVideoEvent({
      sessionId: session.session_id,
      hospitalId: input.hospitalId,
      appointmentId: input.appointmentId,
      eventType: input.action === 'rejoin' ? 'video.call.reconnected' : 'video.user.joined',
      userId: input.userId,
      role: input.role,
      provider: session.provider,
    })
  }

  const updated = await getActiveSessionForAppointment(input.appointmentId, input.hospitalId)
  return {
    appointment_id: input.appointmentId,
    session_id: session.session_id,
    provider: toPublicProviderName(session.provider),
    room_id: session.room_id,
    user_id: `${input.role}_${input.userId}`,
    user_name: input.userName,
    role: input.role,
    video_status: updated?.status ?? session.status,
    can_join: true,
    connection: minted.connection,
    token_expires_at: minted.expiresAt,
  }
}

export async function leaveParticipantVideoSession(input: {
  appointmentId: number
  hospitalId: number
  userId: number
  role: 'doctor' | 'patient'
}) {
  const session = await getActiveSessionForAppointment(input.appointmentId, input.hospitalId)
  if (!session) throw new Error('Video session not found')
  if (session.status === 'completed' || session.status === 'cancelled') {
    return session
  }

  const updatedRows = await prisma.$queryRawUnsafe<VideoSessionRow[]>(
    `UPDATE video_sessions
        SET status = CASE WHEN status IN ('ongoing', 'started') THEN 'reconnecting' ELSE status END,
            updated_at = NOW()
      WHERE session_id = $1
      RETURNING *`,
    session.session_id
  )
  await prisma.$executeRawUnsafe(
    `UPDATE video_participants SET left_at = NOW(), connection_status = 'disconnected', updated_at = NOW()
      WHERE session_id = $1 AND role = $2 AND user_id = $3`,
    session.session_id,
    input.role,
    input.userId
  )
  await logVideoEvent({
    sessionId: session.session_id,
    hospitalId: input.hospitalId,
    appointmentId: input.appointmentId,
    eventType: 'video.user.left',
    userId: input.userId,
    role: input.role,
    provider: session.provider,
  })
  return updatedRows[0] ?? session
}

export async function endDoctorVideoSession(input: {
  appointmentId: number
  hospitalId: number
  doctorId: number
  reason?: string
}) {
  return endParticipantVideoSession({
    appointmentId: input.appointmentId,
    hospitalId: input.hospitalId,
    userId: input.doctorId,
    role: 'doctor',
    reason: input.reason,
  })
}

export async function endParticipantVideoSession(input: {
  appointmentId: number
  hospitalId: number
  userId: number
  role: 'doctor' | 'patient'
  reason?: string
}) {
  const session = await getActiveSessionForAppointment(input.appointmentId, input.hospitalId)
  if (!session) throw new Error('Video session not found')
  if (input.role === 'doctor' && session.doctor_id !== input.userId) throw new Error('Forbidden')
  if (input.role === 'patient' && session.patient_id !== input.userId) throw new Error('Forbidden')
  if (session.status === 'completed') return session

  const settings = await getHospitalVideoSettings(input.hospitalId).catch(() => null)
  const maxDurationSec = Math.max(60, (settings?.max_call_duration_minutes ?? 30) * 60)

  // Compute actual connected duration strictly in PostgreSQL (zero Node/DB TZ drift),
  // returning 0 if participants never both connected (`connected_at IS NULL`) and capping
  // at `max_call_duration_minutes * 60`.
  const updatedRows = await prisma.$queryRawUnsafe<VideoSessionRow[]>(
    `UPDATE video_sessions
        SET status = 'completed',
            ended_at = NOW(),
            duration_seconds = CASE
              WHEN connected_at IS NULL THEN 0
              ELSE LEAST($1::int, GREATEST(0, EXTRACT(EPOCH FROM (NOW() - connected_at))::int))
            END,
            end_reason = $2,
            updated_at = NOW()
      WHERE session_id = $3
      RETURNING *`,
    maxDurationSec,
    (input.reason || `completed_by_${input.role}`).slice(0, 100),
    session.session_id
  )

  const endedRow = updatedRows[0] ?? session
  const durationSec = Number(endedRow.duration_seconds ?? 0)

  await prisma.$executeRawUnsafe(
    `UPDATE video_participants SET left_at = COALESCE(left_at, NOW()), connection_status = 'disconnected', updated_at = NOW()
      WHERE session_id = $1`,
    session.session_id
  )

  const internalProvider = normalizeProviderToInternal(session.provider)
  if (internalProvider && durationSec > 0) {
    await recordMeetingMinutes(internalProvider, durationSec / 60).catch(() => {})
  }

  await logVideoEvent({
    sessionId: session.session_id,
    hospitalId: input.hospitalId,
    appointmentId: input.appointmentId,
    eventType: 'video.call.completed',
    userId: input.userId,
    role: input.role,
    provider: session.provider,
    eventData: { duration_seconds: durationSec },
  })

  await dispatchRolePush({
    hospitalId: input.hospitalId,
    userRole: input.role === 'doctor' ? 'patient' : 'doctor',
    userId: input.role === 'doctor' ? session.patient_id : session.doctor_id,
    title: 'Video Consultation Ended',
    body: 'Your video consultation is completed.',
    category: 'video_completed',
    bookingId: input.appointmentId,
    data: {
      type: 'consultation_completed',
      appointment_id: String(input.appointmentId),
      session_id: session.session_id,
      duration_seconds: String(durationSec),
    },
  })

  return endedRow
}

export async function cancelDoctorVideoSession(input: {
  appointmentId: number
  hospitalId: number
  doctorId: number
  reason?: string
}) {
  const session = await getActiveSessionForAppointment(input.appointmentId, input.hospitalId)
  if (!session) throw new Error('Active video session not found')
  if (session.doctor_id !== input.doctorId) throw new Error('Forbidden')
  if (['completed', 'cancelled'].includes(session.status)) return session

  const updatedRows = await prisma.$queryRawUnsafe<VideoSessionRow[]>(
    `UPDATE video_sessions
        SET status = 'cancelled',
            ended_at = NOW(),
            end_reason = $1,
            updated_at = NOW()
      WHERE session_id = $2
      RETURNING *`,
    (input.reason || 'cancelled_by_doctor').slice(0, 100),
    session.session_id
  )

  await logVideoEvent({
    sessionId: session.session_id,
    hospitalId: input.hospitalId,
    appointmentId: input.appointmentId,
    eventType: 'video.call.cancelled',
    userId: input.doctorId,
    role: 'doctor',
    provider: session.provider,
    eventData: { reason: input.reason || 'cancelled_by_doctor' },
  })

  await dispatchRolePush({
    hospitalId: input.hospitalId,
    userRole: 'patient',
    userId: session.patient_id,
    title: 'Video Call Cancelled',
    body: 'The doctor cancelled the outgoing video call.',
    category: 'video_cancelled',
    bookingId: input.appointmentId,
    data: {
      type: 'video_call_cancelled',
      appointment_id: String(input.appointmentId),
      session_id: session.session_id,
    },
  })

  return updatedRows[0] ?? session
}

/**
 * Keeps `video_sessions` synchronized whenever an appointment is marked
 * `completed` or `cancelled` via appointment status endpoints.
 */
export async function syncVideoSessionOnAppointmentStatus(
  appointmentId: number,
  hospitalId: number,
  appointmentStatus: string
) {
  await ensureVideoTables()
  const st = appointmentStatus.trim().toLowerCase()
  if (st !== 'completed' && st !== 'complete' && st !== 'cancelled' && st !== 'canceled') return

  const targetVideoStatus = st.startsWith('cancel') ? 'cancelled' : 'completed'
  const settings = await getHospitalVideoSettings(hospitalId).catch(() => null)
  const maxDurationSec = Math.max(60, (settings?.max_call_duration_minutes ?? 30) * 60)

  await prisma.$executeRawUnsafe(
    `UPDATE video_sessions
        SET status = $1,
            ended_at = COALESCE(ended_at, NOW()),
            duration_seconds = CASE
              WHEN $1 = 'cancelled' OR connected_at IS NULL THEN COALESCE(duration_seconds, 0)
              WHEN duration_seconds > 0 THEN LEAST($2::int, duration_seconds)
              ELSE LEAST($2::int, GREATEST(0, EXTRACT(EPOCH FROM (NOW() - connected_at))::int))
            END,
            end_reason = COALESCE(end_reason, $3),
            updated_at = NOW()
      WHERE hospital_id = $4
        AND appointment_id = $5
        AND status NOT IN ('completed', 'cancelled', 'rejected', 'missed', 'timeout', 'failed')`,
    targetVideoStatus,
    maxDurationSec,
    `appointment_${targetVideoStatus}`,
    hospitalId,
    appointmentId
  ).catch(() => {})
}
