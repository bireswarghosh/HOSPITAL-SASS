import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type ImportDoctorRow = {
  doctor_name?: unknown
  qualification?: unknown
  department_name?: unknown
  online_rate?: unknown
  offline_rate?: unknown
  on_call?: unknown
  phone?: unknown
  email?: unknown
  experience?: unknown
  area_of_expertise?: unknown
  status?: unknown
}

const DEFAULT_SCHEDULE = JSON.stringify({
  online: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((day) => ({
    day,
    slots: [{ startTime: '09:00 AM', endTime: '11:00 AM' }],
  })),
  offline: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((day) => ({
    day,
    slots: [{ startTime: '05:00 PM', endTime: '08:00 PM' }],
  })),
})

/**
 * `POST /api/telemedicine/doctors/bulk-import` — bulk-import doctors from
 * parsed Excel/CSV rows into `telemedicine_doctors` scoped to `hospital_id`.
 * Automatically creates any missing `telemedicine_departments` rows for this hospital.
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  let body: { doctors?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  if (!Array.isArray(body.doctors) || body.doctors.length === 0) {
    return NextResponse.json({ success: false, message: 'No doctor rows provided' }, { status: 400 })
  }

  let inserted = 0
  let skipped = 0
  const errors: string[] = []

  try {
    const [maxRow] = await prisma.$queryRaw<Array<{ max_id: number }>>`
      SELECT COALESCE(MAX(id), 0)::int AS max_id FROM telemedicine_doctors
    `
    const [slRow] = await prisma.$queryRaw<Array<{ max_sl: number }>>`
      SELECT COALESCE(MAX(sl_no), 0)::int AS max_sl FROM telemedicine_doctors
    `
    let nextId = Number(maxRow?.max_id ?? 0) + 1
    let nextSl = Number(slRow?.max_sl ?? 0) + 1

    for (const raw of body.doctors as ImportDoctorRow[]) {
      const doctorName = typeof raw.doctor_name === 'string' ? raw.doctor_name.trim().slice(0, 255) : ''
      if (!doctorName) {
        skipped++
        continue
      }

      const deptName =
        typeof raw.department_name === 'string' && raw.department_name.trim()
          ? raw.department_name.trim().slice(0, 150)
          : 'General Medicine'

      // Ensure department exists for this hospital
      let deptId: number | null = null
      const existingDept = await prisma.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM telemedicine_departments
         WHERE LOWER(department_name) = LOWER(${deptName})
           AND (hospital_id = ${session.hospitalId} OR hospital_id IS NULL)
         LIMIT 1
      `
      if (existingDept[0]) {
        deptId = existingDept[0].id
      } else {
        const createdDept = await prisma.$queryRaw<Array<{ id: number }>>`
          INSERT INTO telemedicine_departments (department_name, hospital_id, is_active, "createdAt", "updatedAt")
          VALUES (${deptName}, ${session.hospitalId}, 1, NOW(), NOW())
          RETURNING id
        `
        deptId = createdDept[0]?.id ?? null
      }

      const onlineRate = Number.isFinite(Number(raw.online_rate)) ? Number(raw.online_rate) : 0
      const offlineRate = Number.isFinite(Number(raw.offline_rate)) ? Number(raw.offline_rate) : 0
      const onCall = typeof raw.on_call === 'string' && raw.on_call.trim() ? raw.on_call.trim().slice(0, 20) : 'No'
      const qualification = typeof raw.qualification === 'string' ? raw.qualification.trim().slice(0, 500) : null
      const phone = typeof raw.phone === 'string' ? raw.phone.trim().slice(0, 50) : null
      const email = typeof raw.email === 'string' ? raw.email.trim().slice(0, 150) : null
      const experience = typeof raw.experience === 'string' ? raw.experience.trim().slice(0, 100) : null
      const areaOfExpertise = typeof raw.area_of_expertise === 'string' ? raw.area_of_expertise.trim().slice(0, 2000) : null
      const status = typeof raw.status === 'string' && raw.status.trim().toLowerCase() === 'off' ? 'off' : 'on'

      try {
        const dm = await prisma.$queryRaw<Array<{ DoctorId: number }>>`
          INSERT INTO doctormaster ("Doctor", "Qualification", "IndoorRate", hospital_id)
          VALUES (${doctorName}, ${qualification}, ${offlineRate || onlineRate || 0}, ${session.hospitalId})
          RETURNING "DoctorId"
        `
        const linkedDoctorId = dm[0]?.DoctorId ?? null
        await prisma.$executeRaw`
          INSERT INTO telemedicine_doctors
            (id, sl_no, doctor_name, qualification, department_id, department_name, on_call,
             profile_pic_status, online_rate, offline_rate, status, email, phone,
             telemedicine_schedule, experience, area_of_expertise, legacy_doctor_id, created_at, updated_at, hospital_id)
          VALUES
            (${nextId}, ${nextSl}, ${doctorName}, ${qualification}, ${deptId}, ${deptName}, ${onCall},
             'No', ${onlineRate}, ${offlineRate}, ${status}, ${email}, ${phone},
             ${DEFAULT_SCHEDULE}, ${experience}, ${areaOfExpertise}, ${linkedDoctorId}, NOW(), NOW(), ${session.hospitalId})
        `
        nextId++
        nextSl++
        inserted++
      } catch (err) {
        skipped++
        errors.push(`${doctorName}: ${err instanceof Error ? err.message : 'Insert failed'}`)
      }
    }

    return NextResponse.json({
      success: true,
      inserted,
      skipped,
      errors: errors.slice(0, 10),
      message: `Imported ${inserted} doctor(s)${skipped ? `, skipped ${skipped}` : ''}`,
    })
  } catch (e) {
    console.error('bulk-import doctors error:', e)
    return NextResponse.json({ success: false, message: 'Bulk import failed' }, { status: 500 })
  }
}
