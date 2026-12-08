import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { legacyCatalogBelongsTo } from '@/lib/patient-auth'
import { resolveCatalogHospital } from '@/lib/patient-auth'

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

  const requested = Number(new URL(request.url).searchParams.get('hospital_id'))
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
      }>
    >(
      `SELECT
        id,
        doctor_name,
        qualification,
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
        telemedicine_schedule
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
      }))
    }

    const doctors = sourceRows.map((d) => {
      const onlineRate = Number(d.online_rate ?? 0)
      const offlineRate = Number(d.offline_rate ?? 0)
      const onCall = String(d.on_call ?? '')
      let parsedSchedule: unknown = null
      if (d.telemedicine_schedule) {
        try { parsedSchedule = JSON.parse(d.telemedicine_schedule) } catch { parsedSchedule = null }
      }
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
        speciality: d.department_name ?? '',
        online_rate: onlineRate,
        offline_rate: offlineRate,
        canBookOnline: onlineRate > 0,
        canBookOffline: offlineRate > 0,
        schedule: parsedSchedule,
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
