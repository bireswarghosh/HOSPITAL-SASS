import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

const BOOKING_TYPES = ['ambulance', 'nursing', 'diagnostic', 'package', 'appointment', 'health_card'] as const
type BookingType = (typeof BOOKING_TYPES)[number]

type RzpRow = { razorpay_key: string | null; razorpay_secret: string | null }

/**
 * `POST /api/v1/patient/payments/create-order` - creates a Razorpay order for
 * any User App booking (`ambulance`, `nursing`, `diagnostic`, `package`, or
 * `appointment`), scoped to the booking's `hospital_id` so each tenant uses
 * its own Razorpay credentials.
 */
export async function POST(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  let body: { booking_type?: unknown; booking_id?: unknown; amount?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const bookingTypeRaw = typeof body.booking_type === 'string' ? body.booking_type.trim().toLowerCase() : ''
  if (!(BOOKING_TYPES as readonly string[]).includes(bookingTypeRaw)) {
    return NextResponse.json(
      { success: false, message: `booking_type must be one of: ${BOOKING_TYPES.join(', ')}` },
      { status: 400 }
    )
  }
  const bookingType = bookingTypeRaw as BookingType
  const bookingId = Number(body.booking_id)
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return NextResponse.json({ success: false, message: 'Valid booking_id is required' }, { status: 400 })
  }

  try {
    let hospitalId: number | null = session.hospitalId ?? null
    let computedAmount = 0

    if (bookingType === 'ambulance') {
      const row = await prisma.appointment_booking_app_ambulance_pickup.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        select: { id: true, hospital_id: true, fare_amount: true, payment_status: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Ambulance booking not found' }, { status: 404 })
      if (String(row.payment_status ?? '').toLowerCase() === 'paid') {
        return NextResponse.json(
          { success: false, already_paid: true, message: 'Payment is already completed for this ambulance booking. Duplicate payment is not allowed.' },
          { status: 409 }
        )
      }
      hospitalId = row.hospital_id ?? hospitalId
      computedAmount = Number(row.fare_amount ?? 0)
    } else if (bookingType === 'nursing') {
      const row = await prisma.appointment_booking_app_nursing_bookings.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        include: {
          appointment_booking_app_nursing_packages: { select: { price: true, advance_booking_price: true } },
        },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Nursing booking not found' }, { status: 404 })
      if (String(row.payment_status ?? '').toLowerCase() === 'paid') {
        return NextResponse.json(
          { success: false, already_paid: true, message: 'Payment is already completed for this nursing booking. Duplicate payment is not allowed.' },
          { status: 409 }
        )
      }
      hospitalId = row.hospital_id ?? hospitalId
      const adv = Number(row.appointment_booking_app_nursing_packages?.advance_booking_price ?? 0)
      const full = Number(row.appointment_booking_app_nursing_packages?.price ?? 0)
      computedAmount = adv > 0 ? adv : full
    } else if (bookingType === 'diagnostic') {
      const row = await prisma.diagnostic_bookings.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        select: { id: true, hospital_id: true, total_rate: true, due_amount: true, advance_amount: true, razorpay_payment_id: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Diagnostic booking not found' }, { status: 404 })
      if (row.razorpay_payment_id || (Number(row.total_rate ?? 0) > 0 && Number(row.due_amount ?? 0) === 0)) {
        return NextResponse.json(
          { success: false, already_paid: true, message: 'Payment is already completed for this diagnostic booking. Duplicate payment is not allowed.' },
          { status: 409 }
        )
      }
      hospitalId = row.hospital_id ?? hospitalId
      const due = Number(row.due_amount ?? 0)
      const total = Number(row.total_rate ?? 0)
      computedAmount = due > 0 ? due : total
    } else if (bookingType === 'package') {
      const row = await prisma.appointment_booking_app_package_purchases.findFirst({
        where: { id: bookingId, patientId: session.patientId },
        select: { id: true, hospital_id: true, purchaseAmount: true, paymentStatus: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Package booking not found' }, { status: 404 })
      if (String(row.paymentStatus ?? '').toLowerCase() === 'paid') {
        return NextResponse.json(
          { success: false, already_paid: true, message: 'Payment is already completed for this health package. Duplicate payment is not allowed.' },
          { status: 409 }
        )
      }
      hospitalId = row.hospital_id ?? hospitalId
      computedAmount = Number(row.purchaseAmount ?? 0)
    } else if (bookingType === 'appointment') {
      const row = await prisma.appointment_booking_app_appointments.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        select: { id: true, hospital_id: true, booking_price: true, transaction_id: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
      if (row.transaction_id) {
        return NextResponse.json(
          { success: false, already_paid: true, message: 'Payment is already completed for this appointment. Duplicate payment is not allowed.' },
          { status: 409 }
        )
      }
      hospitalId = row.hospital_id ?? hospitalId
      computedAmount = Number(row.booking_price ?? 0)
    } else if (bookingType === 'health_card') {
      const me = await prisma.appointment_booking_app_patient.findUnique({
        where: { id: session.patientId },
        select: { mobileNo: true },
      })
      const row = await (prisma as any).health_cards.findFirst({
        where: { id: bookingId, ...(me?.mobileNo ? { primary_phone_no: me.mobileNo } : {}) },
        include: { health_card_plans: { select: { card_price: true } } },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Health card request not found' }, { status: 404 })
      if (String(row.status ?? '').toUpperCase() === 'ACTIVE') {
        return NextResponse.json(
          { success: false, already_paid: true, message: 'Payment is already completed for this health card. Duplicate payment is not allowed.' },
          { status: 409 }
        )
      }
      hospitalId = row.hospital_id ?? hospitalId
      computedAmount = Number(row.health_card_plans?.card_price ?? 0)
    }

    if (!Number.isFinite(computedAmount) || computedAmount <= 0) {
      return NextResponse.json(
        { success: false, message: 'Booking amount is not set yet; please wait for admin fare/price assignment' },
        { status: 400 }
      )
    }

    const requestedAmount = Number(body.amount)
    if (body.amount !== undefined && body.amount !== null && body.amount !== '' && (!Number.isFinite(requestedAmount) || Math.abs(requestedAmount - computedAmount) > 0.01)) {
      return NextResponse.json(
        {
          success: false,
          message: `Exact full booking amount of ₹${computedAmount} is required (cannot pay more or less than ₹${computedAmount})`,
          expected_amount: computedAmount,
        },
        { status: 400 }
      )
    }
    const payAmount = computedAmount

    const rzpRows = await prisma.$queryRawUnsafe<RzpRow[]>(
      hospitalId
        ? `SELECT razorpay_key, razorpay_secret
             FROM appointment_booking_app_rozerpaysecrect
            WHERE hospital_id = $1 OR hospital_id IS NULL
            ORDER BY (hospital_id IS NULL) ASC, id DESC
            LIMIT 1`
        : `SELECT razorpay_key, razorpay_secret
             FROM appointment_booking_app_rozerpaysecrect
            ORDER BY id DESC
            LIMIT 1`,
      ...(hospitalId ? [hospitalId] : [])
    )
    const rzp = rzpRows[0]
    if (!rzp?.razorpay_key || !rzp?.razorpay_secret) {
      return NextResponse.json(
        { success: false, message: 'Razorpay payment gateway is not configured for this hospital' },
        { status: 400 }
      )
    }

    const amountInPaise = Math.round(payAmount * 100)
    const auth = Buffer.from(`${rzp.razorpay_key}:${rzp.razorpay_secret}`).toString('base64')
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: 'INR',
        receipt: `${bookingType}_${bookingId}_${Date.now()}`,
        notes: {
          booking_type: bookingType,
          booking_id: String(bookingId),
          patient_id: String(session.patientId),
          hospital_id: hospitalId ? String(hospitalId) : '',
        },
      }),
    })

    const rzpData = (await rzpRes.json().catch(() => ({}))) as { id?: string; error?: { description?: string } }
    if (!rzpRes.ok || !rzpData.id) {
      return NextResponse.json(
        { success: false, message: rzpData.error?.description ?? 'Failed to create Razorpay order' },
        { status: 502 }
      )
    }

    if (bookingType === 'diagnostic') {
      await prisma.diagnostic_bookings.update({
        where: { id: bookingId },
        data: { razorpay_order_id: rzpData.id },
      })
    }

    return NextResponse.json({
      success: true,
      order_id: rzpData.id,
      amount: payAmount,
      currency: 'INR',
      key_id: rzp.razorpay_key,
      razorpay_key: rzp.razorpay_key,
      booking_type: bookingType,
      booking_id: bookingId,
    })
  } catch (e) {
    console.error('patient payments create-order error:', e)
    return NextResponse.json({ success: false, message: 'Could not create payment order' }, { status: 500 })
  }
}
