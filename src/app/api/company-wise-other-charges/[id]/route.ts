import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id: rawId } = await params
  const id = parseInt(rawId, 10)
  const existingRows = await prisma.$queryRawUnsafe<{ CashlessId: number | null; OtherChargesId: number | null; Rate: number | null; ICU: number | null; CAB: number | null; SUIT: number | null }[]>(
    `SELECT "CashlessId", "OtherChargesId", "Rate", "ICU", "CAB", "SUIT" FROM companywiseothercharges WHERE "Id" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
    id,
    session.hospitalId
  )
  if (existingRows.length === 0) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }
  const existing = existingRows[0]
  const b = (await request.json().catch(() => null)) ?? {}
  const CashlessId = b.cashlessId !== undefined ? parseInt(String(b.cashlessId), 10) : existing.CashlessId
  const OtherChargesId = b.otherChargesId !== undefined ? parseInt(String(b.otherChargesId), 10) : existing.OtherChargesId
  const Rate = b.rate !== undefined ? Number(b.rate) : existing.Rate
  const ICU = b.icu !== undefined ? Number(b.icu) : existing.ICU
  const CAB = b.cab !== undefined ? Number(b.cab) : existing.CAB
  const SUIT = b.suit !== undefined ? Number(b.suit) : existing.SUIT
  if (!CashlessId || !OtherChargesId || Number.isNaN(Rate) || Number.isNaN(ICU) || Number.isNaN(CAB) || Number.isNaN(SUIT)) {
    return NextResponse.json({ success: false, error: 'Valid cashlessId, otherChargesId, rate, icu, cab, suit are required' }, { status: 400 })
  }
  await prisma.$executeRawUnsafe(
    `UPDATE companywiseothercharges SET "CashlessId" = $1, "OtherChargesId" = $2, "Rate" = $3, "ICU" = $4, "CAB" = $5, "SUIT" = $6 WHERE "Id" = $7 AND "hospital_id" = $8::integer`,
    CashlessId,
    OtherChargesId,
    Rate,
    ICU,
    CAB,
    SUIT,
    id,
    session.hospitalId
  )
  return NextResponse.json({ success: true, message: 'Updated successfully' })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id: rawId } = await params
  const id = parseInt(rawId, 10)
  if (Number.isNaN(id)) {
    return NextResponse.json({ success: false, error: 'Valid id is required' }, { status: 400 })
  }
  const deleted = await prisma.$queryRawUnsafe<{ Id: number }[]>(
    `DELETE FROM companywiseothercharges WHERE "Id" = $1 AND "hospital_id" = $2::integer RETURNING "Id"`,
    id,
    session.hospitalId
  )
  if (deleted.length === 0) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, message: 'Deleted successfully' })
}