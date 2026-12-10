import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { ensureVideoTables } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/admin/video-sessions` - lists active, completed, missed,
 * rejected, and failed video consultation sessions for the signed-in hospital.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  await ensureVideoTables()

  const status = (request.nextUrl.searchParams.get('status') ?? '').trim().toLowerCase()
  const provider = (request.nextUrl.searchParams.get('provider') ?? '').trim().toLowerCase()
  const limit = Math.min(200, Math.max(1, Number(request.nextUrl.searchParams.get('limit') ?? 50)))

  const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT * FROM video_sessions
      WHERE hospital_id = $1
        AND ($2 = '' OR status = $2)
        AND ($3 = '' OR LOWER(provider) = $3)
      ORDER BY created_at DESC
      LIMIT $4`,
    session.hospitalId,
    status,
    provider,
    limit
  )

  return NextResponse.json({
    success: true,
    count: rows.length,
    sessions: rows,
  })
}
