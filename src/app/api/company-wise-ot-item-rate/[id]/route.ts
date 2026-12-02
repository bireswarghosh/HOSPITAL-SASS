import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id: rawId } = await params
  const id = parseInt(rawId, 10)
  const existingRows = await prisma.$queryRawUnsafe<{ CashlessId: number | null; OtItemId: number | null; Rate: number | null }[]>(
    `SELECT "CashlessId", "OtItemId", "Rate" FROM companywiseotitemrate WHERE "Id" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
    id,
    session.hospitalId
  )
  if (existingRows.length === 0) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }
  const existing = existingRows[0]
  const b = (await request.json().catch(() => null)) ?? {}
  const CashlessId = b.cashlessId !== undefined ? parseInt(String(b.cashlessId), 10) : existing.CashlessId
  const OtItemId = b.otItemId !== undefined ? parseInt(String(b.otItemId), 10) : existing.OtItemId
  const Rate = b.rate !== undefined ? Number(b.rate) : existing.Rate
  if (!CashlessId || !OtItemId || Number.isNaN(Rate)) {
    return NextResponse.json({ success: false, error: 'Valid cashlessId, otItemId, rate are required' }, { status: 400 })
  }
  await prisma.$executeRawUnsafe(
    `UPDATE companywiseotitemrate SET "CashlessId" = $1, "OtItemId" = $2, "Rate" = $3 WHERE "Id" = $4 AND "hospital_id" = $5::integer`,
    CashlessId,
    OtItemId,
    Rate,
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
    `DELETE FROM companywiseotitemrate WHERE "Id" = $1 AND "hospital_id" = $2::integer RETURNING "Id"`,
    id,
    session.hospitalId
  )
  if (deleted.length === 0) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, message: 'Deleted successfully' })
}