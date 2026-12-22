import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { resolveCatalogHospital } from '@/lib/patient-auth'
import { ensureVideoTables, getHospitalVideoSettings, toPublicProviderName } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

const TABS = [
  'all',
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
        const mapped = rows.map((r) => {
          const fare = r.fare_amount !== null && r.fare_amount !== undefined ? Number(r.fare_amount) : 0
          const payStatus = r.payment_status ?? 'unpaid'
          const driverAssigned = Boolean(r.driver_id || r.driver_name || r.driver_phone || r.vehicle_number)
          return {
            id: r.id,
            ambulance_id: r.ambulance_id,
            pickup_area: r.pickup_area,
            pickup_address: r.pickup_address,
            destination_area: r.destination_area,
            destination_address: r.destination_address,
            name: r.name,
            phone_number: r.phone_number,
            status: r.status ?? 'pending',
            patient_id: r.patient_id,
            hospital_id: r.hospital_id,
            createdAt: r.createdAt,
            updatedAt: r.updatedAt,
            driver_id: r.driver_id,
            driver_name: r.driver_name,
            driver_phone: r.driver_phone,
            vehicle_number: r.vehicle_number,
            driverAssigned,
            fare_amount: fare,
            payment_status: payStatus,
            payment_method: r.payment_method ?? 'Cash',
            transaction_id: r.transaction_id,
            canPayOnline: fare > 0 && payStatus !== 'paid',
            notes: r.notes,
            ambulance_name: r.appointment_booking_app_ambulance?.name ?? '—',
            patient_name: r.name,
            pickupArea: r.pickup_area,
            pickupLandmark: r.pickup_address,
            destinationArea: r.destination_area,
            destinationLandmark: r.destination_address,
            phone: r.phone_number,
          }
        })
        const isDone = (s: string) => ['completed', 'cancelled', 'canceled', 'rejected'].includes(s.toLowerCase())
        return NextResponse.json({
          success: true,
          tab,
          pickupRequests: mapped,
          activeRequests: mapped.filter((r) => !isDone(r.status)),
          previousRequests: mapped.filter((r) => isDone(r.status)),
        })
      }
      case 'nursing': {
        const rows = await prisma.appointment_booking_app_nursing_bookings.findMany({
          where: { patient_id: patientId, ...inHospital },
          include: {
            appointment_booking_app_nursing_packages: {
              select: { package_name: true, duration: true, price: true, advance_booking_price: true },
            },
          },
          orderBy: { id: 'desc' },
        })
        const mapped = rows.map((b) => {
          const pkgPrice = b.appointment_booking_app_nursing_packages?.price !== null && b.appointment_booking_app_nursing_packages?.price !== undefined ? Number(b.appointment_booking_app_nursing_packages.price) : 0
          const advPrice = b.appointment_booking_app_nursing_packages?.advance_booking_price !== null && b.appointment_booking_app_nursing_packages?.advance_booking_price !== undefined ? Number(b.appointment_booking_app_nursing_packages.advance_booking_price) : 0
          const payableAmount = advPrice > 0 ? advPrice : pkgPrice
          const payStatus = b.payment_status ?? 'unpaid'
          const nurseAssigned = Boolean(b.assigned_nurse_id || b.assigned_nurse_name || b.assigned_nurse_phone)
          return {
            id: b.id,
            nursing_package_id: b.nursing_package_id,
            package_name: b.appointment_booking_app_nursing_packages?.package_name ?? '—',
            duration: b.appointment_booking_app_nursing_packages?.duration ?? '—',
            price: pkgPrice,
            advance_booking_price: advPrice,
            payable_amount: payableAmount,
            patient_id: b.patient_id,
            patient_name: b.patient_name,
            phone_number: b.phone_number,
            address: b.address,
            status: b.status ?? 'pending',
            payment_status: payStatus,
            payment_method: b.payment_method ?? 'Cash',
            canPayOnline: payableAmount > 0 && payStatus !== 'paid',
            assigned_nurse_id: b.assigned_nurse_id,
            assigned_nurse_name: b.assigned_nurse_name,
            assigned_nurse_phone: b.assigned_nurse_phone,
            nurseAssigned,
            notes: b.notes,
            hospital_id: b.hospital_id,
            start_date: b.start_date,
            end_date: b.end_date,
          }
        })
        const isDone = (s: string) => ['completed', 'cancelled', 'canceled', 'rejected'].includes(s.toLowerCase())
        return NextResponse.json({
          success: true,
          tab,
          bookings: mapped,
          activeBookings: mapped.filter((b) => !isDone(b.status)),
          previousBookings: mapped.filter((b) => isDone(b.status)),
        })
      }
      case 'appointments':
      case 'prescriptions': {
        const rows = await prisma.appointment_booking_app_appointments.findMany({
          where: { patient_id: patientId, ...inHospital },
          include: { doctormaster: { select: { Doctor: true } } },
          orderBy: { id: 'desc' },
        })
        await ensureVideoTables()
        const videoPolicy = hospitalId != null ? await getHospitalVideoSettings(hospitalId).catch(() => null) : null
        const ids = rows.map((a) => a.id)
        const meetings = ids.length
          ? await prisma.$queryRawUnsafe<
              Array<{
                id: number
                video_provider: string | null
                video_call_link: string | null
              }>
            >(
              `SELECT id, video_provider, video_call_link
               FROM appointment_booking_app_appointments
               WHERE patient_id = $1 AND id = ANY($2::int[])`,
              patientId,
              ids
            ).catch(() => [])
          : []
        const meetingById = new Map(meetings.map((m) => [m.id, m]))

        const sessions = ids.length
          ? await prisma.$queryRawUnsafe<
              Array<{
                appointment_id: number
                session_id: string
                provider: string
                room_id: string
                status: string
                doctor_joined: boolean
                patient_joined: boolean
                started_at: Date | null
                ended_at: Date | null
                duration_seconds: number
              }>
            >(
              `SELECT DISTINCT ON (appointment_id)
                      appointment_id, session_id, provider, room_id, status,
                      doctor_joined, patient_joined, started_at, ended_at, duration_seconds
                 FROM video_sessions
                WHERE patient_id = $1 AND appointment_id = ANY($2::int[])
                ORDER BY appointment_id, id DESC`,
              patientId,
              ids
            ).catch(() => [])
          : []
        const sessionByApptId = new Map(sessions.map((s) => [s.appointment_id, s]))

        const rxRows = ids.length
          ? await prisma.$queryRawUnsafe<
              Array<{
                id: number
                appointment_id: number
                pdf_url: string | null
                prescription_file_url: string | null
              }>
            >(
              `SELECT id, appointment_id, pdf_url, prescription_file_url
                 FROM doctor_prescriptions
                WHERE patient_id = $1 AND appointment_id = ANY($2::int[])`,
              patientId,
              ids
            ).catch(() => [])
          : []
        const rxByApptId = new Map(rxRows.map((p) => [p.appointment_id, p]))

        const JOINABLE_STATUSES = new Set([
          'scheduled',
          'waiting',
          'ringing',
          'accepted',
          'started',
          'ongoing',
          'disconnected',
          'reconnecting',
        ])

        const shaped = rows.map((a) => {
          const meeting = meetingById.get(a.id)
          const vs = sessionByApptId.get(a.id)
          const rx = rxByApptId.get(a.id)
          const active = !['cancelled', 'canceled', 'rejected', 'completed'].includes(
            String(a.status ?? '').toLowerCase()
          )
          const typeStr = String(a.appointment_type ?? '').toLowerCase()
          const isVideoType = typeStr.includes('video') || typeStr.includes('online')
          const policyEnabled = videoPolicy ? videoPolicy.enabled : true
          const effectiveProvider = vs?.provider
            ? toPublicProviderName(vs.provider)
            : meeting?.video_provider
              ? toPublicProviderName(meeting.video_provider)
              : isVideoType && policyEnabled && videoPolicy
                ? toPublicProviderName(videoPolicy.default_provider)
                : null
          const vsStatus = vs?.status ?? (isVideoType ? 'scheduled' : null)
          const canJoinVideo = Boolean(
            active && isVideoType && policyEnabled && vs && JOINABLE_STATUSES.has(vs.status)
          )
          const hasRx = Boolean(rx || (a.prescription_by_doctor && a.prescription_by_doctor.trim()))
          return {
            id: a.id,
            patient_id: a.patient_id,
            doctor_id: a.doctor_id,
            doctor_name: (a as { doctormaster?: { Doctor?: string | null } }).doctormaster?.Doctor ?? '—',
            date: a.date,
            time: a.time,
            problem: a.problem,
            status: a.status,
            cancel_reason: a.cancel_reason || null,
            Reschedule_date: a.Reschedule_date,
            Reschedule_time: a.Reschedule_time,
            booking_price: a.booking_price !== null && a.booking_price !== undefined ? Number(a.booking_price) : 0,
            payment_method: a.payment_method ?? 'cash',
            transaction_id: a.transaction_id,
            payment_status: a.transaction_id
              ? 'paid'
              : String(a.payment_method ?? '').toLowerCase() === 'cash'
                ? 'cash_pending'
                : 'unpaid',
            canPayOnline:
              (a.booking_price !== null && a.booking_price !== undefined ? Number(a.booking_price) : 0) > 0 &&
              !a.transaction_id,
            hospital_id: a.hospital_id,
            createdAt: a.createdAt,
            prescription_by_doctor: a.prescription_by_doctor,
            prescription_id: rx?.id ?? null,
            prescription_available: hasRx,
            pdf_url: rx?.pdf_url ?? null,
            prescription_file_url:
              rx?.prescription_file_url ??
              (a.prescription_by_doctor &&
              (a.prescription_by_doctor.trim().startsWith('http://') ||
                a.prescription_by_doctor.trim().startsWith('https://') ||
                a.prescription_by_doctor.trim().startsWith('/uploads/'))
                ? a.prescription_by_doctor.trim()
                : null),
            appointment_type: a.appointment_type,
            video_enabled: Boolean(isVideoType && policyEnabled),
            video_provider: active || vs ? effectiveProvider : null,
            video_session_id: vs?.session_id ?? null,
            video_status: vsStatus,
            video_call_link: effectiveProvider === 'jitsi' ? meeting?.video_call_link ?? null : null,
            room_id: vs?.room_id ?? null,
            canJoinVideo,
            doctor_joined: Boolean(vs?.doctor_joined),
            patient_joined: Boolean(vs?.patient_joined),
            video_join_payload: null,
            started_at: vs?.started_at ? vs.started_at.toISOString() : null,
            ended_at: vs?.ended_at ? vs.ended_at.toISOString() : null,
            duration_seconds: vs?.duration_seconds ?? 0,
          }
        })
        return NextResponse.json({
          success: true,
          tab,
          appointments:
            tab === 'prescriptions' ? shaped.filter((a) => a.prescription_available) : shaped,
        })
      }
      case 'diagnostic': {
        const rows = await prisma.diagnostic_bookings.findMany({
          where: { patient_id: patientId, ...inHospital },
          orderBy: { id: 'desc' },
        })
        const testIds = Array.from(
          new Set(
            rows
              .flatMap((r) => [r.test_id, ...(Array.isArray(r.test_ids) ? r.test_ids.map(Number) : [])])
              .filter((id): id is number => Number.isInteger(id) && id > 0)
          )
        )
        const tests = testIds.length
          ? await prisma.test.findMany({
              where: { TestId: { in: testIds } },
              select: { TestId: true, Test: true },
            })
          : []
        const testMap = new Map(tests.map((t) => [t.TestId, t.Test]))
        return NextResponse.json({
          success: true,
          tab,
          data: rows.map((d) => {
            const totalRate = d.total_rate !== null && d.total_rate !== undefined ? Number(d.total_rate) : 0
            const advanceAmount = d.advance_amount !== null && d.advance_amount !== undefined ? Number(d.advance_amount) : 0
            const dueAmount = d.due_amount !== null && d.due_amount !== undefined ? Number(d.due_amount) : 0
            const isPaid = Boolean(d.razorpay_payment_id) || (totalRate > 0 && dueAmount === 0)
            const testIdsList = Array.isArray(d.test_ids)
              ? d.test_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
              : []
            const isPrescriptionOnly = d.test_id === 0 && testIdsList.length === 0 && Boolean(d.diagnostic_prescription)
            return {
              id: d.id,
              test_id: d.test_id,
              test_ids: testIdsList,
              booking_group_id: d.booking_group_id,
              is_prescription_only: isPrescriptionOnly,
              test_name: isPrescriptionOnly
                ? 'Prescription Upload (Doctor Slip)'
                : testIdsList.length > 1
                  ? testIdsList.map((tid) => testMap.get(tid) ?? `Test #${tid}`).join(', ')
                  : testMap.get(d.test_id) ?? null,
              patient_id: d.patient_id,
              hospital_id: d.hospital_id,
              name: d.name,
              phone: d.phone,
              status: d.status,
              collection_type: d.collection_type,
              collection_address: d.collection_address,
              total_rate: totalRate,
              advance_amount: advanceAmount,
              due_amount: dueAmount,
              payment_status: isPaid ? 'paid' : 'unpaid',
              canPayOnline: !isPaid && (dueAmount > 0 || totalRate > 0),
              razorpay_order_id: d.razorpay_order_id,
              razorpay_payment_id: d.razorpay_payment_id,
              receipt_no: d.receipt_no,
              case_entry_id: d.case_entry_id,
              case_entry_status: d.case_entry_status,
              booking_date: d.booking_date,
              appointment_date: d.appointment_date,
              appointment_time: d.appointment_time,
              diagnostic_prescription: d.diagnostic_prescription,
            }
          }),
        })
      }
      case 'packages': {
        const rows = await prisma.appointment_booking_app_package_purchases.findMany({
          where: { patientId, ...inHospital },
          include: {
            appointment_booking_app_health_packages: { select: { packageName: true, packageType: true } },
          },
          orderBy: { id: 'desc' },
        })
        return NextResponse.json({
          success: true,
          tab,
          purchases: rows.map((p) => {
            const amountNum = p.purchaseAmount !== null && p.purchaseAmount !== undefined ? Number(p.purchaseAmount) : 0
            return {
              id: p.id,
              packageId: p.packageId,
              hospital_id: p.hospital_id,
              package: {
                packageName: p.appointment_booking_app_health_packages?.packageName ?? '—',
                packageType: p.appointment_booking_app_health_packages?.packageType ?? 'normal',
              },
              purchaseAmount: amountNum,
              paymentMethod: p.paymentMethod,
              paymentStatus: p.paymentStatus,
              canPayOnline: amountNum > 0 && p.paymentStatus !== 'paid',
              notes: p.notes,
              purchaseDate: p.purchaseDate,
            }
          }),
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
      case 'all': {
        const [appointments, diagnostic, packages, nursing, ambulance, prescriptions] = await Promise.all([
          prisma.appointment_booking_app_appointments.findMany({
            where: { patient_id: patientId, ...inHospital },
            include: { doctormaster: { select: { Doctor: true } } },
            orderBy: { id: 'desc' },
            take: 50,
          }),
          prisma.diagnostic_bookings.findMany({
            where: { patient_id: patientId, ...inHospital },
            orderBy: { id: 'desc' },
            take: 50,
          }),
          prisma.appointment_booking_app_package_purchases.findMany({
            where: { patientId, ...inHospital },
            include: { appointment_booking_app_health_packages: { select: { packageName: true, packageType: true } } },
            orderBy: { id: 'desc' },
            take: 50,
          }),
          prisma.appointment_booking_app_nursing_bookings.findMany({
            where: { patient_id: patientId, ...inHospital },
            include: { appointment_booking_app_nursing_packages: { select: { package_name: true, price: true } } },
            orderBy: { id: 'desc' },
            take: 50,
          }),
          prisma.appointment_booking_app_ambulance_pickup.findMany({
            where: { patient_id: patientId, ...inHospital },
            include: { appointment_booking_app_ambulance: { select: { name: true } } },
            orderBy: { id: 'desc' },
            take: 50,
          }),
          prisma.appointment_booking_app_prescription_delivery.findMany({
            where: { patient_id: patientId, ...inHospital },
            orderBy: { id: 'desc' },
            take: 50,
          }),
        ])
        return NextResponse.json({
          success: true,
          tab: 'all',
          history: {
            appointments: appointments.map((a) => ({
              id: a.id,
              doctor: a.doctormaster?.Doctor ?? null,
              appointment_type: a.appointment_type,
              date: a.date,
              time: a.time,
              status: a.status,
              booking_price: a.booking_price,
              payment_method: a.payment_method,
              transaction_id: a.transaction_id,
            })),
            diagnostic: diagnostic.map((d) => ({
              id: d.id,
              test_id: d.test_id,
              appointment_date: d.appointment_date,
              collection_type: d.collection_type,
              status: d.status,
              total_rate: d.total_rate,
              advance_amount: d.advance_amount,
              due_amount: d.due_amount,
              razorpay_payment_id: d.razorpay_payment_id,
              case_entry_id: d.case_entry_id,
            })),
            packages: packages.map((p) => ({
              id: p.id,
              package_id: p.packageId,
              packageName: p.appointment_booking_app_health_packages?.packageName ?? null,
              packageType: p.appointment_booking_app_health_packages?.packageType ?? 'normal',
              amount: p.purchaseAmount,
              payment_status: p.paymentStatus,
              payment_method: p.paymentMethod,
              created_at: p.purchaseDate,
            })),
            nursing: nursing.map((n) => ({
              id: n.id,
              package_name: n.appointment_booking_app_nursing_packages?.package_name ?? null,
              price: n.appointment_booking_app_nursing_packages?.price ?? null,
              start_date: n.start_date,
              end_date: n.end_date,
              status: n.status,
              payment_status: n.payment_status,
              payment_method: n.payment_method,
              assigned_nurse_name: n.assigned_nurse_name,
              assigned_nurse_phone: n.assigned_nurse_phone,
            })),
            ambulance: ambulance.map((r) => ({
              id: r.id,
              ambulance_name: r.appointment_booking_app_ambulance?.name ?? null,
              pickup_area: r.pickup_area,
              destination_area: r.destination_area,
              status: r.status,
              fare_amount: r.fare_amount,
              payment_status: r.payment_status,
              payment_method: r.payment_method,
              transaction_id: r.transaction_id,
              driver_name: r.driver_name,
              driver_phone: r.driver_phone,
              vehicle_number: r.vehicle_number,
            })),
            prescriptions: prescriptions.map((pr) => ({
              id: pr.id,
              delivery_type: pr.delivery_type,
              home_delivery_location: pr.home_delivery_location,
              status: pr.status,
              prescription_image: pr.prescription_image,
              createdAt: pr.createdAt,
            })),
          },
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
