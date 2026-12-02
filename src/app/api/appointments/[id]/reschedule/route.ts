import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Port of legacy `PUT /api/v1/appointments/:id/reschedule`
 * (snapshots/legacy_backend/routes/appointment.router.js).
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy had no auth, so any caller could reschedule any appointment. This
 *    one requires a session and checks the appointment belongs to the
 *    session's hospital.
 * 2. Legacy's `SET Reschedule_date = ${date}` handed the browser's `YYYY-MM-DD`
 *    string to a `@db.Date` column and `Reschedule_time` to a `@db.Time(6)`.
 *    MySQL coerces both, but it did so implicitly and reported nothing when it
 *    could not. Both are validated and converted here, so a malformed value is
 *    a 400 rather than a silent write.
 * 3. Legacy reset `status` to 'pending', which drops the appointment out of the
 *    Accepted list and back into the pending one. Kept — that is the point of
 *    rescheduling, and the page's button set follows it.
 * 4. Legacy stored the new date and time in the separate `Reschedule_*`
 *    columns and left `date`/`time` alone, so the list still shows the original
 *    slot. Kept.
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { id } = await params
  const appointmentId = parseInt(id, 10)
  if (Number.isNaN(appointmentId)) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as { date?: unknown; time?: unknown } | null
  const dateText = typeof body?.date === 'string' ? body.date.trim() : ''
  const timeText = typeof body?.time === 'string' ? body.time.trim() : ''

  if (dateText === '' || timeText === '') {
    return NextResponse.json({ success: false, message: 'New date and time are required' }, { status: 400 })
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
    return NextResponse.json({ success: false, message: 'New date must be formatted YYYY-MM-DD' }, { status: 400 })
  }
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(timeText)) {
    return NextResponse.json({ success: false, message: 'New time must be formatted HH:MM' }, { status: 400 })
  }

  // `@db.Date` / `@db.Time(6)` want real temporal values, not strings. Built
  // from the parsed parts so a 2026-02-31 is rejected here rather than rolled
  // forward by the driver.
  const [y, m, d] = dateText.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return NextResponse.json({ success: false, message: 'New date is not a real calendar date' }, { status: 400 })
  }
  const [hh, mm, ss = 0] = timeText.split(':').map(Number)
  if (hh > 23 || mm > 59 || ss > 59) {
    return NextResponse.json({ success: false, message: 'New time is not a real clock time' }, { status: 400 })
  }
  const time = new Date(Date.UTC(1970, 0, 1, hh, mm, ss))

  const existing = await prisma.appointment_booking_app_appointments.findFirst({
    where: { id: appointmentId, doctormaster: { hospital_id: tenant.hospitalId } },
    select: { id: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
  }

  const updated = await prisma.appointment_booking_app_appointments.update({
    where: { id: appointmentId },
    data: { Reschedule_date: date, Reschedule_time: time, status: 'pending' },
    select: { id: true, status: true, Reschedule_date: true, Reschedule_time: true },
  })

  return NextResponse.json({ success: true, message: 'Appointment rescheduled successfully', data: updated })
}
