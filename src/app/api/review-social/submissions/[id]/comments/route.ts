import { NextResponse, type NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { logApiError } from '@/lib/api-log'
import { addSubmissionComment } from '@/lib/review-social'

/**
 * POST /api/review-social/submissions/[id]/comments — add one admin comment
 * (reply/note) to a visitor review. Repeatable: a submission keeps a whole
 * thread. The submission must belong to the caller's hospital.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'No hospital bound to session' }, { status: 400 })
  }
  try {
    const { id } = await params
    const body = (await request.json().catch(() => null)) as { comment?: unknown } | null
    const saved = await addSubmissionComment(
      tenant.hospitalId,
      id,
      session.userName || 'Admin',
      typeof body?.comment === 'string' ? body.comment : '',
    )
    if (!saved) {
      return NextResponse.json({ success: false, message: 'Could not add comment' }, { status: 400 })
    }
    return NextResponse.json({ success: true, message: 'Comment added', data: saved })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Submission comment failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to add comment' }, { status: 500 })
  }
}
