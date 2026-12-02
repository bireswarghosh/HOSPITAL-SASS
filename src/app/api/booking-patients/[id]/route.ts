import { NextResponse, type NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

type Ctx = { params: Promise<{ id: string }> }

const PROFILE_SELECT = {
  id: true,
  fullName: true,
  email: true,
  mobileNo: true,
  gender: true,
  bloodGroup: true,
  age: true,
  weight: true,
  image: true,
  createdAt: true,
  status: true,
} as const

const TABS = ['profile', 'ambulance', 'nursing', 'appointments', 'prescriptions', 'diagnostic', 'healthpackages'] as const
type Tab = (typeof TABS)[number]

/**
 * `GET /api/booking-patients/[id]?tab=<tab>` - one patient's Booking App
 * history for the `/Patient-list` drawer. Each tab is fetched lazily, mirroring
 * the legacy screen: profile, ambulance pickups, nursing bookings,
 * appointments, prescriptions (appointments with a doctor's prescription),
 * diagnostic bookings and health-package purchases. Password hashes and FCM
 * tokens are never selected.
 */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, error: 'Invalid patient id' }, { status: 400 })
  }
  const rawTab = request.nextUrl.searchParams.get('tab') ?? 'profile'
  const tab: Tab = (TABS as readonly string[]).includes(rawTab) ? (rawTab as Tab) : 'profile'

  try {
    const patient = await prisma.appointment_booking_app_patient.findFirst({
      // Tenant guard: a hospital can only open its own patients, even by id.
      where: { id: patientId, hospital_id: session.hospitalId },
      select: { id: true, fullName: true },
    })
    if (!patient) {
      return NextResponse.json({ success: false, error: 'Patient not found' }, { status: 404 })
    }

    switch (tab) {
      case 'profile': {
        const profile = await prisma.appointment_booking_app_patient.findUnique({
          where: { id: patientId },
          select: PROFILE_SELECT,
        })
        return NextResponse.json({ success: true, tab, patient: profile })
      }
      case 'ambulance': {
        const rows = await prisma.appointment_booking_app_ambulance_pickup.findMany({
          where: { patient_id: patientId },
          include: { appointment_booking_app_ambulance: { select: { name: true } } },
          orderBy: { id: 'desc' },
        })
        return NextResponse.json({
          success: true,
          tab,
          pickupRequests: rows.map((r) => ({
            id: r.id,
            ambulance_name: r.appointment_booking_app_ambulance?.name ?? '—',
            pickup_address: r.pickup_address,
            pickup_area: r.pickup_area,
            destination_address: r.destination_address,
            destination_area: r.destination_area,
            status: r.status,
            createdAt: r.createdAt,
          })),
        })
      }
      case 'nursing': {
        const rows = await prisma.appointment_booking_app_nursing_bookings.findMany({
          where: { patient_id: patientId },
          include: {
            appointment_booking_app_nursing_packages: {
              select: { package_name: true, duration: true, price: true },
            },
          },
          orderBy: { id: 'desc' },
        })
        return NextResponse.json({
          success: true,
          tab,
          bookings: rows.map((b) => ({
            id: b.id,
            package_name: b.appointment_booking_app_nursing_packages?.package_name ?? '—',
            duration: b.appointment_booking_app_nursing_packages?.duration ?? '—',
            price: b.appointment_booking_app_nursing_packages?.price ?? null,
            status: b.status,
            start_date: b.start_date,
            end_date: b.end_date,
          })),
        })
      }
      case 'appointments':
      case 'prescriptions': {
        const rows = await prisma.appointment_booking_app_appointments.findMany({
          where: { patient_id: patientId },
          include: { doctormaster: { select: { Doctor: true } } },
          orderBy: { id: 'desc' },
        })
        const shaped = rows.map((a) => ({
          id: a.id,
          doctor_name: a.doctormaster?.Doctor ?? '—',
          date: a.date,
          time: a.time,
          status: a.status,
          prescription_by_doctor: a.prescription_by_doctor,
          appointment_type: a.appointment_type,
        }))
        return NextResponse.json({
          success: true,
          tab,
          appointments:
            tab === 'prescriptions' ? shaped.filter((a) => a.prescription_by_doctor?.trim()) : shaped,
        })
      }
      case 'diagnostic': {
        const rows = await prisma.diagnostic_bookings.findMany({
          where: { patient_id: patientId },
          orderBy: { id: 'desc' },
        })
        return NextResponse.json({
          success: true,
          tab,
          data: rows.map((d) => ({
            id: d.id,
            test_id: d.test_id,
            test_rate: null,
            status: d.status,
            booking_date: d.booking_date,
            appointment_date: d.appointment_date,
            appointment_time: d.appointment_time,
            diagnostic_prescription: d.diagnostic_prescription,
          })),
        })
      }
      case 'healthpackages': {
        const rows = await prisma.appointment_booking_app_package_purchases.findMany({
          where: { patientId },
          include: {
            appointment_booking_app_health_packages: { select: { packageName: true } },
          },
          orderBy: { id: 'desc' },
        })
        return NextResponse.json({
          success: true,
          tab,
          purchases: rows.map((p) => ({
            id: p.id,
            package: { packageName: p.appointment_booking_app_health_packages?.packageName ?? '—' },
            purchaseAmount: p.purchaseAmount,
            paymentMethod: p.paymentMethod,
            paymentStatus: p.paymentStatus,
            purchaseDate: p.purchaseDate,
          })),
        })
      }
    }
  } catch (e) {
    console.error('booking-patient detail error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

const GENDERS = ['male', 'female', 'other']
const BLOOD_GROUPS = ['a+', 'a-', 'b+', 'b-', 'ab+', 'ab-', 'o+', 'o-']

/**
 * `PUT /api/booking-patients/[id]` - partial update of a Booking App
 * patient's editable profile fields (`fullName`, `mobileNo`, `gender`,
 * `bloodGroup`, `age`, `weight`) for the `/Patient-list` drawer.
 * `email` is identity (unique) and is never updated here; `password`,
 * `fcm_token` and `image` are never writable through this route.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid patient id' }, { status: 400 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const data: Prisma.appointment_booking_app_patientUncheckedUpdateInput = {}

  if (body.fullName !== undefined) {
    const v = String(body.fullName).trim()
    if (!v || v.length > 100) {
      return NextResponse.json(
        { success: false, message: 'Name must be 1-100 characters' },
        { status: 400 }
      )
    }
    data.fullName = v
  }

  if (body.mobileNo !== undefined) {
    const v = String(body.mobileNo).trim()
    const digits = v.replace(/\D/g, '')
    if (digits.length < 7 || v.length > 15) {
      return NextResponse.json(
        { success: false, message: 'Mobile number looks invalid' },
        { status: 400 }
      )
    }
    data.mobileNo = v
  }

  if (body.gender !== undefined) {
    if (body.gender === null || body.gender === '') {
      data.gender = null
    } else {
      const v = String(body.gender).trim().toLowerCase()
      if (!GENDERS.includes(v)) {
        return NextResponse.json(
          { success: false, message: 'Gender must be Male, Female or Other' },
          { status: 400 }
        )
      }
      data.gender = v.charAt(0).toUpperCase() + v.slice(1)
    }
  }

  if (body.bloodGroup !== undefined) {
    if (body.bloodGroup === null || body.bloodGroup === '') {
      data.bloodGroup = null
    } else {
      const v = String(body.bloodGroup).trim().toUpperCase()
      if (!BLOOD_GROUPS.includes(v.toLowerCase())) {
        return NextResponse.json(
          { success: false, message: 'Blood group looks invalid' },
          { status: 400 }
        )
      }
      data.bloodGroup = v
    }
  }

  if (body.age !== undefined) {
    if (body.age === null || body.age === '') {
      data.age = null
    } else {
      const n = Number(body.age)
      if (!Number.isInteger(n) || n < 0 || n > 150) {
        return NextResponse.json(
          { success: false, message: 'Age must be 0-150' },
          { status: 400 }
        )
      }
      data.age = n
    }
  }

  if (body.weight !== undefined) {
    if (body.weight === null || body.weight === '') {
      data.weight = null
    } else {
      const n = Number(body.weight)
      if (!Number.isFinite(n) || n < 0 || n > 500) {
        return NextResponse.json(
          { success: false, message: 'Weight must be 0-500 kg' },
          { status: 400 }
        )
      }
      data.weight = n
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ success: false, message: 'Nothing to update' }, { status: 400 })
  }

  try {
    const patient = await prisma.appointment_booking_app_patient.update({
      where: { id: patientId },
      data,
      select: PROFILE_SELECT,
    })
    return NextResponse.json({ success: true, message: 'Patient updated successfully', patient })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
      return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
    }
    console.error('booking-patient update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
