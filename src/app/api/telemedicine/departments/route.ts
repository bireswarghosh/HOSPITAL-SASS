import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/telemedicine/departments` — list specialities / departments for
 * the caller's hospital (plus platform-shared rows where `hospital_id IS NULL`).
 */
export async function GET() {
  const session = await getSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const rows = await prisma.$queryRaw<
      Array<{ id: number; department_name: string; description: string | null; hospital_id: number | null }>
    >`
      SELECT id, department_name, description, hospital_id
        FROM telemedicine_departments
       WHERE (hospital_id = ${session.hospitalId} OR hospital_id IS NULL)
         AND COALESCE(is_active, 1) = 1
       ORDER BY department_name ASC
    `
    return NextResponse.json({ success: true, departments: rows })
  } catch (e) {
    console.error('GET telemedicine departments error:', e)
    return NextResponse.json({ success: false, message: 'Could not load departments' }, { status: 500 })
  }
}

/**
 * `POST /api/telemedicine/departments` — create a new speciality / department
 * for the caller's hospital (`hospital_id` scoped).
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  let body: { department_name?: unknown; description?: unknown; icon?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const departmentName = typeof body.department_name === 'string' ? body.department_name.trim().slice(0, 150) : ''
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 500) : null
  const icon = typeof body.icon === 'string' ? body.icon.trim().slice(0, 100) : null

  if (!departmentName) {
    return NextResponse.json({ success: false, message: 'Speciality / department name is required' }, { status: 400 })
  }

  try {
    const existing = await prisma.$queryRaw<Array<{ id: number; department_name: string }>>`
      SELECT id, department_name
        FROM telemedicine_departments
       WHERE LOWER(department_name) = LOWER(${departmentName})
         AND (hospital_id = ${session.hospitalId} OR hospital_id IS NULL)
       LIMIT 1
    `
    if (existing[0]) {
      return NextResponse.json({
        success: true,
        department: existing[0],
        message: 'Speciality already exists',
      })
    }

    const inserted = await prisma.$queryRaw<Array<{ id: number; department_name: string }>>`
      INSERT INTO telemedicine_departments (department_name, description, icon, hospital_id, is_active, "createdAt", "updatedAt")
      VALUES (${departmentName}, ${description}, ${icon}, ${session.hospitalId}, 1, NOW(), NOW())
      RETURNING id, department_name
    `
    return NextResponse.json(
      {
        success: true,
        department: inserted[0],
        message: `Speciality "${departmentName}" added`,
      },
      { status: 201 }
    )
  } catch (e) {
    console.error('POST telemedicine departments error:', e)
    return NextResponse.json({ success: false, message: 'Could not create speciality' }, { status: 500 })
  }
}
