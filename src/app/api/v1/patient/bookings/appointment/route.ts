import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { ensureMeetingForAppointment } from '@/lib/video-meetings'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/v1/patient/bookings/appointment` - the signed-in portal patient
 * books a doctor visit (`/patient` "Book Visit" tab). The doctor is picked
 * from the active telemedicine roster and resolved to its legacy doctor id
 * like the admin flow; the booking is created `pending` under the session
 * patient. Public route (portal session only, no hospital login).
 */
export async function POST(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const doctorId = Number(body.doctor_id)
  const appointmentType = typeof body.appointment_type === 'string' ? body.appointment_type.trim() : ''
  const dateRaw = typeof body.date === 'string' ? body.date.trim() : ''
  const time = typeof body.time === 'string' ? body.time.trim() : ''
  const problem = typeof body.problem === 'string' ? body.problem.trim().slice(0, 255) : null
  if (!Number.isInteger(doctorId) || doctorId <= 0 || !appointmentType || !dateRaw || !time) {
    return NextResponse.json(
      { success: false, message: 'doctor_id, appointment_type, date and time are required' },
      { status: 400 }
    )
  }

  const date = new Date(dateRaw.length <= 10 ? `${dateRaw}T00:00:00` : dateRaw)
  if (Number.isNaN(date.getTime())) {
    return NextResponse.json({ success: false, message: 'Invalid date' }, { status: 400 })
  }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (date < today) {
    return NextResponse.json({ success: false, message: 'Appointment date cannot be in the past' }, { status: 400 })
  }

  try {
    const docs = await prisma.$queryRaw<Array<{ legacy_doctor_id: number | null; status: string | null; doctor_name: string | null }>>`
      SELECT legacy_doctor_id, status, doctor_name FROM telemedicine_doctors WHERE id = ${doctorId} LIMIT 1
    `
    let resolvedDoctorId = docs[0]?.legacy_doctor_id ?? null
    if (docs.length > 0 && (String(docs[0].status ?? 'on').toLowerCase() === 'off' || String(docs[0].status ?? '').toLowerCase() === 'inactive')) {
      return NextResponse.json({ success: false, message: 'This doctor is currently not accepting appointments' }, { status: 400 })
    }
    if (!resolvedDoctorId) {
      const master = await prisma.$queryRaw<Array<{ DoctorId: number }>>`
        SELECT "DoctorId" FROM doctormaster WHERE "DoctorId" = ${doctorId} LIMIT 1
      `
      if (master.length > 0) resolvedDoctorId = master[0].DoctorId
    }
    if (!resolvedDoctorId) {
      return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
    }

    const hospitalId = await resolvePatientHospital(session)
    const created = await prisma.appointment_booking_app_appointments.create({
      data: {
        patient_id: session.patientId,
        hospital_id: hospitalId,
        doctor_id: resolvedDoctorId,
        appointment_type: appointmentType.slice(0, 50),
        date,
        time: time.slice(0, 10),
        problem,
        status: 'pending',
        cancel_reason: '',
        payment_method: 'cash',
      },
      select: { id: true, date: true, time: true, status: true, appointment_type: true },
    })

    // Video consultations get their join link automatically. A provider
    // failure must never block the booking; the join endpoint retries later.
    if (/video|online/i.test(appointmentType) && hospitalId) {
      try {
        await ensureMeetingForAppointment(created.id, hospitalId)
      } catch (meetingError) {
        console.warn('video meeting provisioning deferred:', meetingError)
      }
    }

    return NextResponse.json({ success: true, message: 'Appointment booked successfully', appointment: created }, { status: 201 })
  } catch (e) {
    console.error('patient appointment booking error:', e)
    return NextResponse.json({ success: false, message: 'Could not book appointment' }, { status: 500 })
  }
}
