import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { toCampaignView } from '@/lib/campaigns'

export const dynamic = 'force-dynamic'

/** GET /api/campaigns/scheduled — campaigns still waiting to go out, soonest first. */
export async function GET() {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const rows = await prisma.whatsapp_campaigns.findMany({
    where: {
      hospital_id: tenant.hospitalId,
      is_scheduled: 1,
      status: { in: ['scheduled', 'pending'] },
    },
    orderBy: { scheduled_at: 'asc' },
  })

  return NextResponse.json({ success: true, scheduled: rows.map(toCampaignView) })
}
