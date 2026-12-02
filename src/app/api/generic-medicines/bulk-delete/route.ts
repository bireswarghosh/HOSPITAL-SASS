import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

/** `POST /api/generic-medicines/bulk-delete` — delete many by id. */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as { ids?: unknown } | null
    const ids = Array.isArray(body?.ids)
      ? body.ids.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)
      : []
    if (ids.length === 0) {
      return NextResponse.json({ success: false, message: 'No medicines selected' }, { status: 400 })
    }
    const deleted = await prisma.generic_medicines.deleteMany({ where: { id: { in: ids } } })
    return NextResponse.json({
      success: true,
      message: `Successfully removed ${deleted.count} medicine(s)`,
      count: deleted.count,
    })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Bulk delete failed',
    })
    return NextResponse.json({ success: false, message: 'Bulk delete failed' }, { status: 500 })
  }
}
