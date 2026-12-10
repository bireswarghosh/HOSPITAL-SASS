import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { ensureVideoTables } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/admin/video-sessions/[sessionId]` - detailed view of a single
 * video consultation session with participants and event timeline logs.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  await ensureVideoTables()

  const { sessionId } = await context.params
  const sessions = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT * FROM video_sessions WHERE session_id = $1 AND hospital_id = $2 LIMIT 1`,
    sessionId,
    session.hospitalId
  )
  if (!sessions[0]) {
    return NextResponse.json({ success: false, message: 'Video session not found' }, { status: 404 })
  }

  const [participants, logs] = await Promise.all([
    prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT * FROM video_participants WHERE session_id = $1 AND hospital_id = $2 ORDER BY id ASC`,
      sessionId,
      session.hospitalId
    ),
    prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT * FROM video_call_logs WHERE session_id = $1 AND hospital_id = $2 ORDER BY created_at ASC`,
      sessionId,
      session.hospitalId
    ),
  ])

  return NextResponse.json({
    success: true,
    session: sessions[0],
    participants,
    logs,
  })
}
