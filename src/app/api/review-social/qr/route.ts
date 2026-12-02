import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import QRCode from 'qrcode'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getReviewSocialForHospital, setStoredQr } from '@/lib/review-social'

/**
 * GET /api/review-social/qr — the ONE permanent QR for this hospital's
 * public /v/ URL.
 *
 * The code encodes the URL only, so page-content edits never change it: a
 * stored code for the same URL is returned as-is forever. A new code is
 * minted + stored only when none exists yet or the URL itself changed
 * (new slug / new domain).
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'No hospital bound to session' }, { status: 400 })
  }
  try {
    const data = await getReviewSocialForHospital(tenant.hospitalId)
    const slug = data?.profile.publicSlug || tenant.slug
    const h = await headers()
    const proto = h.get('x-forwarded-proto') ?? 'http'
    const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
    const url = `${proto}://${host}/v/${slug}`

    const stored = data?.profile
    if (stored && stored.qrDataUrl && stored.qrForUrl === url) {
      return NextResponse.json({ success: true, data: { url, dataUrl: stored.qrDataUrl, permanent: true } })
    }

    const dataUrl = await QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 512,
    })
    await setStoredQr(tenant.hospitalId, url, dataUrl)
    return NextResponse.json({ success: true, data: { url, dataUrl, permanent: true } })
  } catch {
    return NextResponse.json({ success: false, message: 'Failed to build QR code' }, { status: 500 })
  }
}
