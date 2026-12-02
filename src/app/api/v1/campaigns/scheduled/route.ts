import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * GET /api/v1/campaigns/scheduled — Get scheduled campaigns for current hospital
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    const tenant = await getTenant()
    if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

    const campaigns = await (prisma as any).whatsapp_campaigns.findMany({
      where: {
        hospital_id: tenant.hospitalId,
        is_scheduled: 1,
        status: { in: ['scheduled', 'pending'] },
      },
      orderBy: { scheduled_at: 'asc' },
    })

    return NextResponse.json({ success: true, scheduled: campaigns })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}