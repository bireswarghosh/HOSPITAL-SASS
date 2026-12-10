import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'
import { computeDoctorQuota, parseTelemedicineSchedule } from '@/lib/doctor-quota'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/doctors` - doctors available for booking in the patient
 * portal (`/patient` "Book Visit" tab). Same source as the staff
 * `/doctor-wise-appointments` directory (`telemedicine_doctors`, status `on`):
 * all doctors plus the `⚡ Online Video` subset, with public fields only (no
 * emails, phone numbers or usernames). Hospital-scoped via `?hospital_id`
 * (defaults to the patient's home hospital): this hospital's doctors plus
 * platform-shared entries. Public route (portal session only, no
 * hospital login).
 */
export async function GET(request: Request) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const authHeader = request.headers.get('authorization') ?? ''
  const accessToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : ''

  const reqUrl = new URL(request.url)
  const requested = Number(reqUrl.searchParams.get('hospital_id'))
  const dateParam = (reqUrl.searchParams.get('date') ?? '').trim().slice(0, 10)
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
        profile_pic_status: string | null
        telemedicine_schedule?: string | null
        max_daily_bookings?: number | null
        booking_quota_config?: string | null
      }>
    >(
      `SELECT
        id,
        doctor_name,
        qualification,
        department_id,
        department_name,
        COALESCE(online_rate, 0)::float8 AS online_rate,
        COALESCE(offline_rate, 0)::float8 AS offline_rate,
        on_call,
        experience,
        area_of_expertise,
        legacy_doctor_id,
        photo,
        photo_url,
        profile_pic_status,
        telemedicine_schedule,
        max_daily_bookings,
        booking_quota_config
      FROM telemedicine_doctors
      WHERE status = 'on'
      ${hospitalId === null ? '' : `AND (hospital_id = $1${includeLegacy ? ' OR hospital_id IS NULL' : ''})`}
      ORDER BY sl_no ASC, id ASC`,
      ...(hospitalId === null ? [] : [hospitalId])
    )
    const ONLINE_VIDEO_LEGACY = new Set([2742, 252, 7448, 8477])
    const ONLINE_VIDEO_IDS = new Set([1, 37, 60, 68])
    let sourceRows = rows
    if (sourceRows.length === 0) {
      const masterRows = await prisma.$queryRawUnsafe<
        Array<{ DoctorId: number; Doctor: string | null; Qualification: string | null; IndoorRate: unknown }>
      >(
        hospitalId === null
          ? `SELECT "DoctorId", "Doctor", "Qualification", "IndoorRate" FROM doctormaster ORDER BY "Doctor" ASC LIMIT 100`
          : includeLegacy
            ? `SELECT "DoctorId", "Doctor", "Qualification", "IndoorRate" FROM doctormaster WHERE hospital_id = $1 OR hospital_id IS NULL ORDER BY "Doctor" ASC LIMIT 100`
            : `SELECT "DoctorId", "Doctor", "Qualification", "IndoorRate" FROM doctormaster WHERE hospital_id = $1 ORDER BY "Doctor" ASC LIMIT 100`,
        ...(hospitalId === null ? [] : [hospitalId])
      )
      sourceRows = masterRows.map((m) => ({
        id: m.DoctorId,
        doctor_name: m.Doctor ?? 'Doctor',
        qualification: m.Qualification ?? null,
        department_id: null,
        department_name: null,
        online_rate: Number(m.IndoorRate ?? 0),
        offline_rate: Number(m.IndoorRate ?? 0),
        on_call: 'Yes',
        experience: null,
        area_of_expertise: null,
        legacy_doctor_id: m.DoctorId,
        photo: null,
        photo_url: null,
        profile_pic_status: null,
        max_daily_bookings: null,
        booking_quota_config: null,
      }))
    }

    const legacyIds = Array.from(
      new Set(
        sourceRows
          .map((d) => d.legacy_doctor_id ?? d.id)
          .filter((id): id is number => Number.isInteger(id) && id > 0)
      )
    )
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`)
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`)
    const countRows = legacyIds.length
      ? await prisma.appointment_booking_app_appointments.groupBy({
          by: ['doctor_id'],
          where: {
            doctor_id: { in: legacyIds },
            ...(hospitalId !== null ? { hospital_id: hospitalId } : {}),
            date: { gte: startOfDay, lte: endOfDay },
            OR: [{ status: null }, { status: { notIn: ['cancelled', 'canceled', 'rejected'] } }],
          },
          _count: { _all: true },
        })
      : []
    const bookedByDoc = new Map(countRows.map((c) => [c.doctor_id, c._count._all]))

    const doctors = sourceRows.map((d) => {
      const onlineRate = Number(d.online_rate ?? 0)
      const offlineRate = Number(d.offline_rate ?? 0)
      const onCall = String(d.on_call ?? '')
      const parsedSchedule = parseTelemedicineSchedule(d.telemedicine_schedule)
      const bookedCount = bookedByDoc.get(d.legacy_doctor_id ?? d.id) ?? 0
      const quota = computeDoctorQuota({
        dateStr,
        maxDailyBookings: d.max_daily_bookings,
        bookingQuotaConfig: d.booking_quota_config,
        bookedCount,
      })
      const isOnlineVideo =
        onlineRate > 0 ||
        onCall === 'On Call' ||
        onCall === 'Yes' ||
        ONLINE_VIDEO_LEGACY.has(Number(d.legacy_doctor_id)) ||
        ONLINE_VIDEO_IDS.has(Number(d.id))
      const hasPhoto =
        d.profile_pic_status === 'Yes' ||
        Boolean(d.photo_url && d.photo_url.trim()) ||
        Boolean(d.photo && String(d.photo).trim())
      const photoPath = hasPhoto
        ? `/api/v1/patient/doctors/${d.id}/photo${accessToken ? `?token=${encodeURIComponent(accessToken)}` : ''}`
        : null
      return {
        id: d.id,
        doctor_name: d.doctor_name,
        qualification: d.qualification ?? '',
        department_id: d.department_id ?? null,
        speciality: d.department_name ?? '',
        online_rate: onlineRate,
        offline_rate: offlineRate,
        canBookOnline: onlineRate > 0 && !quota.is_queue_full,
        canBookOffline: offlineRate > 0 && !quota.is_queue_full,
        schedule: parsedSchedule,
        telemedicine_schedule: parsedSchedule,
        date: dateStr,
        ...quota,
        on_call: d.on_call ?? 'No',
        experience: d.experience ?? '',
        area_of_expertise: d.area_of_expertise ?? '',
        legacy_doctor_id: d.legacy_doctor_id,
        photo: photoPath,
        photo_url: photoPath,
        image: photoPath,
        hasPhoto,
        isOnlineVideo,
      }
    })
    const specialityFilter = (new URL(request.url).searchParams.get('speciality') ?? new URL(request.url).searchParams.get('department') ?? '').trim().toLowerCase()
    const specialities = Array.from(new Set(doctors.map((d) => d.speciality).filter(Boolean))).sort()
    const filtered = specialityFilter
      ? doctors.filter((d) => d.speciality.toLowerCase() === specialityFilter)
      : doctors
    return NextResponse.json({
      success: true,
      doctors: filtered,
      specialities,
      total: filtered.length,
      onlineVideoCount: filtered.filter((d) => d.isOnlineVideo).length,
    })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load doctors' }, { status: 500 })
  }
}
