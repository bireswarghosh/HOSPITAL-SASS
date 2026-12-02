import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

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

/**
 * `GET /api/nursing-bookings?fromDate=&toDate=` — newest first, optional
 * inclusive filter on the creation day, with package + patient joins.
 * (Legacy: `GET /nursing-bookings` → `{ success, bookings }`.)
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const params = request.nextUrl.searchParams
    const fromDate = params.get('fromDate')
    const toDate = params.get('toDate')
    const where: { createdAt?: { gte: Date; lte: Date }; hospital_id?: number } = {
      hospital_id: session.hospitalId,
    }
    if (fromDate && toDate) {
      const from = new Date(`${fromDate}T00:00:00`)
      const to = new Date(`${toDate}T23:59:59.999`)
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
        return NextResponse.json({ success: false, message: 'Invalid date range' }, { status: 400 })
      }
      where.createdAt = { gte: from, lte: to }
    }
    // Explicit select: the PostgreSQL mirror predates several newer columns
    // (assigned_nurse_*, payment_status), so `select *` would fail with P2022.
    const bookings = await prisma.appointment_booking_app_nursing_bookings.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        patient_id: true,
        nursing_package_id: true,
        patient_name: true,
        phone_number: true,
        address: true,
        start_date: true,
        end_date: true,
        status: true,
        advance_booking: true,
        transaction_id: true,
        createdAt: true,
        assigned_nurse_id: true,
        assigned_nurse_name: true,
        assigned_nurse_phone: true,
        payment_status: true,
        payment_method: true,
        notes: true,
        ...INCLUDE,
      },
    })
    return NextResponse.json({ success: true, bookings })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/nursing-bookings',
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing booking list failed',
    })
    return NextResponse.json({ success: false, message: 'Nursing booking list failed' }, { status: 500 })
  }
}

function asInt(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

function asDate(v: unknown): Date | null {
  if (typeof v !== 'string' || !v) return null
  const d = new Date(v.length === 10 ? `${v}T00:00:00` : v)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * `POST /api/nursing-bookings` — mirrors legacy `bookNursingPackage`
 * validation: package + dates + existing_patient flag required; existing
 * patients need a real admission id; new patients need full details.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    const packageId = asInt(body.nursing_package_id)
    const startDate = asDate(body.start_date)
    const endDate = asDate(body.end_date)
    const existing = String(body.existing_patient ?? '')
    if (packageId === null || !startDate || !endDate || (existing !== 'yes' && existing !== 'no')) {
      return NextResponse.json(
        {
          success: false,
          message: 'Nursing package ID, start date, end date, and existing patient status are required',
        },
        { status: 400 }
      )
    }
    if (startDate > endDate) {
      return NextResponse.json(
        { success: false, message: 'End date cannot be before start date' },
        { status: 400 }
      )
    }
    const pkg = await prisma.appointment_booking_app_nursing_packages.findFirst({
      where: { id: packageId, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!pkg) {
      return NextResponse.json({ success: false, message: 'Nursing package not found' }, { status: 404 })
    }
    const admitionId =
      typeof body.admition_id === 'string' && body.admition_id.trim() ? body.admition_id.trim() : null
    if (existing === 'yes') {
      if (!admitionId) {
        return NextResponse.json(
          { success: false, message: 'Admission ID is required for existing patients' },
          { status: 400 }
        )
      }
      const admission = await prisma.admition.findFirst({
        where: { AdmitionId: admitionId, hospital_id: session.hospitalId },
        select: { AdmitionId: true },
      })
      if (!admission) {
        return NextResponse.json({ success: false, message: 'Admission record not found' }, { status: 404 })
      }
    }
    const patientName = String(body.patient_name ?? '').trim()
    const phone = String(body.phone_number ?? '').trim()
    const email = String(body.email ?? '').trim()
    const gender = String(body.gender ?? '').trim()
    const address = String(body.address ?? '').trim()
    const age = asInt(body.age)
    if (existing === 'no') {
      // Only the essentials are enforced; email/gender/age are optional so a
      // registered app patient can be booked without re-keying demographics.
      if (!patientName || !phone || !address) {
        return NextResponse.json(
          { success: false, message: 'Patient name, phone, and address are required' },
          { status: 400 }
        )
      }
    }
    const patientId = asInt(body.patient_id)
    if (patientId !== null) {
      const patient = await prisma.appointment_booking_app_patient.findUnique({
        where: { id: patientId },
        select: { id: true },
      })
      if (!patient) {
        return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
      }
    }
    const advance =
      body.advance_booking === null || body.advance_booking === undefined || body.advance_booking === ''
        ? 0
        : Number(body.advance_booking)
    if (!Number.isFinite(advance) || advance < 0) {
      return NextResponse.json({ success: false, message: 'Invalid advance amount' }, { status: 400 })
    }
    const transactionId =
      typeof body.transaction_id === 'string' && body.transaction_id.trim()
        ? body.transaction_id.trim().slice(0, 100)
        : null
    const created = await prisma.appointment_booking_app_nursing_bookings.create({
      data: {
        hospital_id: session.hospitalId,
        nursing_package_id: packageId,
        patient_id: patientId,
        admition_id: admitionId,
        start_date: startDate,
        end_date: endDate,
        existing_patient: existing,
        patient_name: patientName ? patientName.slice(0, 100) : null,
        phone_number: phone ? phone.slice(0, 20) : null,
        email: email ? email.slice(0, 100) : null,
        gender: gender || null,
        age,
        address: address || null,
        advance_booking: advance,
        transaction_id: transactionId,
        status:
          typeof body.status === 'string' && body.status.trim()
            ? body.status.trim().slice(0, 20)
            : 'pending',
      },
      select: {
        id: true,
        patient_id: true,
        nursing_package_id: true,
        patient_name: true,
        phone_number: true,
        start_date: true,
        end_date: true,
        status: true,
        advance_booking: true,
        createdAt: true,
        assigned_nurse_id: true,
        assigned_nurse_name: true,
        assigned_nurse_phone: true,
        payment_status: true,
        payment_method: true,
        notes: true,
        ...INCLUDE,
      },
    })
    return NextResponse.json(
      { success: true, message: 'Nursing booking added successfully', booking: created },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing booking create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to add nursing booking' }, { status: 500 })
  }
}
