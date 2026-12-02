import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { applyRetention } from '@/lib/mrd/retention'
import { runMrdExpiryAlerts } from '@/lib/mrd/alerts'

export const dynamic = 'force-dynamic'

/**
 * GET /api/cron/mrd
 * Scheduled MRD maintenance: applies retention and refreshes expiry alerts.
 * Requires `Authorization: Bearer $CRON_SECRET` (or x-cron-secret) in production.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim()
  if (secret) {
    const authorization = request.headers.get('authorization')
    const header = request.headers.get('x-cron-secret')
    if (authorization !== `Bearer ${secret}` && header !== secret) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }
  } else if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ success: false, message: 'CRON_SECRET is not configured' }, { status: 503 })
  }

  const settings = await prisma.mrd_setting.findMany({ select: { hospital_id: true } })
  const results: { hospitalId: number; archived: number; trashed: number; alerts: number; emailed: number }[] = []
  for (const setting of settings) {
    const retention = await applyRetention(setting.hospital_id)
    const alerts = await runMrdExpiryAlerts(setting.hospital_id)
    if (retention.archived || retention.trashed) {
      await recordMrdAudit({
        hospitalId: setting.hospital_id,
        documentId: null,
        action: 'retention.scheduled',
        description: `Scheduled retention run: ${retention.archived} archived, ${retention.trashed} trashed`,
        actorId: 0,
        actorName: 'System scheduler',
        ip: null,
        userAgent: 'MRD cron',
      })
    }
    results.push({ hospitalId: setting.hospital_id, ...retention, alerts: alerts.created, emailed: alerts.emailed })
  }

  return NextResponse.json({ success: true, data: results, message: 'MRD maintenance completed' })
}
