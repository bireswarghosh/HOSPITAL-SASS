import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * GET /api/v1/campaigns — List campaigns for current hospital
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    const tenant = await getTenant()
    if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

    const campaigns = await (prisma as any).whatsapp_campaigns.findMany({
      where: { hospital_id: tenant.hospitalId },
      orderBy: { created_at: 'desc' },
    })

    return NextResponse.json({ success: true, campaigns })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}

/**
 * POST /api/v1/campaigns — Create or schedule a campaign
 * Body matches the Vite payload structure
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    const tenant = await getTenant()
    if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

    const body = await req.json()
    const {
      name,
      waba_id,
      template_name,
      recipient_type,
      contacts,
      contact_numbers,
      variables_mapping,
      media_url,
      is_scheduled,
      scheduled_at,
      festival_name,
      event_date,
      camping_id,
    } = body

    if (!name || !template_name || !contacts || !contact_numbers) {
      return NextResponse.json({ success: false, message: 'Missing required fields' }, { status: 400 })
    }

    const campaign = await (prisma as any).whatsapp_campaigns.create({
      data: {
        hospital_id: tenant.hospitalId,
        campaign_name: name,
        waba_id: waba_id || null,
        template_name,
        recipient_type: recipient_type || 'all_contacts',
        total_recipients: contact_numbers?.length || 0,
        sent_count: 0,
        failed_count: 0,
        status: is_scheduled ? 'scheduled' : 'sending',
        variables_mapping: JSON.stringify(variables_mapping || {}),
        media_url: media_url || null,
        is_scheduled: is_scheduled ? 1 : 0,
        scheduled_at: is_scheduled && scheduled_at ? new Date(scheduled_at) : null,
        created_at: new Date(),
        updated_at: new Date(),
      },
    })

    // If not scheduled, process immediately (in background)
    if (!is_scheduled) {
      // Trigger async processing
      processCampaign(campaign.id, tenant.hospitalId, contact_numbers, template_name, variables_mapping, media_url, waba_id)
    }

    return NextResponse.json({ success: true, data: campaign })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}

// Background processing function (simplified)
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
    // Update status to sending
    await (prisma as any).whatsapp_campaigns.update({
      where: { id: campaignId },
      data: { status: 'sending' },
    })

    // Get WABA settings for this hospital
    const settings = await (prisma as any).whatsapp_settings.findFirst({
      where: { hospital_id: hospitalId },
    })

    if (!settings) {
      await (prisma as any).whatsapp_campaigns.update({
        where: { id: campaignId },
        data: { status: 'failed', failed_count: contactNumbers.length },
      })
      return
    }

    // Here you would integrate with the actual WhatsApp Business API
    // For now, we'll simulate success
    let sent = 0
    let failed = 0

    for (const phone of contactNumbers) {
      try {
        // In production, call the WhatsApp API here
        // const result = await sendWhatsAppMessage(settings, phone, templateName, variablesMapping, mediaUrl)
        // if (result.success) sent++; else failed++
        
        // Log the message
        await (prisma as any).whatsapp_logs.create({
          data: {
            hospital_id: hospitalId,
            recipient_number: phone,
            template_key: templateName,
            message_type: mediaUrl ? 'media' : 'template',
            media_url: mediaUrl,
            status: 'SENT',
            provider: 'business_api',
            created_at: new Date(),
          },
        })
        sent++
      } catch {
        failed++
      }
    }

    await (prisma as any).whatsapp_campaigns.update({
      where: { id: campaignId },
      data: {
        status: failed > 0 && sent === 0 ? 'failed' : 'completed',
        sent_count: sent,
        failed_count: failed,
        updated_at: new Date(),
      },
    })
  } catch (e) {
    console.error('Campaign processing error:', e)
    await (prisma as any).whatsapp_campaigns.update({
      where: { id: campaignId },
      data: { status: 'failed' },
    })
  }
}