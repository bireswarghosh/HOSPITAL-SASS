import bcrypt from 'bcryptjs'
import { NextResponse, type NextRequest } from 'next/server'
import { uploadBuffer } from '@/lib/cloudinary'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { writeLegacyMysql } from '@/lib/legacy-mysql'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

function str(v: unknown, max = 500): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function num(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/**
 * PUT /api/telemedicine/doctors/:id — edit a telemedicine doctor profile.
 *
 * Accepts JSON or multipart/form-data (the legacy modal posts multipart when a
 * profile photo is selected). Writes the legacy MySQL row first (the Vite
 * portal reads it directly), then refreshes the PostgreSQL mirror used by this
 * screen. Supports every field in the legacy modal: identity, department,
 * rates, contact, on-call, availability, quota rules, weekly schedule and the
 * profile photo blob.
 */
export async function PUT(request: NextRequest, { params }: Params) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  // ── body (JSON or multipart) ──────────────────────────────────────
  const contentType = request.headers.get('content-type') || ''
  let body: Record<string, unknown> = {}
  let photo: File | null = null

  if (contentType.includes('multipart/form-data')) {
    const form = await request.formData().catch(() => null)
    if (!form) {
      return NextResponse.json({ success: false, message: 'Invalid form data' }, { status: 400 })
    }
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
    if (!json) {
      return NextResponse.json({ success: false, message: 'Request body must be JSON' }, { status: 400 })
    }
    body = json
  }

  const doctorName = str(body.doctor_name ?? body.Doctor ?? body.DoctorName, 255)
  if (!doctorName) {
    return NextResponse.json({ success: false, message: 'Doctor name is required' }, { status: 400 })
  }

  const departmentIdRaw = body.department_id ?? body.SpecialityId
  const departmentId =
    departmentIdRaw === '' || departmentIdRaw === null || departmentIdRaw === undefined
      ? null
      : Number(departmentIdRaw)

  const status = body.status === 'off' || body.Status === 'off' ? 'off' : 'on'

  const scheduleRaw = body.telemedicine_schedule
  const scheduleStr =
    scheduleRaw === undefined || scheduleRaw === null || scheduleRaw === ''
      ? null
      : typeof scheduleRaw === 'string'
        ? scheduleRaw
        : JSON.stringify(scheduleRaw)

  const quotaRaw = body.booking_quota_config
  const quotaStr =
    quotaRaw === undefined || quotaRaw === null || quotaRaw === ''
      ? null
      : typeof quotaRaw === 'string'
        ? quotaRaw
        : JSON.stringify(quotaRaw)

  const cleanEmail = str(body.email ?? body.Email, 150).toLowerCase()
  const rawPassword = typeof body.password === 'string' ? body.password : typeof body.Password === 'string' ? body.Password : ''
  if (cleanEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
    return NextResponse.json({ success: false, message: 'Enter a valid doctor email address' }, { status: 400 })
  }
  if (rawPassword.trim() && rawPassword.trim().length < 6) {
    return NextResponse.json(
      { success: false, message: 'Password must be at least 6 characters' },
      { status: 400 }
    )
  }

  const existingTele = await prisma.$queryRawUnsafe<Array<{ legacy_doctor_id: number | null }>>(
    `SELECT legacy_doctor_id FROM telemedicine_doctors WHERE id = $1 LIMIT 1`,
    id
  )
  const linkedLegacyId = existingTele[0]?.legacy_doctor_id ?? null

  if (cleanEmail) {
    const [dupTele, dupDm] = await Promise.all([
      prisma.$queryRawUnsafe<Array<{ id: number }>>(
        `SELECT id FROM telemedicine_doctors WHERE lower(email) = $1 AND id <> $2 LIMIT 1`,
        cleanEmail,
        id
      ),
      prisma.$queryRawUnsafe<Array<{ DoctorId: number }>>(
        `SELECT "DoctorId" FROM doctormaster WHERE lower("Email") = $1 ${linkedLegacyId ? 'AND "DoctorId" <> $2' : ''} LIMIT 1`,
        ...(linkedLegacyId ? [cleanEmail, linkedLegacyId] : [cleanEmail])
      ),
    ])
    if (dupTele.length > 0 || dupDm.length > 0) {
      return NextResponse.json(
        { success: false, message: 'This email is already assigned to another doctor. Email must be unique.' },
        { status: 409 }
      )
    }
  }

  const hashedPassword = rawPassword.trim() ? await bcrypt.hash(rawPassword.trim(), 10) : null

  const values = {
    doctor_name: doctorName,
    qualification: str(body.qualification ?? body.Qualification, 500),
    department_id: Number.isFinite(departmentId) ? (departmentId as number) : null,
    department_name: str(body.department_name ?? body.Speciality, 150),
    on_call: str(body.on_call ?? body.OnCall, 20) || 'No',
    online_rate: num(body.online_rate ?? body.OnlineTeleRate),
    offline_rate: num(body.offline_rate ?? body.OfflineTeleRate),
    phone: str(body.phone ?? body.Phone, 50),
    email: cleanEmail,
    status,
    experience: str(body.experience, 100),
    area_of_expertise: str(body.area_of_expertise, 2000),
    max_daily_bookings:
      body.max_daily_bookings === '' ||
      body.max_daily_bookings === null ||
      body.max_daily_bookings === undefined ||
      body.max_daily_bookings === 'null' ||
      body.max_daily_bookings === 'undefined'
        ? null
        : Math.max(0, Math.trunc(num(body.max_daily_bookings))),
    booking_quota_config: quotaStr,
    telemedicine_schedule: scheduleStr,
  }

  // 1) Legacy source of truth (Vite portal).
  const legacy = await writeLegacyMysql(
    `UPDATE telemedicine_doctors
        SET doctor_name = ?, qualification = ?, department_id = ?, department_name = ?,
            on_call = ?, online_rate = ?, offline_rate = ?, phone = ?, email = ?,
            status = ?, experience = ?, area_of_expertise = ?,
            max_daily_bookings = ?, booking_quota_config = ?, telemedicine_schedule = ?
      WHERE id = ?`,
    [
      values.doctor_name,
      values.qualification,
      values.department_id,
      values.department_name,
      values.on_call,
      values.online_rate,
      values.offline_rate,
      values.phone,
      values.email,
      values.status,
      values.experience,
      values.area_of_expertise,
      values.max_daily_bookings,
      values.booking_quota_config,
      values.telemedicine_schedule,
      id,
    ]
  )

  if (photo) {
    await writeLegacyMysql(
      `UPDATE telemedicine_doctors SET photo = ?, profile_pic_status = 'Yes' WHERE id = ?`,
      [Buffer.from(await photo.arrayBuffer()), id]
    )
  }

  // 2) PostgreSQL read mirror used by this screen.
  try {
    await prisma.$executeRaw`
      UPDATE telemedicine_doctors
         SET doctor_name = ${values.doctor_name},
             qualification = ${values.qualification},
             department_id = ${values.department_id},
             department_name = ${values.department_name},
             on_call = ${values.on_call},
             online_rate = ${values.online_rate},
             offline_rate = ${values.offline_rate},
             phone = ${values.phone},
             email = ${values.email},
             status = ${values.status},
             experience = ${values.experience},
             area_of_expertise = ${values.area_of_expertise},
             max_daily_bookings = ${values.max_daily_bookings},
             booking_quota_config = ${values.booking_quota_config},
             telemedicine_schedule = ${values.telemedicine_schedule}
       WHERE id = ${id}
    `
    if (hashedPassword) {
      await prisma.$executeRaw`
        UPDATE telemedicine_doctors SET password = ${hashedPassword}, updated_at = NOW() WHERE id = ${id}
      `
    }
    if (linkedLegacyId) {
      await prisma.$executeRawUnsafe(
        `UPDATE doctormaster
            SET "Doctor" = $1,
                "Qualification" = $2,
                "Phone" = $3,
                "Email" = COALESCE(NULLIF($4, ''), "Email"),
                "OnlineTeleRate" = $5,
                "OfflineTeleRate" = $6,
                "Status" = $7
                ${hashedPassword ? ', "Password" = $9' : ''}
          WHERE "DoctorId" = $8`,
        ...(hashedPassword
          ? [
              values.doctor_name,
              values.qualification,
              values.phone || null,
              values.email,
              values.online_rate,
              values.offline_rate,
              values.status,
              linkedLegacyId,
              hashedPassword,
            ]
          : [
              values.doctor_name,
              values.qualification,
              values.phone || null,
              values.email,
              values.online_rate,
              values.offline_rate,
              values.status,
              linkedLegacyId,
            ])
      ).catch(() => {})
    }
    if (photo) {
      const buf = Buffer.from(await photo.arrayBuffer())
      const uploaded = await uploadBuffer(
        buf,
        'hospital_doctors',
        `telemedicine_doc_${session.hospitalId ?? 0}_${id}_${Date.now()}`,
        session.hospitalId ?? null
      ).catch(() => null)
      if (uploaded?.secure_url) {
        await prisma.$executeRawUnsafe(
          `UPDATE telemedicine_doctors SET photo_url = $1, profile_pic_status = 'Yes', updated_at = NOW() WHERE id = $2`,
          uploaded.secure_url,
          id
        ).catch(() => {})
      } else {
        await prisma.$executeRaw`
          UPDATE telemedicine_doctors SET profile_pic_status = 'Yes' WHERE id = ${id}
        `
      }
    }
  } catch (e) {
    return NextResponse.json(
      {
        success: false,
        message: 'Legacy doctor was updated, but the PostgreSQL mirror refresh failed.',
        error: e instanceof Error ? e.message : 'Mirror update failed',
      },
      { status: 500 }
    )
  }

  return NextResponse.json({
    success: true,
    message: legacy.written
      ? 'Doctor profile updated'
      : legacy.message || 'Doctor profile updated in PostgreSQL only',
    warning: legacy.written ? null : legacy.message,
  })
}
