import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * GET /api/v1/campaigns/gallery — List gallery images for current hospital
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    const tenant = await getTenant()
    if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

    // For now, return empty array - in production you'd have a gallery model
    // We can use whatsapp_campaigns media_url as gallery items
    const campaigns = await (prisma as any).whatsapp_campaigns.findMany({
      where: {
        hospital_id: tenant.hospitalId,
        media_url: { not: null },
      },
      select: {
        id: true,
        campaign_name: true,
        media_url: true,
        created_at: true,
      },
      orderBy: { created_at: 'desc' },
    })

    const gallery = campaigns.map((c: any) => ({
      id: c.id,
      title: c.campaign_name,
      url: c.media_url,
      created_at: c.created_at,
    }))

    return NextResponse.json({ success: true, gallery })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}