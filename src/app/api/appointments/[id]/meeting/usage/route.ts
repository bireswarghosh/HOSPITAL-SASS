import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getProviderUsage, recordMeetingMinutes } from '@/lib/video-usage'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `POST /api/appointments/[id]/meeting/usage` — staff-side call length report.
 *
 * Auth: hospital session. Body: `{ "minutes": 12.5 }`.
 *
 * Same accounting as the patient endpoint: the minutes are added to the video
 * provider's monthly usage so the orchestrator can switch providers when the
 * free quota is exhausted. The appointment must belong to the caller's hospital.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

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
       WHERE id = $1 AND hospital_id = $2 LIMIT 1`,
      id,
      session.hospitalId
    )
    if (!rows[0]) {
      return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
    }
    const provider = rows[0].video_provider ?? ''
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
