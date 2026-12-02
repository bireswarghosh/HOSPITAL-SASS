import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PATCH(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtItemId = parseInt(id, 10)
  if (!OtItemId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const existing = await prisma.otitem.findUnique({ where: { OtItemId, hospital_id: session.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, error: 'OT Item not found' }, { status: 404 })
  const updated = await prisma.otitem.update({ where: { OtItemId, hospital_id: session.hospitalId }, data: { Active: existing.Active === 1 ? 0 : 1 } })
  return NextResponse.json({ success: true, message: 'Status toggled', data: updated })
}