import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const leds = await prisma.acgenled.findMany({ where: { hospital_id: session.hospitalId }, select: { DescId: true, Desc: true }, orderBy: { Desc: 'asc' } })
  return NextResponse.json({ success: true, data: leds })
}