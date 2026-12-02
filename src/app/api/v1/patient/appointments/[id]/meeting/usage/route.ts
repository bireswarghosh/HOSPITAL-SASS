import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { getProviderUsage, recordMeetingMinutes } from '@/lib/video-usage'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `POST /api/v1/patient/appointments/[id]/meeting/usage` — report call length.
 *
 * Auth: patient Bearer token. Body: `{ "minutes": 12.5 }` (1–240, clamped).
 *
 * The minutes are added to the provider's current-month usage, which is what
 * the meeting orchestrator checks against the provider's free quota before
 * creating the next meeting. Call this when the patient leaves the call;
 * duplicate reports would double-count, so the app should send it once per
 * joined call.
 *
 * Response: `{ success, provider, usage: { minutes, limit, remaining, percent } }`.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json(
      { success: false, message: 'Authentication required. Send Authorization: Bearer <access_token>.' },
      { status: 401 }
    )
  }

  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }

  let minutes = 0
  try {
    const body = (await request.json()) as { minutes?: unknown }
    minutes = Number(body.minutes)
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return NextResponse.json({ success: false, message: 'minutes must be greater than 0' }, { status: 400 })
  }

  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ video_provider: string | null }>>(
      `SELECT video_provider FROM appointment_booking_app_appointments
       WHERE id = $1 AND patient_id = $2 LIMIT 1`,
      id,
      session.patientId
    )
    const provider = rows[0]?.video_provider ?? ''
    if (!provider) {
      return NextResponse.json({ success: false, message: 'This appointment has no video meeting' }, { status: 404 })
    }

    await recordMeetingMinutes(provider, minutes)
    const usage = await getProviderUsage(provider)
    return NextResponse.json({ success: true, provider, usage })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not record usage' }, { status: 500 })
  }
}
