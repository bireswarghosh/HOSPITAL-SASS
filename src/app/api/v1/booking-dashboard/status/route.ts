import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type Body = { service?: unknown; id?: unknown; status?: unknown }

/**
 * PUT /api/v1/booking-dashboard/status
 *
 * Central quick-status update for the booking cockpit. Mirrors the legacy
 * per-service endpoints the Vite dashboard called:
 *   pickup → pickup status, nursing → booking status, diagnostic → booking
 *   status, prescription → delivery status, package → paymentStatus,
 *   appointment → appointment status.
 */
export async function PUT(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = (await request.json().catch(() => null)) as Body | null
  const service = typeof body?.service === 'string' ? body.service : ''
  const id = Number(body?.id)
  const status = typeof body?.status === 'string' ? body.status.trim() : ''

  if (!Number.isInteger(id) || id <= 0 || !status) {
    return NextResponse.json({ success: false, message: 'Invalid id or status' }, { status: 400 })
  }

  try {
    // Tenant ownership check before any mutation: acting on an id from another
    // hospital must 404, never update it.
    const hospitalId = session.hospitalId
    const owns = async (): Promise<boolean> => {
      switch (service) {
        case 'pickup':
          return Boolean(
            await prisma.appointment_booking_app_ambulance_pickup.findFirst({
              where: { id, hospital_id: hospitalId },
              select: { id: true },
            })
          )
        case 'nursing':
          return Boolean(
            await prisma.appointment_booking_app_nursing_bookings.findFirst({
              where: { id, hospital_id: hospitalId },
              select: { id: true },
            })
          )
        case 'diagnostic':
          return Boolean(
            await prisma.diagnostic_bookings.findFirst({
              where: { id, hospital_id: hospitalId },
              select: { id: true },
            })
          )
        case 'prescription':
          return Boolean(
            await prisma.appointment_booking_app_prescription_delivery.findFirst({
              where: { id, appointment_booking_app_patient: { hospital_id: hospitalId } },
              select: { id: true },
            })
          )
        case 'package':
          return Boolean(
            await prisma.appointment_booking_app_package_purchases.findFirst({
              where: { id, hospital_id: hospitalId },
              select: { id: true },
            })
          )
        case 'appointment':
          return Boolean(
            await prisma.appointment_booking_app_appointments.findFirst({
              where: { id, hospital_id: hospitalId },
              select: { id: true },
            })
          )
        default:
          return false
      }
    }
    if (!(await owns())) {
      return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 })
    }

    switch (service) {
      case 'pickup':
        await prisma.appointment_booking_app_ambulance_pickup.update({
          where: { id },
          data: { status },
        })
        break
      case 'nursing':
        await prisma.appointment_booking_app_nursing_bookings.update({
          where: { id },
          data: { status },
        })
        break
      case 'diagnostic':
        await prisma.diagnostic_bookings.update({
          where: { id },
          data: { status },
        })
        break
      case 'prescription':
        await prisma.appointment_booking_app_prescription_delivery.update({
          where: { id },
          data: { status },
        })
        break
      case 'package':
        await prisma.appointment_booking_app_package_purchases.update({
          where: { id },
          data: { paymentStatus: status },
        })
        break
      case 'appointment':
        await prisma.appointment_booking_app_appointments.update({
          where: { id },
          data: { status },
        })
        break
      default:
        return NextResponse.json({ success: false, message: 'Unknown service' }, { status: 400 })
    }
    return NextResponse.json({ success: true, message: `Updated to ${status}` })
  } catch (e) {
    return NextResponse.json(
      {
        success: false,
        message: e instanceof Error ? e.message : 'Status update failed',
      },
      { status: 500 }
    )
  }
}
