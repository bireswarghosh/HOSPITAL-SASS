import 'server-only'

import { prisma } from '@/lib/prisma'
import { ensureVideoTables, getHospitalVideoSettings, toPublicProviderName } from '@/lib/video-service'

export type DoctorAppointmentFilter = {
  scope?: 'all' | 'today' | 'upcoming' | 'past'
  type?: 'all' | 'online' | 'offline'
  status?: string
  limit?: number
}

export type DoctorAppointment = {
  id: number
  patient_id: number
  patient_name: string
  patient_phone: string | null
  patient_gender: string | null
  patient_age: number | null
  date: string
  time: string | null
  appointment_type: string | null
  booking_type: 'online' | 'offline'
  status: string
  problem: string | null
  payment_method: string | null
  created_at: string | null
  video_enabled: boolean
  video_provider: string | null
  video_session_id: string | null
  video_status: string | null
  video_call_link: string | null
  room_id: string | null
  canJoinVideo: boolean
  doctor_joined: boolean
  patient_joined: boolean
  started_at: string | null
  ended_at: string | null
  duration_seconds: number
  prescription_available: boolean
  prescription_id: number | null
  prescription_file_url: string | null
  has_meeting: boolean
}

export function dateOnly(value: Date | string): string {
  const d = typeof value === 'string' ? new Date(value) : value
  return d.toISOString().slice(0, 10)
}

export function isOnlineType(type: string | null | undefined): boolean {
  const t = (type ?? '').toLowerCase()
  return t.includes('video') || t.includes('online')
}

export function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

export async function listDoctorAppointments(
  doctorId: number,
  hospitalId: number,
  filter: DoctorAppointmentFilter = {}
): Promise<DoctorAppointment[]> {
  const today = startOfToday()
  const where: Record<string, unknown> = { doctor_id: doctorId, hospital_id: hospitalId }

  const scope = filter.scope ?? 'all'
  if (scope === 'today') where.date = today
  if (scope === 'upcoming') where.date = { gte: today }
  if (scope === 'past') where.date = { lt: today }

  if (filter.type === 'online') {
    where.OR = [{ appointment_type: { contains: 'Video', mode: 'insensitive' } }, { appointment_type: { contains: 'Online', mode: 'insensitive' } }]
  } else if (filter.type === 'offline') {
    where.NOT = {
      OR: [
        { appointment_type: { contains: 'Video', mode: 'insensitive' } },
        { appointment_type: { contains: 'Online', mode: 'insensitive' } },
      ],
    }
  }
  if (filter.status && filter.status !== 'all') where.status = filter.status

  const rows = await prisma.appointment_booking_app_appointments.findMany({
    where: where as never,
    include: {
      appointment_booking_app_patient: {
        select: { fullName: true, mobileNo: true, gender: true, age: true },
      },
    },
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
    take: Math.min(500, Math.max(1, filter.limit ?? 200)),
  })

  await ensureVideoTables()
  const videoPolicy = await getHospitalVideoSettings(hospitalId).catch(() => null)
  const ids = rows.map((r) => r.id)
  const meetings = ids.length
    ? await prisma.$queryRawUnsafe<
        Array<{
          id: number
          video_provider: string | null
          video_call_link: string | null
        }>
      >(
        `SELECT id, video_provider, video_call_link
         FROM appointment_booking_app_appointments
         WHERE hospital_id = $1 AND id = ANY($2::int[])`,
        hospitalId,
        ids
      ).catch(() => [])
    : []
  const meetingById = new Map(meetings.map((m) => [m.id, m]))

  const sessions = ids.length
    ? await prisma.$queryRawUnsafe<
        Array<{
          appointment_id: number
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
        `SELECT DISTINCT ON (appointment_id)
                appointment_id, session_id, provider, room_id, status,
                doctor_joined, patient_joined, started_at, ended_at, duration_seconds
           FROM video_sessions
          WHERE hospital_id = $1 AND appointment_id = ANY($2::int[])
          ORDER BY appointment_id, id DESC`,
        hospitalId,
        ids
      ).catch(() => [])
    : []
  const sessionByApptId = new Map(sessions.map((s) => [s.appointment_id, s]))

  const rxRows = ids.length
    ? await prisma.$queryRawUnsafe<
        Array<{ id: number; appointment_id: number; prescription_file_url: string | null }>
      >(
        `SELECT id, appointment_id, prescription_file_url
           FROM doctor_prescriptions
          WHERE hospital_id = $1 AND appointment_id = ANY($2::int[])`,
        hospitalId,
        ids
      ).catch(() => [])
    : []
  const rxByApptId = new Map(rxRows.map((p) => [p.appointment_id, p]))

  return rows.map((r) => {
    const meeting = meetingById.get(r.id)
    const vs = sessionByApptId.get(r.id)
    const rx = rxByApptId.get(r.id)
    const online = isOnlineType(r.appointment_type)
    const policyEnabled = videoPolicy ? videoPolicy.enabled : true
    const stLower = String(r.status ?? 'pending').toLowerCase()
    const canJoin = Boolean(
      online &&
        policyEnabled &&
        !['cancelled', 'canceled', 'rejected', 'completed'].includes(stLower) &&
        (!vs || !['completed', 'cancelled', 'rejected'].includes(vs.status))
    )
    const effectiveProvider = vs?.provider
      ? toPublicProviderName(vs.provider)
      : meeting?.video_provider
        ? toPublicProviderName(meeting.video_provider)
        : online && policyEnabled && videoPolicy
          ? toPublicProviderName(videoPolicy.default_provider)
          : null
    return {
      id: r.id,
      patient_id: r.patient_id,
      patient_name: r.appointment_booking_app_patient?.fullName ?? 'Patient',
      patient_phone: r.appointment_booking_app_patient?.mobileNo ?? null,
      patient_gender: r.appointment_booking_app_patient?.gender ?? null,
      patient_age:
        r.appointment_booking_app_patient?.age == null
          ? null
          : Number(r.appointment_booking_app_patient.age),
      date: dateOnly(r.date),
      time: r.time,
      appointment_type: r.appointment_type,
      booking_type: online ? 'online' : 'offline',
      status: stLower,
      problem: r.problem,
      payment_method: r.payment_method,
      created_at: r.createdAt ? r.createdAt.toISOString() : null,
      video_enabled: Boolean(online && policyEnabled),
      video_provider: effectiveProvider,
      video_session_id: vs?.session_id ?? null,
      video_status: vs?.status ?? (online ? 'scheduled' : null),
      video_call_link: effectiveProvider === 'jitsi' ? meeting?.video_call_link ?? null : null,
      room_id: vs?.room_id ?? null,
      canJoinVideo: canJoin,
      doctor_joined: Boolean(vs?.doctor_joined),
      patient_joined: Boolean(vs?.patient_joined),
      started_at: vs?.started_at ? vs.started_at.toISOString() : null,
      ended_at: vs?.ended_at ? vs.ended_at.toISOString() : null,
      duration_seconds: vs?.duration_seconds ?? 0,
      prescription_available: Boolean(rx || (r.prescription_by_doctor && r.prescription_by_doctor.trim())),
      prescription_id: rx?.id ?? null,
      prescription_file_url:
        rx?.prescription_file_url ??
        (r.prescription_by_doctor &&
        (r.prescription_by_doctor.trim().startsWith('http://') ||
          r.prescription_by_doctor.trim().startsWith('https://') ||
          r.prescription_by_doctor.trim().startsWith('/uploads/'))
          ? r.prescription_by_doctor.trim()
          : null),
      has_meeting: Boolean(vs || meeting?.video_call_link),
    }
  })
}

export async function doctorAppointmentStats(doctorId: number, hospitalId: number) {
  const today = startOfToday()
  const rows = await prisma.appointment_booking_app_appointments.findMany({
    where: { doctor_id: doctorId, hospital_id: hospitalId },
    select: {
      id: true,
      patient_id: true,
      date: true,
      appointment_type: true,
      status: true,
    },
  })
  const status = (v: string | null) => String(v ?? 'pending').toLowerCase()
  const online = rows.filter((r) => isOnlineType(r.appointment_type)).length
  const completed = rows.filter((r) => ['completed', 'complete'].includes(status(r.status))).length
  const uniquePatients = new Set(rows.map((r) => r.patient_id)).size
  const upcoming = rows.filter((r) => new Date(r.date) >= today && status(r.status) !== 'cancelled').length
  const todayRows = rows.filter((r) => new Date(r.date).getTime() === today.getTime()).length

  return {
    totalAppointments: rows.length,
    todayAppointments: todayRows,
    upcomingAppointments: upcoming,
    completedAppointments: completed,
    cancelledAppointments: rows.filter((r) => status(r.status) === 'cancelled').length,
    totalPatients: uniquePatients,
    onlineAppointments: online,
    offlineAppointments: rows.length - online,
  }
}

export async function doctorProfile(doctorId: number, hospitalId: number) {
  const doctor = await prisma.doctormaster.findFirst({
    where: { DoctorId: doctorId, hospital_id: hospitalId },
    select: {
      DoctorId: true,
      Doctor: true,
      Email: true,
      Phone: true,
      Qualification: true,
      Qualification2: true,
      Qualification3: true,
      Qualification4: true,
      RegistrationNo: true,
      SpecialityId: true,
      OnlineTeleRate: true,
      OfflineTeleRate: true,
      Status: true,
      OPDYN: true,
      TelemedicineYN: true,
      IndoorYN: true,
      Add1: true,
      Add2: true,
      Add3: true,
      hospital_id: true,
      Photo: true,
    },
  })
  if (!doctor) return null
  const speciality =
    doctor.SpecialityId == null
      ? []
      : await prisma.$queryRawUnsafe<Array<{ Speciality: string | null }>>(
          `SELECT "Speciality" FROM speciality WHERE "SpecialityId" = $1 LIMIT 1`,
          doctor.SpecialityId
        )
  const { Photo, ...rest } = doctor
  return {
    ...rest,
    id: doctor.DoctorId,
    name: doctor.Doctor,
    speciality: speciality[0]?.Speciality ?? null,
    onlineRate: doctor.OnlineTeleRate ?? 0,
    offlineRate: doctor.OfflineTeleRate ?? 0,
    hasPhoto: Boolean(Photo && Photo.length > 0),
    photoUrl: `/api/v1/doctor/me/photo`,
  }
}
