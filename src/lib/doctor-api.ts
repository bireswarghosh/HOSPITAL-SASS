import 'server-only'

import { prisma } from '@/lib/prisma'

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
  video_provider: string | null
  video_call_link: string | null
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

  const ids = rows.map((r) => r.id)
  const meetings = ids.length
    ? await prisma.$queryRawUnsafe<
        Array<{
          id: number
          video_provider: string | null
          video_call_link: string | null
          video_join_payload: unknown
        }>
      >(
        `SELECT id, video_provider, video_call_link, video_join_payload
         FROM appointment_booking_app_appointments
         WHERE hospital_id = $1 AND id = ANY($2::int[])`,
        hospitalId,
        ids
      )
    : []
  const meetingById = new Map(meetings.map((m) => [m.id, m]))

  return rows.map((r) => {
    const meeting = meetingById.get(r.id)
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
      booking_type: isOnlineType(r.appointment_type) ? 'online' : 'offline',
      status: String(r.status ?? 'pending').toLowerCase(),
      problem: r.problem,
      payment_method: r.payment_method,
      created_at: r.createdAt ? r.createdAt.toISOString() : null,
      video_provider: meeting?.video_provider ?? null,
      video_call_link: meeting?.video_call_link ?? null,
      has_meeting: Boolean(meeting?.video_join_payload),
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
