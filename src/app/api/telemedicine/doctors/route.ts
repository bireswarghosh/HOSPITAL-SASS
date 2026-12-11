import bcrypt from 'bcryptjs'
import { NextResponse, type NextRequest } from 'next/server'
import { uploadBuffer } from '@/lib/cloudinary'

import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { insertLegacyMysql } from '@/lib/legacy-mysql'

export const dynamic = 'force-dynamic'

function str(v: unknown, max = 500): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function num(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function optionalInt(v: unknown): number | null {
  if (v === '' || v === null || v === undefined || v === 'null' || v === 'undefined') return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.trunc(n) : null
}

const ALL_7_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

function defaultSchedule() {
  return {
    online: ALL_7_DAYS.map((day) => ({ day, slots: [{ startTime: '09:00 AM', endTime: '11:00 AM' }] })),
    offline: ALL_7_DAYS.map((day) => ({ day, slots: [{ startTime: '05:00 PM', endTime: '08:00 PM' }] })),
  }
}

/**
 * POST /api/telemedicine/doctors — create a telemedicine doctor.
 *
 * The `/doctor-wise-appointments` screen reads the PostgreSQL mirror of the
 * legacy `telemedicine_doctors` table, so a new doctor is inserted into MySQL
 * first (the Vite portal reads it directly), then mirrored into PostgreSQL
 * under the same id and the caller's hospital. When MySQL is unreachable the
 * row is created in PostgreSQL only and the response carries a warning.
 *
 * Accepts JSON or multipart/form-data with an optional `Photo` file (max 5 MB),
 * the same field names as the PUT editor: doctor_name, qualification,
 * department_id, department_name, online_rate, offline_rate, phone, email,
 * on_call, status, experience, area_of_expertise, max_daily_bookings,
 * booking_quota_config, telemedicine_schedule.
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const contentType = request.headers.get('content-type') || ''
  let body: Record<string, unknown> = {}
  let photo: File | null = null

  if (contentType.includes('multipart/form-data')) {
    const form = await request.formData().catch(() => null)
    if (!form) return NextResponse.json({ success: false, message: 'Invalid form data' }, { status: 400 })
    for (const [key, value] of form.entries()) {
      if (typeof value === 'string') body[key] = value
    }
    const file = form.get('Photo') ?? form.get('photo')
    if (file instanceof File && file.size > 0) {
      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json({ success: false, message: 'Photo must be under 5 MB' }, { status: 400 })
      }
      photo = file
    }
  } else {
    const json = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!json) return NextResponse.json({ success: false, message: 'Request body must be JSON' }, { status: 400 })
    body = json
  }

  const doctorName = str(body.doctor_name ?? body.Doctor ?? body.DoctorName, 255)
  if (!doctorName) {
    return NextResponse.json({ success: false, message: 'Doctor name is required' }, { status: 400 })
  }

  const departmentId = optionalInt(body.department_id ?? body.SpecialityId)

  // Resolve the department label from the canonical list so the row never ends
  // up with a blank NOT NULL department_name.
  let departmentName = str(body.department_name ?? body.Speciality, 150)
  if (departmentId != null) {
    try {
      const rows = await prisma.$queryRaw<Array<{ department_name: string | null }>>`
        SELECT department_name FROM telemedicine_departments WHERE id = ${departmentId} LIMIT 1
      `
      if (rows[0]?.department_name) departmentName = rows[0].department_name
    } catch {
      // Department table is optional metadata; keep the submitted value.
    }
  }
  if (!departmentName) departmentName = 'General Medicine'

  const status = body.status === 'off' || body.Status === 'off' ? 'off' : 'on'
  const onCall = str(body.on_call ?? body.OnCall, 20) || 'No'

  const scheduleRaw = body.telemedicine_schedule
  const schedule: string =
    scheduleRaw === undefined || scheduleRaw === null || scheduleRaw === ''
      ? JSON.stringify(defaultSchedule())
      : typeof scheduleRaw === 'string'
        ? scheduleRaw
        : JSON.stringify(scheduleRaw)

  const quotaRaw = body.booking_quota_config
  const quota =
    quotaRaw === undefined || quotaRaw === null || quotaRaw === ''
      ? null
      : typeof quotaRaw === 'string'
        ? quotaRaw
        : JSON.stringify(quotaRaw)

  const email = str(body.email ?? body.Email, 150).toLowerCase()
  const rawPassword = typeof body.password === 'string' ? body.password : typeof body.Password === 'string' ? body.Password : ''

  if (!email) {
    return NextResponse.json(
      { success: false, message: 'Doctor email is required (must be unique)' },
      { status: 400 }
    )
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ success: false, message: 'Enter a valid doctor email address' }, { status: 400 })
  }
  if (rawPassword.trim().length < 6) {
    return NextResponse.json(
      { success: false, message: 'Doctor portal password must be at least 6 characters' },
      { status: 400 }
    )
  }

  const [dupTele, dupDm] = await Promise.all([
    prisma.$queryRawUnsafe<Array<{ id: number }>>(
      `SELECT id FROM telemedicine_doctors WHERE lower(email) = $1 LIMIT 1`,
      email
    ),
    prisma.$queryRawUnsafe<Array<{ DoctorId: number }>>(
      `SELECT "DoctorId" FROM doctormaster WHERE lower("Email") = $1 LIMIT 1`,
      email
    ),
  ])
  if (dupTele.length > 0 || dupDm.length > 0) {
    return NextResponse.json(
      { success: false, message: 'This email is already assigned to another doctor. Email must be unique.' },
      { status: 409 }
    )
  }

  const hashedPassword = await bcrypt.hash(rawPassword.trim(), 10)

  const values = {
    doctor_name: doctorName,
    qualification: str(body.qualification ?? body.Qualification, 500),
    department_id: departmentId,
    department_name: departmentName,
    on_call: onCall,
    online_rate: num(body.online_rate ?? body.OnlineTeleRate),
    offline_rate: num(body.offline_rate ?? body.OfflineTeleRate),
    phone: str(body.phone ?? body.Phone, 50),
    email,
    username: str(body.username, 100) || email,
    password: hashedPassword,
    status,
    experience: str(body.experience, 100),
    area_of_expertise: str(body.area_of_expertise, 2000),
    max_daily_bookings: optionalInt(body.max_daily_bookings),
    booking_quota_config: quota,
    telemedicine_schedule: schedule,
  }

  // 1) Legacy source of truth (Vite portal).
  const legacy = await insertLegacyMysql(
    `INSERT INTO telemedicine_doctors
       (doctor_name, qualification, department_id, department_name, on_call,
        online_rate, offline_rate, status, email, phone, username, password,
        telemedicine_schedule, experience, area_of_expertise,
        max_daily_bookings, booking_quota_config, profile_pic_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      values.doctor_name,
      values.qualification || null,
      values.department_id,
      values.department_name,
      values.on_call,
      values.online_rate,
      values.offline_rate,
      values.status,
      values.email || null,
      values.phone || null,
      values.username || null,
      values.password || null,
      values.telemedicine_schedule,
      values.experience || null,
      values.area_of_expertise || null,
      values.max_daily_bookings,
      values.booking_quota_config,
      photo ? 'Yes' : 'No',
    ]
  )

  if (photo && legacy.written && legacy.insertId) {
    await insertLegacyMysql(`UPDATE telemedicine_doctors SET photo = ?, profile_pic_status = 'Yes' WHERE id = ?`, [
      Buffer.from(await photo.arrayBuffer()),
      legacy.insertId,
    ])
  }

  // 2) PostgreSQL mirror used by this screen.
  try {
    const [[maxRow], [slRow]] = await Promise.all([
      prisma.$queryRaw<Array<{ max_id: number }>>`
        SELECT COALESCE(MAX(id), 0)::int AS max_id FROM telemedicine_doctors
      `,
      prisma.$queryRaw<Array<{ next_sl: number }>>`
        SELECT COALESCE(MAX(sl_no), 0) + 1 AS next_sl FROM telemedicine_doctors
      `,
    ])
    const pgMax = Number(maxRow?.max_id ?? 0)
    const pgHasLegacyId = legacy.insertId
      ? (
          await prisma.$queryRaw<Array<{ id: number }>>`
            SELECT id FROM telemedicine_doctors WHERE id = ${legacy.insertId} LIMIT 1
          `
        ).length > 0
      : false
    // Prefer the MySQL id (the Vite portal's key). If PostgreSQL already uses
    // it, take the next free PostgreSQL id and remember the legacy id below so
    // the two sides can still be reconciled.
    const nextId = legacy.insertId && !pgHasLegacyId ? legacy.insertId : pgMax + 1
    const slNo = slRow?.next_sl ?? 1

    let linkedDoctorId = legacy.insertId
    if (!linkedDoctorId) {
      const dm = await prisma.$queryRaw<Array<{ DoctorId: number }>>`
        INSERT INTO doctormaster ("Doctor", "Qualification", "IndoorRate", "OnlineTeleRate", "OfflineTeleRate", "Phone", "Email", "Password", "TelemedicineYN", "Status", hospital_id)
        VALUES (${values.doctor_name}, ${values.qualification || null}, ${values.offline_rate || values.online_rate || 0}, ${values.online_rate}, ${values.offline_rate}, ${values.phone || null}, ${values.email}, ${values.password}, 'Y', ${values.status}, ${session.hospitalId})
        RETURNING "DoctorId"
      `
      linkedDoctorId = dm[0]?.DoctorId ?? null
    } else {
      await prisma.$executeRawUnsafe(
        `UPDATE doctormaster SET "Email" = $1, "Password" = $2, "Phone" = COALESCE($3, "Phone"), "TelemedicineYN" = 'Y', "Status" = $4 WHERE "DoctorId" = $5`,
        values.email,
        values.password,
        values.phone || null,
        values.status,
        linkedDoctorId
      ).catch(() => {})
    }

    await prisma.$executeRaw`
      INSERT INTO telemedicine_doctors
        (id, sl_no, doctor_name, qualification, department_id, department_name, on_call,
         profile_pic_status, online_rate, offline_rate, status, email, phone, username,
         password, telemedicine_schedule, experience, area_of_expertise, max_daily_bookings,
         booking_quota_config, legacy_doctor_id, created_at, updated_at, hospital_id)
      VALUES
        (${nextId}, ${slNo}, ${values.doctor_name}, ${values.qualification || null},
         ${values.department_id}, ${values.department_name}, ${values.on_call},
         ${photo ? 'Yes' : 'No'}, ${values.online_rate}, ${values.offline_rate}, ${values.status},
         ${values.email || null}, ${values.phone || null}, ${values.username || null},
         ${values.password || null}, ${values.telemedicine_schedule}, ${values.experience || null},
         ${values.area_of_expertise || null}, ${values.max_daily_bookings},
         ${values.booking_quota_config}, ${linkedDoctorId}, NOW(), NOW(), ${session.hospitalId})
    `

    let photoUrl: string | null = null
    if (photo) {
      const buf = Buffer.from(await photo.arrayBuffer())
      const uploaded = await uploadBuffer(
        buf,
        'hospital_doctors',
        `telemedicine_doc_${session.hospitalId}_${nextId}_${Date.now()}`,
        session.hospitalId
      ).catch(() => null)
      if (uploaded?.secure_url) {
        photoUrl = uploaded.secure_url
        await prisma.$executeRawUnsafe(
          `UPDATE telemedicine_doctors SET photo_url = $1, profile_pic_status = 'Yes' WHERE id = $2`,
          photoUrl,
          nextId
        ).catch(() => {})
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: `Doctor ${doctorName} added`,
        warning: legacy.written ? null : legacy.message,
        data: {
          id: nextId,
          DoctorId: nextId,
          doctor_name: values.doctor_name,
          department_id: values.department_id,
          department_name: values.department_name,
          status: values.status,
          photo_url: photoUrl,
        },
      },
      { status: 201 }
    )
  } catch (e) {
    return NextResponse.json(
      {
        success: false,
        message: legacy.written
          ? 'The doctor was created in the legacy portal, but the PostgreSQL mirror insert failed.'
          : 'Could not create the doctor.',
        error: e instanceof Error ? e.message : 'Insert failed',
      },
      { status: 500 }
    )
  }
}
