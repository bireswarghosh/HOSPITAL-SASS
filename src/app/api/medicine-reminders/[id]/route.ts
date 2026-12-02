import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { parseReminderBody, serialiseReminder } from '@/lib/medicine-reminders'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

async function resolveId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) && n > 0 ? n : null
}

/**
 * `PATCH /api/medicine-reminders/[id]` — staff edit / pause / resume.
 *
 * Staff session required and the row must belong to the caller's hospital.
 * Accepts the same fields as create (partial updates are merged over the row).
 * `{ "active": false }` pauses reminders; `{ "active": true }` resumes.
 */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const id = await resolveId(params)
  if (id === null) return NextResponse.json({ success: false, message: 'Invalid reminder id' }, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    const existing = await prisma.appointment_booking_app_medicine_reminder.findFirst({
      where: { id, OR: [{ hospital_id: session.hospitalId }, { hospital_id: null }] },
    })
    if (!existing) return NextResponse.json({ success: false, message: 'Reminder not found' }, { status: 404 })

    const merged = {
      medicine_name: body.medicine_name ?? existing.medicine_name,
      dosage: body.dosage ?? existing.dosage ?? '',
      frequency: body.frequency ?? existing.frequency,
      days: body.days ?? (existing.days ? existing.days.split(',') : []),
      times: body.times ?? (Array.isArray(existing.times) ? existing.times : []),
      start_date: body.start_date ?? (existing.start_date ? existing.start_date.toISOString().slice(0, 10) : null),
      end_date: body.end_date ?? (existing.end_date ? existing.end_date.toISOString().slice(0, 10) : null),
      notes: body.notes ?? existing.notes ?? '',
      active: body.active ?? existing.active,
    }
    const parsed = parseReminderBody(merged)
    if (!parsed.ok) return NextResponse.json({ success: false, message: parsed.message }, { status: 400 })

    const updated = await prisma.appointment_booking_app_medicine_reminder.update({
      where: { id },
      data: {
        medicine_name: parsed.value.medicine_name,
        dosage: parsed.value.dosage,
        frequency: parsed.value.frequency,
        days: parsed.value.days,
        times: parsed.value.times,
        start_date: parsed.value.start_date,
        end_date: parsed.value.end_date,
        notes: parsed.value.notes,
        active: parsed.value.active,
        updatedAt: new Date(),
      },
    })
    return NextResponse.json({ success: true, message: 'Reminder updated', reminder: serialiseReminder(updated) })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not update the reminder' }, { status: 500 })
  }
}

/** `DELETE /api/medicine-reminders/[id]` — staff delete (dose logs cascade). */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const id = await resolveId(params)
  if (id === null) return NextResponse.json({ success: false, message: 'Invalid reminder id' }, { status: 400 })

  try {
    const deleted = await prisma.appointment_booking_app_medicine_reminder.deleteMany({
      where: { id, OR: [{ hospital_id: session.hospitalId }, { hospital_id: null }] },
    })
    if (deleted.count === 0) {
      return NextResponse.json({ success: false, message: 'Reminder not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, message: 'Reminder deleted' })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not delete the reminder' }, { status: 500 })
  }
}
