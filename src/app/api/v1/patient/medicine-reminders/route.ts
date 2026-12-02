import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { parseReminderBody, serialiseReminder } from '@/lib/medicine-reminders'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/medicine-reminders` — this patient's medicine reminders.
 *
 * Auth: `Authorization: Bearer <access_token>` (or the portal cookie).
 * Optional `?active=true|false`. Reminders are ordered newest first and include
 * the last 7 days of dose logs as `logs`.
 *
 * `POST /api/v1/patient/medicine-reminders` — create a reminder.
 *
 * Body:
 * ```json
 * {
 *   "medicine_name": "Metformin",
 *   "dosage": "500 mg",
 *   "frequency": "daily",          // daily | weekly | custom
 *   "days": ["mon","wed","fri"],   // weekly only
 *   "times": ["08:00","20:00"],    // HH:mm, 1-10 entries
 *   "start_date": "2026-11-15",
 *   "end_date": "2026-12-15",
 *   "notes": "after food",
 *   "active": true
 * }
 * ```
 * The row is stamped with the patient's hospital (tenant), so staff screens and
 * push notifications stay hospital-scoped. `created_by` is `"patient"`.
 */
export async function GET(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json(
      { success: false, message: 'Authentication required. Send Authorization: Bearer <access_token>.' },
      { status: 401 }
    )
  }

  const activeParam = request.nextUrl.searchParams.get('active')
  const where = {
    patient_id: session.patientId,
    ...(activeParam === 'true' ? { active: true } : activeParam === 'false' ? { active: false } : {}),
  }

  try {
    const rows = await prisma.appointment_booking_app_medicine_reminder.findMany({
      where,
      orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
      include: {
        logs: {
          where: { created_at: { gte: new Date(Date.now() - 7 * 86400000) } },
          orderBy: { created_at: 'desc' },
          select: { id: true, scheduled_for: true, status: true, taken_at: true, note: true },
        },
      },
    })
    return NextResponse.json({
      success: true,
      count: rows.length,
      reminders: rows.map((r) => ({ ...serialiseReminder(r), logs: r.logs })),
    })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load reminders' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json(
      { success: false, message: 'Authentication required. Send Authorization: Bearer <access_token>.' },
      { status: 401 }
    )
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const parsed = parseReminderBody(body)
  if (!parsed.ok) return NextResponse.json({ success: false, message: parsed.message }, { status: 400 })

  try {
    const me = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: { id: true, hospital_id: true },
    })
    if (!me) {
      return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 401 })
    }
    const hospitalId = await resolvePatientHospital(session, me.hospital_id)

    const created = await prisma.appointment_booking_app_medicine_reminder.create({
      data: {
        patient_id: me.id,
        hospital_id: hospitalId,
        medicine_name: parsed.value.medicine_name,
        dosage: parsed.value.dosage,
        frequency: parsed.value.frequency,
        days: parsed.value.days,
        times: parsed.value.times,
        start_date: parsed.value.start_date,
        end_date: parsed.value.end_date,
        notes: parsed.value.notes,
        active: parsed.value.active,
        created_by: 'patient',
      },
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Medicine reminder saved. You will be notified at the times you set.',
        reminder: serialiseReminder(created),
      },
      { status: 201 }
    )
  } catch {
    return NextResponse.json({ success: false, message: 'Could not save the reminder' }, { status: 500 })
  }
}
