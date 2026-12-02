import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

async function bookingId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

const INCLUDE = {
  appointment_booking_app_nursing_packages: {
    select: {
      package_name: true,
      price: true,
      appointment_booking_app_nursing_category: { select: { name: true } },
    },
  },
  appointment_booking_app_patient: { select: { fullName: true } },
} as const

/** `GET /api/nursing-bookings/[id]` — single booking with joins. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await bookingId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid booking id' }, { status: 400 })
  }
  try {
    const booking = await prisma.appointment_booking_app_nursing_bookings.findFirst({
      where: { id, hospital_id: session.hospitalId },
      include: INCLUDE,
    })
    if (!booking) {
      return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, booking })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Booking read failed',
    })
    return NextResponse.json({ success: false, message: 'Booking read failed' }, { status: 500 })
  }
}

function asInt(v: unknown): number | null | undefined {
  if (v === undefined) return undefined
  if (v === null || v === '') return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

function asDate(v: unknown): Date | null | undefined {
  if (v === undefined) return undefined
  if (typeof v !== 'string' || !v) return null
  const d = new Date(v.length === 10 ? `${v}T00:00:00` : v)
  return Number.isNaN(d.getTime()) ? null : d
}

/** `PUT /api/nursing-bookings/[id]` — partial update; relations re-validated. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await bookingId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid booking id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_nursing_bookings.findFirst({
      where: { id, hospital_id: session.hospitalId },
      select: { id: true, start_date: true, end_date: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 })
    }
    const body = (await request.json()) as Record<string, unknown>
    const data: Prisma.appointment_booking_app_nursing_bookingsUncheckedUpdateInput = {}

    const packageId = asInt(body.nursing_package_id)
    if (packageId !== undefined) {
      if (packageId === null) {
        return NextResponse.json({ success: false, message: 'Package is required' }, { status: 400 })
      }
      const pkg = await prisma.appointment_booking_app_nursing_packages.findFirst({
        where: { id: packageId, hospital_id: session.hospitalId },
        select: { id: true },
      })
      if (!pkg) {
        return NextResponse.json({ success: false, message: 'Nursing package not found' }, { status: 404 })
      }
      data.nursing_package_id = packageId
    }
    const patientId = asInt(body.patient_id)
    if (patientId !== undefined) {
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
    if (body.admition_id !== undefined) {
      const admitionId =
        typeof body.admition_id === 'string' && body.admition_id.trim() ? body.admition_id.trim() : null
      if (admitionId) {
        const admission = await prisma.admition.findFirst({
          where: { AdmitionId: admitionId, hospital_id: session.hospitalId },
          select: { AdmitionId: true },
        })
        if (!admission) {
          return NextResponse.json({ success: false, message: 'Admission record not found' }, { status: 404 })
        }
      }
      data.admition_id = admitionId
    }
    const startDate = asDate(body.start_date)
    if (startDate !== undefined) {
      if (startDate === null) {
        return NextResponse.json({ success: false, message: 'Invalid start date' }, { status: 400 })
      }
      data.start_date = startDate
    }
    const endDate = asDate(body.end_date)
    if (endDate !== undefined) {
      if (endDate === null) {
        return NextResponse.json({ success: false, message: 'Invalid end date' }, { status: 400 })
      }
      data.end_date = endDate
    }
    const effectiveStart = startDate instanceof Date ? startDate : existing.start_date
    const effectiveEnd = endDate instanceof Date ? endDate : existing.end_date
    if (effectiveStart > effectiveEnd) {
      return NextResponse.json(
        { success: false, message: 'End date cannot be before start date' },
        { status: 400 }
      )
    }
    for (const key of ['patient_name', 'phone_number', 'email', 'gender', 'address'] as const) {
      if (body[key] !== undefined) {
        const v = typeof body[key] === 'string' ? body[key].trim() : ''
        data[key] = v || null
      }
    }
    if (body.existing_patient !== undefined) {
      const v = String(body.existing_patient)
      if (v !== 'yes' && v !== 'no') {
        return NextResponse.json({ success: false, message: 'Invalid existing_patient flag' }, { status: 400 })
      }
      data.existing_patient = v
    }
    const age = asInt(body.age)
    if (age !== undefined) {
      if (age !== null && age < 0) {
        return NextResponse.json({ success: false, message: 'Invalid age' }, { status: 400 })
      }
      data.age = age
    }
    if (body.advance_booking !== undefined) {
      const advance =
        body.advance_booking === null || body.advance_booking === '' ? 0 : Number(body.advance_booking)
      if (!Number.isFinite(advance) || advance < 0) {
        return NextResponse.json({ success: false, message: 'Invalid advance amount' }, { status: 400 })
      }
      data.advance_booking = advance
    }
    if (body.transaction_id !== undefined) {
      data.transaction_id =
        typeof body.transaction_id === 'string' && body.transaction_id.trim()
          ? body.transaction_id.trim().slice(0, 100)
          : null
    }
    if (typeof body.status === 'string' && body.status.trim()) {
      data.status = body.status.trim().slice(0, 20)
    }
    if (body.assigned_nurse_id !== undefined) data.assigned_nurse_id = asInt(body.assigned_nurse_id) ?? null
    if (body.assigned_nurse_name !== undefined) data.assigned_nurse_name = String(body.assigned_nurse_name ?? '').slice(0, 100) || null
    if (body.assigned_nurse_phone !== undefined) data.assigned_nurse_phone = String(body.assigned_nurse_phone ?? '').slice(0, 20) || null
    if (body.payment_status !== undefined) data.payment_status = String(body.payment_status ?? 'unpaid').slice(0, 20)
    if (body.payment_method !== undefined) data.payment_method = String(body.payment_method ?? '').slice(0, 50) || null
    if (body.notes !== undefined) data.notes = String(body.notes ?? '').slice(0, 2000) || null
    const updated = await prisma.appointment_booking_app_nursing_bookings.update({
      where: { id },
      data,
      include: INCLUDE,
    })
    return NextResponse.json({ success: true, message: 'Saved successfully', booking: updated })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Booking update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to save booking' }, { status: 500 })
  }
}

/** `DELETE /api/nursing-bookings/[id]` — removes the booking. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await bookingId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid booking id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_nursing_bookings.findFirst({
      where: { id, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 })
    }
    await prisma.appointment_booking_app_nursing_bookings.delete({ where: { id } })
    return NextResponse.json({ success: true, message: 'Deleted' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Booking delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete' }, { status: 500 })
  }
}
