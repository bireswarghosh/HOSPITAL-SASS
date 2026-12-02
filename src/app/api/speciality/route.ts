import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { validateSpecialityInput, toSpecialityRow } from '@/lib/speciality-input'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const includeInactive = searchParams.get('includeInactive') === 'true'

  // Legacy's screen had two endpoints: `/speciality` returned `Active = 1` and
  // `/speciality/inactive` returned `Active = 0`, and the "Show Inactive"
  // button swapped between them, so the list showed one set or the other -
  // never both. This Next port serves both from one route, so `active=0` is
  // added for the inactive-only case. `includeInactive=true` (all rows) was
  // already used by /doctor, DoctorList, active-doctors and visit_entry and
  // keeps its meaning.
  const activeParam = searchParams.get('active')
  const activeFilter = activeParam === '0' ? { Active: 0 } : activeParam === '1' ? { Active: 1 } : null

  const data = await prisma.speciality.findMany({
    where: activeFilter ?? (includeInactive ? {} : { Active: 1 }),
    orderBy: { Speciality: 'asc' },
  })

  return NextResponse.json({ success: true, count: data.length, total: data.length, data })
}

/**
 * Port of legacy `POST /speciality` (routes/OPD/speciality.router.js).
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy validated the name at 1-50 characters with express-validator but
 *    every failure in the controller collapsed to a bare 500 "Internal server
 *    error", so a duplicate or over-long name came back as a server fault. The
 *    shared `validateSpecialityInput` returns the real reason as a 400.
 * 2. Legacy let the same name be added twice. 9,093 doctors already reference
 *    specialities and the table has near-duplicate rows, so this is left alone
 *    rather than introducing a constraint the existing data would violate.
 * 3. New rows are `Active = 1`, the column default, so they land on the list
 *    the screen opens with.
 * 4. `Code` is stored as NULL when blank, matching the 53 of 59 existing rows,
 *    rather than as an empty string. Legacy's `Code || null` did the same.
 */
export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const parsed = validateSpecialityInput(body)
  if (!parsed.ok) {
    return NextResponse.json({ success: false, message: 'Validation error', errors: parsed.errors }, { status: 400 })
  }

  const created = await prisma.speciality.create({ data: { hospital_id: session.hospitalId, ...parsed.data, Active: 1 },
    select: { SpecialityId: true, Speciality: true, Code: true, OT: true, Active: true },
  })

  return NextResponse.json(
    { success: true, message: 'Speciality created successfully', data: toSpecialityRow(created) },
    { status: 201 }
  )
}
