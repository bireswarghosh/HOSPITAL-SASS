import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export async function GET(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  const { searchParams } = new URL(request.url)
  const inactive = searchParams.get('inactive') === '1'
  const where: Record<string, unknown> = { hospital_id: tenant.hospitalId }
  if (inactive) where.Active = 0
  else where.OR = [{ Active: 1 }, { Active: null }]
  const data = await prisma.outdoorothercharge.findMany({ where, orderBy: { OtherChId: 'asc' } })
  return NextResponse.json({ success: true, data })
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  const body = await request.json().catch(()=>null)
  if (!body?.OtherCharge) return NextResponse.json({ success: false, message: 'OtherCharge required' }, { status: 400 })
  const created = await prisma.outdoorothercharge.create({
    data: {
      OtherCharge: body.OtherCharge,
      Rate: body.Rate != null ? Number(body.Rate) : null,
      UNIT: body.UNIT || null,
      OT: body.OT || null,
      OTSLOTID: body.OTSLOTID != null ? Number(body.OTSLOTID) : null,
      Active: 1,
      hospital_id: tenant.hospitalId,
    } as never,
  })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}
