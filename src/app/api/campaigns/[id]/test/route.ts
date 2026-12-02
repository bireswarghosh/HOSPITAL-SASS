import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { dispatchCampaign, parseCampaignMeta } from '@/lib/campaigns'
import { sendEnabled } from '@/lib/whatsapp-gateway'

export const dynamic = 'force-dynamic'

interface Ctx {
  params: Promise<{ id: string }>
}

/**
 * `POST /api/campaigns/[id]/test` - the mandatory test message.
 *
 * Rule: a scheduled campaign may only start after ONE test message has been
 * sent to an admin number and that admin has approved it. This endpoint sends
 * that single test to `admin_phone` from WhatsApp settings (or an explicit
 * `phone` in the body) and records it on the campaign; it never touches the
 * real recipient list.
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

  let body: Record<string, unknown> = {}
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    body = {}
  }

  const campaign = await prisma.whatsapp_campaigns.findFirst({
    where: { id: campaignId, hospital_id: tenant.hospitalId },
  })
  if (!campaign) {
    return NextResponse.json({ success: false, message: 'Campaign not found' }, { status: 404 })
  }
  if (campaign.status === 'completed' || campaign.status === 'sending') {
    return NextResponse.json(
      { success: false, message: 'Campaign is already running or complete.' },
      { status: 400 }
    )
  }

  const settings = await prisma.whatsapp_settings.findFirst({
    where: { hospital_id: tenant.hospitalId, is_active: 1 },
    orderBy: { id: 'desc' },
    select: { admin_phone: true },
  })
  const phone = String(body.phone ?? settings?.admin_phone ?? '').replace(/\D/g, '')
  if (phone.length < 8) {
    return NextResponse.json(
      {
        success: false,
        message: 'No admin phone is configured. Set the admin number in WhatsApp settings or pass one.',
      },
      { status: 400 }
    )
  }

  const meta = parseCampaignMeta(campaign.variables_mapping)
  if (meta.recipients.length === 0) {
    return NextResponse.json({ success: false, message: 'Campaign has no recipients.' }, { status: 400 })
  }

  const first = meta.recipients[0]
  const outcome = await dispatchCampaign({
    recipients: [{ phone, name: 'Test Message' }],
    templateKey: meta.template_key || campaign.template_name,
    language: meta.language,
    variables: { ...meta.variables, name: first?.name || 'Patient', patient_name: first?.name || 'Patient' },
    mediaUrl: meta.banner_url || campaign.media_url,
    hospitalId: campaign.hospital_id,
    ratePerSecond: 1,
  })

  if (outcome.sent === 0) {
    return NextResponse.json(
      { success: false, message: outcome.errors[0] || 'Test message failed to send.' },
      { status: 502 }
    )
  }

  meta.test = {
    sent_at: new Date().toISOString(),
    to: phone,
    approved_at: null,
    approved_by: null,
  }
  // A new test invalidates any earlier approval.
  const status = campaign.status === 'stopped' ? 'stopped' : 'test_sent'

  await prisma.whatsapp_campaigns.update({
    where: { id: campaignId },
    data: { status, variables_mapping: JSON.stringify(meta), updated_at: new Date() },
  })

  return NextResponse.json({
    success: true,
    message: `Test message sent to ${phone}. Approve it to start the campaign.`,
    campaign: { id: campaignId, status, test_to: phone },
  })
}
