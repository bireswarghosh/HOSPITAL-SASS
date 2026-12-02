import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import type { Prisma } from '@prisma/client'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const partyType = searchParams.get('partyType')?.trim() || null
  const search = searchParams.get('search')?.trim()

  const where: Prisma.acgenledWhereInput = { hospital_id: session.hospitalId }
  if (partyType) where.PartyType = partyType
  if (search) where.Desc = { contains: search, mode: 'insensitive' }

  const rows = await prisma.acgenled.findMany({
    where,
    orderBy: { DescId: 'desc' },
    take: 200,
  })
  const data = rows.map((r) => ({ PartyId: r.DescId, PartyName: r.Desc, ...r }))
  return NextResponse.json({ success: true, data })
}