import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { createHospitalNotification } from '@/lib/hospital-notifications'

export const dynamic = 'force-dynamic'

function parseTimeToIsoDate(t: string): Date | null {
  const m24 = t.match(/^(\d{1,2}):(\d{2})$/)
  if (m24) {
    const h = String(Math.min(23, Math.max(0, Number(m24[1])))).padStart(2, '0')
    const m = String(Math.min(59, Math.max(0, Number(m24[2])))).padStart(2, '0')
    return new Date(`1970-01-01T${h}:${m}:00.000Z`)
  }
  const m12 = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (m12) {
    let h = Number(m12[1])
    const m = String(Math.min(59, Math.max(0, Number(m12[2])))).padStart(2, '0')
    const mer = m12[3].toUpperCase()
    if (mer === 'PM' && h < 12) h += 12
    if (mer === 'AM' && h === 12) h = 0
    return new Date(`1970-01-01T${String(h).padStart(2, '0')}:${m}:00.000Z`)
  }
  return null
}

/**
 * `PUT /api/v1/patient/bookings/appointment/[id]/reschedule` - the signed-in
 * patient reschedules their own appointment (`date`, `time`).
 */
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const { id } = await context.params
  const appointmentId = Number(id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }

  let body: { date?: unknown; time?: unknown; reschedule_date?: unknown; reschedule_time?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const dateRaw =
    typeof body.reschedule_date === 'string'
      ? body.reschedule_date.trim()
      : typeof body.date === 'string'
        ? body.date.trim()
        : ''
  const timeRaw =
    typeof body.reschedule_time === 'string'
      ? body.reschedule_time.trim()
      : typeof body.time === 'string'
        ? body.time.trim()
        : ''
  if (!dateRaw || !timeRaw) {
    return NextResponse.json({ success: false, message: 'New date and time are required' }, { status: 400 })
  }

  const nextDate = new Date(dateRaw.length <= 10 ? `${dateRaw}T00:00:00` : dateRaw)
  if (Number.isNaN(nextDate.getTime())) {
    return NextResponse.json({ success: false, message: 'Invalid date' }, { status: 400 })
  }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (nextDate < today) {
    return NextResponse.json({ success: false, message: 'Reschedule date cannot be in the past' }, { status: 400 })
  }

  try {
    const existing = await prisma.appointment_booking_app_appointments.findFirst({
      where: { id: appointmentId, patient_id: session.patientId },
      select: { id: true, status: true, hospital_id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
    }
    if (['completed', 'cancelled', 'canceled'].includes(String(existing.status ?? '').toLowerCase())) {
      return NextResponse.json({ success: false, message: 'Appointment cannot be rescheduled' }, { status: 409 })
    }

    const rescheduleTimeDate = parseTimeToIsoDate(timeRaw)
    const updated = await prisma.appointment_booking_app_appointments.update({
      where: { id: appointmentId },
      data: {
        date: nextDate,
        time: timeRaw.slice(0, 10),
        Reschedule_date: nextDate,
        ...(rescheduleTimeDate ? { Reschedule_time: rescheduleTimeDate } : {}),
        status: 'rescheduled',
      },
      select: {
        id: true,
        date: true,
        time: true,
        Reschedule_date: true,
        Reschedule_time: true,
        status: true,
      },
    })

    await createHospitalNotification({
      hospitalId: existing.hospital_id,
      category: 'appointment',
      title: '🔄 Appointment Rescheduled',
      description: `Patient #${session.patientId} rescheduled appointment #${appointmentId} to ${dateRaw} ${timeRaw}.`,
      bookingId: appointmentId,
      redirectLink: '/doctor-wise-appointments',
    })

    return NextResponse.json({
      success: true,
      message: 'Appointment rescheduled successfully',
      appointment: updated,
    })
  } catch (e) {
    console.error('patient reschedule appointment error:', e)
    return NextResponse.json({ success: false, message: 'Could not reschedule appointment' }, { status: 500 })
  }
}
