import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const data = await prisma.chief.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { chiefId: 'asc' } })
  return NextResponse.json({ success: true, data })
}

export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  if (!body?.chief) return NextResponse.json({ success: false, message: 'chief required' }, { status: 400 })
  const created = await prisma.chief.create({ data: { hospital_id: session.hospitalId, chief: body.chief } as never })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}
