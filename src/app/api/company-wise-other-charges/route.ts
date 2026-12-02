import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const cashlessId = new URL(request.url).searchParams.get('cashlessId')
  const where = cashlessId
    ? ' WHERE cwoc."CashlessId" = $1 AND cwoc."hospital_id" = $2::integer'
    : ' WHERE cwoc."hospital_id" = $1::integer'
  const params = cashlessId ? [parseInt(cashlessId, 10), session.hospitalId] : [session.hospitalId]
  const sql = `
    SELECT cwoc."Id" as id,
           cwoc."CashlessId",
           cwoc."OtherChargesId" as other_charges_id,
           cwoc."Rate" as rate,
           cwoc."ICU" as icu,
           cwoc."CAB" as cab,
           cwoc."SUIT" as suit,
           cwoc."CreatedAt",
           c."Cashless" as company_name,
           oc."OtherCharges",
           oc."Rate" as other_charges_default_rate,
           oc."ICU" as default_icu,
           oc."CAB" as default_cab,
           oc."SUIT" as default_suit
    FROM companywiseothercharges cwoc
    LEFT JOIN cashless c ON cwoc."CashlessId" = c."CashlessId"
    LEFT JOIN othercharges oc ON cwoc."OtherChargesId" = oc."OtherChargesId"
    ${where}
    ORDER BY cwoc."Id" DESC
  `
  const rows = await prisma.$queryRawUnsafe(sql, ...params)
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const b = (await request.json().catch(() => null)) ?? {}
  const CashlessId = parseInt(String(b.cashlessId), 10)
  const OtherChargesId = parseInt(String(b.otherChargesId), 10)
  const Rate = Number(b.rate ?? 0)
  const ICU = Number(b.icu ?? 0)
  const CAB = Number(b.cab ?? 0)
  const SUIT = Number(b.suit ?? 0)
  if (!CashlessId || !OtherChargesId || Number.isNaN(Rate) || Number.isNaN(ICU) || Number.isNaN(CAB) || Number.isNaN(SUIT)) {
    return NextResponse.json({ success: false, error: 'cashlessId, otherChargesId, rate, icu, cab, suit are required' }, { status: 400 })
  }
  const existing = await prisma.$queryRawUnsafe<{ Id: number }[]>(
    `SELECT "Id" FROM companywiseothercharges WHERE "CashlessId" = $1 AND "OtherChargesId" = $2 AND "hospital_id" = $3::integer LIMIT 1`,
    CashlessId,
    OtherChargesId,
    session.hospitalId
  )
  if (existing.length > 0) {
    await prisma.$executeRawUnsafe(
      `UPDATE companywiseothercharges SET "Rate" = $1, "ICU" = $2, "CAB" = $3, "SUIT" = $4 WHERE "Id" = $5 AND "hospital_id" = $6::integer`,
      Rate,
      ICU,
      CAB,
      SUIT,
      existing[0].Id,
      session.hospitalId
    )
    return NextResponse.json({ success: true, message: 'Updated successfully', id: existing[0].Id })
  }
  const created = await prisma.$queryRawUnsafe<{ Id: number }[]>(
    `INSERT INTO companywiseothercharges ("CashlessId", "OtherChargesId", "Rate", "ICU", "CAB", "SUIT", "hospital_id") VALUES ($1, $2, $3, $4, $5, $6, $7::integer) RETURNING "Id"`,
    CashlessId,
    OtherChargesId,
    Rate,
    ICU,
    CAB,
    SUIT,
    session.hospitalId
  )
  return NextResponse.json({ success: true, message: 'Created successfully', id: created[0].Id }, { status: 201 })
}