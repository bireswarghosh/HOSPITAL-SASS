import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const DayCareId = parseInt(id, 10)
  if (!DayCareId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const existing = await prisma.daycare.findUnique({ where: { hospital_id: session.hospitalId, DayCareId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Day Care bed rate not found' }, { status: 404 })
  const body = await request.json().catch(()=>null)
  const DayCare = (body?.DayCare ?? '').toString().trim()
  if (!DayCare) return NextResponse.json({ success: false, error: 'Particular name is required' }, { status: 400 })
  const dayCare = await prisma.daycare.update({ where: { hospital_id: session.hospitalId, DayCareId },
    data: {
      DayCare,
      Rate: body?.Rate !== undefined && body?.Rate !== null && body?.Rate !== '' ? Number(body.Rate) : null,
    },
  })
  return NextResponse.json({ success: true, message: 'Day Care bed rate updated successfully', data: dayCare })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const DayCareId = parseInt(id, 10)
  if (!DayCareId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const existing = await prisma.daycare.findUnique({ where: { hospital_id: session.hospitalId, DayCareId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Day Care bed rate not found' }, { status: 404 })
  await prisma.daycare.delete({ where: { hospital_id: session.hospitalId, DayCareId } })
  return NextResponse.json({ success: true, message: 'Day Care bed rate deleted successfully' })
}