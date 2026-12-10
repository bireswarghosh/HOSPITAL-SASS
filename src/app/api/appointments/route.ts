import bcrypt from 'bcryptjs'
import { NextResponse, type NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Port of legacy `GET /api/v1/appointments`
 * (snapshots/legacy_backend/routes/appointment.router.js), which backed the
 * `/doctor-wise-appointments` screen.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy had no auth on this router — `app.use('/api/v1/appointments', ...)`
 *    is mounted above the session middleware — and no tenant scoping, so every
 *    appointment in the database was returned to whoever asked. This one
 *    requires a session and filters through `doctormaster`, the only
 *    tenant-bearing side of the relation: `appointment_booking_app_appointments`
 *    itself has no `hospital_id`.
 * 2. Legacy's GET was `prisma.$queryRawUnsafe` with a string-interpolated
 *    `WHERE`, so `?doctor_id=` was injectable. Every filter here is
 *    parameterised, and `doctor_id` is validated before it reaches the query.
 * 3. Legacy returned `res.data.appointments`; kept, so the page reads the same
 *    key. The joined names are flattened to `patient_name` / `doctor_name`,
 *    which is what the legacy SQL aliased them to.
 * 4. Legacy filtered patient name and status in the browser. The same filters
 *    are query parameters here, so the behaviour is identical and the
 *    database does the work.
 * 5. `status=complete` maps to both spellings the column has held, 'complete'
 *    and 'completed'. Legacy's dropdown offered "Completed" but compared
 *    against the single string 'complete', while the router it called wrote
 *    'completed' — so that option matched nothing at all.
 * 6. `status=pending` also matches NULL, which is what legacy's
 *    `!a.status || a.status === 'pending'` did.
 * 7. The response also carries `doctor_qualification` and `doctor_status`.
 *    Legacy grouped the list by iterating `/doctormaster/active` and looking
 *    each doctor's appointments up by id, so any appointment belonging to a
 *    doctor who has since been switched off was never rendered and the screen
 *    silently lost it. Both fields are on the row now, so the page can group
 *    every appointment and label the inactive doctor rather than drop it.
 * 8. `orderBy date desc, time desc` cannot be reproduced faithfully in SQL,
 *    because `time` is a `VarChar(10)` holding values like `'9:00 AM'`. Those
 *    sort lexically, putting '12:00 PM' before '9:00 AM'. Legacy ordered the
 *    same way, so the page's newest-first list is preserved; ties are broken
 *    by `id desc` instead of being left to the engine.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const params = request.nextUrl.searchParams
  const doctorId = params.get('doctor_id')
  const status = (params.get('status') ?? '').trim().toLowerCase()
  const search = (params.get('search') ?? '').trim()
  const type = (params.get('type') ?? '').trim().toLowerCase()

  if (doctorId !== null && !/^\d+$/.test(doctorId)) {
    return NextResponse.json({ success: false, message: 'Invalid doctor_id' }, { status: 400 })
  }

  // `AND` rather than `OR` at the top level, because the status clause and the
  // search clause are both OR-groups and Prisma merges sibling keys.
  const and: Prisma.appointment_booking_app_appointmentsWhereInput[] = []

  if (status !== '' && status !== 'all') {
    if (status === 'complete' || status === 'completed') {
      and.push({ status: { in: ['complete', 'completed'] } })
    } else if (status === 'pending') {
      // A row also counts as pending while the column is still NULL.
      and.push({ OR: [{ status: 'pending' }, { status: null }] })
    } else {
      and.push({ status })
    }
  }

  if (search) {
    and.push({
      OR: [
        { appointment_booking_app_patient: { fullName: { contains: search, mode: 'insensitive' as const } } },
        { problem: { contains: search, mode: 'insensitive' as const } },
      ],
    })
  }

  try {
    const rows = await prisma.appointment_booking_app_appointments.findMany({
      where: {
        // Tenant filter directly on the row (the table has hospital_id); the
        // doctor join is kept for the display fields only.
        hospital_id: tenant.hospitalId,
        ...(doctorId !== null ? { doctor_id: Number(doctorId) } : {}),
        ...(type ? { appointment_type: type } : {}),
        ...(and.length > 0 ? { AND: and } : {}),
      },
      select: {
        id: true,
        patient_id: true,
        doctor_id: true,
        appointment_type: true,
        date: true,
        time: true,
        problem: true,
        status: true,
        cancel_reason: true,
        Reschedule_date: true,
        Reschedule_time: true,
        createdAt: true,
        appointment_booking_app_patient: { select: { fullName: true, mobileNo: true } },
        doctormaster: { select: { Doctor: true, Qualification: true, Status: true } },
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
    })

    // The generated Prisma client predates the video meeting columns, so read
    // them separately and attach them to the list.
    const ids = rows.map((r) => r.id)
    let meetings: Array<{
      id: number
      video_provider: string | null
      video_call_link: string | null
    }> = []
    if (ids.length > 0) {
      try {
        meetings = await prisma.$queryRawUnsafe(
          `SELECT id, video_provider, video_call_link
           FROM appointment_booking_app_appointments
           WHERE hospital_id = $1 AND id = ANY($2::int[])`,
          tenant.hospitalId,
          ids
        )
      } catch {
        // Video columns may not exist yet in some environments; fall back to nulls.
        meetings = []
      }
    }
    const meetingById = new Map(meetings.map((m) => [m.id, m]))

    const appointments = rows.map((r) => ({
      id: r.id,
      patient_id: r.patient_id,
      doctor_id: r.doctor_id,
      appointment_type: r.appointment_type,
      video_provider: meetingById.get(r.id)?.video_provider ?? null,
      video_call_link: meetingById.get(r.id)?.video_call_link ?? null,
      video_join_payload: null,
      date: r.date,
      time: r.time,
      problem: r.problem,
      status: r.status,
      cancel_reason: r.cancel_reason,
      Reschedule_date: r.Reschedule_date,
      Reschedule_time: r.Reschedule_time,
      patient_name: r.appointment_booking_app_patient?.fullName ?? null,
      patient_phone: r.appointment_booking_app_patient?.mobileNo ?? null,
      createdAt: r.createdAt ? r.createdAt.toISOString() : null,
      doctor_name: r.doctormaster?.Doctor ?? null,
      doctor_qualification: r.doctormaster?.Qualification ?? null,
      // Legacy grouped by iterating `/doctormaster/active`, so an appointment for
      // a doctor who has since been switched off had nowhere to render and was
      // simply unreachable from the screen. Carried on the row instead, so the
      // page can group every appointment and flag the inactive doctor.
      doctor_status: r.doctormaster?.Status ?? null,
    }))

    return NextResponse.json({ success: true, count: appointments.length, appointments })
  } catch (err) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Failed to load appointments' },
      { status: 500 }
    )
  }
}

/**
 * `POST /api/appointments` - Admin/Receptionist web booking from `/doctor-wise-appointments`.
 * Creates an appointment in `appointment_booking_app_appointments` scoped to `tenant.hospitalId`.
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const rawDoctorId = Number(body.doctor_id)
  if (!Number.isInteger(rawDoctorId) || rawDoctorId <= 0) {
    return NextResponse.json({ success: false, message: 'Please select a doctor' }, { status: 400 })
  }

  // Resolve doctormaster row (accepts either doctormaster.DoctorId or telemedicine_doctors.id)
  let doctor = await prisma.doctormaster.findFirst({
    where: { DoctorId: rawDoctorId, hospital_id: tenant.hospitalId },
    select: { DoctorId: true, Doctor: true, OnlineTeleRate: true, OfflineTeleRate: true },
  })
  if (!doctor) {
    const tele = await prisma.$queryRawUnsafe<
      Array<{
        id: number
        doctor_name: string
        qualification: string | null
        email: string | null
        phone: string | null
        password: string | null
        online_rate: number | null
        offline_rate: number | null
        status: string | null
        legacy_doctor_id: number | null
      }>
    >(
      `SELECT id, doctor_name, qualification, email, phone, password, online_rate, offline_rate, status, legacy_doctor_id
         FROM telemedicine_doctors
        WHERE id = $1 AND hospital_id = $2
        LIMIT 1`,
      rawDoctorId,
      tenant.hospitalId
    )
    const td = tele[0]
    if (td) {
      if (td.legacy_doctor_id) {
        doctor = await prisma.doctormaster.findFirst({
          where: { DoctorId: td.legacy_doctor_id, hospital_id: tenant.hospitalId },
          select: { DoctorId: true, Doctor: true, OnlineTeleRate: true, OfflineTeleRate: true },
        })
      }
      if (!doctor) {
        doctor = await prisma.doctormaster.create({
          data: {
            Doctor: td.doctor_name,
            Qualification: td.qualification,
            Phone: td.phone,
            Email: td.email,
            Password: td.password,
            OnlineTeleRate: td.online_rate ?? 0,
            OfflineTeleRate: td.offline_rate ?? 0,
            TelemedicineYN: 'Y',
            Status: td.status === 'off' ? 'off' : 'on',
            hospital_id: tenant.hospitalId,
          },
          select: { DoctorId: true, Doctor: true, OnlineTeleRate: true, OfflineTeleRate: true },
        })
        await prisma.$executeRawUnsafe(
          `UPDATE telemedicine_doctors SET legacy_doctor_id = $1 WHERE id = $2`,
          doctor.DoctorId,
          td.id
        ).catch(() => {})
      }
    }
  }
  if (!doctor) {
    return NextResponse.json({ success: false, message: 'Doctor not found in this hospital' }, { status: 404 })
  }

  let patientId = Number(body.patient_id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    const pName = typeof body.patient_name === 'string' ? body.patient_name.trim() : ''
    const pPhone = typeof body.patient_phone === 'string' ? body.patient_phone.trim() : ''
    if (!pName || !pPhone) {
      return NextResponse.json(
        { success: false, message: 'Select a patient or enter patient name & mobile number' },
        { status: 400 }
      )
    }
    const existingPat = await prisma.appointment_booking_app_patient.findFirst({
      where: { hospital_id: tenant.hospitalId, mobileNo: pPhone },
      select: { id: true },
    })
    if (existingPat) {
      patientId = existingPat.id
    } else {
      const createdPat = await prisma.appointment_booking_app_patient.create({
        data: {
          fullName: pName,
          mobileNo: pPhone,
          email: `${pPhone.replace(/\D/g, '') || Date.now()}@walkin.local`,
          password: await bcrypt.hash(pPhone, 8),
          hospital_id: tenant.hospitalId,
        },
        select: { id: true },
      })
      patientId = createdPat.id
    }
  } else {
    const owned = await prisma.appointment_booking_app_patient.findFirst({
      where: { id: patientId, hospital_id: tenant.hospitalId },
      select: { id: true },
    })
    if (!owned) {
      return NextResponse.json({ success: false, message: 'Patient not found in this hospital' }, { status: 404 })
    }
  }

  const dateStr = typeof body.date === 'string' ? body.date.trim() : ''
  const parsedDate = dateStr ? new Date(`${dateStr.slice(0, 10)}T00:00:00.000Z`) : null
  if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
    return NextResponse.json({ success: false, message: 'Valid appointment date is required' }, { status: 400 })
  }

  const time = typeof body.time === 'string' && body.time.trim() ? body.time.trim().slice(0, 10) : '10:00 AM'
  const appointmentType =
    typeof body.appointment_type === 'string' && body.appointment_type.trim()
      ? body.appointment_type.trim()
      : 'Video Consultation'
  const isVideo = appointmentType.toLowerCase().includes('video') || appointmentType.toLowerCase().includes('online')
  const rate = isVideo ? Number(doctor.OnlineTeleRate ?? 0) : Number(doctor.OfflineTeleRate ?? 0)
  const price = body.booking_price != null && Number.isFinite(Number(body.booking_price)) ? Number(body.booking_price) : rate
  const paymentMethod = typeof body.payment_method === 'string' && body.payment_method.trim() ? body.payment_method.trim() : 'Cash'
  const status = typeof body.status === 'string' && body.status.trim() ? body.status.trim().toLowerCase() : 'confirmed'
  const problem = typeof body.problem === 'string' ? body.problem.trim().slice(0, 255) : null

  const created = await prisma.appointment_booking_app_appointments.create({
    data: {
      hospital_id: tenant.hospitalId,
      patient_id: patientId,
      doctor_id: doctor.DoctorId,
      appointment_type: appointmentType,
      date: parsedDate,
      time,
      problem,
      status,
      cancel_reason: '',
      payment_method: paymentMethod,
      booking_price: price,
    },
    select: { id: true },
  })

  return NextResponse.json(
    {
      success: true,
      message: `Appointment #${created.id} booked successfully`,
      appointment_id: created.id,
    },
    { status: 201 }
  )
}
