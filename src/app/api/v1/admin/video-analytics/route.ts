import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { ensureVideoTables } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/admin/video-analytics` - hospital-scoped provider usage, call
 * outcomes (`active`, `completed`, `missed`, `rejected`, `failed`), and total
 * duration minutes.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  await ensureVideoTables()

  const [byStatus, byProvider] = await Promise.all([
    prisma.$queryRawUnsafe<Array<{ status: string; count: number; total_seconds: number }>>(
      `SELECT status, COUNT(*)::int AS count, COALESCE(SUM(duration_seconds), 0)::int AS total_seconds
         FROM video_sessions
        WHERE hospital_id = $1
        GROUP BY status`,
      session.hospitalId
    ),
    prisma.$queryRawUnsafe<Array<{ provider: string; count: number; total_seconds: number }>>(
      `SELECT provider, COUNT(*)::int AS count, COALESCE(SUM(duration_seconds), 0)::int AS total_seconds
         FROM video_sessions
        WHERE hospital_id = $1
        GROUP BY provider`,
      session.hospitalId
    ),
  ])

  const totalSessions = byStatus.reduce((sum, r) => sum + r.count, 0)
  const completedSessions = byStatus.find((r) => r.status === 'completed')?.count ?? 0
  const totalSeconds = byStatus.reduce((sum, r) => sum + r.total_seconds, 0)

  return NextResponse.json({
    success: true,
    hospital_id: session.hospitalId,
    summary: {
      total_sessions: totalSessions,
      completed_sessions: completedSessions,
      total_seconds: totalSeconds,
      total_minutes: Math.round((totalSeconds / 60) * 100) / 100,
    },
    by_status: byStatus,
    by_provider: byProvider.map((r) => ({
      ...r,
      total_minutes: Math.round((r.total_seconds / 60) * 100) / 100,
    })),
  })
}
