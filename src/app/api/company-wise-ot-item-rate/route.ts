import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const cashlessId = new URL(request.url).searchParams.get('cashlessId')
  const where = cashlessId
    ? ' WHERE coir."CashlessId" = $1 AND coir."hospital_id" = $2::integer'
    : ' WHERE coir."hospital_id" = $1::integer'
  const params = cashlessId ? [parseInt(cashlessId, 10), session.hospitalId] : [session.hospitalId]
  const sql = `
    SELECT coir."Id" as id,
           coir."CashlessId",
           coir."OtItemId" as ot_item_id,
           coir."Rate" as rate,
           coir."CreatedAt",
           c."Cashless" as company_name,
           oi."OtItem",
           oi."Rate" as ot_item_default_rate,
           oc."OtCategory"
    FROM companywiseotitemrate coir
    LEFT JOIN cashless c ON coir."CashlessId" = c."CashlessId"
    LEFT JOIN otitem oi ON coir."OtItemId" = oi."OtItemId"
    LEFT JOIN otcategory oc ON oi."OtCategoryId" = oc."OtCategoryId"
    ${where}
    ORDER BY coir."Id" DESC
  `
  const rows = await prisma.$queryRawUnsafe(sql, ...params)
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const b = (await request.json().catch(() => null)) ?? {}
  const CashlessId = parseInt(String(b.cashlessId), 10)
  const OtItemId = parseInt(String(b.otItemId), 10)
  const Rate = Number(b.rate)
  if (!CashlessId || !OtItemId || Number.isNaN(Rate)) {
    return NextResponse.json({ success: false, error: 'cashlessId, otItemId, rate are required' }, { status: 400 })
  }
  const existing = await prisma.$queryRawUnsafe<{ Id: number }[]>(
    `SELECT "Id" FROM companywiseotitemrate WHERE "CashlessId" = $1 AND "OtItemId" = $2 AND "hospital_id" = $3::integer LIMIT 1`,
    CashlessId,
    OtItemId,
    session.hospitalId
  )
  if (existing.length > 0) {
    await prisma.$executeRawUnsafe(`UPDATE companywiseotitemrate SET "Rate" = $1 WHERE "Id" = $2 AND "hospital_id" = $3::integer`, Rate, existing[0].Id, session.hospitalId)
    return NextResponse.json({ success: true, message: 'Updated successfully', id: existing[0].Id })
  }
  const created = await prisma.$queryRawUnsafe<{ Id: number }[]>(
    `INSERT INTO companywiseotitemrate ("CashlessId", "OtItemId", "Rate", "hospital_id") VALUES ($1, $2, $3, $4::integer) RETURNING "Id"`,
    CashlessId,
    OtItemId,
    Rate,
    session.hospitalId
  )
  return NextResponse.json({ success: true, message: 'Created successfully', id: created[0].Id }, { status: 201 })
}