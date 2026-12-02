import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { validateSpecialityInput, toSpecialityRow } from '@/lib/speciality-input'

const SELECT = { SpecialityId: true, Speciality: true, Code: true, OT: true, Active: true } as const

function parseId(raw: string): number | null {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

/**
 * Port of legacy `GET /speciality/:id`.
 *
 * Legacy had no `await` on `db.query` in this path, so `rows[0]` was a
 * `Promise` and the controller serialised a promise-shaped object on success or
 * produced an unhandled rejection on 404. The lookup is awaited here and a
 * missing row is a 404.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const specialityId = parseId(id)
  if (specialityId === null) {
    return NextResponse.json({ success: false, message: 'Invalid speciality id' }, { status: 400 })
  }

  const row = await prisma.speciality.findUnique({ where: { hospital_id: session.hospitalId, SpecialityId: specialityId }, select: SELECT })
  if (!row) {
    return NextResponse.json({ success: false, message: 'Speciality not found' }, { status: 404 })
  }

  return NextResponse.json({ success: true, data: toSpecialityRow(row) })
}

/**
 * Port of legacy `PUT /speciality/:id`.
 *
 * `updateSpeciality` in the legacy model writes only `Speciality`, `Code` and
 * `OT` — it never touches `Active`, so editing an inactive row keeps it
 * inactive. Preserved here; status changes go through toggle-status.
 */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const specialityId = parseId(id)
  if (specialityId === null) {
    return NextResponse.json({ success: false, message: 'Invalid speciality id' }, { status: 400 })
  }

  const exists = await prisma.speciality.findUnique({ where: { hospital_id: session.hospitalId, SpecialityId: specialityId }, select: { SpecialityId: true } })
  if (!exists) {
    return NextResponse.json({ success: false, message: 'Speciality not found' }, { status: 404 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const parsed = validateSpecialityInput(body)
  if (!parsed.ok) {
    return NextResponse.json({ success: false, message: 'Validation error', errors: parsed.errors }, { status: 400 })
  }

  const row = await prisma.speciality.update({ where: { hospital_id: session.hospitalId, SpecialityId: specialityId },
    data: parsed.data,
    select: SELECT,
  })

  return NextResponse.json({
    success: true,
    message: 'Speciality updated successfully',
    data: toSpecialityRow(row),
  })
}

/**
 * Port of legacy `DELETE /speciality/:id`.
 *
 * Note this is a soft delete. The legacy model's `deleteSpeciality` is
 * `UPDATE speciality SET Active = 0`, not a `DELETE`, and it reports success
 * even when zero rows match.
 *
 * That indirection is load-bearing: 9,093 doctors carry a `SpecialityId` and
 * the column is a plain int with no foreign key, so a real `DELETE` would leave
 * those doctors pointing at a specialitity that no longer exists and every one
 * of their name lookups would silently resolve to nothing. Soft delete is
 * therefore the faithful port, not a shortcut.
 *
 * The difference from legacy is that a non-existent id now returns 404 instead
 * of `success: true`.
 */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const specialityId = parseId(id)
  if (specialityId === null) {
    return NextResponse.json({ success: false, message: 'Invalid speciality id' }, { status: 400 })
  }

  const result = await prisma.speciality.updateMany({ where: { hospital_id: session.hospitalId, SpecialityId: specialityId },
    data: { Active: 0 },
  })
  if (result.count === 0) {
    return NextResponse.json({ success: false, message: 'Speciality not found' }, { status: 404 })
  }

  return NextResponse.json({
    success: true,
    message: 'Speciality deleted successfully',
    data: { SpecialityId: specialityId, Active: 0 },
  })
}
