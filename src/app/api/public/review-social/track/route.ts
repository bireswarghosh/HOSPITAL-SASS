import { NextResponse, type NextRequest } from 'next/server'
import { getPublicProfileBySlug, logProfileEvent, parseVisitorCtx, PROFILE_EVENTS } from '@/lib/review-social'

/**
 * POST /api/public/review-social/track — log one visitor action on a public
 * profile card (no login; the card itself is public).
 *
 * Body: { slug, event, platform? }. `event` must be a known tap event —
 * `view` is rejected here because views are counted server-side when the
 * page renders (accepting client views would double-count). Unknown slugs
 * are dropped silently.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      slug?: unknown
      event?: unknown
      platform?: unknown
    } | null

    const slug = typeof body?.slug === 'string' ? body.slug.trim().slice(0, 100) : ''
    const event = typeof body?.event === 'string' ? body.event.trim() : ''
    const platform =
      typeof body?.platform === 'string' && body.platform.trim()
        ? body.platform.trim().slice(0, 60)
        : null

    if (!slug || !(PROFILE_EVENTS as readonly string[]).includes(event) || event === 'view') {
      return NextResponse.json({ success: false, message: 'Invalid event' }, { status: 400 })
    }

    const found = await getPublicProfileBySlug(slug)
    if (!found) {
      return NextResponse.json({ success: false, message: 'Unknown profile' }, { status: 404 })
    }

    await logProfileEvent(found.hospital.hospital_id, found.profile.publicSlug || slug, event, platform, parseVisitorCtx(request.headers))
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ success: false, message: 'Track failed' }, { status: 500 })
  }
}
