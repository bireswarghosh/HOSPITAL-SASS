import { NextResponse, type NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

function patientIdOf(params: { id: string }) {
  const patientId = Number(params.id)
  if (!Number.isInteger(patientId) || patientId <= 0) return null
  return patientId
}

/**
 * `GET /api/booking-patients/{id}/credentials` - Booking App login details
 * for the `/Patient-list` popup "sign in as user" action. Requires a hospital
 * session; the admin copies the mobile number into the mobile app login.
 *
 * Passwords are bcrypt hashes and can never be shown: this returns the login
 * identity plus whether a password is set. Use POST to issue a one-time
 * temporary password. Never exposed on any public route.
 */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const patientId = patientIdOf(await params)
  if (!patientId) {
    return NextResponse.json({ success: false, message: 'Invalid patient id' }, { status: 400 })
  }

  const patient = await prisma.appointment_booking_app_patient.findFirst({
    // Tenant guard: a hospital can only read its own patient's credentials.
    where: { id: patientId, hospital_id: session.hospitalId },
    select: { id: true, fullName: true, mobileNo: true, password: true },
  })
  if (!patient) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }
  return NextResponse.json({
    success: true,
    data: {
      id: patient.id,
      fullName: patient.fullName,
      mobileNo: patient.mobileNo,
      hasPassword: Boolean(patient.password),
    },
  })
}

/**
 * `POST /api/booking-patients/{id}/credentials` - issue a one-time temporary
 * password for a Booking App patient (the `/Patient-list` popup action an
 * admin reads over the phone or pastes into the app). Requires a hospital
 * session. The temporary password is returned exactly once and only its
 * bcrypt hash is stored; the patient should change it after signing in.
 */
export async function POST(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const patientId = patientIdOf(await params)
  if (!patientId) {
    return NextResponse.json({ success: false, message: 'Invalid patient id' }, { status: 400 })
  }

  const patient = await prisma.appointment_booking_app_patient.findFirst({
    // Tenant guard: only the patient's own hospital may issue a password.
    where: { id: patientId, hospital_id: session.hospitalId },
    select: { id: true },
  })
  if (!patient) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }

  const temporaryPassword = `Tmp-${randomBytes(6).toString('base64url')}`
  await prisma.appointment_booking_app_patient.update({
    where: { id: patientId },
    data: { password: await bcrypt.hash(temporaryPassword, 10) },
  })
  return NextResponse.json({ success: true, data: { id: patientId, temporaryPassword } })
}
