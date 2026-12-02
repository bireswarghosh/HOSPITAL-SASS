import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { env } from '@/lib/env'
import { sendEnabled } from '@/lib/whatsapp-gateway'
import { dispatchCampaign, parseCampaignMeta } from '@/lib/campaigns'

export const dynamic = 'force-dynamic'

/**
 * `GET|POST /api/cron/whatsapp-campaigns`
 *
 * Sends scheduled broadcasts once their `scheduled_at` has passed. Called by an
 * external 5-minute scheduler (see `docs/CRON-SCHEDULING.md`) with
 * `Authorization: Bearer <CRON_SECRET>`. `vercel.json` deliberately registers
 * no crons because Vercel Hobby only permits one run per day.
 *
 * A scheduler has no user session, so the shared `CRON_SECRET` is the only
 * credential. It is compared in constant time, and the route refuses to run at
 * all when the secret is unset. Sends additionally respect
 * `WHATSAPP_SEND_ENABLED`, so a cron tick can never quietly push messages while
 * outbound sending is switched off.
 *
 * Runs across every tenant: each campaign carries its own `hospital_id`, and the
 * dispatch path reads that tenant's gateway settings.
 */
function authMatches(request: NextRequest): boolean {
  const secret = env.cronSecret
  if (!secret) return false
  const header = request.headers.get('authorization') ?? ''
  const expected = `Bearer ${secret}`
  const a = Buffer.from(header)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

async function handle(request: NextRequest) {
  if (!env.cronSecret) {
    return NextResponse.json(
      { success: false, message: 'Cron not configured: CRON_SECRET is not set' },
      { status: 503 }
    )
  }
  if (!authMatches(request)) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const due = await prisma.whatsapp_campaigns.findMany({
    where: {
      is_scheduled: 1,
      status: { in: ['scheduled', 'pending'] },
      scheduled_at: { lte: new Date() },
    },
    orderBy: { scheduled_at: 'asc' },
    take: 50,
  })

  if (due.length === 0) {
    return NextResponse.json({ success: true, due: 0, sent: 0, failed: 0, skipped: 0, message: 'No campaigns due' })
  }

  if (!sendEnabled()) {
    return NextResponse.json({
      success: true,
      due: due.length,
      sent: 0,
      failed: 0,
      skipped: due.length,
      message: `WHATSAPP_SEND_ENABLED is not 'true' — ${due.length} campaign(s) left scheduled`,
    })
  }

  let sent = 0
  let failed = 0
  const processed: Array<{ id: number; status: string; sent: number; failed: number }> = []

  for (const campaign of due) {
    const meta = parseCampaignMeta(campaign.variables_mapping)
    if (meta.recipients.length === 0) {
      await prisma.whatsapp_campaigns.update({
        where: { id: campaign.id },
        data: { status: 'failed', updated_at: new Date() },
      })
      processed.push({ id: campaign.id, status: 'failed', sent: 0, failed: 0 })
      continue
    }

    await prisma.whatsapp_campaigns.update({
      where: { id: campaign.id },
      data: { status: 'sending', updated_at: new Date() },
    })

    const outcome = await dispatchCampaign({
      recipients: meta.recipients,
      templateKey: meta.template_key || campaign.template_name,
      language: meta.language,
      variables: meta.variables,
      mediaUrl: meta.banner_url || campaign.media_url,
      recipientRole: meta.campaign_type === 'doctor' ? 'doctor' : 'patient',
      hospitalId: campaign.hospital_id,
    })

    const status = outcome.sent > 0 ? 'completed' : 'failed'
    await prisma.whatsapp_campaigns.update({
      where: { id: campaign.id },
      data: {
        status,
        sent_count: outcome.sent,
        failed_count: outcome.failed,
        updated_at: new Date(),
      },
    })

    sent += outcome.sent
    failed += outcome.failed
    processed.push({ id: campaign.id, status, sent: outcome.sent, failed: outcome.failed })
  }

  return NextResponse.json({
    success: true,
    due: due.length,
    sent,
    failed,
    skipped: 0,
    message: `Dispatched ${due.length} scheduled campaign(s): ${sent} sent, ${failed} failed`,
    campaigns: processed,
  })
}

export function GET(request: NextRequest) {
  return handle(request)
}

export function POST(request: NextRequest) {
  return handle(request)
}
