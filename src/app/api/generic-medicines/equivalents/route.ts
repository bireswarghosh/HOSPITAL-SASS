import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

/** `GET /api/generic-medicines/equivalents?genericName=` — same-salt brands. */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const genericName = (request.nextUrl.searchParams.get('genericName') ?? '').trim()
    if (!genericName) {
      return NextResponse.json({ success: true, data: [] })
    }
    const rows = await prisma.generic_medicines.findMany({
      where: { generic_name: { equals: genericName, mode: 'insensitive' } },
      orderBy: { price: 'asc' },
    })
    return NextResponse.json({ success: true, data: rows })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/generic-medicines/equivalents',
      status: 500,
      message: e instanceof Error ? e.message : 'Equivalents lookup failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to fetch alternatives' }, { status: 500 })
  }
}
