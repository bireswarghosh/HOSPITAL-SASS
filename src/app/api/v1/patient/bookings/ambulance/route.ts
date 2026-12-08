import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { catalogScope, legacyCatalogBelongsTo } from '@/lib/patient-auth'
import { createHospitalNotification } from '@/lib/hospital-notifications'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/v1/patient/bookings/ambulance` - the signed-in portal patient books
 * an ambulance pickup (`/patient` "Ambulance" tab). Patient identity, name and
 * phone come from the session, the vehicle (`ambulance_id`) is picked from the
 * same Ambulance Vehicles master shown on `/ambulance-list`. The request starts
 * `pending` for dispatch to confirm. Public route (portal session only, no
 * hospital login).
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

  const ambulanceId = Number(body.ambulance_id)
  const pickupArea = typeof body.pickup_area === 'string' ? body.pickup_area.trim().slice(0, 100) : ''
  const destinationArea =
    typeof body.destination_area === 'string' ? body.destination_area.trim().slice(0, 100) : ''
  const pickupAddress =
    typeof body.pickup_address === 'string' ? body.pickup_address.trim().slice(0, 255) : ''
  const destinationAddress =
    typeof body.destination_address === 'string' ? body.destination_address.trim().slice(0, 255) : ''
  const phoneOverride = typeof body.phone_number === 'string' ? body.phone_number.trim().slice(0, 20) : ''
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : ''

  if (!Number.isInteger(ambulanceId) || ambulanceId <= 0 || !pickupArea || !destinationArea) {
    return NextResponse.json(
      { success: false, message: 'Vehicle, pickup area and destination area are required' },
      { status: 400 }
    )
  }

  try {
    const me = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: { fullName: true, mobileNo: true, hospital_id: true },
    })
    if (!me) {
      return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
    }
    const hospitalId = await resolvePatientHospital(session, me.hospital_id)
    const vehicle = await prisma.appointment_booking_app_ambulance.findFirst({
      where: {
        AND: [
          { id: ambulanceId },
          catalogScope(hospitalId, await legacyCatalogBelongsTo(hospitalId)),
        ],
      },
      select: { id: true, name: true },
    })
    if (!vehicle) {
      return NextResponse.json({ success: false, message: 'Ambulance vehicle not found' }, { status: 404 })
    }

    const created = await prisma.appointment_booking_app_ambulance_pickup.create({
      data: {
        ambulance_id: ambulanceId,
        patient_id: session.patientId,
        hospital_id: hospitalId,
        name: me.fullName.slice(0, 100),
        phone_number: (phoneOverride || me.mobileNo).slice(0, 20),
        pickup_area: pickupArea,
        pickup_address: pickupAddress,
        destination_area: destinationArea,
        destination_address: destinationAddress,
        notes: notes || null,
        status: 'pending',
      },
      select: {
        id: true,
        ambulance_id: true,
        pickup_area: true,
        pickup_address: true,
        destination_area: true,
        destination_address: true,
        name: true,
        phone_number: true,
        status: true,
        patient_id: true,
        hospital_id: true,
        createdAt: true,
        updatedAt: true,
        driver_id: true,
        driver_name: true,
        driver_phone: true,
        vehicle_number: true,
        fare_amount: true,
        payment_status: true,
        payment_method: true,
        transaction_id: true,
        notes: true,
      },
    })
    await createHospitalNotification({
      hospitalId,
      category: 'ambulance',
      title: '🚨 New Ambulance Pickup Request',
      description: `${me.fullName} requested ${vehicle.name} from ${pickupArea} to ${destinationArea}.`,
      bookingId: created.id,
      redirectLink: '/pickup-requests',
    })
    const fullBooking = {
      ...created,
      fare_amount: created.fare_amount !== null && created.fare_amount !== undefined ? Number(created.fare_amount) : 0,
      payment_status: created.payment_status ?? 'unpaid',
      payment_method: created.payment_method ?? 'Cash',
      ambulance_name: vehicle.name,
      patient_name: created.name,
      pickupArea: created.pickup_area,
      pickupLandmark: created.pickup_address,
      destinationArea: created.destination_area,
      destinationLandmark: created.destination_address,
      phone: created.phone_number,
    }
    return NextResponse.json(
      { success: true, message: `${vehicle.name} booked successfully`, booking: fullBooking },
      { status: 201 }
    )
  } catch (e) {
    console.error('patient ambulance booking error:', e)
    return NextResponse.json({ success: false, message: 'Could not book ambulance' }, { status: 500 })
  }
}
