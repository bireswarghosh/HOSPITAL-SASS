import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { parseCampaignMeta } from '@/lib/campaigns'

export const dynamic = 'force-dynamic'

interface Ctx {
  params: Promise<{ id: string }>
}

/**
 * `POST /api/campaigns/[id]/stop` - admin stop switch.
 *
 * The dispatcher polls the campaign row between sends, so flipping the status to
 * `stopped` halts the run within a few messages. The cursor already stored in
 * `dispatch_cursor` marks where it stopped, which is what a later resume
 * ("resend remaining") uses. Stopping is always allowed while a campaign is
 * sending or scheduled; finished campaigns are left alone.
 */
export async function POST(_request: NextRequest, context: Ctx) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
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
  if (campaign.status === 'completed') {
    return NextResponse.json(
      { success: false, message: 'This campaign is already complete.' },
      { status: 400 }
    )
  }

  const meta = parseCampaignMeta(campaign.variables_mapping)
  meta.stopped_at = new Date().toISOString()

  const updated = await prisma.whatsapp_campaigns.update({
    where: { id: campaignId },
    data: {
      status: 'stopped',
      variables_mapping: JSON.stringify(meta),
      updated_at: new Date(),
    },
  })

  const remaining = Math.max(0, meta.recipients.length - (meta.dispatch_cursor ?? 0))
  return NextResponse.json({
    success: true,
    message: `Campaign stopped. ${remaining} recipient(s) remain for a resend.`,
    campaign: { id: updated.id, status: updated.status, cursor: meta.dispatch_cursor ?? 0 },
  })
}
