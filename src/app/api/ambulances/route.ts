import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import { saveAmbulanceLogo } from '@/lib/ambulance-upload'

/**
 * `GET /api/ambulances` — ambulance categories, newest first.
 * (Legacy: `GET /ambulance` → `{ success, ambulances }`.)
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const ambulances = await prisma.appointment_booking_app_ambulance.findMany({
      where: { hospital_id: session.hospitalId },
      orderBy: { id: 'desc' },
    })
    return NextResponse.json({ success: true, ambulances })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/ambulances',
      status: 500,
      message: e instanceof Error ? e.message : 'Ambulance list failed',
    })
    return NextResponse.json({ success: false, message: 'Ambulance list failed' }, { status: 500 })
  }
}

/**
 * `POST /api/ambulances` — multipart `name` (required) + `logo` (optional),
 * mirroring the legacy create endpoint.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const form = await request.formData()
    const name = String(form.get('name') ?? '').trim()
    if (!name) {
      return NextResponse.json(
        { success: false, message: 'Ambulance name is required' },
        { status: 400 }
      )
    }
    let logo: string | null = null
    const file = form.get('logo')
    if (file instanceof File && file.size > 0) {
      try {
        logo = await saveAmbulanceLogo(file)
      } catch (err) {
        return NextResponse.json(
          { success: false, message: err instanceof Error ? err.message : 'Invalid logo file' },
          { status: 400 }
        )
      }
    }
    const ambulance = await prisma.appointment_booking_app_ambulance.create({
      data: { hospital_id: session.hospitalId, name: name.slice(0, 100), logo },
    })
    return NextResponse.json(
      { success: true, message: 'Ambulance added successfully', ambulance },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Ambulance create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to add ambulance' }, { status: 500 })
  }
}
