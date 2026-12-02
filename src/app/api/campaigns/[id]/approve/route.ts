import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { parseCampaignMeta, isCampaignApproved } from '@/lib/campaigns'

export const dynamic = 'force-dynamic'

interface Ctx {
  params: Promise<{ id: string }>
}

/**
 * `POST /api/campaigns/[id]/approve` - the second half of the test rule.
 *
 * Approval is only possible after a test message was actually sent, and it
 * records who approved it. `trigger` refuses to dispatch anything that is not
 * approved, so a campaign cannot reach real patients without this step.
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
    return NextResponse.json({ success: false, message: 'Campaign is already complete.' }, { status: 400 })
  }

  const meta = parseCampaignMeta(campaign.variables_mapping)
  if (!meta.test?.sent_at) {
    return NextResponse.json(
      { success: false, message: 'Send the test message first, then approve it.' },
      { status: 400 }
    )
  }

  meta.test.approved_at = new Date().toISOString()
  meta.test.approved_by = access.userName ?? String(access.userId)

  const updated = await prisma.whatsapp_campaigns.update({
    where: { id: campaignId },
    data: { status: 'approved', variables_mapping: JSON.stringify(meta), updated_at: new Date() },
  })

  return NextResponse.json({
    success: true,
    message: `Approved by ${meta.test.approved_by}. The campaign can now start.`,
    campaign: { id: updated.id, status: updated.status, approved: isCampaignApproved(meta) },
  })
}
