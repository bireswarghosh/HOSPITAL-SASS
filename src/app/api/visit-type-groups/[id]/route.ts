import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(()=>null)
  const updated = await prisma.visittypegrp.update({ where: { hospital_id: session.hospitalId, visittypegrpId: Number(id) }, data: { visittypegrp: body.VisitTypeGrp } as never })
  const mapped = { VisitTypeGrpId: (updated as unknown as { visittypegrpId: number }).visittypegrpId, VisitTypeGrp: (updated as unknown as { visittypegrp: string }).visittypegrp }
  return NextResponse.json({ success: true, data: mapped })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  await prisma.visittypegrp.delete({ where: { hospital_id: session.hospitalId, visittypegrpId: Number(id) } })
  return NextResponse.json({ success: true })
}
