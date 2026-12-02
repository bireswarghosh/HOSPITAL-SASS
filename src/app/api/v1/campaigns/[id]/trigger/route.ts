import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * POST /api/v1/campaigns/:id/trigger — Trigger a scheduled campaign immediately
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    const tenant = await getTenant()
    if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

    const { id } = await params

    const campaign = await (prisma as any).whatsapp_campaigns.findFirst({
      where: { id: Number(id), hospital_id: tenant.hospitalId },
    })

    if (!campaign) {
      return NextResponse.json({ success: false, message: 'Campaign not found' }, { status: 404 })
    }

    // Get contacts from the campaign's recipient_type
    let contacts: string[] = []
    // In a real implementation, you'd store the contacts or regenerate them
    // For now, we'll just mark as triggered
    
    await (prisma as any).whatsapp_campaigns.update({
      where: { id: Number(id) },
      data: {
        status: 'sending',
        is_scheduled: 0,
        scheduled_at: null,
        updated_at: new Date(),
      },
    })

    // Process in background
    processCampaign(
      Number(id),
      tenant.hospitalId,
      contacts,
      campaign.template_name,
      JSON.parse(campaign.variables_mapping || '{}'),
      campaign.media_url,
      campaign.waba_id
    )

    return NextResponse.json({ success: true, message: 'Campaign triggered' })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}

async function processCampaign(
  campaignId: number,
  hospitalId: number,
  contactNumbers: string[],
  templateName: string,
  variablesMapping: Record<string, string>,
  mediaUrl: string | null,
  wabaId: string | null
) {
  try {
    await (prisma as any).whatsapp_campaigns.update({
      where: { id: campaignId },
      data: { status: 'sending' },
    })

    const settings = await (prisma as any).whatsapp_settings.findFirst({
      where: { hospital_id: hospitalId },
    })

    if (!settings) {
      await (prisma as any).whatsapp_campaigns.update({
        where: { id: campaignId },
        data: { status: 'failed' },
      })
      return
    }

    // In production, send via WhatsApp API
    // For now, simulate
    await new Promise(resolve => setTimeout(resolve, 1000))

    await (prisma as any).whatsapp_campaigns.update({
      where: { id: campaignId },
      data: {
        status: 'completed',
        sent_count: contactNumbers.length || 0,
        updated_at: new Date(),
      },
    })
  } catch {
    await (prisma as any).whatsapp_campaigns.update({
      where: { id: campaignId },
      data: { status: 'failed' },
    })
  }
}