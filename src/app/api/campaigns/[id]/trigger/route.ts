import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { rateLimit, clientIp } from '@/lib/rate-limit'
import { sendEnabled } from '@/lib/whatsapp-gateway'
import { dispatchCampaign, parseCampaignMeta, isCampaignApproved, clampRate } from '@/lib/campaigns'
import { readBroadcastRules } from '@/lib/whatsapp-broadcast-rules'

export const dynamic = 'force-dynamic'

interface Ctx {
  params: Promise<{ id: string }>
}

/**
 * How many recipients one HTTP call may attempt. A 15k campaign would otherwise
 * hold the request open for minutes; the UI calls this endpoint repeatedly until
 * `done` comes back, which also keeps every hop inside the platform timeout.
 */
const CHUNK_SIZE = 200

/**
 * POST /api/campaigns/[id]/trigger
 *
 * Starts or resumes a stored campaign. Rules enforced here:
 *
 * 1. **Test approval** - the campaign must have sent its test message and an
 *    admin must have approved it (`isCampaignApproved`).
 * 2. **Expiry** - a scheduled campaign whose `scheduled_at` has passed is marked
 *    `completed` with `done_at` and is never sent; the response says so.
 * 3. **Stop / resume** - `stopped` campaigns resume from `dispatch_cursor`, so
 *    only the recipients that never received the message are attempted.
 * 4. **Pacing** - messages go out at the campaign's `rate_per_second`
 *    (default 10, hard max 100).
 */
export async function POST(request: NextRequest, context: Ctx) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  if (!sendEnabled()) {
    return NextResponse.json(
      {
        success: false,
        code: 'WHATSAPP_DISABLED',
        message: 'WhatsApp sending is turned off. Set WHATSAPP_SEND_ENABLED=true to enable it.',
      },
      { status: 503 }
    )
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { id } = await context.params
  const campaignId = Number.parseInt(id, 10)
  if (Number.isNaN(campaignId)) {
    return NextResponse.json({ success: false, message: 'Invalid campaign ID' }, { status: 400 })
  }

  const campaign = await prisma.whatsapp_campaigns.findFirst({
    where: { id: campaignId, hospital_id: tenant.hospitalId },
  })
  if (!campaign) {
    return NextResponse.json({ success: false, message: 'Campaign not found' }, { status: 404 })
  }
  if (campaign.status === 'sending') {
    return NextResponse.json(
      { success: false, message: 'Campaign is already in progress.' },
      { status: 409 }
    )
  }
  if (campaign.status === 'completed') {
    return NextResponse.json(
      { success: false, message: 'Campaign is complete and will not be sent again.' },
      { status: 409 }
    )
  }

  const meta = parseCampaignMeta(campaign.variables_mapping)

  // Pacing can be changed from the rules popup right before a run.
  let bodyRate: unknown = null
  try {
    const body = (await request.json()) as { rate_per_second?: unknown }
    bodyRate = body?.rate_per_second ?? null
  } catch {
    bodyRate = null
  }
  if (bodyRate !== null) meta.rate_per_second = clampRate(bodyRate)

  // Rule 1: send the test to the saved numbers, then wait for approval.
  if (!isCampaignApproved(meta)) {
    const rules = await readBroadcastRules(tenant.hospitalId)
    const settings = await prisma.whatsapp_settings.findFirst({
      where: { hospital_id: tenant.hospitalId, is_active: 1 },
      orderBy: { id: 'desc' },
      select: { admin_phone: true },
    })
    const targets =
      rules.testNumbers.length > 0
        ? rules.testNumbers
        : String(settings?.admin_phone ?? '').replace(/\D/g, '')
          ? [String(settings?.admin_phone).replace(/\D/g, '')]
          : []

    if (targets.length === 0) {
      return NextResponse.json(
        {
          success: false,
          code: 'NO_TEST_NUMBER',
          message:
            'No test number is configured. Add up to 5 test numbers in Broadcast Rules first.',
        },
        { status: 400 }
      )
    }

    if (meta.recipients.length === 0) {
      return NextResponse.json(
        { success: false, message: 'No recipients are stored for this campaign.' },
        { status: 400 }
      )
    }

    const sample = meta.recipients[0]
    const testOutcome = await dispatchCampaign({
      recipients: targets.map((phone, i) => ({ phone, name: `Test ${i + 1}` })),
      templateKey: meta.template_key || campaign.template_name,
      language: meta.language,
      variables: {
        ...meta.variables,
        name: sample?.name || 'Patient',
        patient_name: sample?.name || 'Patient',
      },
      mediaUrl: meta.banner_url || campaign.media_url,
      hospitalId: campaign.hospital_id,
      ratePerSecond: 1,
    })

    if (testOutcome.sent === 0) {
      return NextResponse.json(
        {
          success: false,
          code: 'TEST_SEND_FAILED',
          message: testOutcome.errors[0] || 'The test message could not be sent.',
        },
        { status: 502 }
      )
    }

    meta.test = {
      sent_at: new Date().toISOString(),
      to: targets.join(','),
      approved_at: null,
      approved_by: null,
    }
    await prisma.whatsapp_campaigns.update({
      where: { id: campaignId },
      data: {
        status: 'awaiting_approval',
        variables_mapping: JSON.stringify(meta),
        updated_at: new Date(),
      },
    })

    return NextResponse.json({
      success: true,
      needsApproval: true,
      testNumbers: targets,
      message: `Test message sent to ${testOutcome.sent} number(s). Approve it to start the campaign.`,
    })
  }

  // Rule 2: a schedule whose window has passed is closed, never sent.
  if (campaign.is_scheduled === 1 && campaign.scheduled_at && campaign.scheduled_at.getTime() < Date.now()) {
    meta.done_at = meta.done_at ?? new Date().toISOString()
    await prisma.whatsapp_campaigns.update({
      where: { id: campaignId },
      data: { status: 'completed', variables_mapping: JSON.stringify(meta), updated_at: new Date() },
    })
    return NextResponse.json(
      {
        success: false,
        code: 'SCHEDULE_EXPIRED',
        message: `The scheduled time (${campaign.scheduled_at.toLocaleString()}) has passed. The campaign was marked done and will never send.`,
      },
      { status: 410 }
    )
  }

  if (meta.recipients.length === 0) {
    return NextResponse.json(
      { success: false, message: 'No recipients are stored for this campaign.' },
      { status: 400 }
    )
  }

  // A broadcast is a bulk real-world effect, so the same per-session/per-IP
  // guard the single-send endpoint uses applies here.
  const sessionLimit = rateLimit(`wa-broadcast:${access.userId}`, 10, 60_000)
  const ipLimit = rateLimit(`wa-broadcast-ip:${clientIp(request)}`, 10, 60_000)
  if (!sessionLimit.allowed || !ipLimit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many broadcasts. Wait a moment and try again.' },
      { status: 429 }
    )
  }

  const startIndex = Math.max(0, meta.dispatch_cursor ?? 0)
  if (startIndex >= meta.recipients.length) {
    meta.done_at = meta.done_at ?? new Date().toISOString()
    await prisma.whatsapp_campaigns.update({
      where: { id: campaignId },
      data: { status: 'completed', variables_mapping: JSON.stringify(meta), updated_at: new Date() },
    })
    return NextResponse.json({
      success: true,
      done: true,
      message: 'All recipients were already attempted; campaign marked complete.',
    })
  }

  await prisma.whatsapp_campaigns.update({
    where: { id: campaignId },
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
    startIndex,
    chunkSize: CHUNK_SIZE,
    ratePerSecond: clampRate(meta.rate_per_second),
    // Rule 3: another request may flip the status to `stopped` mid-flight.
    shouldStop: async () => {
      const fresh = await prisma.whatsapp_campaigns.findUnique({
        where: { id: campaignId },
        select: { status: true },
      })
      return fresh?.status === 'stopped'
    },
  })

  const cursor = outcome.nextIndex ?? startIndex
  const more = cursor < meta.recipients.length
  meta.dispatch_cursor = cursor
  if (!more && !outcome.stopped) meta.done_at = new Date().toISOString()

  // Running totals across chunks.
  const sentTotal = (campaign.sent_count ?? 0) + outcome.sent
  const failedTotal = (campaign.failed_count ?? 0) + outcome.failed

  const status = outcome.stopped
    ? 'stopped'
    : more
      ? 'sending'
      : sentTotal > 0
        ? 'completed'
        : 'failed'

  const updated = await prisma.whatsapp_campaigns.update({
    where: { id: campaignId },
    data: {
      status,
      sent_count: sentTotal,
      failed_count: failedTotal,
      variables_mapping: JSON.stringify(meta),
      updated_at: new Date(),
    },
  })

  return NextResponse.json({
    success: true,
    message: outcome.stopped
      ? `Stopped after ${outcome.sent} message(s). ${meta.recipients.length - cursor} remaining.`
      : more
        ? `Sent ${outcome.sent} of ${meta.recipients.length} so far. Continuing…`
        : `Campaign finished: ${sentTotal} sent, ${failedTotal} failed.`,
    done: !more && !outcome.stopped,
    stopped: Boolean(outcome.stopped),
    hasMore: more,
    nextIndex: cursor,
    campaign: {
      id: updated.id,
      status: updated.status,
      sent_count: updated.sent_count,
      failed_count: updated.failed_count,
      cursor,
      recipient_count: meta.recipients.length,
    },
    errors: outcome.errors,
  })
}
