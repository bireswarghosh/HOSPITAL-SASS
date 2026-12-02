import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `POST /api/v1/patient/medicine-reminders/[id]/log` — record a dose.
 *
 * Auth: patient Bearer token. Body:
 * ```json
 * { "status": "taken", "scheduled_for": "2026-11-14T08:00:00", "note": "after food" }
 * ```
 * `status` is `taken` | `skipped` | `snoozed` (default `taken`). `scheduled_for`
 * is the slot the app was reminding for, so the history can be compared against
 * the schedule. Returns the created log row.
 *
 * Also `GET` returns the last 30 dose logs for this reminder (newest first).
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
    return NextResponse.json({ success: false, message: 'Invalid reminder id' }, { status: 400 })
  }

  let body: { status?: unknown; scheduled_for?: unknown; note?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const status = typeof body.status === 'string' ? body.status.trim().toLowerCase() : 'taken'
  if (!['taken', 'skipped', 'snoozed'].includes(status)) {
    return NextResponse.json({ success: false, message: 'status must be taken, skipped or snoozed' }, { status: 400 })
  }

  let scheduledFor: Date | null = null
  if (typeof body.scheduled_for === 'string' && body.scheduled_for.trim()) {
    const d = new Date(body.scheduled_for)
    if (Number.isNaN(d.getTime())) {
      return NextResponse.json({ success: false, message: 'scheduled_for must be a valid ISO date-time' }, { status: 400 })
    }
    scheduledFor = d
  }

  try {
    const reminder = await prisma.appointment_booking_app_medicine_reminder.findFirst({
      where: { id, patient_id: session.patientId },
      select: { id: true },
    })
    if (!reminder) return NextResponse.json({ success: false, message: 'Reminder not found' }, { status: 404 })

    const log = await prisma.appointment_booking_app_medicine_reminder_log.create({
      data: {
        reminder_id: id,
        status,
        scheduled_for: scheduledFor,
        note: typeof body.note === 'string' ? body.note.trim().slice(0, 200) || null : null,
      },
    })

    return NextResponse.json({ success: true, message: `Dose marked ${status}`, log }, { status: 201 })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not save the dose log' }, { status: 500 })
  }
}

export async function GET(_request: NextRequest, { params }: Ctx) {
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
    return NextResponse.json({ success: false, message: 'Invalid reminder id' }, { status: 400 })
  }

  try {
    const reminder = await prisma.appointment_booking_app_medicine_reminder.findFirst({
      where: { id, patient_id: session.patientId },
      select: { id: true },
    })
    if (!reminder) return NextResponse.json({ success: false, message: 'Reminder not found' }, { status: 404 })

    const logs = await prisma.appointment_booking_app_medicine_reminder_log.findMany({
      where: { reminder_id: id },
      orderBy: { created_at: 'desc' },
      take: 30,
    })
    return NextResponse.json({ success: true, logs })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load dose history' }, { status: 500 })
  }
}
