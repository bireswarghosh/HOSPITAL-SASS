import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const data = await prisma.outdoorothercharge.findMany({
    where: { hospital_id: tenant.hospitalId },
    orderBy: { OtherCharge: 'asc' },
  })

  return NextResponse.json({ success: true, data })
}
