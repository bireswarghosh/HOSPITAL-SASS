import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { legacyCatalogBelongsTo } from '@/lib/patient-auth'
import { ensureMeetingForAppointment } from '@/lib/video-meetings'
import { computeDoctorQuota } from '@/lib/doctor-quota'
import { createHospitalNotification } from '@/lib/hospital-notifications'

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
    const hospitalId = await resolvePatientHospital(session)
    const includeLegacy = await legacyCatalogBelongsTo(hospitalId)
    const docs = await prisma.$queryRaw<
      Array<{
        id: number
        legacy_doctor_id: number | null
        status: string | null
        doctor_name: string | null
        online_rate: unknown
        offline_rate: unknown
        max_daily_bookings: number | null
        booking_quota_config: string | null
        hospital_id: number | null
      }>
    >`
      SELECT id, legacy_doctor_id, status, doctor_name, hospital_id,
             COALESCE(online_rate, 0)::float8 AS online_rate,
             COALESCE(offline_rate, 0)::float8 AS offline_rate,
             max_daily_bookings, booking_quota_config
        FROM telemedicine_doctors
       WHERE (id = ${doctorId} OR legacy_doctor_id = ${doctorId})
         AND (${hospitalId}::int IS NULL OR hospital_id = ${hospitalId} OR (${includeLegacy}::boolean AND hospital_id IS NULL))
       LIMIT 1
    `
    let resolvedDoctorId = docs[0]?.legacy_doctor_id ?? (docs[0]?.id ?? null)
    let doctorName = docs[0]?.doctor_name ?? null
    let onlineRate = Number(docs[0]?.online_rate ?? 0)
    let offlineRate = Number(docs[0]?.offline_rate ?? 0)
    let bookingPrice = 0
    const isVideoBooking = /video|online/i.test(appointmentType)
    if (docs.length > 0) {
      if (String(docs[0].status ?? 'on').toLowerCase() === 'off' || String(docs[0].status ?? '').toLowerCase() === 'inactive') {
        return NextResponse.json({ success: false, message: 'This doctor is currently not accepting appointments' }, { status: 400 })
      }
      if (isVideoBooking && onlineRate <= 0) {
        return NextResponse.json({ success: false, message: 'Online video consultation is not available for this doctor (online rate is 0)' }, { status: 400 })
      }
      if (!isVideoBooking && offlineRate <= 0) {
        return NextResponse.json({ success: false, message: 'Offline OPD visit is not available for this doctor (offline rate is 0)' }, { status: 400 })
      }
      bookingPrice = isVideoBooking ? onlineRate : offlineRate
    }
    if (!resolvedDoctorId) {
      const master = await prisma.$queryRaw<Array<{ DoctorId: number; Doctor: string | null; IndoorRate: unknown }>>`
        SELECT "DoctorId", "Doctor", "IndoorRate"
          FROM doctormaster
         WHERE "DoctorId" = ${doctorId}
           AND (${hospitalId}::int IS NULL OR hospital_id = ${hospitalId} OR (${includeLegacy}::boolean AND hospital_id IS NULL))
         LIMIT 1
      `
      if (master.length > 0) {
        resolvedDoctorId = master[0].DoctorId
        doctorName = doctorName ?? master[0].Doctor ?? null
        if (bookingPrice <= 0) {
          bookingPrice = Number(master[0].IndoorRate ?? 0)
          onlineRate = bookingPrice
          offlineRate = bookingPrice
        }
      }
    }
    if (!resolvedDoctorId) {
      return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
    }

    const dateStr = date.toISOString().slice(0, 10)
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`)
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`)
    const currentBookings = await prisma.appointment_booking_app_appointments.count({
      where: {
        doctor_id: resolvedDoctorId,
        ...(hospitalId !== null ? { hospital_id: hospitalId } : {}),
        date: { gte: startOfDay, lte: endOfDay },
        OR: [{ status: null }, { status: { notIn: ['cancelled', 'canceled', 'rejected'] } }],
      },
    })

    const preQuota = computeDoctorQuota({
      dateStr,
      maxDailyBookings: docs[0]?.max_daily_bookings,
      bookingQuotaConfig: docs[0]?.booking_quota_config,
      bookedCount: currentBookings,
    })

    if (preQuota.is_queue_full) {
      return NextResponse.json(
        {
          success: false,
          queue_full: true,
          message: `Dr. ${doctorName || 'Selected Doctor'} has reached the maximum booking limit (${preQuota.max_daily_bookings} appointments) for ${dateStr}. No more appointments can be booked for this date.`,
          quota_info: preQuota,
        },
        { status: 409 }
      )
    }
    const queueNumber = currentBookings + 1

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
        payment_method: 'Online',
        booking_price: bookingPrice,
      },
      select: {
        id: true,
        patient_id: true,
        hospital_id: true,
        doctor_id: true,
        date: true,
        time: true,
        problem: true,
        status: true,
        appointment_type: true,
        booking_price: true,
        payment_method: true,
        transaction_id: true,
        createdAt: true,
      },
    })

    // Video consultations get their join link automatically. A provider
    // failure must never block the booking; the join endpoint retries later.
    let meetingUrl: string | null = null
    if (/video|online/i.test(appointmentType) && hospitalId) {
      try {
        const meeting = await ensureMeetingForAppointment(created.id, hospitalId)
        meetingUrl = (meeting as { video_call_link?: string | null } | null)?.video_call_link ?? null
      } catch (meetingError) {
        console.warn('video meeting provisioning deferred:', meetingError)
      }
    }

    await createHospitalNotification({
      hospitalId,
      category: 'doctor_booking',
      title: '👨‍⚕️ New Doctor Appointment Request',
      description: `Queue #${queueNumber} — Patient #${session.patientId} booked ${doctorName ?? 'Doctor'} (${appointmentType}) on ${dateRaw} at ${time}.`,
      bookingId: created.id,
      redirectLink: '/doctor-wise-appointments',
    })

    const priceNum = Number(created.booking_price ?? bookingPrice ?? 0)
    const postQuota = computeDoctorQuota({
      dateStr,
      maxDailyBookings: docs[0]?.max_daily_bookings,
      bookingQuotaConfig: docs[0]?.booking_quota_config,
      bookedCount: currentBookings + 1,
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Appointment booked successfully',
        appointment: {
          ...created,
          doctor_name: doctorName ?? '—',
          online_rate: onlineRate,
          offline_rate: offlineRate,
          booking_price: priceNum,
          payment_status: created.transaction_id ? 'paid' : 'unpaid',
          canPayOnline: priceNum > 0 && !created.transaction_id,
          video_call_link: meetingUrl,
          queue_number: queueNumber,
          quota_info: postQuota,
        },
      },
      { status: 201 }
    )
  } catch (e) {
    console.error('patient appointment booking error:', e)
    return NextResponse.json({ success: false, message: 'Could not book appointment' }, { status: 500 })
  }
}
