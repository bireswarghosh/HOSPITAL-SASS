import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `PUT /api/nursing-bookings/{id}/payment` — record full payment for a
 * nursing booking (legacy parity with `completeNursingPayment`, scoped to
 * `hospital_id`).
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid booking id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_nursing_bookings.findFirst({
      where: { id, hospital_id: session.hospitalId },
      select: { id: true, advance_booking: true, notes: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Nursing booking not found' }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      paid_amount?: unknown
      total_amount?: unknown
      payment_method?: unknown
      transaction_id?: unknown
      notes?: unknown
    }
    const paymentMethod =
      typeof body.payment_method === 'string' && body.payment_method.trim()
        ? body.payment_method.trim().slice(0, 50)
        : 'Online / UPI'
    const txnId =
      typeof body.transaction_id === 'string' && body.transaction_id.trim()
        ? body.transaction_id.trim().slice(0, 100)
        : `NURSE_PAY_${Date.now().toString().slice(-6)}`
    const totalAmount =
      body.total_amount !== undefined && body.total_amount !== null && body.total_amount !== ''
        ? Number(body.total_amount)
        : undefined
    const paidAmount =
      body.paid_amount !== undefined && body.paid_amount !== null && body.paid_amount !== ''
        ? Number(body.paid_amount)
        : undefined
    const notes = typeof body.notes === 'string' ? body.notes.trim() || null : undefined

    const updated = await prisma.appointment_booking_app_nursing_bookings.update({
      where: { id },
      data: {
        payment_status: 'full_paid',
        ...(paidAmount !== undefined && Number.isFinite(paidAmount)
          ? { advance_booking: paidAmount }
          : totalAmount !== undefined && Number.isFinite(totalAmount)
            ? { advance_booking: totalAmount }
            : {}),
        payment_method: paymentMethod,
        transaction_id: txnId,
        ...(notes !== undefined ? { notes } : {}),
      },
      include: {
        appointment_booking_app_nursing_packages: {
          select: {
            package_name: true,
            duration: true,
            price: true,
            appointment_booking_app_nursing_category: { select: { name: true } },
          },
        },
      },
    })

    return NextResponse.json({
      success: true,
      message: 'Full payment recorded and receipt sent!',
      booking: updated,
    })
  } catch (err) {
    console.error('Nursing booking payment error:', err)
    return NextResponse.json({ success: false, message: 'Failed to record payment' }, { status: 500 })
  }
}
