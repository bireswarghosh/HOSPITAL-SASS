import { NextResponse, type NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { sendEnabled } from '@/lib/whatsapp-gateway'
import {
  clampRate,
  combineSchedule,
  dispatchCampaign,
  normalizeRecipients,
  toCampaignView,
  type CampaignMeta,
} from '@/lib/campaigns'

export const dynamic = 'force-dynamic'

const DEFAULT_LIMIT = 25
const MAX_LIMIT = 100

/**
 * GET /api/campaigns
 *
 * Lists the tenant's broadcast campaigns, newest first, with pagination.
 * `target_group` is packed inside `variables_mapping`, so it is filtered in
 * memory rather than by the database; every other filter is a real column.
 */
export async function GET(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number.parseInt(searchParams.get('limit') ?? String(DEFAULT_LIMIT), 10) || DEFAULT_LIMIT)
  )
  const status = searchParams.get('status')?.trim()
  const targetGroup = searchParams.get('target_group')?.trim()
  const search = searchParams.get('search')?.trim()

  const where: Prisma.whatsapp_campaignsWhereInput = {
    hospital_id: tenant.hospitalId,
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { campaign_name: { contains: search, mode: 'insensitive' } },
            { template_name: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  }

  const [rows, totalRecords] = await Promise.all([
    prisma.whatsapp_campaigns.findMany({
      where,
      orderBy: { id: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.whatsapp_campaigns.count({ where }),
  ])

  let campaigns = rows.map(toCampaignView)
  if (targetGroup) {
    campaigns = campaigns.filter((campaign) => campaign.target_group === targetGroup)
  }

  return NextResponse.json({
    success: true,
    campaigns,
    pagination: {
      currentPage: page,
      totalPages: Math.max(1, Math.ceil(totalRecords / limit)),
      totalRecords,
      limit,
    },
  })
}

/**
 * POST /api/campaigns
 *
 * Creates a broadcast. A campaign with a `scheduled_date` is stored as
 * `scheduled` and sent later by the trigger endpoint; one without is sent
 * immediately, but only when `WHATSAPP_SEND_ENABLED=true`. Otherwise it is left
 * `pending` so nothing silently disappears.
 */
export async function POST(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Request body must be a JSON object' }, { status: 400 })
  }

  const name = String(body.name ?? '').trim()
  if (!name) {
    return NextResponse.json({ success: false, message: 'Campaign name is required' }, { status: 400 })
  }

  const templateKey = String(body.template_key ?? body.templateKey ?? body.template_name ?? '').trim()
  if (!templateKey) {
    return NextResponse.json({ success: false, message: 'A template is required' }, { status: 400 })
  }

  const template = await prisma.whatsapp_templates.findFirst({
    where: { template_key: templateKey, hospital_id: tenant.hospitalId },
    select: { template_key: true, template_name: true, language: true },
  })
  if (!template) {
    return NextResponse.json(
      { success: false, message: `Template '${templateKey}' was not found` },
      { status: 404 }
    )
  }

  const recipients = normalizeRecipients(
    (body.recipients as Array<{ phone?: unknown; name?: unknown }> | undefined) ?? null
  )

  const scheduledDate = body.scheduled_date ? String(body.scheduled_date) : null
  const scheduledTime = body.scheduled_time ? String(body.scheduled_time) : null
  const scheduledAt = combineSchedule(scheduledDate, scheduledTime)
  const isScheduled = scheduledAt !== null

  if (!isScheduled && recipients.length === 0) {
    return NextResponse.json(
      { success: false, message: 'At least one recipient is required for an immediate campaign' },
      { status: 400 }
    )
  }

  const variables =
    body.variables && typeof body.variables === 'object' && !Array.isArray(body.variables)
      ? (body.variables as Record<string, string>)
      : {}

  const meta: CampaignMeta = {
    campaign_type: String(body.campaign_type ?? 'custom'),
    target_group: String(body.target_group ?? body.audience ?? 'all'),
    description: body.description ? String(body.description) : '',
    festival_name: body.festival_name ? String(body.festival_name) : null,
    banner_url: body.banner_url ? String(body.banner_url) : null,
    template_key: template.template_key,
    template_display: template.template_name,
    language: template.language || 'en',
    variables,
    recipients,
    // Pacing chosen in the Broadcast Rules popup (1..100 messages/second).
    rate_per_second: clampRate(body.rate_per_second),
    dispatch_cursor: 0,
    test: null,
  }

  const campaign = await prisma.whatsapp_campaigns.create({
    data: {
      hospital_id: tenant.hospitalId,
      campaign_name: name,
      waba_id: template.template_key,
      template_name: template.template_key,
      recipient_type: meta.target_group,
      total_recipients: recipients.length,
      sent_count: 0,
      failed_count: 0,
      status: isScheduled ? 'scheduled' : 'pending',
      variables_mapping: JSON.stringify(meta),
      media_url: meta.banner_url,
      is_scheduled: isScheduled ? 1 : 0,
      scheduled_at: scheduledAt,
      created_at: new Date(),
      updated_at: new Date(),
    },
  })

  // Immediate send, when allowed. A scheduled campaign waits for the trigger.
  if (!isScheduled && sendEnabled()) {
    const outcome = await dispatchCampaign({
      recipients,
      templateKey: template.template_key,
      language: meta.language,
      variables,
      mediaUrl: meta.banner_url,
      recipientRole: meta.campaign_type === 'doctor' ? 'doctor' : 'patient',
    })
    const status = outcome.failed === 0 ? 'completed' : outcome.sent > 0 ? 'completed' : 'failed'
    const updated = await prisma.whatsapp_campaigns.update({
      where: { id: campaign.id },
      data: {
        status,
        sent_count: outcome.sent,
        failed_count: outcome.failed,
        updated_at: new Date(),
      },
    })
    return NextResponse.json({
      success: true,
      message: `Campaign sent to ${outcome.sent} recipient(s), ${outcome.failed} failed.`,
      campaign: toCampaignView(updated),
    })
  }

  return NextResponse.json({
    success: true,
    message: isScheduled
      ? 'Campaign scheduled successfully'
      : 'Campaign created. Sending is disabled (set WHATSAPP_SEND_ENABLED=true).',
    campaign: toCampaignView(campaign),
  })
}
