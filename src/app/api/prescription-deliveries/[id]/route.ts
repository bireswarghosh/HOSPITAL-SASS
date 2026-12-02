import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import {
  DELIVERY_TYPES,
  deletePrescriptionFile,
  savePrescriptionFile,
} from '@/lib/prescription-upload'

type Ctx = { params: Promise<{ id: string }> }

async function deliveryId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

const INCLUDE = {
  appointment_booking_app_patient: { select: { fullName: true } },
} as const

/** `GET /api/prescription-deliveries/[id]` — single delivery with patient join. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await deliveryId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid delivery id' }, { status: 400 })
  }
  try {
    const delivery = await prisma.appointment_booking_app_prescription_delivery.findFirst({
      where: { id, hospital_id: session.hospitalId },
      include: INCLUDE,
    })
    if (!delivery) {
      return NextResponse.json({ success: false, message: 'Delivery not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, delivery })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Delivery read failed',
    })
    return NextResponse.json({ success: false, message: 'Delivery read failed' }, { status: 500 })
  }
}

function asInt(v: FormDataEntryValue | null): number | null | undefined {
  if (v === null) return undefined
  if (v === '') return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

/**
 * `PUT /api/prescription-deliveries/[id]` — multipart partial update; a new
 * `prescription_image` replaces the old file (deleted best-effort).
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await deliveryId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid delivery id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_prescription_delivery.findFirst({
      where: { id, hospital_id: session.hospitalId },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Delivery not found' }, { status: 404 })
    }
    const form = await request.formData()
    const data: Prisma.appointment_booking_app_prescription_deliveryUncheckedUpdateInput = {}

    const patientId = asInt(form.get('patient_id'))
    if (patientId !== undefined) {
      if (patientId === null) {
        return NextResponse.json({ success: false, message: 'Patient is required' }, { status: 400 })
      }
      const patient = await prisma.appointment_booking_app_patient.findUnique({
        where: { id: patientId },
        select: { id: true },
      })
      if (!patient) {
        return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
      }
      data.patient_id = patientId
    }
    const rawName = form.get('name')
    if (rawName !== null) {
      const name = String(rawName).trim()
      if (!name) {
        return NextResponse.json({ success: false, message: 'Name is required' }, { status: 400 })
      }
      data.name = name.slice(0, 100)
    }
    const rawPhone = form.get('phone_number')
    if (rawPhone !== null) {
      const phone = String(rawPhone).trim()
      if (!phone) {
        return NextResponse.json({ success: false, message: 'Phone number is required' }, { status: 400 })
      }
      data.phone_number = phone.slice(0, 20)
    }
    const rawType = form.get('delivery_type')
    if (rawType !== null) {
      const t = String(rawType)
      if (!DELIVERY_TYPES.includes(t as (typeof DELIVERY_TYPES)[number])) {
        return NextResponse.json({ success: false, message: 'Invalid delivery type' }, { status: 400 })
      }
      data.delivery_type = t
    }
    const rawLocation = form.get('home_delivery_location')
    if (rawLocation !== null) data.home_delivery_location = String(rawLocation).trim().slice(0, 255) || null
    const rawAddress = form.get('home_delivery_address')
    if (rawAddress !== null) data.home_delivery_address = String(rawAddress).trim() || null
    const effectiveType =
      typeof data.delivery_type === 'string' ? data.delivery_type : (existing.delivery_type ?? 'home_delivery')
    if (effectiveType === 'home_delivery') {
      const loc = (data.home_delivery_location as string | null | undefined) ?? existing.home_delivery_location
      const addr = (data.home_delivery_address as string | null | undefined) ?? existing.home_delivery_address
      if (!loc || !addr) {
        return NextResponse.json(
          { success: false, message: 'Home delivery location and address are required for home delivery' },
          { status: 400 }
        )
      }
    }
    const rawStatus = form.get('status')
    if (rawStatus !== null && String(rawStatus).trim()) {
      data.status = String(rawStatus).trim().slice(0, 20)
    }
    const file = form.get('prescription_image')
    if (file instanceof File && file.size > 0) {
      try {
        data.prescription_image = await savePrescriptionFile(file)
      } catch (err) {
        return NextResponse.json(
          { success: false, message: err instanceof Error ? err.message : 'Invalid file' },
          { status: 400 }
        )
      }
    }
    const delivery = await prisma.appointment_booking_app_prescription_delivery.update({
      where: { id },
      data,
      include: INCLUDE,
    })
    if (typeof data.prescription_image === 'string' && existing.prescription_image !== data.prescription_image) {
      await deletePrescriptionFile(existing.prescription_image)
    }
    return NextResponse.json({ success: true, message: 'Delivery updated successfully', delivery })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Delivery update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update delivery' }, { status: 500 })
  }
}

/** `DELETE /api/prescription-deliveries/[id]` — removes the row and its file. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await deliveryId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid delivery id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_prescription_delivery.findFirst({
      where: { id, hospital_id: session.hospitalId },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Delivery not found' }, { status: 404 })
    }
    await prisma.appointment_booking_app_prescription_delivery.delete({ where: { id } })
    await deletePrescriptionFile(existing.prescription_image)
    return NextResponse.json({ success: true, message: 'Deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Delivery delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete' }, { status: 500 })
  }
}
