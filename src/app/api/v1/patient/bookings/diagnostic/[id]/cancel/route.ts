import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { createHospitalNotification } from '@/lib/hospital-notifications'

export const dynamic = 'force-dynamic'

/**
 * `PUT /api/v1/patient/bookings/diagnostic/[id]/cancel` - the signed-in
 * patient cancels their own diagnostic booking.
 */
export async function PUT(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const { id } = await context.params
  const bookingId = Number(id)
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid diagnostic booking id' }, { status: 400 })
  }

  try {
    const existing = await prisma.diagnostic_bookings.findFirst({
      where: { id: bookingId, patient_id: session.patientId },
      select: { id: true, status: true, hospital_id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Diagnostic booking not found' }, { status: 404 })
    }
    if (String(existing.status ?? '').toLowerCase() === 'completed') {
      return NextResponse.json({ success: false, message: 'Completed booking cannot be cancelled' }, { status: 409 })
    }

    const updated = await prisma.diagnostic_bookings.update({
      where: { id: bookingId },
      data: { status: 'cancelled' },
      select: { id: true, status: true, hospital_id: true },
    })

    await createHospitalNotification({
      hospitalId: existing.hospital_id,
      category: 'diagnostic',
      title: '❌ Diagnostic Booking Cancelled',
      description: `Patient #${session.patientId} cancelled diagnostic booking #${bookingId}.`,
      bookingId,
      redirectLink: '/DiagnosticBookingList',
    })

    return NextResponse.json({
      success: true,
      message: 'Diagnostic booking cancelled successfully',
      booking: updated,
    })
  } catch (e) {
    console.error('patient cancel diagnostic error:', e)
    return NextResponse.json({ success: false, message: 'Could not cancel diagnostic booking' }, { status: 500 })
  }
}
