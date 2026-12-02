import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const data = await prisma.diago.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { diagoId: 'asc' } })
  return NextResponse.json({ success: true, data })
}

export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  if (!body?.diago) return NextResponse.json({ success: false, message: 'diago required' }, { status: 400 })
  const created = await prisma.diago.create({ data: { hospital_id: session.hospitalId, diago: body.diago } as never })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}
