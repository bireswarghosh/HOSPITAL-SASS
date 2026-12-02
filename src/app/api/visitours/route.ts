import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const data = await prisma.visitour.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { VisitOurId: 'asc' } })
  return NextResponse.json({ success: true, data })
}

export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  if (!body?.VisitOur) return NextResponse.json({ success: false, message: 'VisitOur required' }, { status: 400 })
  const created = await prisma.visitour.create({ data: { hospital_id: session.hospitalId, VisitOur: body.VisitOur } as never })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}
