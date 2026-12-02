import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const data = await prisma.visittype.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { VisitTypeId: 'asc' },
    select: { VisitTypeId: true, VisitType: true, RateYN: true, SrvChYN: true, REG: true, grp: true },
  })

  return NextResponse.json({ success: true, data })
}

export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  if (!body?.VisitType) return NextResponse.json({ success: false, message: 'VisitType required' }, { status: 400 })
  const created = await prisma.visittype.create({ data: { hospital_id: session.hospitalId, VisitType: body.VisitType } as never })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}