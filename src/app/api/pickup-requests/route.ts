import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

/**
 * Pickup-request list shaped exactly like the legacy `GET /pickup` response:
 * snake_case columns plus camelCase aliases (`pickupArea`, `phone`, …) and
 * the joined `ambulance_name` / `patient_name`.
 */
function shape(r: {
  id: number
  ambulance_id: number | null
  pickup_area: string
  pickup_address: string | null
  destination_area: string
  destination_address: string | null
  name: string
  phone_number: string
  status: string | null
  patient_id: number | null
  createdAt: Date | null
  updatedAt: Date | null
  driver_id?: number | null
  driver_name?: string | null
  driver_phone?: string | null
  vehicle_number?: string | null
  fare_amount?: unknown
  payment_status?: string | null
  payment_method?: string | null
  transaction_id?: string | null
  assigned_at?: Date | null
  completed_at?: Date | null
  notes?: string | null
  appointment_booking_app_ambulance: { name: string } | null
  appointment_booking_app_patient: { fullName: string } | null
}) {
  return {
    id: r.id,
    ambulance_id: r.ambulance_id,
    pickup_area: r.pickup_area,
    pickup_address: r.pickup_address,
    destination_area: r.destination_area,
    destination_address: r.destination_address,
    name: r.name,
    phone_number: r.phone_number,
    status: r.status,
    patient_id: r.patient_id,
    driver_id: r.driver_id ?? null,
    driver_name: r.driver_name ?? null,
    driver_phone: r.driver_phone ?? null,
    vehicle_number: r.vehicle_number ?? null,
    fare_amount: r.fare_amount == null ? 0 : Number(r.fare_amount),
    payment_status: r.payment_status ?? 'unpaid',
    payment_method: r.payment_method ?? null,
    transaction_id: r.transaction_id ?? null,
    assigned_at: r.assigned_at ?? null,
    completed_at: r.completed_at ?? null,
    notes: r.notes ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    ambulance_name: r.appointment_booking_app_ambulance?.name ?? null,
    patient_name: r.appointment_booking_app_patient?.fullName ?? null,
    pickupArea: r.pickup_area,
    pickupLandmark: r.pickup_address,
    destinationArea: r.destination_area,
    destinationLandmark: r.destination_address,
    phone: r.phone_number,
  }
}

const INCLUDE = {
  appointment_booking_app_ambulance: { select: { name: true } },
  appointment_booking_app_patient: { select: { fullName: true } },
} as const

/**
 * `GET /api/pickup-requests?fromDate=&toDate=` — newest first, optional
 * inclusive date-range filter on the creation day (legacy parity).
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
    // Explicit select: the PostgreSQL pickup table lags schema.prisma and has
    // no driver/payment/fare columns yet, so `select *` would fail with P2022.
    const rows = await prisma.appointment_booking_app_ambulance_pickup.findMany({
      where,
      orderBy: { id: 'desc' },
      select: {
        id: true,
        ambulance_id: true,
        pickup_area: true,
        pickup_address: true,
        destination_area: true,
        destination_address: true,
        name: true,
        phone_number: true,
        status: true,
        patient_id: true,
        createdAt: true,
        updatedAt: true,
        driver_id: true,
        driver_name: true,
        driver_phone: true,
        vehicle_number: true,
        fare_amount: true,
        payment_status: true,
        payment_method: true,
        transaction_id: true,
        assigned_at: true,
        completed_at: true,
        notes: true,
        ...INCLUDE,
      },
    })
    return NextResponse.json({ success: true, pickupRequests: rows.map(shape) })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/pickup-requests',
      status: 500,
      message: e instanceof Error ? e.message : 'Pickup list failed',
    })
    return NextResponse.json({ success: false, message: 'Pickup list failed' }, { status: 500 })
  }
}

function asInt(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

/**
 * `POST /api/pickup-requests` — JSON body with legacy camelCase keys
 * (`ambulance_id`, `patient_id?`, `name`, `phone`, `pickupArea`,
 * `pickupLandmark?`, `destinationArea`, `destinationLandmark?`).
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    const name = String(body.name ?? '').trim()
    const phone = String(body.phone ?? body.phone_number ?? '').trim()
    const pickupArea = String(body.pickupArea ?? body.pickup_area ?? '').trim()
    const destinationArea = String(body.destinationArea ?? body.destination_area ?? '').trim()
    if (!name || !phone || !pickupArea || !destinationArea) {
      return NextResponse.json(
        { success: false, message: 'Name, phone, pickup area, and destination area are required' },
        { status: 400 }
      )
    }
    const ambulanceId = asInt(body.ambulance_id)
    const patientId = asInt(body.patient_id)
    // ambulance_id is NOT NULL in Postgres (legacy MySQL allowed null) —
    // a request must name a real ambulance.
    if (ambulanceId === null) {
      return NextResponse.json({ success: false, message: 'Ambulance is required' }, { status: 400 })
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
    if (ambulanceId !== null) {
      const ambulance = await prisma.appointment_booking_app_ambulance.findFirst({
        where: { id: ambulanceId, hospital_id: session.hospitalId },
        select: { id: true },
      })
      if (!ambulance) {
        return NextResponse.json({ success: false, message: 'Ambulance not found' }, { status: 404 })
      }
    }
    const initialStatus = body.status === 'confirmed' ? 'confirmed' : 'pending'
    const created = await prisma.appointment_booking_app_ambulance_pickup.create({
      data: {
        hospital_id: session.hospitalId,
        name: name.slice(0, 100),
        phone_number: phone.slice(0, 20),
        pickup_area: pickupArea.slice(0, 100),
        pickup_address: String(body.pickupLandmark ?? body.pickup_address ?? '').slice(0, 255),
        destination_area: destinationArea.slice(0, 100),
        destination_address:
          String(body.destinationLandmark ?? body.destination_address ?? '').slice(0, 255),
        patient_id: patientId,
        ambulance_id: ambulanceId,
        status: initialStatus,
      },
      select: {
        id: true,
        ambulance_id: true,
        pickup_area: true,
        pickup_address: true,
        destination_area: true,
        destination_address: true,
        name: true,
        phone_number: true,
        status: true,
        patient_id: true,
        createdAt: true,
        updatedAt: true,
        driver_id: true,
        driver_name: true,
        driver_phone: true,
        vehicle_number: true,
        fare_amount: true,
        payment_status: true,
        payment_method: true,
        transaction_id: true,
        assigned_at: true,
        completed_at: true,
        notes: true,
        ...INCLUDE,
      },
    })
    return NextResponse.json(
      { success: true, message: 'Pickup request added successfully', pickupRequest: shape(created) },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Pickup create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to add pickup request' }, { status: 500 })
  }
}
