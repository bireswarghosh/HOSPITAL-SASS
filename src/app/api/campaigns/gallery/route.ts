import { NextResponse, type NextRequest } from 'next/server'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { GALLERY_PRESETS, addBanner, listBanners } from '@/lib/whatsapp-banners'

export const dynamic = 'force-dynamic'

/**
 * GET /api/campaigns/gallery
 *
 * The banner picker's contents: the tenant's saved banners followed by the
 * bundled stock presets. There is no `gallery` model, so the presets are
 * compiled into `whatsapp-banners.ts`.
 */
export async function GET() {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const uploads = await listBanners(tenant.hospitalId)

  return NextResponse.json({
    success: true,
    banners: [...uploads, ...GALLERY_PRESETS],
  })
}

/**
 * POST /api/campaigns/gallery
 *
 * Registers an uploaded/selected image as one of the tenant's gallery banners.
 * `upload-banner` only returns a URL; this is what makes the image a persistent
 * entry the picker and the Banner Hub can show.
 */
export async function POST(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const image = String(body?.image ?? body?.url ?? '').trim()
  if (!image) {
    return NextResponse.json({ success: false, message: 'Banner image URL is required' }, { status: 400 })
  }
  const name = String(body?.name ?? 'Untitled banner').trim()
  const category = body?.category ? String(body.category) : 'uploads'

  const banner = await addBanner(tenant.hospitalId, { name, image, category })

  return NextResponse.json({ success: true, message: 'Banner saved', banner })
}
