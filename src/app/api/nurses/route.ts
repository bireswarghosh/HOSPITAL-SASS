import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type NurseRow = {
  NurseId: number
  Nurse: string | null
  Add1: string | null
  phone_number: string | null
  qualification: string | null
  specialization: string | null
  experience: number | null
  shift: string | null
  status: string | null
  photo_url: string | null
  rating: number | null
}

const SELECT_COLUMNS = `
  id AS "NurseId",
  nurse_name AS "Nurse",
  address AS "Add1",
  phone_number,
  qualification,
  specialization,
  experience_years AS experience,
  shift_preference AS shift,
  status,
  photo_url,
  COALESCE(rating, 5.0)::float8 AS rating
`

/**
 * `GET /api/nurses` — caregivers from the SAME table the Vite nursing portal
 * uses (`appointment_booking_app_nurses`), not the legacy `nurse` master.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const sp = request.nextUrl.searchParams
  const q = (sp.get('q') ?? sp.get('search') ?? '').trim()
  const limit = Math.min(1000, Math.max(1, Number(sp.get('limit')) || 200))

  try {
    const rows = q
      ? await prisma.$queryRawUnsafe<NurseRow[]>(
          `SELECT ${SELECT_COLUMNS}
             FROM appointment_booking_app_nurses
            WHERE is_active = 1
              AND (nurse_name ILIKE $1 OR phone_number ILIKE $1
                   OR qualification ILIKE $1 OR specialization ILIKE $1)
            ORDER BY id DESC LIMIT $2`,
          `%${q}%`,
          limit
        )
      : await prisma.$queryRawUnsafe<NurseRow[]>(
          `SELECT ${SELECT_COLUMNS}
             FROM appointment_booking_app_nurses
            WHERE is_active = 1
            ORDER BY id DESC LIMIT $1`,
          limit
        )
    return NextResponse.json({ success: true, data: rows })
  } catch (e) {
    console.error('Nurse list error:', e)
    return NextResponse.json({ success: false, message: 'Failed to load nurses' }, { status: 500 })
  }
}

/** `POST /api/nurses` — register a caregiver in the nursing portal table. */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const name = String(body?.Nurse ?? body?.nurse_name ?? '').trim()
    const phone = String(body?.phone_number ?? body?.phone ?? '').trim()
    if (!name) {
      return NextResponse.json({ success: false, message: 'Nurse name is required' }, { status: 400 })
    }
    const experience =
      body?.experience === '' || body?.experience === null || body?.experience === undefined
        ? 3
        : Math.max(0, Math.trunc(Number(body.experience) || 0))
    const shift = String(body?.shift ?? body?.shift_preference ?? '24 Hours')
    const status = String(body?.status ?? 'available')

    const rows = await prisma.$queryRawUnsafe<NurseRow[]>(
      `INSERT INTO appointment_booking_app_nurses
        (nurse_name, phone_number, qualification, specialization, experience_years,
         shift_preference, status, address, rating, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,1)
       RETURNING ${SELECT_COLUMNS.replace(/id AS "NurseId"/, 'id AS "NurseId"')}`,
      name.slice(0, 100),
      phone.slice(0, 20) || null,
      String(body?.qualification ?? '').slice(0, 100) || null,
      String(body?.specialization ?? '').slice(0, 100) || null,
      experience,
      shift.slice(0, 20),
      status.slice(0, 20),
      String(body?.Add1 ?? body?.address ?? '') || null,
      Math.min(5, Math.max(0, Number(body?.rating ?? 5) || 5))
    )
    return NextResponse.json({ success: true, message: 'Nurse registered', data: rows[0] }, { status: 201 })
  } catch (e) {
    console.error('Nurse create error:', e)
    return NextResponse.json({ success: false, message: 'Failed to register nurse' }, { status: 500 })
  }
}
