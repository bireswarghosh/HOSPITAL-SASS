import { NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import { DELIVERY_TYPES, savePrescriptionFile } from '@/lib/prescription-upload'

const INCLUDE = {
  appointment_booking_app_patient: { select: { fullName: true } },
} as const

/**
 * `GET /api/prescription-deliveries?fromDate=&toDate=` — newest first, optional
 * inclusive filter on the creation day, with the patient join.
 * (Legacy: `GET /prescription-delivery` → `{ success, deliveries }`.)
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
    // The delivery table has no hospital_id column; scope through the patient,
    // whose home hospital is the tenant key.
    const where: Prisma.appointment_booking_app_prescription_deliveryWhereInput = {
      appointment_booking_app_patient: { hospital_id: session.hospitalId },
    }
    if (fromDate && toDate) {
      const from = new Date(`${fromDate}T00:00:00`)
      const to = new Date(`${toDate}T23:59:59.999`)
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
        return NextResponse.json({ success: false, message: 'Invalid date range' }, { status: 400 })
      }
      where.createdAt = { gte: from, lte: to }
    }
    const deliveries = await prisma.appointment_booking_app_prescription_delivery.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: INCLUDE,
    })
    return NextResponse.json({ success: true, deliveries })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/prescription-deliveries',
      status: 500,
      message: e instanceof Error ? e.message : 'Delivery list failed',
    })
    return NextResponse.json({ success: false, message: 'Delivery list failed' }, { status: 500 })
  }
}

function asInt(v: FormDataEntryValue | null): number | null {
  if (v === null || v === '') return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

/**
 * Prescription orders can originate from IPD, OPD, diagnostics, or the mobile
 * app. Only app-customer ids can be stored on the delivery row, so patients
 * coming from hospital modules are matched by phone number and, when missing,
 * mirrored into the app-patient table before the delivery is created.
 */
async function resolveAppPatient(
  input: {
    patientId: number | null
    name: string
    phone: string
    email?: string | null
    gender?: string | null
    age?: number | null
  },
  hospitalId: number
) {
  // Every lookup is tenant-scoped, so a phone number registered at another
  // hospital is never attached to this hospital's delivery.
  if (input.patientId !== null) {
    const byId = await prisma.appointment_booking_app_patient.findFirst({
      where: { id: input.patientId, hospital_id: hospitalId },
      select: { id: true, fullName: true },
    })
    if (byId) return byId
  }

  const byPhone = await prisma.appointment_booking_app_patient.findFirst({
    where: { mobileNo: input.phone.trim(), hospital_id: hospitalId },
    select: { id: true, fullName: true },
  })
  if (byPhone) return byPhone

  const digits = input.phone.replace(/\D/g, '') || String(Date.now())
  let email = String(input.email ?? '').trim()
  if (!email) email = `${digits}@rx.lords.local`
  const byEmail = await prisma.appointment_booking_app_patient.findFirst({
    where: { email, hospital_id: hospitalId },
    select: { id: true, fullName: true },
  })
  if (byEmail) return byEmail

  // Email is globally unique; if it already belongs to another tenant, fall
  // back to a tenant-scoped synthetic address instead of hijacking the row.
  const emailTaken = await prisma.appointment_booking_app_patient.findUnique({
    where: { email: email.slice(0, 100) },
    select: { id: true },
  })
  if (emailTaken) email = `${digits}-${hospitalId}@rx.local`

  const password = await bcrypt.hash(randomUUID(), 10)
  return prisma.appointment_booking_app_patient.create({
    data: {
      fullName: input.name.trim().slice(0, 100),
      email: email.slice(0, 100),
      mobileNo: input.phone.trim().slice(0, 15),
      password,
      gender: input.gender?.trim().slice(0, 10) || null,
      age: input.age ?? null,
      hospital_id: hospitalId,
    },
    select: { id: true, fullName: true },
  })
}

/**
 * `POST /api/prescription-deliveries` — multipart, mirroring legacy create:
 * `name`, `phone_number`, `delivery_type`, `home_delivery_location` +
 * `home_delivery_address` (required for home delivery), optional
 * `prescription_image` file. `patient_id` is optional: an app-customer id is
 * used when present, otherwise the patient is matched by phone (or mirrored
 * into the app-patient table) so IPD/OPD/diagnostics selections can be saved.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const form = await request.formData()
    const patientId = asInt(form.get('patient_id'))
    const name = String(form.get('name') ?? '').trim()
    const phone = String(form.get('phone_number') ?? '').trim()
    const deliveryType = String(form.get('delivery_type') ?? 'home_delivery')
    if (!name || !phone || !deliveryType) {
      return NextResponse.json(
        { success: false, message: 'Patient name, phone number, and delivery type are required' },
        { status: 400 }
      )
    }
    if (!DELIVERY_TYPES.includes(deliveryType as (typeof DELIVERY_TYPES)[number])) {
      return NextResponse.json({ success: false, message: 'Invalid delivery type' }, { status: 400 })
    }
    const patient = await resolveAppPatient(
      {
        patientId,
        name,
        phone,
        email: String(form.get('email') ?? ''),
        gender: String(form.get('gender') ?? ''),
        age: asInt(form.get('age')),
      },
      session.hospitalId
    )
    const location = String(form.get('home_delivery_location') ?? '').trim()
    const address = String(form.get('home_delivery_address') ?? '').trim()
    if (deliveryType === 'home_delivery' && (!location || !address)) {
      return NextResponse.json(
        { success: false, message: 'Home delivery location and address are required for home delivery' },
        { status: 400 }
      )
    }
    let filename: string | null = null
    const file = form.get('prescription_image')
    if (file instanceof File && file.size > 0) {
      try {
        filename = await savePrescriptionFile(file)
      } catch (err) {
        return NextResponse.json(
          { success: false, message: err instanceof Error ? err.message : 'Invalid file' },
          { status: 400 }
        )
      }
    }
    const delivery = await prisma.appointment_booking_app_prescription_delivery.create({
      data: {
        hospital_id: session.hospitalId,
        patient_id: patient.id,
        name: name.slice(0, 100),
        phone_number: phone.slice(0, 20),
        prescription_image: filename,
        delivery_type: deliveryType,
        home_delivery_location: location ? location.slice(0, 255) : null,
        home_delivery_address: address || null,
        status: 'pending',
      },
      include: INCLUDE,
    })
    return NextResponse.json(
      { success: true, message: 'Prescription delivery created successfully', delivery },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Delivery create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to create delivery' }, { status: 500 })
  }
}
