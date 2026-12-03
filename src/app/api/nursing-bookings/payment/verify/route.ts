import { NextResponse, type NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getPatientSession } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

type RzpRow = { razorpay_secret: string | null }

/**
 * `POST /api/nursing-bookings/payment/verify` — verify Razorpay HMAC signature
 * and record nursing booking payment (idempotent, scoped by `hospital_id`).
 */
export async function POST(request: NextRequest) {
  const [hospitalSession, patientSession] = await Promise.all([
    getHospitalSession().catch(() => null),
    getPatientSession().catch(() => null),
  ])
  if (!hospitalSession && !patientSession) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  let body: {
    booking_id?: unknown
    razorpay_order_id?: unknown
    razorpay_payment_id?: unknown
    razorpay_signature?: unknown
    amount?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : ''
  const paymentId = typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : ''
  const signature = typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : ''
  if (!orderId || !paymentId || !signature) {
    return NextResponse.json(
      { success: false, message: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required' },
      { status: 400 }
    )
  }

  try {
    const bId = body.booking_id ? Number(body.booking_id) : null
    const currentBooking =
      bId && Number.isInteger(bId) && bId > 0
        ? await prisma.appointment_booking_app_nursing_bookings.findFirst({
            where: {
              id: bId,
              ...(hospitalSession ? { hospital_id: hospitalSession.hospitalId } : {}),
              ...(patientSession && !hospitalSession ? { patient_id: patientSession.patientId } : {}),
            },
            include: {
              appointment_booking_app_nursing_packages: { select: { price: true, package_name: true } },
            },
          })
        : null

    const effectiveHospitalId =
      currentBooking?.hospital_id ?? hospitalSession?.hospitalId ?? patientSession?.hospitalId ?? null

    const rzpRows = await prisma.$queryRawUnsafe<RzpRow[]>(
      effectiveHospitalId
        ? `SELECT razorpay_secret
             FROM appointment_booking_app_rozerpaysecrect
            WHERE hospital_id = $1 OR hospital_id IS NULL
            ORDER BY (hospital_id IS NULL) ASC, id DESC
            LIMIT 1`
        : `SELECT razorpay_secret
             FROM appointment_booking_app_rozerpaysecrect
            ORDER BY id DESC
            LIMIT 1`,
      ...(effectiveHospitalId ? [effectiveHospitalId] : [])
    )

    const secret = rzpRows[0]?.razorpay_secret
    if (!secret) {
      return NextResponse.json({ success: false, message: 'Razorpay credentials not found' }, { status: 400 })
    }

    const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
    if (expected !== signature) {
      return NextResponse.json({ success: false, message: 'Invalid payment signature verification failed' }, { status: 400 })
    }

    if (currentBooking && currentBooking.transaction_id === paymentId) {
      return NextResponse.json({
        success: true,
        message: 'Payment already verified',
        data: {
          payment_status: currentBooking.payment_status,
          paid_amount: Number(currentBooking.advance_booking ?? 0),
          booking: currentBooking,
        },
      })
    }

    const pkgPrice = Number(currentBooking?.appointment_booking_app_nursing_packages?.price ?? 0)
    const paidAmount = Number(body.amount ?? currentBooking?.advance_booking ?? (pkgPrice || 500))
    const totalAmount = Number(pkgPrice || paidAmount)
    const finalPaymentStatus = paidAmount >= totalAmount ? 'full_paid' : 'partial'

    if (currentBooking) {
      await prisma.appointment_booking_app_nursing_bookings.update({
        where: { id: currentBooking.id },
        data: {
          advance_booking: paidAmount,
          payment_status: finalPaymentStatus,
          transaction_id: paymentId,
          payment_method: 'Razorpay',
        },
      })
    }

    return NextResponse.json({
      success: true,
      message: 'Payment verified and recorded successfully',
      data: {
        payment_status: finalPaymentStatus,
        paid_amount: paidAmount,
        booking_id: currentBooking?.id ?? null,
        payment_id: paymentId,
        order_id: orderId,
      },
    })
  } catch (err) {
    console.error('Nursing Razorpay verify error:', err)
    return NextResponse.json({ success: false, message: 'Failed to verify payment' }, { status: 500 })
  }
}
