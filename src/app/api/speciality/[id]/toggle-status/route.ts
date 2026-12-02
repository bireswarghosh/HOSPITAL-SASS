import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { toSpecialityRow } from '@/lib/speciality-input'

const SELECT = { SpecialityId: true, Speciality: true, Code: true, OT: true, Active: true } as const

/**
 * Port of legacy `PATCH /speciality/:id/toggle-status`.
 *
 * The legacy model expressed the flip as `Active = 1 - Active`, which
 * null-safety relies on `Active` never being NULL. It is not NULL today — 44
 * active, 15 inactive, none NULL — but the column is nullable with a default,
 * so a row inserted outside the app could carry NULL and `1 - NULL` would
 * quietly set the row to NULL, which neither list endpoint returns. Deriving the
 * next value in JS from the actual row pins the result to 0 or 1.
 */
export async function PATCH(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const specialityId = Number(id)
  if (!Number.isInteger(specialityId) || specialityId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid speciality id' }, { status: 400 })
  }

  const current = await prisma.speciality.findUnique({ where: { hospital_id: session.hospitalId, SpecialityId: specialityId }, select: SELECT })
  if (!current) {
    return NextResponse.json({ success: false, message: 'Speciality not found' }, { status: 404 })
  }

  const nextActive = current.Active === 1 ? 0 : 1
  const row = await prisma.speciality.update({ where: { hospital_id: session.hospitalId, SpecialityId: specialityId },
    data: { Active: nextActive },
    select: SELECT,
  })

  return NextResponse.json({
    success: true,
    message: `Speciality ${nextActive === 1 ? 'activated' : 'deactivated'} successfully`,
    data: toSpecialityRow(row),
  })
}
