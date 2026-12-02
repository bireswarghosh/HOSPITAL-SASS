import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser, getHospitalSession } from '@/lib/dal'
import { isSuperAdmin, parsePermissions } from '@/lib/permissions'
import { PATIENT_COOKIE_NAME, encryptPatientSession } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/booking-patients/{id}/impersonate`
 *
 * Opens the public patient panel as one Booking App patient from the staff
 * `/Patient-list` screen. Requires a hospital session and mints a short-lived
 * `patient_session` cookie while leaving the hospital session cookie untouched,
 * so "Back to hospital panel" can return without signing the staff member out.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const permissions = parsePermissions(user.Permissions)
  if (
    !isSuperAdmin(user.Admin) &&
    !isSuperAdmin(session.adminLevel) &&
    permissions.bookingApp_patientList !== true
  ) {
    return NextResponse.json(
      { success: false, message: 'Not authorized to open the patient panel' },
      { status: 403 }
    )
  }

  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid patient id' }, { status: 400 })
  }

  // Tenant guard: only the patient's own hospital may change this account.
  const ownPatient = await prisma.appointment_booking_app_patient.findFirst({
    where: { id: patientId, hospital_id: session.hospitalId },
    select: { id: true },
  })
  if (!ownPatient) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }

  const patient = await prisma.appointment_booking_app_patient.findUnique({
    where: { id: patientId },
    select: { id: true, fullName: true, status: true },
  })
  if (!patient) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }
  if ((patient.status ?? 'ACTIVE').toUpperCase() === 'INACTIVE') {
    return NextResponse.json(
      { success: false, message: 'This patient account is deactivated' },
      { status: 403 }
    )
  }

  const token = await encryptPatientSession(patient.id, {
    impersonatedBy: session.userId,
    hospitalId: session.hospitalId,
  })

  const ipAddress =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    ''

  await prisma.activity_log
    .create({
      data: {
        hospital_id: session.hospitalId,
        userId: session.userId,
        username: session.userName,
        action: 'patient.impersonate',
        page: '/Patient-list',
        details: `Opened patient panel as ${patient.fullName} (#${patient.id})`,
        ipAddress,
        userAgent: request.headers.get('user-agent') ?? '',
      },
    })
    .catch(() => undefined)

  const response = NextResponse.json({
    success: true,
    data: { patientId: patient.id, fullName: patient.fullName },
    message: `Opening patient panel as ${patient.fullName}`,
  })
  response.cookies.set(PATIENT_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60,
  })
  return response
}
