import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'
import { computeDoctorQuota, getDayMeta, parseTelemedicineSchedule } from '@/lib/doctor-quota'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/doctors/[id]/availability?date=YYYY-MM-DD`
 * Returns live schedule slots (online & offline for that day of week), rates,
 * and daily queue/quota status (`has_queue_limit`, `max_daily_bookings`,
 * `booked_count`, `remaining_slots`, `next_queue_number`, `is_queue_full`).
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const { id } = await context.params
  const doctorId = Number(id)
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const url = new URL(request.url)
  const dateParam = (url.searchParams.get('date') ?? '').trim().slice(0, 10)
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
    ? dateParam
    : new Date().toISOString().slice(0, 10)
  const requested = Number(url.searchParams.get('hospital_id'))
  const hospitalId = await resolveCatalogHospital(
    session,
    Number.isInteger(requested) && requested > 0 ? requested : null
  )
  const includeLegacy = await legacyCatalogBelongsTo(hospitalId)

  try {
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        id: number
        doctor_name: string
        status: string | null
        department_name: string | null
        qualification: string | null
        online_rate: number
        offline_rate: number
        legacy_doctor_id: number | null
        telemedicine_schedule: string | null
        max_daily_bookings: number | null
        booking_quota_config: string | null
      }>
    >(
      `SELECT id, doctor_name, status, department_name, qualification,
              COALESCE(online_rate, 0)::float8 AS online_rate,
              COALESCE(offline_rate, 0)::float8 AS offline_rate,
              legacy_doctor_id, telemedicine_schedule,
              max_daily_bookings, booking_quota_config
         FROM telemedicine_doctors
        WHERE (id = $1 OR legacy_doctor_id = $1)
          ${hospitalId === null ? '' : `AND (hospital_id = $2${includeLegacy ? ' OR hospital_id IS NULL' : ''})`}
        LIMIT 1`,
      ...(hospitalId === null ? [doctorId] : [doctorId, hospitalId])
    )

    if (rows.length === 0) {
      return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
    }

    const doc = rows[0]
    const resolvedLegacyId = doc.legacy_doctor_id ?? doc.id
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`)
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`)

    const bookedCount = await prisma.appointment_booking_app_appointments.count({
      where: {
        doctor_id: resolvedLegacyId,
        ...(hospitalId !== null ? { hospital_id: hospitalId } : {}),
        date: { gte: startOfDay, lte: endOfDay },
        OR: [{ status: null }, { status: { notIn: ['cancelled', 'canceled', 'rejected'] } }],
      },
    })

    const quota = computeDoctorQuota({
      dateStr,
      maxDailyBookings: doc.max_daily_bookings,
      bookingQuotaConfig: doc.booking_quota_config,
      bookedCount,
    })

    const schedule = parseTelemedicineSchedule(doc.telemedicine_schedule)
    const dayMeta = getDayMeta(dateStr)
    const onlineDay = Array.isArray(schedule.online)
      ? schedule.online.find((d: { day?: string }) => String(d.day ?? '').toUpperCase() === dayMeta.day)
      : null
    const offlineDay = Array.isArray(schedule.offline)
      ? schedule.offline.find((d: { day?: string }) => String(d.day ?? '').toUpperCase() === dayMeta.day)
      : null

    const onlineRate = Number(doc.online_rate ?? 0)
    const offlineRate = Number(doc.offline_rate ?? 0)
    const isActive = String(doc.status ?? 'on').toLowerCase() === 'on'

    return NextResponse.json({
      success: true,
      doctor_id: doc.id,
      legacy_doctor_id: resolvedLegacyId,
      doctor_name: doc.doctor_name,
      speciality: doc.department_name ?? '',
      qualification: doc.qualification ?? '',
      status: doc.status ?? 'on',
      is_active: isActive,
      date: dateStr,
      day: dayMeta.day,
      dayName: dayMeta.dayName,
      online_rate: onlineRate,
      offline_rate: offlineRate,
      canBookOnline: isActive && onlineRate > 0 && !quota.is_queue_full,
      canBookOffline: isActive && offlineRate > 0 && !quota.is_queue_full,
      ...quota,
      online_slots: onlineDay?.slots ?? [],
      offline_slots: offlineDay?.slots ?? [],
      schedule,
    })
  } catch (e) {
    console.error('patient doctor availability error:', e)
    return NextResponse.json({ success: false, message: 'Could not check doctor availability' }, { status: 500 })
  }
}
