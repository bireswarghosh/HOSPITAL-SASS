import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

async function pickupId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

const INCLUDE = {
  appointment_booking_app_ambulance: { select: { name: true } },
  appointment_booking_app_patient: { select: { fullName: true } },
} as const

/** `GET /api/pickup-requests/[id]` — single request with joined names. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await pickupId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid pickup id' }, { status: 400 })
  }
  try {
    const row = await prisma.appointment_booking_app_ambulance_pickup.findFirst({
      where: { id, hospital_id: session.hospitalId },
      include: INCLUDE,
    })
    if (!row) {
      return NextResponse.json({ success: false, message: 'Pickup request not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, pickupRequest: row })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Pickup read failed',
    })
    return NextResponse.json({ success: false, message: 'Pickup read failed' }, { status: 500 })
  }
}

function asInt(v: unknown): number | null | undefined {
  if (v === undefined) return undefined
  if (v === null || v === '') return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

/**
 * `PUT /api/pickup-requests/[id]` — accepts legacy camelCase keys
 * (`phone`, `pickupArea`, `pickup_address` …) and snake_case alike.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await pickupId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid pickup id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_ambulance_pickup.findFirst({
      where: { id, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Pickup request not found' }, { status: 404 })
    }
    const body = (await request.json()) as Record<string, unknown>
    const data: Prisma.appointment_booking_app_ambulance_pickupUncheckedUpdateInput = {}
    const ambulanceId = asInt(body.ambulance_id)
    if (ambulanceId !== undefined && ambulanceId !== null) {
      const ambulance = await prisma.appointment_booking_app_ambulance.findFirst({
        where: { id: ambulanceId, hospital_id: session.hospitalId },
        select: { id: true },
      })
      if (!ambulance) {
        return NextResponse.json({ success: false, message: 'Ambulance not found' }, { status: 404 })
      }
      // NOTE: ambulance_id is NOT NULL — a null/empty value means "no change",
      // never "clear", which the database would reject.
      data.ambulance_id = ambulanceId
    } else if (ambulanceId === null && body.ambulance_id !== undefined && body.ambulance_id !== '' && body.ambulance_id !== null) {
      return NextResponse.json({ success: false, message: 'Invalid ambulance' }, { status: 400 })
    }
    const patientId = asInt(body.patient_id)
    if (patientId !== undefined) {
      if (body.patient_id !== '' && patientId === null) {
        return NextResponse.json({ success: false, message: 'Invalid patient' }, { status: 400 })
      }
      if (patientId !== null) {
        const patient = await prisma.appointment_booking_app_patient.findUnique({
          where: { id: patientId },
          select: { id: true },
        })
        if (!patient) {
          return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
        }
      }
      data.patient_id = patientId
    }
    if (body.name !== undefined) {
      const name = String(body.name).trim()
      if (!name) {
        return NextResponse.json({ success: false, message: 'Name is required' }, { status: 400 })
      }
      data.name = name.slice(0, 100)
    }
    const phone = body.phone ?? body.phone_number
    if (phone !== undefined) {
      const p = String(phone).trim()
      if (!p) {
        return NextResponse.json({ success: false, message: 'Phone is required' }, { status: 400 })
      }
      data.phone_number = p.slice(0, 20)
    }
    const pickupArea = body.pickupArea ?? body.pickup_area
    if (pickupArea !== undefined) {
      const p = String(pickupArea).trim()
      if (!p) {
        return NextResponse.json({ success: false, message: 'Pickup area is required' }, { status: 400 })
      }
      data.pickup_area = p.slice(0, 100)
    }
    const pickupLandmark = body.pickupLandmark ?? body.pickup_address
    if (pickupLandmark !== undefined) {
      data.pickup_address = String(pickupLandmark).slice(0, 255)
    }
    const destArea = body.destinationArea ?? body.destination_area
    if (destArea !== undefined) {
      const p = String(destArea).trim()
      if (!p) {
        return NextResponse.json({ success: false, message: 'Destination area is required' }, { status: 400 })
      }
      data.destination_area = p.slice(0, 100)
    }
    const destLandmark = body.destinationLandmark ?? body.destination_address
    if (destLandmark !== undefined) {
      data.destination_address = String(destLandmark).slice(0, 255)
    }
    if (typeof body.status === 'string' && body.status.trim()) {
      data.status = body.status.trim().slice(0, 20)
    }
    if (body.driver_id !== undefined) data.driver_id = asInt(body.driver_id) ?? null
    if (body.driver_name !== undefined) data.driver_name = String(body.driver_name ?? '').slice(0, 100) || null
    if (body.driver_phone !== undefined) data.driver_phone = String(body.driver_phone ?? '').slice(0, 20) || null
    if (body.vehicle_number !== undefined) data.vehicle_number = String(body.vehicle_number ?? '').slice(0, 50) || null
    if (body.fare_amount !== undefined) data.fare_amount = Number(body.fare_amount) || 0
    if (body.payment_status !== undefined) data.payment_status = String(body.payment_status ?? 'unpaid').slice(0, 20)
    if (body.payment_method !== undefined) data.payment_method = String(body.payment_method ?? '').slice(0, 50) || null
    if (body.transaction_id !== undefined) data.transaction_id = String(body.transaction_id ?? '').slice(0, 100) || null
    if (body.notes !== undefined) data.notes = String(body.notes ?? '').slice(0, 2000) || null
    const updated = await prisma.appointment_booking_app_ambulance_pickup.update({
      where: { id },
      data,
      include: INCLUDE,
    })
    return NextResponse.json({ success: true, message: 'Saved successfully', pickupRequest: updated })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Pickup update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to save pickup request' }, { status: 500 })
  }
}

/** `DELETE /api/pickup-requests/[id]` — removes the request. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await pickupId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid pickup id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_ambulance_pickup.findFirst({
      where: { id, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Pickup request not found' }, { status: 404 })
    }
    await prisma.appointment_booking_app_ambulance_pickup.delete({ where: { id } })
    return NextResponse.json({ success: true, message: 'Deleted' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Pickup delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete' }, { status: 500 })
  }
}
