import { NextResponse, type NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import {
  fetchFullPatientProfile,
  readPatientAuthSession,
  verifyAndConsumeContactOtp,
} from '@/lib/patient-profile'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `POST /api/v1/patient-auth/profile/{id}/verify-contact-otp`
 * Verifies the 6-digit OTP and updates `email` or `mobileNo` on the patient profile.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid patient ID' }, { status: 400 })
  }

  const session = await readPatientAuthSession(request)
  if (session && session.patientId !== patientId) {
    return NextResponse.json({ success: false, message: 'Forbidden' }, { status: 403 })
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const type = String(body.type ?? '').trim().toLowerCase()
  const value = String(body.value ?? '').trim()
  const otp = String(body.otp ?? '').trim()

  if ((type !== 'email' && type !== 'mobile') || !value || !otp) {
    return NextResponse.json(
      { success: false, message: 'type ("email" | "mobile"), value, and otp are required' },
      { status: 400 }
    )
  }

  const ok = await verifyAndConsumeContactOtp(patientId, otp)
  if (!ok) {
    return NextResponse.json(
      { success: false, message: 'Invalid or expired verification code' },
      { status: 400 }
    )
  }

  try {
    if (type === 'email') {
      const cleanEmail = value.toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return NextResponse.json({ success: false, message: 'Invalid email address' }, { status: 400 })
      }
      await prisma.appointment_booking_app_patient.update({
        where: { id: patientId },
        data: { email: cleanEmail },
      })
    } else {
      const digits = value.replace(/[^\d]/g, '')
      if (digits.length < 6 || digits.length > 15) {
        return NextResponse.json({ success: false, message: 'Invalid mobile number' }, { status: 400 })
      }
      await prisma.appointment_booking_app_patient.update({
        where: { id: patientId },
        data: { mobileNo: value },
      })
    }

    const patient = await fetchFullPatientProfile(patientId)
    return NextResponse.json({
      success: true,
      message: `${type === 'email' ? 'Email' : 'Mobile number'} verified and updated`,
      patient,
    })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return NextResponse.json({ success: false, message: 'Email already registered' }, { status: 409 })
    }
    return NextResponse.json({ success: false, message: 'Server error' }, { status: 500 })
  }
}
