import 'server-only'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { ensureVideoTables, toPublicProviderName } from '@/lib/video-service'

/**
 * Authenticated Server-Sent Events (SSE) stream emitting live `video_call_logs`
 * transitions (`video.call.started`, `video.call.accepted`, `video.user.joined`,
 * `video.user.left`, `video.call.completed`, etc.) restricted to the authorized
 * appointment participants.
 */
export async function streamAppointmentVideoEvents(input: {
  appointmentId: number
  hospitalId: number
  userId: number
  role: 'doctor' | 'patient'
  signal: AbortSignal
  lastEventId?: number
}) {
  await ensureVideoTables()

  const appt = await prisma.appointment_booking_app_appointments.findFirst({
    where: {
      id: input.appointmentId,
      hospital_id: input.hospitalId,
      ...(input.role === 'doctor' ? { doctor_id: input.userId } : { patient_id: input.userId }),
    },
    select: { id: true },
  })
  if (!appt) {
    return NextResponse.json({ success: false, message: 'Appointment not found or forbidden' }, { status: 404 })
  }

  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let lastLogId = Math.max(0, Number(input.lastEventId ?? 0) || 0)
      const send = (event: string, data: unknown, id?: number) => {
        const idLine = id != null ? `id: ${id}\n` : ''
        const chunk = `${idLine}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
        controller.enqueue(encoder.encode(chunk))
      }

      controller.enqueue(encoder.encode('retry: 2000\n\n'))

      const sendSnapshot = async () => {
        const sessions = await prisma.$queryRawUnsafe<
          Array<{
            session_id: string
            provider: string
            room_id: string
            status: string
            doctor_joined: boolean
            patient_joined: boolean
            started_at: Date | null
            ended_at: Date | null
            duration_seconds: number
          }>
        >(
          `SELECT session_id, provider, room_id, status, doctor_joined, patient_joined,
                  started_at, ended_at, duration_seconds
             FROM video_sessions
            WHERE hospital_id = $1 AND appointment_id = $2
            ORDER BY id DESC
            LIMIT 1`,
          input.hospitalId,
          input.appointmentId
        ).catch(() => [])
        const s = sessions[0] ?? null
        send('video.snapshot', {
          appointment_id: input.appointmentId,
          session: s ? { ...s, provider: toPublicProviderName(s.provider) } : null,
        })
      }

      await sendSnapshot()

      const started = Date.now()
      const maxWindowMs = 25_000
      while (!input.signal.aborted && Date.now() - started < maxWindowMs) {
        const logs = await prisma.$queryRawUnsafe<
          Array<{
            id: number
            session_id: string | null
            event_type: string
            user_id: number | null
            role: string | null
            provider: string | null
            event_data: unknown
            created_at: Date
          }>
        >(
          `SELECT id, session_id, event_type, user_id, role, provider, event_data, created_at
             FROM video_call_logs
            WHERE hospital_id = $1 AND appointment_id = $2 AND id > $3
            ORDER BY id ASC
            LIMIT 50`,
          input.hospitalId,
          input.appointmentId,
          lastLogId
        ).catch(() => [])

        for (const row of logs) {
          lastLogId = Math.max(lastLogId, row.id)
          send(
            row.event_type,
            {
              id: row.id,
              appointment_id: input.appointmentId,
              session_id: row.session_id,
              event_type: row.event_type,
              user_id: row.user_id,
              role: row.role,
              provider: row.provider ? toPublicProviderName(row.provider) : null,
              event_data: row.event_data,
              created_at: row.created_at.toISOString(),
            },
            row.id
          )
        }

        if (logs.length === 0) {
          controller.enqueue(encoder.encode(`: heartbeat ${Date.now()}\n\n`))
        }

        await new Promise((r) => setTimeout(r, 1500))
      }

      try {
        controller.close()
      } catch {
        // already closed
      }
    },
  })

  return new NextResponse(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}
