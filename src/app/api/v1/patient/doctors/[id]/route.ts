import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'
import { computeDoctorQuota, parseTelemedicineSchedule } from '@/lib/doctor-quota'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/doctors/[id]?date=YYYY-MM-DD` - returns full public
 * details, schedule slots, rates, and live queue/quota availability for a
 * single active doctor, scoped to the patient's hospital.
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
  const requested = Number(url.searchParams.get('hospital_id'))
  const dateParam = (url.searchParams.get('date') ?? '').trim().slice(0, 10)
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
    ? dateParam
    : new Date().toISOString().slice(0, 10)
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
        qualification: string | null
        department_id: number | null
        department_name: string | null
        online_rate: number
        offline_rate: number
        on_call: string | null
        experience: string | null
        area_of_expertise: string | null
        legacy_doctor_id: number | null
        photo: string | null
        photo_url: string | null
        telemedicine_schedule: string | null
        max_daily_bookings: number | null
        booking_quota_config: string | null
        hospital_id: number | null
      }>
    >(
      `SELECT id, doctor_name, qualification, department_id, department_name,
              COALESCE(online_rate, 0)::float8 AS online_rate,
              COALESCE(offline_rate, 0)::float8 AS offline_rate,
              on_call, experience, area_of_expertise, legacy_doctor_id,
              photo, photo_url, telemedicine_schedule,
              max_daily_bookings, booking_quota_config, hospital_id
         FROM telemedicine_doctors
        WHERE (id = $1 OR legacy_doctor_id = $1)
          AND status = 'on'
          ${hospitalId === null ? '' : `AND (hospital_id = $2${includeLegacy ? ' OR hospital_id IS NULL' : ''})`}
        LIMIT 1`,
      ...(hospitalId === null ? [doctorId] : [doctorId, hospitalId])
    )
    if (rows.length === 0) {
      return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
    }
    const d = rows[0]
    const resolvedLegacyId = d.legacy_doctor_id ?? d.id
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
      maxDailyBookings: d.max_daily_bookings,
      bookingQuotaConfig: d.booking_quota_config,
      bookedCount,
    })
    const schedule = parseTelemedicineSchedule(d.telemedicine_schedule)

    return NextResponse.json({
      success: true,
      doctor: {
        ...d,
        schedule,
        date: dateStr,
        ...quota,
        online_available: Number(d.online_rate ?? 0) > 0 && !quota.is_queue_full,
        offline_available: Number(d.offline_rate ?? 0) > 0 && !quota.is_queue_full,
      },
    })
  } catch (e) {
    console.error('patient single doctor error:', e)
    return NextResponse.json({ success: false, message: 'Could not load doctor' }, { status: 500 })
  }
}
