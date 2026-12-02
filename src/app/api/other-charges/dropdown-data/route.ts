import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const [depGroups, billPrintHeads] = await Promise.all([
    prisma.depgroup.findMany({ where: { hospital_id: session.hospitalId }, select: { DepGroupId: true, DepGroup: true }, orderBy: { DepGroup: 'asc' } }),
    prisma.billprinthead.findMany({ where: { hospital_id: session.hospitalId }, select: { BillPrintHeadId: true, BillPrintHead: true }, orderBy: { Slno: 'asc' } }),
  ])
  return NextResponse.json({ success: true, data: { depGroups, billPrintHeads } })
}