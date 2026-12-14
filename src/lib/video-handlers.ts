import 'server-only'

import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { listHospitalVideoProviders } from '@/lib/video-providers'
import {
  ensureVideoTables,
  getActiveSessionForAppointment,
  getHospitalVideoSettings,
  joinParticipantVideoSession,
  leaveParticipantVideoSession,
  logVideoEvent,
  toPublicProviderName,
} from '@/lib/video-service'
import { dispatchRolePush } from '@/lib/push-notifications'

export async function handleRoleVideoSettings(hospitalId: number) {
  const [settings, providers] = await Promise.all([
    getHospitalVideoSettings(hospitalId),
    listHospitalVideoProviders(hospitalId),
  ])
  const enabledProviders = providers.providers
    .filter((p) => p.enabled)
    .map((p) => toPublicProviderName(p.key))

  // Never expose private keys, App Secrets, or Server Secrets to Doctor/Patient apps.
  return NextResponse.json({
    success: true,
    data: {
      enabled: settings.enabled,
      default_provider: settings.default_provider,
      fallback_provider: settings.fallback_provider,
      enabled_providers: enabledProviders,
      max_call_duration_minutes: settings.max_call_duration_minutes,
      join_before_minutes: settings.join_before_minutes,
      waiting_timeout_seconds: settings.waiting_timeout_seconds,
      recording_enabled: settings.recording_enabled,
    },
  })
}

export async function handleRoleVideoStatus(input: {
  appointmentId: number
  hospitalId: number
  userId: number
  role: 'doctor' | 'patient'
}) {
  const appt = await prisma.appointment_booking_app_appointments.findFirst({
    where: {
      id: input.appointmentId,
      hospital_id: input.hospitalId,
      ...(input.role === 'doctor' ? { doctor_id: input.userId } : { patient_id: input.userId }),
    },
    select: { id: true, status: true, appointment_type: true, transaction_id: true, payment_method: true },
  })
  if (!appt) {
    return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
  }

  const [settings, session, logs] = await Promise.all([
    getHospitalVideoSettings(input.hospitalId),
    getActiveSessionForAppointment(input.appointmentId, input.hospitalId),
    prisma.$queryRawUnsafe<Array<{ event_type: string; created_at: Date; role: string | null }>>(
      `SELECT event_type, created_at, role FROM video_call_logs
        WHERE appointment_id = $1 AND hospital_id = $2
        ORDER BY created_at DESC LIMIT 20`,
      input.appointmentId,
      input.hospitalId
    ).catch(() => []),
  ])

  const isActive =
    Boolean(session) &&
    ['scheduled', 'waiting', 'ringing', 'accepted', 'started', 'ongoing', 'disconnected', 'reconnecting'].includes(
      session!.status
    )

  return NextResponse.json({
    success: true,
    data: {
      appointment_id: input.appointmentId,
      appointment_status: appt.status ?? 'pending',
      video_enabled: settings.enabled,
      session_id: session?.session_id ?? null,
      provider: session ? toPublicProviderName(session.provider) : settings.default_provider,
      room_id: session?.room_id ?? null,
      video_status: session?.status ?? 'scheduled',
      doctor_joined: session?.doctor_joined ?? false,
      patient_joined: session?.patient_joined ?? false,
      can_join: settings.enabled && isActive,
      started_at: session?.started_at ?? null,
      connected_at: session?.connected_at ?? null,
      ended_at: session?.ended_at ?? null,
      duration_seconds: session?.duration_seconds ?? 0,
      recent_events: logs,
    },
  })
}

export async function handleRoleVideoJoinAction(input: {
  appointmentId: number
  hospitalId: number
  userId: number
  userName: string
  role: 'doctor' | 'patient'
  action: 'join' | 'rejoin' | 'refresh'
}) {
  try {
    const data = await joinParticipantVideoSession(input)
    return NextResponse.json({
      success: true,
      message: input.action === 'refresh' ? 'Video token refreshed' : 'Video session ready',
      data,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unable to join video session'
    const status = msg.includes('not started') || msg.includes('ended') || msg.includes('disabled') ? 409 : 400
    return NextResponse.json({ success: false, message: msg }, { status })
  }
}

export async function handleRoleVideoLeave(input: {
  appointmentId: number
  hospitalId: number
  userId: number
  role: 'doctor' | 'patient'
}) {
  try {
    const updated = await leaveParticipantVideoSession(input)
    return NextResponse.json({
      success: true,
      message: 'Left video call temporarily; reconnection remains allowed while consultation is active.',
      data: {
        appointment_id: input.appointmentId,
        session_id: updated.session_id,
        video_status: updated.status,
      },
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Could not leave session' },
      { status: 400 }
    )
  }
}

export async function handleRoleVideoHistory(input: {
  hospitalId: number
  userId: number
  role: 'doctor' | 'patient'
  limit?: number
}) {
  await ensureVideoTables()
  const col = input.role === 'doctor' ? 'doctor_id' : 'patient_id'
  const lim = Math.min(200, Math.max(1, input.limit ?? 50))
  const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT session_id, appointment_id, hospital_id, doctor_id, patient_id,
            provider, room_id, status, doctor_joined, patient_joined,
            started_at, connected_at, ended_at, duration_seconds, end_reason, created_at
       FROM video_sessions
      WHERE hospital_id = $1 AND ${col} = $2
      ORDER BY created_at DESC
      LIMIT $3`,
    input.hospitalId,
    input.userId,
    lim
  )
  return NextResponse.json({
    success: true,
    count: rows.length,
    sessions: rows.map((r) => ({ ...r, provider: toPublicProviderName(String(r.provider ?? 'jitsi')) })),
  })
}

export async function handlePatientAcceptReject(input: {
  appointmentId: number
  hospitalId: number
  patientId: number
  patientName: string
  decision: 'accept' | 'reject'
}) {
  const session = await getActiveSessionForAppointment(input.appointmentId, input.hospitalId)
  if (!session || session.patient_id !== input.patientId) {
    return NextResponse.json({ success: false, message: 'Active video call not found' }, { status: 404 })
  }
  if (['completed', 'cancelled'].includes(session.status)) {
    return NextResponse.json({ success: false, message: `Session already ${session.status}` }, { status: 409 })
  }
  if (input.decision === 'accept' && ['accepted', 'ongoing'].includes(session.status)) {
    return NextResponse.json({
      success: true,
      duplicate: true,
      message: 'Call already accepted',
      data: {
        appointment_id: input.appointmentId,
        session_id: session.session_id,
        video_status: session.status,
      },
    })
  }

  const nextStatus = input.decision === 'accept' ? 'accepted' : 'rejected'
  await prisma.$executeRawUnsafe(
    `UPDATE video_sessions
        SET status = $1,
            ended_at = CASE WHEN $1 = 'rejected' THEN NOW() ELSE ended_at END,
            end_reason = CASE WHEN $1 = 'rejected' THEN 'rejected_by_patient' ELSE end_reason END,
            updated_at = NOW()
      WHERE session_id = $2`,
    nextStatus,
    session.session_id
  )

  const eventType = input.decision === 'accept' ? 'video.call.accepted' : 'video.call.rejected'
  await logVideoEvent({
    sessionId: session.session_id,
    hospitalId: input.hospitalId,
    appointmentId: input.appointmentId,
    eventType,
    userId: input.patientId,
    role: 'patient',
    provider: session.provider,
  })

  await dispatchRolePush({
    hospitalId: input.hospitalId,
    userRole: 'doctor',
    userId: session.doctor_id,
    title: input.decision === 'accept' ? 'Patient Accepted Call' : 'Patient Rejected Call',
    body: `${input.patientName} ${input.decision === 'accept' ? 'accepted and is joining' : 'declined'} the video consultation.`,
    category: eventType,
    bookingId: input.appointmentId,
    data: {
      type: eventType,
      appointment_id: String(input.appointmentId),
      session_id: session.session_id,
    },
  })

  return NextResponse.json({
    success: true,
    message: input.decision === 'accept' ? 'Call accepted' : 'Call rejected',
    data: {
      appointment_id: input.appointmentId,
      session_id: session.session_id,
      video_status: nextStatus,
    },
  })
}

export async function handleVideoProviderWebhook(
  provider: 'jitsi' | '100ms' | 'zegocloud' | 'agora',
  rawBody: string,
  headers: Headers
) {
  await ensureVideoTables()
  let payload: Record<string, unknown> = {}
  try {
    payload = JSON.parse(rawBody || '{}')
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid webhook JSON' }, { status: 400 })
  }

  // Optional shared webhook secret check when configured
  const sigHeader =
    headers.get('x-webhook-secret') ||
    headers.get('x-100ms-secret') ||
    headers.get('x-zego-signature') ||
    headers.get('x-jaas-signature') ||
    headers.get('agora-signature') ||
    headers.get('x-agora-signature') ||
    ''
  const expectedSecret = process.env.VIDEO_WEBHOOK_SECRET?.trim()
  if (expectedSecret && sigHeader && provider !== 'zegocloud') {
    const ok =
      sigHeader === expectedSecret ||
      sigHeader === crypto.createHmac('sha256', expectedSecret).update(rawBody).digest('hex')
    if (!ok) {
      return NextResponse.json({ success: false, message: 'Invalid webhook signature' }, { status: 401 })
    }
  }

  const nestedPayload = payload.payload as Record<string, unknown> | undefined
  const eventType = String(payload.type ?? payload.event ?? payload.event_type ?? payload.eventType ?? 'webhook.event').slice(0, 64)
  const roomId = String(
    (payload.data as Record<string, unknown> | undefined)?.room_id ??
      nestedPayload?.channelName ??
      nestedPayload?.cname ??
      payload.channel_name ??
      payload.channelName ??
      payload.cname ??
      payload.room_id ??
      payload.room ??
      payload.fqn ??
      ''
  ).slice(0, 200)

  if (!roomId) {
    return NextResponse.json({ success: true, ignored: true, message: 'No room_id in webhook payload' })
  }

  const sessions = await prisma.$queryRawUnsafe<Array<{ session_id: string; hospital_id: number; appointment_id: number; status: string }>>(
    `SELECT session_id, hospital_id, appointment_id, status FROM video_sessions WHERE room_id = $1 ORDER BY id DESC LIMIT 1`,
    roomId
  )
  const session = sessions[0]
  if (!session) {
    return NextResponse.json({ success: true, ignored: true, message: 'Unknown room_id' })
  }

  // Idempotency check by event_id / webhook_id / noticeId if provided
  const eventId = String(payload.id ?? payload.event_id ?? payload.noticeId ?? '')
  if (eventId) {
    const dup = await prisma.$queryRawUnsafe<Array<{ id: number }>>(
      `SELECT id FROM video_call_logs WHERE session_id = $1 AND event_data->>'webhook_event_id' = $2 LIMIT 1`,
      session.session_id,
      eventId
    )
    if (dup.length > 0) {
      return NextResponse.json({ success: true, duplicate: true })
    }
  }

  await logVideoEvent({
    sessionId: session.session_id,
    hospitalId: session.hospital_id,
    appointmentId: session.appointment_id,
    eventType,
    role: 'webhook',
    provider,
    eventData: { webhook_event_id: eventId || undefined, raw_event: eventType },
  })

  const low = eventType.toLowerCase()
  if ((low.includes('room.end') || low.includes('session.end')) && session.status !== 'completed') {
    await prisma.$executeRawUnsafe(
      `UPDATE video_sessions
          SET status = 'completed',
              ended_at = COALESCE(ended_at, NOW()),
              duration_seconds = COALESCE(NULLIF(duration_seconds, 0), GREATEST(0, EXTRACT(EPOCH FROM (NOW() - COALESCE(connected_at, started_at, created_at)))::int)),
              end_reason = 'provider_webhook_ended',
              updated_at = NOW()
        WHERE session_id = $1`,
      session.session_id
    )
  } else if (low.includes('failed') || low.includes('error')) {
    await prisma.$executeRawUnsafe(
      `UPDATE video_sessions SET status = 'failed', end_reason = 'provider_error', updated_at = NOW() WHERE session_id = $1 AND status NOT IN ('completed')`,
      session.session_id
    )
  }

  return NextResponse.json({ success: true, session_id: session.session_id, event_type: eventType })
}
