import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { ensureVideoTables } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/admin/video-logs` - recent video consultation audit & call event logs
 * strictly scoped to the hospital.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  await ensureVideoTables()

  const limit = Math.min(200, Math.max(1, Number(request.nextUrl.searchParams.get('limit') ?? 100)))
  const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT * FROM video_call_logs WHERE hospital_id = $1 ORDER BY created_at DESC LIMIT $2`,
    session.hospitalId,
    limit
  )
  return NextResponse.json({ success: true, count: rows.length, logs: rows })
}
