import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `GET /api/v1/nursing/staff` - active nursing staff for the signed-in hospital.
 *
 * Staff session required. Rows come from `appointment_booking_app_nurses` where
 * `is_active = 1`, tenant-scoped by `hospital_id`.
 */
export async function GET(req: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const staff = await prisma.appointment_booking_app_nurses.findMany({
      where: { is_active: 1, hospital_id: session.hospitalId },
      orderBy: { id: 'desc' },
    })
    return NextResponse.json({ success: true, data: staff })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}

/**
 * `POST /api/v1/nursing/staff` - create/update a nursing staff record.
 *
 * Staff session required; the row is written under the caller's `hospital_id`.
 */
export async function POST(req: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = await req.json()
    const staff = await prisma.appointment_booking_app_nurses.create({
      data: { ...body, hospital_id: session.hospitalId },
    })
    return NextResponse.json({ success: true, data: staff })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
