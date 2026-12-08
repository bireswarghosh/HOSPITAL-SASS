import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { catalogScope, legacyCatalogBelongsTo } from '@/lib/patient-auth'
import { createHospitalNotification } from '@/lib/hospital-notifications'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/v1/patient/bookings/nursing` - the signed-in portal patient books
 * a nursing care package (`/patient` "Care Packages" tab). Patient identity
 * comes from the session, so the booking is always filed under the right
 * account; the booking starts `pending` for the front desk to confirm. Public
 * route (portal session only, no hospital login).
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

  const packageId = Number(body.nursing_package_id)
  const startRaw = typeof body.start_date === 'string' ? body.start_date.trim() : ''
  const endRaw = typeof body.end_date === 'string' ? body.end_date.trim() : ''
  const address = typeof body.address === 'string' ? body.address.trim().slice(0, 500) : ''
  const preferredNurseId =
    body.preferred_nurse_id === undefined || body.preferred_nurse_id === null || body.preferred_nurse_id === ''
      ? null
      : Number(body.preferred_nurse_id)
  const preferredNurseName =
    typeof body.preferred_nurse_name === 'string' ? body.preferred_nurse_name.trim().slice(0, 100) : ''
  if (!Number.isInteger(packageId) || packageId <= 0 || !startRaw || !endRaw || !address) {
    return NextResponse.json(
      { success: false, message: 'Care package, start date, end date and service address are required' },
      { status: 400 }
    )
  }
  if (preferredNurseId !== null && (!Number.isInteger(preferredNurseId) || preferredNurseId <= 0)) {
    return NextResponse.json({ success: false, message: 'Invalid preferred nurse' }, { status: 400 })
  }

  const startDate = new Date(startRaw.length <= 10 ? `${startRaw}T00:00:00` : startRaw)
  const endDate = new Date(endRaw.length <= 10 ? `${endRaw}T00:00:00` : endRaw)
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return NextResponse.json({ success: false, message: 'Invalid dates' }, { status: 400 })
  }
  if (startDate > endDate) {
    return NextResponse.json({ success: false, message: 'End date cannot be before start date' }, { status: 400 })
  }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (startDate < today) {
    return NextResponse.json({ success: false, message: 'Start date cannot be in the past' }, { status: 400 })
  }

  try {
    const me = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: { fullName: true, mobileNo: true, email: true, gender: true, age: true, hospital_id: true },
    })
    if (!me) {
      return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
    }
    const hospitalId = await resolvePatientHospital(session, me.hospital_id)
    const pkg = await prisma.appointment_booking_app_nursing_packages.findFirst({
      where: {
        AND: [
          { id: packageId },
          catalogScope(hospitalId, await legacyCatalogBelongsTo(hospitalId)),
        ],
      },
      select: { id: true, package_name: true, duration: true, price: true, advance_booking_price: true },
    })
    if (!pkg) {
      return NextResponse.json({ success: false, message: 'Care package not found' }, { status: 404 })
    }

    const created = await prisma.appointment_booking_app_nursing_bookings.create({
      data: {
        nursing_package_id: packageId,
        patient_id: session.patientId,
        hospital_id: hospitalId,
        start_date: startDate,
        end_date: endDate,
        existing_patient: 'no',
        patient_name: me.fullName.slice(0, 100),
        phone_number: me.mobileNo.slice(0, 20),
        email: me.email.slice(0, 100),
        gender: me.gender,
        age: me.age,
        address,
        advance_booking: 0,
        status: 'pending',
        notes:
          preferredNurseId !== null || preferredNurseName
            ? `Preferred nurse: ${preferredNurseName || `#${preferredNurseId}`}${preferredNurseId !== null ? ` (ID ${preferredNurseId})` : ''} — requested by patient via portal.`
            : null,
      },
      select: {
        id: true,
        nursing_package_id: true,
        patient_id: true,
        hospital_id: true,
        patient_name: true,
        phone_number: true,
        email: true,
        address: true,
        start_date: true,
        end_date: true,
        status: true,
        payment_status: true,
        payment_method: true,
        assigned_nurse_id: true,
        assigned_nurse_name: true,
        assigned_nurse_phone: true,
        notes: true,
      },
    })
    await createHospitalNotification({
      hospitalId,
      category: 'nursing',
      title: '🩺 New Nursing Care Booking',
      description: `${me.fullName} booked ${pkg.package_name} (${startRaw} to ${endRaw}).`,
      bookingId: created.id,
      redirectLink: '/nursing-bookings',
    })
    const fullBooking = {
      ...created,
      package_name: pkg.package_name,
      duration: pkg.duration,
      price: pkg.price !== null && pkg.price !== undefined ? Number(pkg.price) : 0,
      advance_booking_price: pkg.advance_booking_price !== null && pkg.advance_booking_price !== undefined ? Number(pkg.advance_booking_price) : 0,
      payment_status: created.payment_status ?? 'unpaid',
      payment_method: created.payment_method ?? 'Cash',
    }
    return NextResponse.json({ success: true, message: `${pkg.package_name} booked successfully`, booking: fullBooking }, { status: 201 })
  } catch (e) {
    console.error('patient nursing booking error:', e)
    return NextResponse.json({ success: false, message: 'Could not book care package' }, { status: 500 })
  }
}
