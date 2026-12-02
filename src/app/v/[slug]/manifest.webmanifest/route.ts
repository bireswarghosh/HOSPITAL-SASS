import { NextResponse } from 'next/server'
import { getPublicProfileBySlug } from '@/lib/review-social'

export const dynamic = 'force-dynamic'

/**
 * GET /v/[slug]/manifest.webmanifest — per-hospital PWA manifest.
 *
 * Name, colors, start URL and icons all come from the hospital's
 * review-social profile, so each hospital installs as its own branded app.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const found = await getPublicProfileBySlug(slug)
  if (!found || found.profile.pwaEnabled === false) {
    return NextResponse.json({ error: 'PWA is disabled for this profile' }, { status: 404 })
  }

  const { hospital, profile } = found
  const key = profile.publicSlug || slug
  const name = profile.pwaName || profile.displayName || hospital.hospital_name

  return NextResponse.json(
    {
      name,
      short_name: profile.pwaShortName || name.slice(0, 12),
      description:
        profile.pwaDescription ||
        profile.tagline ||
        `Public profile of ${name} — reviews, social links and contact`,
      start_url: `/v/${key}`,
      scope: `/v/${key}`,
      display: 'standalone',
      orientation: 'portrait',
      background_color: profile.pwaBgColor,
      theme_color: profile.pwaThemeColor,
      icons: [
        { src: `/v/${key}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: `/v/${key}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      ],
    },
    {
      headers: {
        'Content-Type': 'application/manifest+json',
        'Cache-Control': 'public, max-age=3600',
      },
    },
  )
}
