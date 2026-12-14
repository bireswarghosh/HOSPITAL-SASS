import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'
import { syncVideoSessionOnAppointmentStatus } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

  const { id } = await params
  const appointmentId = Number(id)
  if (!Number.isInteger(appointmentId)) {
    return NextResponse.json({ success: false, message: 'Invalid appointment' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as { status?: unknown } | null
  const status = typeof body?.status === 'string' ? body.status.trim().toLowerCase() : ''
  if (!['accepted', 'completed', 'cancelled'].includes(status)) {
    return NextResponse.json({ success: false, message: 'Invalid status' }, { status: 400 })
  }

  const existing = await prisma.appointment_booking_app_appointments.findFirst({
    where: { id: appointmentId, doctor_id: auth.doctorId, hospital_id: auth.hospitalId },
    select: { id: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
  }

  await prisma.appointment_booking_app_appointments.update({
    where: { id: appointmentId },
    data: { status },
  })
  await syncVideoSessionOnAppointmentStatus(appointmentId, auth.hospitalId, status)
  return NextResponse.json({ success: true, message: `Appointment ${status}`, status })
}
