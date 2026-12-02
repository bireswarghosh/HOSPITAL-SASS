import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PATCH(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtherChargesId = parseInt(id, 10)
  const existing = await prisma.othercharges.findUnique({ where: { hospital_id: session.hospitalId, OtherChargesId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Other charge not found' }, { status: 404 })
  const updated = await prisma.othercharges.update({ where: { hospital_id: session.hospitalId, OtherChargesId },
    data: { Active: existing.Active === 1 ? 0 : 1 },
  })
  return NextResponse.json({ success: true, data: updated })
}