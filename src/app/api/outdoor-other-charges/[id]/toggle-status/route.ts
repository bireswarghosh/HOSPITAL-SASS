import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export async function PATCH(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  const { id } = await params
  const existing = await prisma.outdoorothercharge.findFirst({ where: { OtherChId: Number(id), hospital_id: tenant.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  const updated = await prisma.outdoorothercharge.update({ where: { OtherChId: Number(id) }, data: { Active: existing.Active === 1 ? 0 : 1 } as never })
  return NextResponse.json({ success: true, data: updated })
}
