import { NextResponse, type NextRequest } from 'next/server'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { deleteBanner } from '@/lib/whatsapp-banners'

export const dynamic = 'force-dynamic'

interface Ctx {
  params: Promise<{ id: string }>
}

/** DELETE /api/campaigns/gallery/[id] — removes one saved gallery banner. */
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
  const removed = await deleteBanner(tenant.hospitalId, id)
  if (!removed) {
    return NextResponse.json({ success: false, message: 'Banner not found' }, { status: 404 })
  }

  return NextResponse.json({ success: true, message: 'Banner deleted' })
}
