import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * DELETE /api/v1/campaigns/:id — Delete a campaign
 */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

    await (prisma as any).whatsapp_campaigns.delete({
      where: { id: Number(id) },
    })

    return NextResponse.json({ success: true, message: 'Campaign deleted' })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}