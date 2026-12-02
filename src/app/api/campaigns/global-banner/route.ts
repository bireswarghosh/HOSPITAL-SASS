import { NextResponse, type NextRequest } from 'next/server'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { getGlobalBanner, setGlobalBanner } from '@/lib/whatsapp-banners'

export const dynamic = 'force-dynamic'

/**
 * GET /api/campaigns/global-banner
 *
 * The tenant's single fallback banner. `banner` keeps the shape callers already
 * expect (`banner_url`, `banner_title`, `updated_at`); `banners` is the full
 * gallery so the hub can render both sections from one round trip if it wants.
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

  const value = await getGlobalBanner(tenant.hospitalId)

  return NextResponse.json({
    success: true,
    banner: {
      banner_url: value.url,
      banner_title: value.name,
      updated_at: value.updated_at,
    },
  })
}

/**
 * POST /api/campaigns/global-banner
 *
 * Sets the fallback banner. This does not touch the gallery; use
 * `POST /api/campaigns/gallery` to save an image as a gallery entry.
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
  const image = String(body?.image ?? body?.banner_url ?? body?.url ?? '').trim()
  if (!image) {
    return NextResponse.json({ success: false, message: 'Banner image URL is required' }, { status: 400 })
  }
  const name = String(body?.name ?? body?.banner_title ?? '').trim()

  const value = await setGlobalBanner(tenant.hospitalId, { url: image, name })

  return NextResponse.json({
    success: true,
    message: 'Global banner saved',
    banner: {
      banner_url: value.url,
      banner_title: value.name,
      updated_at: value.updated_at,
    },
  })
}
