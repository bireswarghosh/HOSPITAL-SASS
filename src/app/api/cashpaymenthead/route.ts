import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  try {
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT "CashPaymentHeadId", "CashPaymentHead", "doctorId", "doctorY"
       FROM cashpaymenthead
       WHERE "hospital_id" = $1::integer
       ORDER BY "CashPaymentHeadId" ASC`,
      session.hospitalId
    )
    return NextResponse.json({ success: true, data: rows, total: rows.length })
  } catch (e) {
    console.error('cashpaymenthead list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const name = (body?.CashPaymentHead ?? '').toString().trim()
  if (!name) {
    return NextResponse.json({ success: false, message: 'CashPaymentHead required' }, { status: 400 })
  }

  try {
    const duplicate = await prisma.$queryRawUnsafe<{ CashPaymentHeadId: number }[]>(
      `SELECT "CashPaymentHeadId" FROM cashpaymenthead
       WHERE LOWER(BTRIM("CashPaymentHead")) = LOWER($1) AND "hospital_id" = $2::integer`,
      name,
      session.hospitalId
    )
    if (duplicate.length) {
      return NextResponse.json(
        { success: false, message: `Cash payment head "${name}" already exists` },
        { status: 409 }
      )
    }

    // The table has no sequence/default, so allocate MAX+1 inside the txn.
    const row = await prisma.$transaction(async (tx) => {
      const [max] = await tx.$queryRawUnsafe<{ max: number | null }[]>(
        `SELECT COALESCE(MAX("CashPaymentHeadId"), 0)::int AS max FROM cashpaymenthead`
      )
      const nid = (max?.max ?? 0) + 1
      return tx.$queryRawUnsafe<Record<string, unknown>[]>(
        `INSERT INTO cashpaymenthead ("CashPaymentHeadId", "CashPaymentHead", "doctorId", "doctorY", "hospital_id")
         VALUES ($1::integer, $2, $3::integer, $4::integer, $5::integer)
         RETURNING *`,
        nid,
        name,
        normalizeDoctorId(body?.doctorId),
        normalizeDoctorY(body?.doctorY),
        session.hospitalId
      )
    })

    return NextResponse.json(
      { success: true, data: row[0], message: 'Cash payment head created successfully' },
      { status: 201 }
    )
  } catch (e) {
    console.error('cashpaymenthead create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/** 0 and "" both mean "no doctor"; the column stores NULL for that. */
function normalizeDoctorId(v: unknown): number | null {
  if (v === null || v === undefined || v === '' || v === '0' || v === 0) return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

function normalizeDoctorY(v: unknown): number {
  return Number(v) === 1 ? 1 : 0
}
