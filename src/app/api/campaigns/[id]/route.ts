import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { toCampaignView, parseCampaignMeta } from '@/lib/campaigns'

export const dynamic = 'force-dynamic'

interface Ctx {
  params: Promise<{ id: string }>
}

/** GET /api/campaigns/[id] — one campaign, including its stored recipient list. */
export async function GET(_request: NextRequest, context: Ctx) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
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

  return NextResponse.json({
    success: true,
    campaign: toCampaignView(campaign),
    recipients: parseCampaignMeta(campaign.variables_mapping).recipients,
  })
}

/** DELETE /api/campaigns/[id] — removes the campaign row. */
export async function DELETE(_request: NextRequest, context: Ctx) {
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
    select: { id: true },
  })
  if (!campaign) {
    return NextResponse.json({ success: false, message: 'Campaign not found' }, { status: 404 })
  }

  await prisma.whatsapp_campaigns.delete({ where: { id: campaignId } })

  return NextResponse.json({ success: true, message: 'Campaign deleted successfully' })
}
