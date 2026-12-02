import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status') ?? 'active'
  const where: Record<string, unknown> = { hospital_id: session.hospitalId }
  if (status === 'active') where.Active = 1
  else if (status === 'inactive') where.Active = 0
  const data = await prisma.otmaster.findMany({ where, orderBy: { OtMasterId: 'asc' } })
  return NextResponse.json({ success: true, data })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  const OtMaster = (body?.OtMaster ?? '').toString().trim()
  if (!OtMaster) return NextResponse.json({ success: false, error: 'OT Master name is required' }, { status: 400 })
  const last = await prisma.otmaster.aggregate({ where: { hospital_id: session.hospitalId }, _max: { OtMasterId: true } })
  const created = await prisma.otmaster.create({
    data: {
      OtMasterId: (last._max.OtMasterId ?? 0) + 1,
      OtMaster,
      Rate: body?.Rate !== undefined && body?.Rate !== null && body?.Rate !== '' ? Number(body.Rate) : null,
      Active: 1,
      hospital_id: session.hospitalId,
    },
  })
  return NextResponse.json({ success: true, message: 'OT Master created successfully', data: created }, { status: 201 })
}