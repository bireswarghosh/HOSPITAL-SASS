import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { cashPaymentTransCount } from '@/lib/cash-payment-head-fields'

type Ctx = { params: Promise<{ id: string }> }

export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const nid = Number(id)
  if (!Number.isInteger(nid)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const name = (body?.CashPaymentHead ?? '').toString().trim()
  if (!name) {
    return NextResponse.json({ success: false, message: 'CashPaymentHead required' }, { status: 400 })
  }

  const existing = (await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM cashpaymenthead WHERE "CashPaymentHeadId" = $1::integer AND "hospital_id" = $2::integer`,
    nid,
    session.hospitalId
  )) ?? []
  if (!existing.length) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }

  const duplicate = await prisma.$queryRawUnsafe<{ CashPaymentHeadId: number }[]>(
    `SELECT "CashPaymentHeadId" FROM cashpaymenthead
     WHERE LOWER(BTRIM("CashPaymentHead")) = LOWER($1) AND "CashPaymentHeadId" <> $2::integer AND "hospital_id" = $3::integer`,
    name,
    nid,
    session.hospitalId
  )
  if (duplicate.length) {
    return NextResponse.json(
      { success: false, message: `Cash payment head "${name}" already exists` },
      { status: 409 }
    )
  }

  // doctorId/doctorY are only touched when the client actually sends them, so
  // a rename cannot silently drop the doctor link.
  await prisma.$executeRawUnsafe(
    `UPDATE cashpaymenthead
     SET "CashPaymentHead" = $1,
         "doctorId" = CASE WHEN $2::boolean THEN $3::integer ELSE "doctorId" END,
         "doctorY"  = CASE WHEN $2::boolean THEN $4::integer ELSE "doctorY" END
     WHERE "CashPaymentHeadId" = $5::integer AND "hospital_id" = $6::integer`,
    name,
    body?.doctorId !== undefined || body?.doctorY !== undefined,
    normalizeDoctorId(body?.doctorId),
    normalizeDoctorY(body?.doctorY),
    nid,
    session.hospitalId
  )

  const updated = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM cashpaymenthead WHERE "CashPaymentHeadId" = $1::integer AND "hospital_id" = $2::integer`,
    nid,
    session.hospitalId
  )
  return NextResponse.json({ success: true, data: updated[0] })
}

/** 0 and "" both mean "no doctor"; the column stores NULL for that. */
function normalizeDoctorId(v: unknown): number | null {
  if (v === null || v === undefined || v === '' || v === '0' || v === 0) return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

function normalizeDoctorY(v: unknown): number {
  const n = Number(v)
  return n === 1 ? 1 : 0
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const nid = Number(id)
  if (!Number.isInteger(nid)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  const existing = (await prisma.$queryRawUnsafe<{ CashPaymentHeadId: number; CashPaymentHead: string | null }[]>(
    `SELECT "CashPaymentHeadId", "CashPaymentHead" FROM cashpaymenthead WHERE "CashPaymentHeadId" = $1::integer AND "hospital_id" = $2::integer`,
    nid,
    session.hospitalId
  )) ?? []
  if (!existing.length) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }

  // cashpaymenttrans holds real money transactions keyed on this head and has
  // no foreign key, so an unguarded delete would detach thousands of postings.
  const used = await cashPaymentTransCount(nid, session.hospitalId)
  if (used > 0) {
    return NextResponse.json(
      {
        success: false,
        message: `"${existing[0].CashPaymentHead}" is used by ${used} cash payment transaction(s). Reassign them before deleting it.`,
        references: { cashpaymenttrans: used },
      },
      { status: 409 }
    )
  }

  await prisma.$executeRawUnsafe(
    `DELETE FROM cashpaymenthead WHERE "CashPaymentHeadId" = $1::integer AND "hospital_id" = $2::integer`,
    nid,
    session.hospitalId
  )
  return NextResponse.json({ success: true, message: 'Cash payment head deleted successfully' })
}
