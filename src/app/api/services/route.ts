import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const data = await prisma.service.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { SERVICEId: 'asc' } })
  return NextResponse.json({ success: true, data })
}

export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  if (!body?.SERVICE) return NextResponse.json({ success: false, message: 'SERVICE required' }, { status: 400 })
  const created = await prisma.service.create({ data: { hospital_id: session.hospitalId, SERVICE: body.SERVICE, SERVICECODE: body.SERVICECODE ? Number(body.SERVICECODE) : null } as never })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}
