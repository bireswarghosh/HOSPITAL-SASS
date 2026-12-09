import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

const BOOKING_TYPES = ['ambulance', 'nursing', 'diagnostic', 'package', 'appointment', 'health_card'] as const
type BookingType = (typeof BOOKING_TYPES)[number]

/**
 * `GET /api/v1/patient/payments/status?booking_type=...&booking_id=...`
 * Returns the live payment status, payment method, amount, and transaction id
 * for any User App booking owned by the signed-in patient.
 */
export async function GET(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const url = new URL(request.url)
  const bookingTypeRaw = (url.searchParams.get('booking_type') ?? '').trim().toLowerCase()
  const bookingId = Number(url.searchParams.get('booking_id'))
  const queryOrderId = (url.searchParams.get('order_id') ?? '').trim()

  if (!(BOOKING_TYPES as readonly string[]).includes(bookingTypeRaw)) {
    return NextResponse.json(
      { success: false, message: `booking_type must be one of: ${BOOKING_TYPES.join(', ')}` },
      { status: 400 }
    )
  }
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return NextResponse.json({ success: false, message: 'Valid booking_id is required' }, { status: 400 })
  }

  const bookingType = bookingTypeRaw as BookingType

  async function tryVerifyFromRazorpayOrder(orderId: string, hospitalId: number | null): Promise<{ paid: boolean; paymentId?: string }> {
    if (!orderId) return { paid: false }
    try {
      const rzpRows = await prisma.$queryRawUnsafe<Array<{ razorpay_key: string | null; razorpay_secret: string | null }>>(
        hospitalId
          ? `SELECT razorpay_key, razorpay_secret FROM appointment_booking_app_rozerpaysecrect WHERE hospital_id = $1 OR hospital_id IS NULL ORDER BY (hospital_id IS NULL) ASC, id DESC LIMIT 1`
          : `SELECT razorpay_key, razorpay_secret FROM appointment_booking_app_rozerpaysecrect ORDER BY id DESC LIMIT 1`,
        ...(hospitalId ? [hospitalId] : [])
      )
      const rzp = rzpRows[0]
      if (!rzp?.razorpay_key || !rzp?.razorpay_secret) return { paid: false }
      const auth = Buffer.from(`${rzp.razorpay_key}:${rzp.razorpay_secret}`).toString('base64')
      const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`, {
        headers: { Authorization: `Basic ${auth}` },
      })
      if (!res.ok) return { paid: false }
      const data = (await res.json().catch(() => ({}))) as { items?: Array<{ id?: string; status?: string }> }
      const captured = (data.items ?? []).find((p) => p.status === 'captured' || p.status === 'authorized')
      if (captured?.id) return { paid: true, paymentId: captured.id }
      return { paid: false }
    } catch {
      return { paid: false }
    }
  }

  try {
    if (bookingType === 'ambulance') {
      const row = await prisma.appointment_booking_app_ambulance_pickup.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        select: { id: true, hospital_id: true, status: true, fare_amount: true, payment_status: true, payment_method: true, transaction_id: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Ambulance booking not found' }, { status: 404 })
      let isPaid = String(row.payment_status ?? '').toLowerCase() === 'paid'
      let txId = row.transaction_id ?? null
      let payStatus = row.payment_status ?? 'unpaid'
      let payMethod = row.payment_method ?? null
      let bookStatus = row.status
      if (!isPaid && queryOrderId) {
        const check = await tryVerifyFromRazorpayOrder(queryOrderId, row.hospital_id)
        if (check.paid && check.paymentId) {
          await prisma.appointment_booking_app_ambulance_pickup.update({
            where: { id: bookingId },
            data: { payment_status: 'paid', payment_method: 'Razorpay', transaction_id: check.paymentId, status: 'confirmed' },
          })
          isPaid = true; txId = check.paymentId; payStatus = 'paid'; payMethod = 'Razorpay'; bookStatus = 'confirmed'
        }
      }
      return NextResponse.json({
        success: true,
        booking_type: bookingType,
        booking_id: row.id,
        booking_status: bookStatus,
        payment_status: payStatus,
        payment_method: payMethod,
        amount: Number(row.fare_amount ?? 0),
        transaction_id: txId,
        is_paid: isPaid,
      })
    }

    if (bookingType === 'nursing') {
      const row = await prisma.appointment_booking_app_nursing_bookings.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        include: { appointment_booking_app_nursing_packages: { select: { price: true, advance_booking_price: true } } },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Nursing booking not found' }, { status: 404 })
      const adv = Number(row.appointment_booking_app_nursing_packages?.advance_booking_price ?? 0)
      const full = Number(row.appointment_booking_app_nursing_packages?.price ?? 0)
      const isPaid = String(row.payment_status ?? '').toLowerCase() === 'paid'
      return NextResponse.json({
        success: true,
        booking_type: bookingType,
        booking_id: row.id,
        booking_status: row.status,
        payment_status: row.payment_status ?? 'unpaid',
        payment_method: row.payment_method ?? null,
        amount: adv > 0 ? adv : full,
        transaction_id: null,
        is_paid: isPaid,
      })
    }

    if (bookingType === 'diagnostic') {
      const row = await prisma.diagnostic_bookings.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        select: { id: true, status: true, total_rate: true, advance_amount: true, due_amount: true, razorpay_order_id: true, razorpay_payment_id: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Diagnostic booking not found' }, { status: 404 })
      const isPaid = Boolean(row.razorpay_payment_id) || (Number(row.total_rate ?? 0) > 0 && Number(row.due_amount ?? 0) === 0)
      return NextResponse.json({
        success: true,
        booking_type: bookingType,
        booking_id: row.id,
        booking_status: row.status,
        payment_status: isPaid ? 'paid' : 'unpaid',
        payment_method: row.razorpay_payment_id ? 'Razorpay' : null,
        amount: Number(row.total_rate ?? 0),
        razorpay_order_id: row.razorpay_order_id ?? null,
        transaction_id: row.razorpay_payment_id ?? null,
        is_paid: isPaid,
      })
    }

    if (bookingType === 'package') {
      const row = await prisma.appointment_booking_app_package_purchases.findFirst({
        where: { id: bookingId, patientId: session.patientId },
        select: { id: true, purchaseAmount: true, paymentStatus: true, paymentMethod: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Package booking not found' }, { status: 404 })
      const isPaid = String(row.paymentStatus ?? '').toLowerCase() === 'paid'
      return NextResponse.json({
        success: true,
        booking_type: bookingType,
        booking_id: row.id,
        booking_status: isPaid ? 'confirmed' : 'pending',
        payment_status: row.paymentStatus ?? 'pending',
        payment_method: row.paymentMethod ?? null,
        amount: Number(row.purchaseAmount ?? 0),
        transaction_id: null,
        is_paid: isPaid,
      })
    }

    if (bookingType === 'appointment') {
      const row = await prisma.appointment_booking_app_appointments.findFirst({
        where: { id: bookingId, patient_id: session.patientId },
        select: { id: true, status: true, booking_price: true, payment_method: true, transaction_id: true },
      })
      if (!row) return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
      const isPaid = Boolean(row.transaction_id)
      return NextResponse.json({
        success: true,
        booking_type: bookingType,
        booking_id: row.id,
        booking_status: row.status,
        payment_status: isPaid ? 'paid' : String(row.payment_method ?? '').toLowerCase() === 'cash' ? 'cash_pending' : 'unpaid',
        payment_method: row.payment_method ?? null,
        amount: Number(row.booking_price ?? 0),
        transaction_id: row.transaction_id ?? null,
        is_paid: isPaid,
      })
    }

    // health_card
    const me = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: { mobileNo: true },
    })
    const row = await (prisma as any).health_cards.findFirst({
      where: { id: bookingId, ...(me?.mobileNo ? { primary_phone_no: me.mobileNo } : {}) },
      include: { health_card_plans: { select: { card_price: true } } },
    })
    if (!row) return NextResponse.json({ success: false, message: 'Health card not found' }, { status: 404 })
    const isPaid = String(row.status ?? '').toUpperCase() === 'ACTIVE'
    return NextResponse.json({
      success: true,
      booking_type: bookingType,
      booking_id: row.id,
      booking_status: row.status,
      payment_status: isPaid ? 'paid' : 'pending',
      payment_method: row.payment_mode ?? null,
      amount: Number(row.health_card_plans?.card_price ?? 0),
      transaction_id: null,
      is_paid: isPaid,
    })
  } catch (e) {
    console.error('patient payments status error:', e)
    return NextResponse.json({ success: false, message: 'Could not check payment status' }, { status: 500 })
  }
}
