import 'server-only'

import { randomBytes, randomUUID } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { markProviderHealth, resolveVideoProviders } from '@/lib/video-providers'
import { getProviderUsage, providerInCooldown, recordMeetingCreated } from '@/lib/video-usage'
import type { ResolvedVideoProvider } from '@/lib/video-providers'
import { env } from '@/lib/env'
import { RtcRole, RtcTokenBuilder } from 'agora-token'
import { generateZegoToken04 } from '@/lib/zego-token'

/**
 * Automatic video-meeting orchestration.
 *
 * A meeting is created once, server-side, by walking the hospital's enabled
 * providers in priority order. The first provider that returns a joinable
 * payload wins and is saved on the appointment. The Flutter app only ever
 * receives the join payload; provider credentials never leave the server.
 *
 * Meet/Jitsi return a URL. Agora/Zego return an SDK payload that a native call
 * screen can consume; until that screen ships those providers fail fast and the
 * orchestrator falls through to the next provider.
 */

export type MeetingJoinPayload = {
  provider: string
  mode: 'link' | 'sdk'
  url?: string
  room?: string
  appId?: string
  channel?: string
  uid?: number
  token?: string
  expiresAt?: string
  /** Doctor/panel UID and token. Never returned to the patient app. */
  doctorUid?: number
  doctorToken?: string
  /** Agora web-call URL for the doctor panel. Never returned to the patient app. */
  webUrl?: string
}

export type MeetingResult = {
  ok: boolean
  payload: MeetingJoinPayload | null
  error: string | null
  tried: string[]
}

type AppointmentRow = {
  id: number
  hospital_id: number
  patient_id: number
  appointment_type: string
  status: string | null
  video_provider: string | null
  video_call_link: string | null
  video_room_id: string | null
  video_join_payload: unknown
}

function isVideoAppointment(type: string): boolean {
  const t = type.toLowerCase()
  return t.includes('video') || t.includes('online')
}

function roomSlug(hospitalId: number, appointmentId: number): string {
  return `medigo-${hospitalId}-${appointmentId}-${randomBytes(4).toString('hex')}`
}

async function googleAccessToken(config: Record<string, string>): Promise<string> {
  if ((config.refreshToken ?? '').startsWith('ya29.')) {
    throw new Error(
      'The OAuth token saved here is an access token (ya29...), not a refresh token. Google access tokens expire after about an hour. Generate a refresh token (usually starts with 1//) using offline access, then save it in the refresh-token field.'
    )
  }
  if (/@gmail\.com$/i.test(config.hostEmail ?? '')) {
    throw new Error(
      'Google Meet API requires a Google Workspace host account on your hospital domain. A personal @gmail.com account cannot create Meet spaces through the API.'
    )
  }

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
      grant_type: 'refresh_token',
    }),
    cache: 'no-store',
  })
  const json = (await response.json().catch(() => null)) as
    | { access_token?: string; error?: string; error_description?: string }
    | null
  if (!response.ok || !json?.access_token) {
    if (json?.error === 'invalid_client') {
      throw new Error(
        'Google rejected the OAuth client secret. Copy the full secret from the same OAuth Client ID in Google Cloud Console → Credentials (or reset the secret), then generate a new refresh token and save both.'
      )
    }
    if (json?.error === 'invalid_grant') {
      throw new Error(
        'Google rejected the OAuth refresh token. It is expired, revoked, or belongs to a different OAuth client. Generate a new refresh token with offline access and the meetings.space.created scope.'
      )
    }
    throw new Error(json?.error_description ?? json?.error ?? 'Google OAuth token exchange failed')
  }
  return json.access_token
}

async function createGoogleMeet(provider: ResolvedVideoProvider, appointmentId: number): Promise<MeetingJoinPayload> {
  const accessToken = await googleAccessToken(provider.config)
  const response = await fetch('https://meet.googleapis.com/v2/spaces', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
    cache: 'no-store',
  })
  const json = (await response.json().catch(() => null)) as
    | { name?: string; meetingUri?: string; meetingCode?: string; error?: { message?: string } }
    | null
  if (!response.ok || !json?.meetingUri) {
    throw new Error(json?.error?.message ?? `Google Meet space creation failed (${response.status})`)
  }
  return {
    provider: 'google_meet',
    mode: 'link',
    url: json.meetingUri,
    room: json.meetingCode ?? json.name ?? `appointment-${appointmentId}`,
  }
}

async function createJitsi(
  provider: ResolvedVideoProvider,
  hospitalId: number,
  appointmentId: number,
  appointment: AppointmentRow
): Promise<MeetingJoinPayload> {
  const room = roomSlug(hospitalId, appointmentId)
  const mode = (provider.config.mode || (provider.config.appId ? 'jaas' : 'self_hosted')).toLowerCase()

  if (mode === 'jaas') {
    if (!provider.config.appId || !provider.config.kid || !provider.config.privateKey) {
      throw new Error('Jitsi JaaS requires App ID, Key ID and private key')
    }
    const { SignJWT, importPKCS8 } = await import('jose')
    const pem = provider.config.privateKey.replace(/\\n/g, '\n')
    const key = await importPKCS8(pem, 'RS256')
    const now = Math.floor(Date.now() / 1000)
    const expires = now + 3 * 60 * 60
    const jwt = await new SignJWT({
      aud: 'jitsi',
      iss: 'chat',
      sub: provider.config.appId,
      room,
      context: {
        user: {
          id: `patient-${appointment.patient_id}`,
          name: `Patient ${appointment.patient_id}`,
          moderator: false,
        },
        features: {
          recording: false,
          livestreaming: false,
          transcription: false,
          'outbound-call': false,
        },
      },
    })
      .setProtectedHeader({ alg: 'RS256', kid: provider.config.kid, typ: 'JWT' })
      .setIssuedAt(now)
      .setNotBefore(now - 10)
      .setExpirationTime(expires)
      .sign(key)

    const domain = (provider.config.domain || '8x8.vc').replace(/^https?:\/\//, '').replace(/\/+$/, '')
    return {
      provider: 'jitsi',
      mode: 'link',
      url: `https://${domain}/${provider.config.appId}/${room}?jwt=${encodeURIComponent(jwt)}`,
      room,
      expiresAt: new Date(expires * 1000).toISOString(),
    }
  }

  const domain = (provider.config.domain || '').replace(/^https?:\/\//, '').replace(/\/+$/, '')
  if (!domain) throw new Error('Jitsi self-hosted mode requires a domain')
  return {
    provider: 'jitsi',
    mode: 'link',
    url: `https://${domain}/${room}`,
    room,
  }
}

async function createAgora(
  provider: ResolvedVideoProvider,
  appointment: AppointmentRow
): Promise<MeetingJoinPayload> {
  if (!provider.config.appId || !provider.config.appCertificate) {
    throw new Error('Agora App ID and App Certificate are required')
  }
  const channel = `medigo-${appointment.hospital_id}-${appointment.id}-${randomBytes(3).toString('hex')}`
  const expiresAt = Math.floor(Date.now() / 1000) + 3 * 60 * 60
  const patientUid = 100000 + (appointment.patient_id % 800000)
  const doctorUid = patientUid + 900000
  const tokenFor = (uid: number) =>
    RtcTokenBuilder.buildTokenWithUid(
      provider.config.appId,
      provider.config.appCertificate,
      channel,
      uid,
      RtcRole.PUBLISHER,
      3 * 60 * 60,
      3 * 60 * 60
    )

  const patientToken = tokenFor(patientUid)
  const doctorToken = tokenFor(doctorUid)
  const webUrl =
    `${env.appUrl.replace(/\/+$/, '')}/video/agora?` +
    new URLSearchParams({
      appId: provider.config.appId,
      channel,
      token: doctorToken,
      uid: String(doctorUid),
    }).toString()

  return {
    provider: 'agora',
    mode: 'sdk',
    room: channel,
    channel,
    appId: provider.config.appId,
    uid: patientUid,
    token: patientToken,
    expiresAt: new Date(expiresAt * 1000).toISOString(),
    doctorUid,
    doctorToken,
    webUrl,
  }
}

async function createZego(
  provider: ResolvedVideoProvider,
  hospitalId: number,
  appointmentId: number,
  appointment?: AppointmentRow
): Promise<MeetingJoinPayload> {
  const appId = Number(provider.config.appId)
  const serverSecret = (provider.config.serverSecret || '').trim()
  if (!Number.isInteger(appId) || appId <= 0 || serverSecret.length !== 32) {
    throw new Error('ZegoCloud requires a valid numeric App ID and 32-character Server Secret')
  }
  const roomId = `zego_${hospitalId}_${appointmentId}_${randomBytes(3).toString('hex')}`
  const ttlSeconds = 3 * 60 * 60
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString()
  const patientUserId = `patient_${appointment?.patient_id ?? appointmentId}`
  const doctorUserId = `doctor_${appointmentId}`

  const token = generateZegoToken04({
    appId,
    userId: patientUserId,
    serverSecret,
    effectiveTimeInSeconds: ttlSeconds,
    roomId,
  })
  const doctorToken = generateZegoToken04({
    appId,
    userId: doctorUserId,
    serverSecret,
    effectiveTimeInSeconds: ttlSeconds,
    roomId,
  })

  return {
    provider: 'zego',
    mode: 'sdk',
    room: roomId,
    channel: roomId,
    appId: String(appId),
    token,
    doctorToken,
    expiresAt,
  }
}

/**
 * REST API host for 100ms.
 *
 * The dashboard also shows an *app* subdomain (`xxxx.app.100ms.live`), which
 * serves the browser call app — POSTing the REST API there returns the SPA's
 * HTML with status 200. That value is normalised back to the API host instead
 * of failing the consultation.
 */
function hundredMsBase(provider: ResolvedVideoProvider): string {
  let host = (provider.config.apiHost || 'api.100ms.live')
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '')
    .toLowerCase()
  if (!host || /\.app\.100ms\.live$/.test(host) || /\.100ms\.live$/.test(host) && !/^api[-.]/.test(host)) {
    host = 'api.100ms.live'
  }
  return `https://${host}`
}

/**
 * 100ms participant auth token.
 *
 * 100ms signs tokens with the app access key + app secret (HS256); there is no
 * REST endpoint for this, which is why an earlier version failed with 404.
 * The management token is only used for the room-creation REST call.
 */
async function hundredMsToken(
  provider: ResolvedVideoProvider,
  roomId: string,
  role: string,
  userId: string
): Promise<string> {
  const accessKey = (provider.config.appAccessKey || '').trim()
  const secret = (provider.config.appSecret || '').trim()
  if (!accessKey || !secret) {
    throw new Error('100ms requires the App access key and App secret to sign participant tokens')
  }
  const { SignJWT } = await import('jose')
  const now = Math.floor(Date.now() / 1000)
  const key = new TextEncoder().encode(secret)
  return new SignJWT({
    access_key: accessKey,
    room_id: roomId,
    user_id: userId,
    role,
    type: 'app',
    version: 2,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt(now)
    .setNotBefore(now - 10)
    .setExpirationTime(now + 3 * 60 * 60)
    .setJti(randomUUID())
    .sign(key)
}

/**
 * 100ms.live: create a room from the configured template, then mint one auth
 * token per participant role. The Flutter app joins with the room id + token
 * through the 100ms SDK; the management token never leaves the server.
 */
async function createHundredMs(
  provider: ResolvedVideoProvider,
  hospitalId: number,
  appointmentId: number,
  appointment: AppointmentRow
): Promise<MeetingJoinPayload> {
  const base = hundredMsBase(provider)
  const name = roomSlug(hospitalId, appointmentId)
  const res = await fetch(`${base}/v2/rooms`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${provider.config.managementToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      description: `Appointment ${appointmentId}`,
      template_id: provider.config.templateId,
    }),
    cache: 'no-store',
  })
  const rawText = await res.text().catch(() => '')
  if (/text\/html/i.test(res.headers.get('content-type') || '')) {
    throw new Error('The 100ms API host points at the app subdomain (xxxx.app.100ms.live). Use api.100ms.live for the REST API.')
  }
  if (!rawText) console.warn('[100ms] empty body', res.status, res.headers.get('content-type'))
  let json: { id?: string; message?: string; error?: string; data?: { id?: string }; room?: { id?: string } } | null = null
  try { json = rawText ? JSON.parse(rawText) : null } catch { console.warn('[100ms] non-json body', res.status, rawText.slice(0, 200)) }
  // 100ms has returned the room object both directly and wrapped in `data`
  // across API versions; accept either shape.
  const roomId = json?.id ?? json?.data?.id ?? json?.room?.id
  if (!res.ok || !roomId) {
    const keys = json && typeof json === 'object' ? Object.keys(json).join(',') : 'none'
    throw new Error(
      json?.message ?? json?.error ?? `100ms room creation failed (${res.status}; keys: ${keys})`
    )
  }
  const patientRole = (provider.config.patientRole || 'guest').trim() || 'guest'
  const doctorRole = (provider.config.doctorRole || 'host').trim() || 'host'

  const [patientToken, doctorToken] = await Promise.all([
    hundredMsToken(provider, roomId, patientRole, `patient-${appointment.patient_id}`),
    hundredMsToken(provider, roomId, doctorRole, `doctor-appointment-${appointmentId}`),
  ])

  const expiresAt = Math.floor(Date.now() / 1000) + 3 * 60 * 60
  return {
    provider: 'hundredms',
    mode: 'sdk',
    room: roomId,
    channel: roomId,
    token: patientToken,
    doctorToken,
    expiresAt: new Date(expiresAt * 1000).toISOString(),
  }
}

async function createWithProvider(
  provider: ResolvedVideoProvider,
  appointment: AppointmentRow
): Promise<MeetingJoinPayload> {
  switch (provider.key) {
    case 'google_meet':
      return createGoogleMeet(provider, appointment.id)
    case 'jitsi':
      return createJitsi(provider, appointment.hospital_id, appointment.id, appointment)
    case 'agora':
      return createAgora(provider, appointment)
    case 'zego':
      return createZego(provider, appointment.hospital_id, appointment.id, appointment)
    case 'hundredms':
      return createHundredMs(provider, appointment.hospital_id, appointment.id, appointment)
    default:
      throw new Error(`Unsupported video provider: ${provider.key}`)
  }
}

/** Patient-safe view: never exposes the doctor token or panel URL. */
export function patientMeetingPayload(payload: MeetingJoinPayload): MeetingJoinPayload {
  const { doctorUid, doctorToken, webUrl, ...safe } = payload
  return safe
}

/** Staff/doctor view: Agora uses the doctor UID/token and web call URL. */
export function doctorMeetingPayload(payload: MeetingJoinPayload): MeetingJoinPayload {
  // Agora, 100ms, and ZegoCloud swap the participant token while sharing the room.
  if (payload.provider !== 'agora' && payload.provider !== 'hundredms' && payload.provider !== 'zego') return payload
  return {
    ...payload,
    uid: payload.doctorUid ?? payload.uid,
    token: payload.doctorToken ?? payload.token,
    url: payload.webUrl ?? payload.url,
  }
}

function isFreshPayload(payload: unknown): payload is MeetingJoinPayload {
  if (!payload || typeof payload !== 'object') return false
  const p = payload as MeetingJoinPayload
  if (!p.provider) return false
  if (p.mode === 'link' && !p.url) return false
  if (p.expiresAt) {
    const time = new Date(p.expiresAt).getTime()
    if (!Number.isFinite(time) || time <= Date.now()) return false
  }
  return true
}

export async function ensureMeetingForAppointment(
  appointmentId: number,
  hospitalId: number,
  options: { force?: boolean } = {}
): Promise<MeetingResult> {
  const rows = await prisma.$queryRawUnsafe<AppointmentRow[]>(
    `SELECT id, hospital_id, patient_id, appointment_type, status,
            video_provider, video_call_link, video_room_id, video_join_payload
     FROM appointment_booking_app_appointments
     WHERE id = $1 AND hospital_id = $2 LIMIT 1`,
    appointmentId,
    hospitalId
  )
  const appointment = rows[0]
  if (!appointment) return { ok: false, payload: null, error: 'Appointment not found', tried: [] }
  if (!isVideoAppointment(appointment.appointment_type)) {
    return { ok: false, payload: null, error: 'This is not a video appointment', tried: [] }
  }

  if (!options.force && isFreshPayload(appointment.video_join_payload)) {
    return { ok: true, payload: appointment.video_join_payload, error: null, tried: [] }
  }

  const providers = await resolveVideoProviders(hospitalId)
  if (providers.length === 0) {
    return { ok: false, payload: null, error: 'No video provider is enabled for this hospital', tried: [] }
  }

  const tried: string[] = []
  let lastError = 'No video provider could create a meeting'
  for (const provider of providers) {
    // Auto-switch: skip providers in a failure cooldown or whose monthly free
    // minutes are exhausted, and fall through to the next enabled provider.
    if (await providerInCooldown(provider.key)) {
      tried.push(`${provider.key}:cooldown`)
      continue
    }
    const usage = await getProviderUsage(provider.key, provider.config)
    if (usage.exhausted) {
      tried.push(`${provider.key}:quota`)
      continue
    }
    tried.push(provider.key)
    try {
      const payload = await createWithProvider(provider, appointment)
      await prisma.$executeRawUnsafe(
        `UPDATE appointment_booking_app_appointments
         SET video_provider = $1,
             video_call_link = $2,
             video_room_id = $3,
             video_join_payload = $4::jsonb,
             video_updated_at = now()
         WHERE id = $5 AND hospital_id = $6`,
        payload.provider,
        payload.url ?? null,
        payload.room ?? payload.channel ?? null,
        JSON.stringify(payload),
        appointmentId,
        hospitalId
      )
      await recordMeetingCreated(provider.key)
      await markProviderHealth(provider.key, true, null)
      return { ok: true, payload, error: null, tried }
    } catch (e) {
      lastError = e instanceof Error ? e.message : 'Video provider failed'
      // Mark the platform row so the next appointment skips this provider for
      // the cooldown window instead of retrying a broken gateway every time.
      await markProviderHealth(provider.key, false, lastError)
      console.warn(`video provider ${provider.key} failed for appointment ${appointmentId}:`, lastError)
    }
  }

  return { ok: false, payload: null, error: lastError, tried }
}
