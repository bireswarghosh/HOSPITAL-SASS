import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * GET /api/v1/campaigns/templates — List WhatsApp templates for current hospital
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    const tenant = await getTenant()
    if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

    const templates = await (prisma as any).whatsapp_templates.findMany({
      where: { hospital_id: tenant.hospitalId, is_active: 1 },
      orderBy: { template_name: 'asc' },
    })

    return NextResponse.json({ success: true, data: templates })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}