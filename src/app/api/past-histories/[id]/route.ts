import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(()=>null)
  const updated = await prisma.pasthistory.update({ where: { pasthistoryId: Number(id), hospital_id: session.hospitalId }, data: { pasthistory: body.pasthistory } as never })
  return NextResponse.json({ success: true, data: updated })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  await prisma.pasthistory.delete({ where: { pasthistoryId: Number(id), hospital_id: session.hospitalId } })
  return NextResponse.json({ success: true })
}
