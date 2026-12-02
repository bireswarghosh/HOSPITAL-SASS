import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { serialiseReminder } from '@/lib/medicine-reminders'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/medicine-reminders` — staff view of patient medicine reminders.
 *
 * Query: `search` (patient name / mobile / medicine), `active` (true|false),
 * `patientId`, `page`, `limit`. Tenant-scoped. Each row carries the patient's
 * name, mobile and hospital, plus the next scheduled time.
 *
 * `POST /api/medicine-reminders` — staff create for a patient.
 * Body: `{ patientId, ...same fields as the app }`.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const search = (searchParams.get('search') ?? '').trim()
  const activeParam = searchParams.get('active')
  const patientId = Number(searchParams.get('patientId'))
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1)
  const limit = Math.min(200, Math.max(1, Number(searchParams.get('limit') ?? 50) || 50))

  const where = {
    ...(session.hospitalId ? { OR: [{ hospital_id: session.hospitalId }, { hospital_id: null }] } : {}),
    ...(activeParam === 'true' ? { active: true } : activeParam === 'false' ? { active: false } : {}),
    ...(Number.isInteger(patientId) && patientId > 0 ? { patient_id: patientId } : {}),
    ...(search
      ? {
          AND: [
            {
              OR: [
                { medicine_name: { contains: search, mode: 'insensitive' as const } },
                { patient: { fullName: { contains: search, mode: 'insensitive' as const } } },
                { patient: { mobileNo: { contains: search } } },
              ],
            },
          ],
        }
      : {}),
  }

  try {
    const [rows, total, activeCount] = await Promise.all([
      prisma.appointment_booking_app_medicine_reminder.findMany({
        where,
        orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: { patient: { select: { id: true, fullName: true, mobileNo: true } } },
      }),
      prisma.appointment_booking_app_medicine_reminder.count({ where }),
      prisma.appointment_booking_app_medicine_reminder.count({
        where: { ...where, active: true },
      }),
    ])

    return NextResponse.json({
      success: true,
      total,
      activeCount,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      reminders: rows.map((r) => ({
        ...serialiseReminder(r),
        patient: r.patient ? { id: r.patient.id, name: r.patient.fullName, mobile: r.patient.mobileNo } : null,
      })),
    })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load medicine reminders' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const patientId = Number(body.patientId ?? body.patient_id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, message: 'patientId is required' }, { status: 400 })
  }

  // Reuse the same validation as the app.
  const { parseReminderBody } = await import('@/lib/medicine-reminders')
  const parsed = parseReminderBody(body)
  if (!parsed.ok) return NextResponse.json({ success: false, message: parsed.message }, { status: 400 })

  try {
    const patient = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: patientId },
      select: { id: true, hospital_id: true },
    })
    if (!patient) return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })

    const created = await prisma.appointment_booking_app_medicine_reminder.create({
      data: {
        patient_id: patient.id,
        hospital_id: patient.hospital_id ?? session.hospitalId,
        medicine_name: parsed.value.medicine_name,
        dosage: parsed.value.dosage,
        frequency: parsed.value.frequency,
        days: parsed.value.days,
        times: parsed.value.times,
        start_date: parsed.value.start_date,
        end_date: parsed.value.end_date,
        notes: parsed.value.notes,
        active: parsed.value.active,
        created_by: 'staff',
      },
    })
    return NextResponse.json(
      { success: true, message: 'Medicine reminder added', reminder: serialiseReminder(created) },
      { status: 201 }
    )
  } catch {
    return NextResponse.json({ success: false, message: 'Could not save the reminder' }, { status: 500 })
  }
}
