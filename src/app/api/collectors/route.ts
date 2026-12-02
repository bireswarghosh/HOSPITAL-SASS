import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import type { Prisma } from '@prisma/client'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const search = searchParams.get('search')?.trim() || ''

  const where: Prisma.collectorWhereInput = { hospital_id: session.hospitalId }
  if (search) {
    where.OR = [
      { Collector: { contains: search, mode: 'insensitive' as const } },
      { Phone: { contains: search } },
      { ShortName: { contains: search, mode: 'insensitive' as const } },
    ]
  }

  const rows = await prisma.collector.findMany({ where, orderBy: { Collector: 'asc' } })
  return NextResponse.json({ success: true, data: rows })
}