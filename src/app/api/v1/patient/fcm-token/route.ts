import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `POST /api/v1/patient/fcm-token` - legacy FCM token update.
 *
 * Requires a staff session and resolves the patient from `patient_id`, `mobileNo` or
 * `email`. Kept for the staff panel; the Booking App should call
 * `POST /api/v1/patient/device` with its Bearer token instead, which also records the
 * device id.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    const body = await req.json()
    const { patient_id, fcm_token, mobileNo, email } = body

    let pid = patient_id ? Number(patient_id) : null
    if (!pid && mobileNo) {
      try {
        const p = await prisma.appointment_booking_app_patient.findFirst({
          where: { mobileNo: String(mobileNo) },
          select: { id: true },
        })
        if (p) pid = p.id
      } catch {}
    }
    if (!pid && email) {
      try {
        const p = await prisma.appointment_booking_app_patient.findFirst({
          where: { email: String(email) },
          select: { id: true },
        })
        if (p) pid = p.id
      } catch {}
    }

    if (!pid) {
      return NextResponse.json({ success: false, message: 'patient_id required' }, { status: 400 })
    }

    await prisma.appointment_booking_app_patient.update({
      where: { id: pid },
      data: { fcm_token: String(fcm_token) },
    })

    return NextResponse.json({ success: true, updated: true })
  } catch (err) {
    console.error('[fcm-token]', err)
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
