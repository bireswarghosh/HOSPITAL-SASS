import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'

/**
 * `GET /api/v1/patient/notifications` - notifications targeted at a patient.
 *
 * Accepts either a Patient Bearer token (`getPatientSession()`) or a Staff
 * session (`getHospitalSession()`), strictly scoped by `hospital_id` and
 * `patient_id`.
 */
export async function GET(req: NextRequest) {
  const patientSession = await getPatientSession()
  const staffSession = patientSession ? null : await getHospitalSession()
  if (!patientSession && !staffSession) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { searchParams } = new URL(req.url)
    const patient_id = patientSession
      ? String(patientSession.patientId)
      : searchParams.get('patient_id')
    const hospitalId = patientSession
      ? await resolvePatientHospital(patientSession)
      : staffSession!.hospitalId
    const page = Math.max(1, parseInt(searchParams.get('page') || '1') || 1)
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50') || 50))
    const skip = (page - 1) * limit

    const where: any = {}
    if (patient_id) where.target_ids = { array_contains: String(patient_id) }
    const scopedWhere = hospitalId !== null
      ? { AND: [where, { OR: [{ hospital_id: hospitalId }, { hospital_id: null }] }] }
      : where

    const [data, count] = await Promise.all([
      (prisma as any).notifications.findMany({ where: scopedWhere, orderBy: { created_at: 'desc' }, skip, take: limit }),
      (prisma as any).notifications.count({ where: scopedWhere }),
    ])

    return NextResponse.json({ success: true, data, count })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
