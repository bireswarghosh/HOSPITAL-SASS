import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { ensureVideoTables, getHospitalVideoSettings, toPublicProviderName } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/patient/bookings/appointment/[id]` - fetch full patient appointment details including video & prescription status (no sensitive tokens). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getPatientSession()
  if (!session) return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })

  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }

  const hospitalId = await resolvePatientHospital(session)
  if (!hospitalId) return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })

  const appt = await prisma.appointment_booking_app_appointments.findFirst({
    where: { id: appointmentId, patient_id: session.patientId, hospital_id: hospitalId },
    include: { doctormaster: { select: { Doctor: true, Phone: true } } },
  })
  if (!appt) {
    return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
  }

  await ensureVideoTables()
  const videoPolicy = await getHospitalVideoSettings(hospitalId).catch(() => null)
  const sessions = await prisma.$queryRawUnsafe<
    Array<{
      session_id: string
      provider: string
      room_id: string
      status: string
      doctor_joined: boolean
      patient_joined: boolean
      started_at: Date | null
      connected_at: Date | null
      ended_at: Date | null
      duration_seconds: number
    }>
  >(
    `SELECT session_id, provider, room_id, status, doctor_joined, patient_joined,
            started_at, connected_at, ended_at, duration_seconds
       FROM video_sessions
      WHERE hospital_id = $1 AND appointment_id = $2
      ORDER BY id DESC
      LIMIT 1`,
    hospitalId,
    appointmentId
  ).catch(() => [])
  const vs = sessions[0] ?? null

  const rxRows = await prisma.$queryRawUnsafe<Array<{ id: number; pdf_url: string | null }>>(
    `SELECT id, pdf_url FROM doctor_prescriptions WHERE hospital_id = $1 AND appointment_id = $2 LIMIT 1`,
    hospitalId,
    appointmentId
  ).catch(() => [])
  const rx = rxRows[0] ?? null

  const typeStr = String(appt.appointment_type ?? '').toLowerCase()
  const isVideoType = typeStr.includes('video') || typeStr.includes('online')
  const stLower = String(appt.status ?? '').toLowerCase()
  const active = !['cancelled', 'canceled', 'rejected', 'completed'].includes(stLower)
  const canJoinVideo = Boolean(
    active &&
      isVideoType &&
      (!videoPolicy || videoPolicy.enabled) &&
      vs &&
      ['scheduled', 'waiting', 'ringing', 'accepted', 'started', 'ongoing', 'disconnected', 'reconnecting'].includes(
        vs.status
      )
  )

  return NextResponse.json({
    success: true,
    appointment: {
      id: appt.id,
      hospital_id: appt.hospital_id,
      patient_id: appt.patient_id,
      doctor_id: appt.doctor_id,
      doctor_name: (appt as { doctormaster?: { Doctor?: string | null } }).doctormaster?.Doctor ?? 'Doctor',
      appointment_type: appt.appointment_type,
      date: appt.date,
      time: appt.time,
      problem: appt.problem,
      status: appt.status,
      cancel_reason: appt.cancel_reason || null,
      Reschedule_date: appt.Reschedule_date,
      Reschedule_time: appt.Reschedule_time,
      booking_price: appt.booking_price !== null && appt.booking_price !== undefined ? Number(appt.booking_price) : 0,
      payment_method: appt.payment_method ?? 'cash',
      transaction_id: appt.transaction_id,
      payment_status: appt.transaction_id
        ? 'paid'
        : String(appt.payment_method ?? '').toLowerCase() === 'cash'
          ? 'cash_pending'
          : 'unpaid',
      video_enabled: Boolean(isVideoType && (!videoPolicy || videoPolicy.enabled)),
      video_provider: vs?.provider
        ? toPublicProviderName(vs.provider)
        : isVideoType && videoPolicy
          ? toPublicProviderName(videoPolicy.default_provider)
          : null,
      video_session_id: vs?.session_id ?? null,
      video_status: vs?.status ?? (isVideoType ? 'scheduled' : null),
      room_id: vs?.room_id ?? null,
      canJoinVideo,
      doctor_joined: Boolean(vs?.doctor_joined),
      patient_joined: Boolean(vs?.patient_joined),
      started_at: vs?.started_at ? vs.started_at.toISOString() : null,
      connected_at: vs?.connected_at ? vs.connected_at.toISOString() : null,
      ended_at: vs?.ended_at ? vs.ended_at.toISOString() : null,
      duration_seconds: vs?.duration_seconds ?? 0,
      prescription_by_doctor: appt.prescription_by_doctor,
      prescription_id: rx?.id ?? null,
      prescription_available: Boolean(rx || (appt.prescription_by_doctor && appt.prescription_by_doctor.trim())),
      createdAt: appt.createdAt,
    },
  })
}
