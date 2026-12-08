import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getPatientSession } from '@/lib/patient-session'

/**
 * `POST /api/v1/patient/fcm-token` - register/update a patient's FCM token.
 *
 * Accepts either a Patient Bearer token (`getPatientSession()`, updates ONLY
 * the caller's own `session.patientId`) or a Staff session
 * (`getHospitalSession()`, scoped to `hospital_id`).
 */
export async function POST(req: NextRequest) {
  const patientSession = await getPatientSession()
  const staffSession = patientSession ? null : await getHospitalSession()
  if (!patientSession && !staffSession) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await req.json()
    const { patient_id, fcm_token, mobileNo, email } = body
    if (!fcm_token || typeof fcm_token !== 'string') {
      return NextResponse.json({ success: false, message: 'fcm_token is required' }, { status: 400 })
    }

    let pid: number | null = patientSession ? patientSession.patientId : (patient_id ? Number(patient_id) : null)
    if (!patientSession && !pid && mobileNo) {
      const p = await prisma.appointment_booking_app_patient.findFirst({
        where: { mobileNo: String(mobileNo), hospital_id: staffSession!.hospitalId },
        select: { id: true },
      })
      if (p) pid = p.id
    }
    if (!patientSession && !pid && email) {
      const p = await prisma.appointment_booking_app_patient.findFirst({
        where: { email: String(email), hospital_id: staffSession!.hospitalId },
        select: { id: true },
      })
      if (p) pid = p.id
    }

    if (!pid) {
      return NextResponse.json({ success: false, message: 'patient_id required' }, { status: 400 })
    }

    if (staffSession) {
      const target = await prisma.appointment_booking_app_patient.findFirst({
        where: { id: pid, hospital_id: staffSession.hospitalId },
        select: { id: true },
      })
      if (!target) {
        return NextResponse.json({ success: false, message: 'Patient not found in your hospital' }, { status: 404 })
      }
    }

    await prisma.appointment_booking_app_patient.update({
      where: { id: pid },
      data: { fcm_token: String(fcm_token).slice(0, 255) },
    })

    return NextResponse.json({ success: true, updated: true, patient_id: pid })
  } catch (err) {
    console.error('[fcm-token]', err)
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
