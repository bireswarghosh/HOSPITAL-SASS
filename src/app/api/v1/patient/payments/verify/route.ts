import { NextResponse, type NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { createHospitalNotification } from '@/lib/hospital-notifications'

export const dynamic = 'force-dynamic'

const BOOKING_TYPES = [
  'ambulance',
  'nursing',
  'diagnostic',
  'package',
  'appointment',
  'prescription',
  'health_card',
] as const
type BookingType = (typeof BOOKING_TYPES)[number]

type RzpRow = { razorpay_secret: string | null }

/**
 * `POST /api/v1/patient/payments/verify` - verifies a Razorpay payment
 * signature (or records a `cash` payment choice) for any User App booking
 * (`ambulance`, `nursing`, `diagnostic`, `package`, `appointment`), updates the
 * booking status/payment columns, and notifies the hospital dashboard.
 */
export async function POST(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  let body: {
    booking_type?: unknown
    booking_id?: unknown
    payment_method?: unknown
    transaction_id?: unknown
    razorpay_order_id?: unknown
    razorpay_payment_id?: unknown
    razorpay_signature?: unknown
    amount?: unknown
    fare_amount?: unknown
    paid_amount?: unknown
  }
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

  const rawMethod = typeof body.payment_method === 'string' ? body.payment_method.trim() : ''
  const paymentMode = rawMethod.toLowerCase() === 'cash' ? 'cash' : 'razorpay'

  const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : ''
  const paymentId =
    typeof body.razorpay_payment_id === 'string' && body.razorpay_payment_id.trim()
      ? body.razorpay_payment_id.trim()
      : typeof body.transaction_id === 'string'
        ? body.transaction_id.trim()
        : ''
  const signature = typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : ''

  const rawAmount = body.amount ?? body.fare_amount ?? body.paid_amount
  const suppliedAmount = rawAmount !== undefined && rawAmount !== null && rawAmount !== '' ? Number(rawAmount) : null

  if (paymentMode === 'razorpay' && !paymentId) {
    return NextResponse.json(
      { success: false, message: 'transaction_id (or razorpay_payment_id) is required for online payment' },
      { status: 400 }
    )
  }

  try {
    let hospitalId: number | null = session.hospitalId ?? null
    let expectedAmount = 0

    if (bookingType === 'ambulance') {
      const row = await prisma.appointment_booking_app_ambulance_pickup.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        select: { id: true, hospital_id: true, status: true, payment_status: true, fare_amount: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Ambulance booking not found' }, { status: 404 })
      if (String(row.payment_status ?? '').toLowerCase() === 'paid') {
        return NextResponse.json(
          { success: false, already_paid: true, message: 'Payment is already completed for this ambulance booking. Duplicate payment is not allowed.' },
          { status: 409 }
        )
      }
      hospitalId = row.hospital_id ?? hospitalId
      expectedAmount = Number(row.fare_amount ?? 0)
    } else if (bookingType === 'nursing') {
      const row = await prisma.appointment_booking_app_nursing_bookings.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        include: { appointment_booking_app_nursing_packages: { select: { price: true, advance_booking_price: true } } },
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
      expectedAmount = adv > 0 ? adv : full
    } else if (bookingType === 'diagnostic') {
      const row = await prisma.diagnostic_bookings.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        select: { id: true, hospital_id: true, total_rate: true, due_amount: true, razorpay_payment_id: true },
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
      expectedAmount = due > 0 ? due : total
    } else if (bookingType === 'package') {
      const row = await prisma.appointment_booking_app_package_purchases.findFirst({
        where: { id: bookingId, patientId: session.patientId },
        select: { id: true, hospital_id: true, paymentStatus: true, purchaseAmount: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Package booking not found' }, { status: 404 })
      if (String(row.paymentStatus ?? '').toLowerCase() === 'paid') {
        return NextResponse.json(
          { success: false, already_paid: true, message: 'Payment is already completed for this health package. Duplicate payment is not allowed.' },
          { status: 409 }
        )
      }
      hospitalId = row.hospital_id ?? hospitalId
      expectedAmount = Number(row.purchaseAmount ?? 0)
    } else if (bookingType === 'appointment') {
      const row = await prisma.appointment_booking_app_appointments.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        select: { id: true, hospital_id: true, transaction_id: true, booking_price: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
      if (row.transaction_id) {
        return NextResponse.json(
          { success: false, already_paid: true, message: 'Payment is already completed for this appointment. Duplicate payment is not allowed.' },
          { status: 409 }
        )
      }
      hospitalId = row.hospital_id ?? hospitalId
      expectedAmount = Number(row.booking_price ?? 0)
    } else if (bookingType === 'prescription') {
      const row = await prisma.appointment_booking_app_prescription_delivery.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        select: { id: true, hospital_id: true, status: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Prescription delivery order not found' }, { status: 404 })
      if (String(row.status ?? '').toLowerCase() === 'paid' || String(row.status ?? '').toLowerCase() === 'confirmed') {
        return NextResponse.json(
          { success: false, already_paid: true, message: 'Payment is already completed for this prescription order. Duplicate payment is not allowed.' },
          { status: 409 }
        )
      }
      hospitalId = row.hospital_id ?? hospitalId
      expectedAmount = suppliedAmount && Number.isFinite(suppliedAmount) && suppliedAmount > 0 ? suppliedAmount : 0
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
      expectedAmount = Number(row.health_card_plans?.card_price ?? 0)
    }

    if (
      suppliedAmount !== null &&
      expectedAmount > 0 &&
      (!Number.isFinite(suppliedAmount) || Math.abs(suppliedAmount - expectedAmount) > 0.01)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: `Exact booking amount ₹${expectedAmount} is required (received ₹${suppliedAmount})`,
          expected_amount: expectedAmount,
        },
        { status: 400 }
      )
    }
    const finalAmount = expectedAmount > 0 ? expectedAmount : (suppliedAmount && Number.isFinite(suppliedAmount) ? suppliedAmount : 0)

    if (paymentMode === 'razorpay' && orderId && signature) {
      const rzpRows = await prisma.$queryRawUnsafe<RzpRow[]>(
        hospitalId
          ? `SELECT razorpay_secret
               FROM appointment_booking_app_rozerpaysecrect
              WHERE hospital_id = $1 OR hospital_id IS NULL
              ORDER BY (hospital_id IS NULL) ASC, id DESC
              LIMIT 1`
          : `SELECT razorpay_secret
               FROM appointment_booking_app_rozerpaysecrect
              ORDER BY id DESC
              LIMIT 1`,
        ...(hospitalId ? [hospitalId] : [])
      )
      const secret = rzpRows[0]?.razorpay_secret
      if (!secret) {
        return NextResponse.json({ success: false, message: 'Razorpay secret not configured' }, { status: 400 })
      }
      const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
      if (expected !== signature) {
        return NextResponse.json({ success: false, message: 'Invalid payment signature' }, { status: 400 })
      }
    }

    const isCash = paymentMode === 'cash'
    const newPaymentStatus = isCash ? 'cash_pending' : 'paid'
    const newPaymentMethod = isCash ? 'Cash' : rawMethod || 'Online'

    if (bookingType === 'ambulance') {
      await prisma.appointment_booking_app_ambulance_pickup.update({
        where: { id: bookingId },
        data: {
          payment_status: newPaymentStatus,
          payment_method: newPaymentMethod,
          ...(isCash ? {} : { transaction_id: paymentId, status: 'confirmed' }),
        },
      })
    } else if (bookingType === 'nursing') {
      await prisma.appointment_booking_app_nursing_bookings.update({
        where: { id: bookingId },
        data: {
          payment_status: newPaymentStatus,
          payment_method: newPaymentMethod,
          ...(isCash ? {} : { status: 'confirmed' }),
        },
      })
    } else if (bookingType === 'diagnostic') {
      await prisma.diagnostic_bookings.update({
        where: { id: bookingId },
        data: {
          ...(isCash
            ? {}
            : {
                status: 'confirmed',
                razorpay_order_id: orderId || null,
                razorpay_payment_id: paymentId,
                ...(finalAmount > 0 ? { advance_amount: finalAmount, due_amount: 0 } : {}),
              }),
        },
      })
      await prisma.$executeRaw`
        UPDATE diagnostic_bookings SET payment_status = ${newPaymentStatus} WHERE id = ${bookingId}
      `.catch(() => {})
    } else if (bookingType === 'package') {
      await prisma.appointment_booking_app_package_purchases.update({
        where: { id: bookingId },
        data: {
          paymentStatus: newPaymentStatus,
          paymentMethod: newPaymentMethod,
        },
      })
    } else if (bookingType === 'appointment') {
      await prisma.appointment_booking_app_appointments.update({
        where: { id: bookingId },
        data: {
          payment_method: newPaymentMethod,
          ...(isCash ? {} : { transaction_id: paymentId, status: 'confirmed' }),
        },
      })
    } else if (bookingType === 'prescription') {
      await prisma.appointment_booking_app_prescription_delivery.update({
        where: { id: bookingId },
        data: {
          status: isCash ? 'cash_pending' : 'confirmed',
        },
      })
    } else if (bookingType === 'health_card') {
      await (prisma as any).health_cards.update({
        where: { id: bookingId },
        data: {
          payment_mode: isCash ? 'CASH' : 'ONLINE',
          ...(isCash
            ? {}
            : {
                status: 'ACTIVE',
                ...(finalAmount > 0 ? { purchase_amount_paid: finalAmount } : {}),
              }),
        },
      })
    }

    await createHospitalNotification({
      hospitalId,
      category: `${bookingType}_payment`,
      title: isCash ? `Cash Payment Selected (${bookingType})` : `Online Payment Received (${bookingType})`,
      description: `${bookingType.toUpperCase()} booking #${bookingId} ${isCash ? 'marked for Cash payment' : `paid ₹${finalAmount} via ${newPaymentMethod} (${paymentId})`}.`,
      bookingId,
    })

    return NextResponse.json({
      success: true,
      message: isCash ? 'Cash payment selected' : 'Payment details saved and booking confirmed',
      booking_type: bookingType,
      booking_id: bookingId,
      booking_status: isCash ? 'pending' : bookingType === 'health_card' ? 'ACTIVE' : 'confirmed',
      payment_status: newPaymentStatus,
      payment_method: newPaymentMethod,
      amount: finalAmount,
      transaction_id: paymentId || null,
    })
  } catch (e) {
    console.error('patient payments verify error:', e)
    return NextResponse.json({ success: false, message: 'Could not verify payment' }, { status: 500 })
  }
}
