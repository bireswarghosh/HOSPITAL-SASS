import { NextResponse } from 'next/server'
import { buildProfileIcon } from '@/lib/pwa-icon'

export const dynamic = 'force-dynamic'

/** GET /v/[slug]/icon-512.png — 512px home-screen icon, generated from the hospital logo. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  try {
    const { png } = await buildProfileIcon(slug, 512)
    return new NextResponse(new Uint8Array(png), {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
    })
  } catch {
    return NextResponse.json({ error: 'Icon unavailable' }, { status: 404 })
  }
}
