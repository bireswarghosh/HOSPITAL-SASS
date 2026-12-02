import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

async function joinNames(rows: { OtMasterId: number | null; DepGroupId: number | null }[], hospitalId: number) {
  const [otmasters, depgroups] = await Promise.all([
    prisma.otmaster.findMany({ where: { hospital_id: hospitalId }, select: { OtMasterId: true, OtMaster: true } }),
    prisma.depgroup.findMany({ where: { hospital_id: hospitalId }, select: { DepGroupId: true, DepGroup: true } }),
  ])
  const om = new Map(otmasters.map((m) => [m.OtMasterId, m.OtMaster]))
  const dg = new Map(depgroups.map((m) => [m.DepGroupId, m.DepGroup]))
  return rows.map((r: any) => ({
    ...r,
    OtMaster: om.get(r.OtMasterId) ?? null,
    DepGroup: dg.get(r.DepGroupId) ?? null,
  }))
}

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const status = request.nextUrl.searchParams.get('status') || 'active'
  const rows = await prisma.otslot.findMany({
    where: {
      hospital_id: session.hospitalId,
      ...(status === 'all' ? {} : status === 'inactive' ? { Active: 0 } : { Active: 1 }),
    },
    orderBy: { OTSlotId: 'asc' },
  })
  const data = await joinNames(rows as any, session.hospitalId)
  return NextResponse.json({ success: true, data })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const OtMasterId = body?.OtMasterId ? Number(body.OtMasterId) : null
  const DepGroupId = body?.DepGroupId ? Number(body.DepGroupId) : null
  const OTSlot = (body?.OTSlot ?? '').toString().trim()
  const Rate = body?.Rate !== undefined && body?.Rate !== null && body?.Rate !== '' ? Number(body.Rate) : 0
  if (!OTSlot || !OtMasterId) return NextResponse.json({ success: false, error: 'OT Master and OT Slot are required' }, { status: 400 })
  const max = await prisma.otslot.aggregate({ where: { hospital_id: session.hospitalId }, _max: { OTSlotId: true } })
  const nextId = (max._max.OTSlotId ?? 0) + 1
  const created = await prisma.otslot.create({
    data: { OTSlotId: nextId, OtMasterId, OTSlot, Rate, DepGroupId, Active: 1, hospital_id: session.hospitalId },
  })
  return NextResponse.json({ success: true, message: 'OT Slot created successfully', data: created }, { status: 201 })
}