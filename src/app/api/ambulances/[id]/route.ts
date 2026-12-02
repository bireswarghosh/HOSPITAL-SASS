import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import { deleteAmbulanceLogo, saveAmbulanceLogo } from '@/lib/ambulance-upload'

type Ctx = { params: Promise<{ id: string }> }

async function ambulanceId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

/** `GET /api/ambulances/[id]` — single category. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await ambulanceId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid ambulance id' }, { status: 400 })
  }
  try {
    const ambulance = await prisma.appointment_booking_app_ambulance.findFirst({
      where: { id, hospital_id: session.hospitalId },
    })
    if (!ambulance) {
      return NextResponse.json({ success: false, message: 'Ambulance not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, ambulance })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Ambulance read failed',
    })
    return NextResponse.json({ success: false, message: 'Ambulance read failed' }, { status: 500 })
  }
}

/**
 * `PUT /api/ambulances/[id]` — multipart `name` + optional replacement `logo`.
 * A replaced logo's old file is removed best-effort.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await ambulanceId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid ambulance id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_ambulance.findFirst({
      where: { id, hospital_id: session.hospitalId },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Ambulance not found' }, { status: 404 })
    }
    const form = await request.formData()
    const data: { name?: string; logo?: string | null } = {}
    const rawName = form.get('name')
    if (rawName !== null) {
      const name = String(rawName).trim()
      if (!name) {
        return NextResponse.json(
          { success: false, message: 'Ambulance name is required' },
          { status: 400 }
        )
      }
      data.name = name.slice(0, 100)
    }
    const file = form.get('logo')
    if (file instanceof File && file.size > 0) {
      try {
        data.logo = await saveAmbulanceLogo(file)
      } catch (err) {
        return NextResponse.json(
          { success: false, message: err instanceof Error ? err.message : 'Invalid logo file' },
          { status: 400 }
        )
      }
    }
    const ambulance = await prisma.appointment_booking_app_ambulance.update({
      where: { id },
      data,
    })
    if (data.logo && existing.logo !== data.logo) {
      await deleteAmbulanceLogo(existing.logo)
    }
    return NextResponse.json({ success: true, message: 'Ambulance updated successfully', ambulance })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Ambulance update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update ambulance' }, { status: 500 })
  }
}

/** `DELETE /api/ambulances/[id]` — removes the row and its logo file. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await ambulanceId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid ambulance id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_ambulance.findFirst({
      where: { id, hospital_id: session.hospitalId },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Ambulance not found' }, { status: 404 })
    }
    await prisma.appointment_booking_app_ambulance.delete({ where: { id } })
    await deleteAmbulanceLogo(existing.logo)
    return NextResponse.json({ success: true, message: 'Deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Ambulance delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete ambulance' }, { status: 500 })
  }
}
