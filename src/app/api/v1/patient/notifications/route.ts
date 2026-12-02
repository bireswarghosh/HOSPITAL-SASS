import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `GET /api/v1/patient/notifications` - notifications targeted at a patient.
 *
 * Optional `patient_id`, `page`, `limit`. Staff session required. Flutter apps should
 * use the patient-authenticated notification endpoints instead.
 */
export async function GET(req: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { searchParams } = new URL(req.url)
    const patient_id = searchParams.get('patient_id')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '50')
    const skip = (page - 1) * limit

    const where: any = {}
    if (patient_id) where.target_ids = { array_contains: String(patient_id) }
    const scopedWhere = {
      AND: [where, { OR: [{ hospital_id: session.hospitalId }, { hospital_id: null }] }],
    }

    const [data, count] = await Promise.all([
      (prisma as any).notifications.findMany({ where: scopedWhere, orderBy: { created_at: 'desc' }, skip, take: limit }),
      (prisma as any).notifications.count({ where: scopedWhere }),
    ])

    return NextResponse.json({ success: true, data, count })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
