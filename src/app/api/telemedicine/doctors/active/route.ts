import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * Port of legacy `GET /telemedicine/doctors/active`
 * (routes/telemedicine.router.js) — the source the Vite
 * `/doctor-wise-appointments` screen actually reads.
 *
 * The legacy route queries MySQL `telemedicine_doctors`. Those tables were
 * MySQL-only, so they are mirrored into PostgreSQL by
 * `scripts/create-telemedicine-tables.mjs` + `scripts/sync-mysql-pg.mjs`, and
 * read here with raw SQL (they are intentionally not part of schema.prisma,
 * because the legacy app still owns their writes).
 *
 * Output keeps the legacy field names (`DoctorId`, `Doctor`, `SpecialityId`,
 * `OnlineTeleRate`, …) so the page can use the same grouping keys as the Vite
 * screen. Numeric aggregates are cast to float in SQL to avoid Decimal values.
 */
type Row = {
  id: number
  sl_no: number | null
  doctor_name: string | null
  qualification: string | null
  department_id: number | null
  department_name: string | null
  on_call: string | null
  profile_pic_status: string | null
  online_rate: number | null
  offline_rate: number | null
  status: string | null
  email: string | null
  phone: string | null
  username: string | null
  telemedicine_schedule: string | null
  experience: string | null
  area_of_expertise: string | null
  legacy_doctor_id: number | null
  max_daily_bookings: number | null
  booking_quota_config: string | null
  has_photo: number | null
}

function parseJson(value: string | null, fallback: unknown) {
  if (!value) return fallback
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

const ALL_7_DAYS = [
  { day: 'SUN', dayName: 'Sunday' },
  { day: 'MON', dayName: 'Monday' },
  { day: 'TUE', dayName: 'Tuesday' },
  { day: 'WED', dayName: 'Wednesday' },
  { day: 'THU', dayName: 'Thursday' },
  { day: 'FRI', dayName: 'Friday' },
  { day: 'SAT', dayName: 'Saturday' },
]

const DEFAULT_ONLINE_SLOTS = [{ startTime: '09:00 AM', endTime: '11:00 AM' }]
const DEFAULT_OFFLINE_SLOTS = [{ startTime: '05:00 PM', endTime: '08:00 PM' }]

function defaultSchedule() {
  return {
    online: ALL_7_DAYS.map((d) => ({ ...d, slots: DEFAULT_ONLINE_SLOTS })),
    offline: ALL_7_DAYS.map((d) => ({ ...d, slots: DEFAULT_OFFLINE_SLOTS })),
  }
}

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  let rows: Row[]
  let departments: Array<{ id: number; department_name: string; doctor_count: number }> = []
  try {
    rows = await prisma.$queryRaw<Row[]>`
      SELECT
        id,
        sl_no,
        doctor_name,
        qualification,
        department_id,
        department_name,
        on_call,
        profile_pic_status,
        COALESCE(online_rate, 0)::float8 AS online_rate,
        COALESCE(offline_rate, 0)::float8 AS offline_rate,
        status,
        email,
        phone,
        username,
        telemedicine_schedule,
        experience,
        area_of_expertise,
        legacy_doctor_id,
        max_daily_bookings,
        booking_quota_config,
        CASE
          WHEN profile_pic_status = 'Yes'
            OR (photo_url IS NOT NULL AND photo_url <> '')
            OR photo IS NOT NULL
          THEN 1 ELSE 0
        END::int AS has_photo
      FROM telemedicine_doctors
      WHERE status = 'on'
        AND hospital_id = ${session.hospitalId}
      ORDER BY sl_no ASC, id ASC
    `

    try {
      departments = await prisma.$queryRaw`
        SELECT d.id,
               d.department_name,
               COUNT(doc.id)::int AS doctor_count
          FROM telemedicine_departments d
          LEFT JOIN telemedicine_doctors doc
            ON doc.department_id = d.id AND doc.status = 'on'
           AND doc.hospital_id = ${session.hospitalId}
         WHERE d.active = 1
         GROUP BY d.id, d.department_name
         ORDER BY d.department_name ASC
      `
    } catch {
      // Department list is only needed by the edit modal — never fail the list.
      departments = []
    }
  } catch (e) {
    // The mirrored tables may not exist yet on a fresh database.
    return NextResponse.json(
      {
        success: false,
        message:
          'Telemedicine tables are not available in PostgreSQL. Run scripts/create-telemedicine-tables.mjs and sync-mysql-pg.mjs first.',
        error: e instanceof Error ? e.message : 'Query failed',
      },
      { status: 500 }
    )
  }

  const data = rows.map((doc) => {
    const schedule = parseJson(doc.telemedicine_schedule, defaultSchedule())
    const onlineRate = Number(doc.online_rate ?? 0)
    const offlineRate = Number(doc.offline_rate ?? 0)
    const hasOnlineSlots = Array.isArray((schedule as { online?: unknown[] })?.online)
      ? ((schedule as { online?: unknown[] }).online?.length ?? 0) > 0
      : false

    return {
      id: doc.id,
      DoctorId: doc.id,
      sl_no: doc.sl_no,
      doctor_name: doc.doctor_name,
      Doctor: doc.doctor_name,
      qualification: doc.qualification ?? '',
      Qualification: doc.qualification ?? '',
      department_id: doc.department_id,
      SpecialityId: doc.department_id,
      department_name: doc.department_name,
      Speciality: doc.department_name,
      on_call: doc.on_call ?? 'No',
      profile_pic_status: doc.profile_pic_status ?? 'No',
      hasPhoto: Boolean(doc.has_photo),
      photoUrl: `/api/telemedicine/doctors/${doc.id}/photo`,
      online_rate: onlineRate,
      OnlineTeleRate: onlineRate,
      offline_rate: offlineRate,
      OfflineTeleRate: offlineRate,
      status: doc.status ?? 'on',
      Status: doc.status ?? 'on',
      phone: doc.phone ?? '',
      Phone: doc.phone ?? '',
      email: doc.email ?? '',
      Email: doc.email ?? '',
      username: doc.username ?? '',
      legacy_doctor_id: doc.legacy_doctor_id,
      telemedicine_schedule: schedule,
      isOnlineVideo: onlineRate > 0 || hasOnlineSlots,
      experience: doc.experience ?? '',
      area_of_expertise: doc.area_of_expertise ?? '',
      max_daily_bookings:
        doc.max_daily_bookings != null ? Number(doc.max_daily_bookings) : null,
      booking_quota_config: parseJson(doc.booking_quota_config, null),
    }
  })

  return NextResponse.json({ success: true, count: data.length, data, departments })
}
