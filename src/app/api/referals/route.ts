import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.$queryRawUnsafe(
    `SELECT r."ReferalId", r."Referal", r."PhoneNo", r."MExecutiveId", me."MExecutive"
     FROM referal r
     LEFT JOIN mexecutive me ON r."MExecutiveId" = me."MExecutiveId"
     WHERE r."hospital_id" = $1::integer
     ORDER BY r."ReferalId" ASC`,
    session.hospitalId
  )
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const b = (await request.json().catch(() => null)) ?? {}
  const Referal = String(b.referal ?? b.Referal ?? '').trim()
  const PhoneNo = String(b.phoneNo ?? b.PhoneNo ?? '').trim()
  const MExecutiveId = b.mexecutiveId !== undefined && b.mexecutiveId !== '' && b.mexecutiveId !== null ? parseInt(String(b.mexecutiveId), 10) : null
  if (!Referal) {
    return NextResponse.json({ success: false, error: 'Referal name is required' }, { status: 400 })
  }
  const created = await prisma.$queryRawUnsafe<{ ReferalId: number }[]>(
    `INSERT INTO referal ("ReferalId", "Referal", "PhoneNo", "MExecutiveId", "hospital_id")
     VALUES ((SELECT COALESCE(MAX("ReferalId"), 0) + 1 FROM referal WHERE "hospital_id" = $4::integer), $1, $2, $3, $4::integer)
     RETURNING "ReferalId"`,
    Referal,
    PhoneNo,
    MExecutiveId,
    session.hospitalId
  )
  return NextResponse.json({ success: true, message: 'Referal created successfully', id: created[0].ReferalId }, { status: 201 })
}