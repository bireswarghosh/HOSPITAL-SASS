import { NextResponse, type NextRequest } from 'next/server'
import { getPublicProfileBySlug, saveReviewSubmission } from '@/lib/review-social'

/**
 * POST /api/public/review-social/submit-review — save one visitor review
 * from the public card popup (no login; the card itself is public).
 *
 * Body: { slug, rating 1-5, name, email?, phone?, review }.
 * Ratings 1-3 stay internal; the client opens the real Google review page
 * for 4-5 after a successful save.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const slug = typeof body?.slug === 'string' ? body.slug.trim().slice(0, 100) : ''
    if (!slug) {
      return NextResponse.json({ success: false, message: 'Unknown profile' }, { status: 400 })
    }

    const found = await getPublicProfileBySlug(slug)
    if (!found) {
      return NextResponse.json({ success: false, message: 'Unknown profile' }, { status: 404 })
    }

    const err = await saveReviewSubmission(
      found.hospital.hospital_id,
      found.profile.publicSlug || slug,
      body ?? {},
    )
    if (err) {
      return NextResponse.json({ success: false, message: err }, { status: 400 })
    }
    return NextResponse.json({ success: true, message: 'Review saved' })
  } catch {
    return NextResponse.json({ success: false, message: 'Submit failed' }, { status: 500 })
  }
}
