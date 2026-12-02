import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.visittypegrp.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { visittypegrpId: 'asc' } })
  const data = rows.map((r: { visittypegrpId: number; visittypegrp: string | null }) => ({ VisitTypeGrpId: r.visittypegrpId, VisitTypeGrp: r.visittypegrp }))
  return NextResponse.json({ success: true, data })
}

export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  if (!body?.VisitTypeGrp) return NextResponse.json({ success: false, message: 'VisitTypeGrp required' }, { status: 400 })
  const created = await prisma.visittypegrp.create({ data: { hospital_id: session.hospitalId, visittypegrp: body.VisitTypeGrp } as never })
  const mapped = { VisitTypeGrpId: (created as unknown as { visittypegrpId: number }).visittypegrpId, VisitTypeGrp: (created as unknown as { visittypegrp: string }).visittypegrp }
  return NextResponse.json({ success: true, data: mapped }, { status: 201 })
}
