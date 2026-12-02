import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { resolveCatalogHospital } from '@/lib/patient-auth'
import { patientMeetingPayload } from '@/lib/video-meetings'
import type { MeetingJoinPayload } from '@/lib/video-meetings'

export const dynamic = 'force-dynamic'

const TABS = [
  'profile',
  'appointments',
  'prescriptions',
  'diagnostic',
  'cards',
  'packages',
  'nursing',
  'ambulance',
] as const
type Tab = (typeof TABS)[number]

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
} as const

/**
 * `GET /api/v1/patient/records?tab=<tab>` - the signed-in portal patient's own
 * service history for the `/patient` panel: profile, appointments,
 * prescriptions, diagnostic bookings, membership cards, health packages,
 * nursing bookings and ambulance requests. The patient comes from the
 * `patient_session` cookie, never from a request parameter, so one patient
 * can never read another's data. Password hashes and FCM tokens are never
 * selected. Public route (portal session only, no hospital login).
 */
export async function GET(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }
  const patientId = session.patientId

  const rawTab = request.nextUrl.searchParams.get('tab') ?? 'profile'
  const tab: Tab = (TABS as readonly string[]).includes(rawTab) ? (rawTab as Tab) : 'profile'

  // Optional hospital slice for the app's hospital switcher. Rows are already
  // the caller's own; this only narrows them. Unknown hospital ids fall back
  // to the patient's home hospital via resolveCatalogHospital.
  const requestedHospital = Number(request.nextUrl.searchParams.get('hospital_id'))
  const hospitalId = await resolveCatalogHospital(
    session,
    Number.isInteger(requestedHospital) && requestedHospital > 0 ? requestedHospital : null
  )
  const inHospital = hospitalId === null ? {} : { hospital_id: hospitalId }

  try {
    switch (tab) {
      case 'profile': {
        const patient = await prisma.appointment_booking_app_patient.findUnique({
          where: { id: patientId },
          select: PROFILE_SELECT,
        })
        return NextResponse.json({ success: true, tab, patient })
      }
      case 'ambulance': {
        const rows = await prisma.appointment_booking_app_ambulance_pickup.findMany({
          where: { patient_id: patientId, ...inHospital },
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
          where: { patient_id: patientId, ...inHospital },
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
          where: { patient_id: patientId, ...inHospital },
          include: { doctormaster: { select: { Doctor: true } } },
          orderBy: { id: 'desc' },
        })
        // The generated Prisma client predates the video meeting columns, so
        // read them with a narrow raw query and attach them per appointment.
        const ids = rows.map((a) => a.id)
        const meetings = ids.length
          ? await prisma.$queryRawUnsafe<
              Array<{
                id: number
                video_provider: string | null
                video_call_link: string | null
                video_join_payload: unknown
              }>
            >(
              `SELECT id, video_provider, video_call_link, video_join_payload
               FROM appointment_booking_app_appointments
               WHERE patient_id = $1 AND id = ANY($2::int[])`,
              patientId,
              ids
            )
          : []
        const meetingById = new Map(meetings.map((m) => [m.id, m]))

        const shaped = rows.map((a) => {
          const meeting = meetingById.get(a.id)
          const active = !['cancelled', 'canceled', 'rejected'].includes(
            String(a.status ?? '').toLowerCase()
          )
          return {
            id: a.id,
            doctor_name: (a as { doctormaster?: { Doctor?: string | null } }).doctormaster?.Doctor ?? '—',
            date: a.date,
            time: a.time,
            status: a.status,
            prescription_by_doctor: a.prescription_by_doctor,
            appointment_type: a.appointment_type,
            video_provider: active ? meeting?.video_provider ?? null : null,
            video_call_link:
              active && meeting?.video_join_payload
                ? meeting.video_call_link ?? null
                : null,
            video_join_payload:
              active && meeting?.video_join_payload
                ? patientMeetingPayload(meeting.video_join_payload as MeetingJoinPayload)
                : null,
          }
        })
        return NextResponse.json({
          success: true,
          tab,
          appointments:
            tab === 'prescriptions' ? shaped.filter((a) => a.prescription_by_doctor?.trim()) : shaped,
        })
      }
      case 'diagnostic': {
        const rows = await prisma.diagnostic_bookings.findMany({
          where: { patient_id: patientId, ...inHospital },
          orderBy: { id: 'desc' },
        })
        return NextResponse.json({
          success: true,
          tab,
          data: rows.map((d) => ({
            id: d.id,
            test_id: d.test_id,
            status: d.status,
            booking_date: d.booking_date,
            appointment_date: d.appointment_date,
            appointment_time: d.appointment_time,
            diagnostic_prescription: d.diagnostic_prescription,
          })),
        })
      }
      case 'packages': {
        const rows = await prisma.appointment_booking_app_package_purchases.findMany({
          where: { patientId, ...inHospital },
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
      case 'cards': {
        const me = await prisma.appointment_booking_app_patient.findUnique({
          where: { id: patientId },
          select: { mobileNo: true },
        })
        const cards = me
          ? await (prisma as any).health_cards.findMany({
              where: {
                primary_phone_no: { contains: me.mobileNo },
                ...inHospital,
              },
              orderBy: { id: 'desc' },
              take: 25,
            })
          : []
        return NextResponse.json({
          success: true,
          tab,
          cards: cards.map((c: any) => ({
            id: c.id,
            card_number: c.card_number,
            primary_holder_name: c.primary_holder_name,
            primary_phone_no: c.primary_phone_no,
            expiry_date: c.expiry_date,
            status: c.status,
            purchase_amount_paid: c.purchase_amount_paid,
            enrolled_members_count: 0,
          })),
        })
      }
    }
  } catch (e) {
    console.error('patient records error:', e)
    return NextResponse.json({ success: false, message: 'Could not load records' }, { status: 500 })
  }
}

/**
 * `PUT /api/v1/patient/records` - the signed-in portal patient edits their own
 * profile (`fullName`, `mobileNo`, `gender`, `bloodGroup`, `age`, `weight`).
 * `email` is identity and never changes here; `password`, `fcm_token` and
 * `image` are never writable through this route. Public route (portal session
 * only, no hospital login).
 */
export async function PUT(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : null)
  const num = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v)
      ? v
      : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v.trim()))
        ? Number(v.trim())
        : null
  const fullName = str(body.fullName)
  const mobileNo = str(body.mobileNo)
  if (fullName !== null && !fullName) {
    return NextResponse.json({ success: false, message: 'Name cannot be empty' }, { status: 400 })
  }
  if (mobileNo !== null && !mobileNo) {
    return NextResponse.json({ success: false, message: 'Mobile number cannot be empty' }, { status: 400 })
  }

  const age = body.age === undefined || body.age === null || body.age === '' ? null : num(body.age)
  const weight = body.weight === undefined || body.weight === null || body.weight === '' ? null : num(body.weight)
  if (age !== null && (!Number.isInteger(age) || age < 0 || age > 150)) {
    return NextResponse.json({ success: false, message: 'Invalid age' }, { status: 400 })
  }
  if (weight !== null && (!Number.isFinite(weight) || weight < 0 || weight > 500)) {
    return NextResponse.json({ success: false, message: 'Invalid weight' }, { status: 400 })
  }

  try {
    const patient = await prisma.appointment_booking_app_patient.update({
      where: { id: session.patientId },
      data: {
        ...(fullName !== null ? { fullName } : {}),
        ...(mobileNo !== null ? { mobileNo } : {}),
        ...(str(body.gender) !== null ? { gender: str(body.gender) || null } : {}),
        ...(str(body.bloodGroup) !== null ? { bloodGroup: str(body.bloodGroup) || null } : {}),
        ...(body.age !== undefined ? { age } : {}),
        ...(body.weight !== undefined ? { weight } : {}),
      },
      select: PROFILE_SELECT,
    })
    return NextResponse.json({ success: true, patient, message: 'Profile updated' })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not update profile' }, { status: 500 })
  }
}
