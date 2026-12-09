import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { legacyCatalogBelongsTo } from '@/lib/patient-auth'
import { createHospitalNotification } from '@/lib/hospital-notifications'
import { savePrescriptionFile } from '@/lib/prescription-upload'
import {
  calculateDistanceKm,
  DEFAULT_HOME_RADIUS_KM,
  DEFAULT_HOSPITAL_LAT,
  DEFAULT_HOSPITAL_LNG,
} from '@/lib/geo-distance'

export const dynamic = 'force-dynamic'

const COLLECTION_TYPES = ['center_visit', 'lab_visit', 'home_collection']

function parseTestIdsInput(rawIds: unknown, singleId: unknown): number[] {
  const out: number[] = []
  if (rawIds !== undefined && rawIds !== null && rawIds !== '') {
    if (Array.isArray(rawIds)) {
      for (const v of rawIds) {
        const n = Number(v)
        if (Number.isInteger(n) && n > 0) out.push(n)
      }
    } else if (typeof rawIds === 'string') {
      const s = rawIds.trim()
      if (s.startsWith('[')) {
        try {
          const parsed = JSON.parse(s)
          if (Array.isArray(parsed)) {
            for (const v of parsed) {
              const n = Number(v)
              if (Number.isInteger(n) && n > 0) out.push(n)
            }
          }
        } catch {
          // ignore
        }
      }
      if (out.length === 0) {
        for (const part of s.split(',')) {
          const n = Number(part.trim())
          if (Number.isInteger(n) && n > 0) out.push(n)
        }
      }
    } else {
      const n = Number(rawIds)
      if (Number.isInteger(n) && n > 0) out.push(n)
    }
  }
  if (out.length === 0 && singleId !== undefined && singleId !== null && singleId !== '') {
    const n = Number(singleId)
    if (Number.isInteger(n) && n > 0) out.push(n)
  }
  return Array.from(new Set(out))
}

function resolvePrescriptionPath(val: string | null | undefined): string | null {
  if (!val) return null
  if (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/') || val.startsWith('data:')) {
    return val
  }
  return `/uploads/prescriptions/${val}`
}

/**
 * `POST /api/v1/patient/bookings/diagnostic` - the signed-in patient books
 * one or more diagnostic tests (`test_ids` / `test_id`) OR books via
 * **Prescription Image / PDF Upload** (`diagnostic_prescription`, without
 * needing to know test names), matching legacy `diagnosticBooking.controller.js`.
 * Supports both `application/json` and `multipart/form-data` + 5km Home
 * Collection radius check + starts `pending`.
 */
export async function POST(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  let body: Record<string, unknown> = {}
  const collectIdsFromForm: string[] = []
  let uploadedPrescription: string | null = null
  const contentType = request.headers.get('content-type') ?? ''

  if (contentType.includes('multipart/form-data')) {
    try {
      const form = await request.formData()
      for (const [k, v] of form.entries()) {
        if (v instanceof File) {
          if (
            v.size > 0 &&
            (k === 'diagnostic_prescription' || k === 'prescription' || k === 'prescription_image' || k === 'file')
          ) {
            uploadedPrescription = await savePrescriptionFile(v)
          }
        } else if (k === 'testIds[]' || k === 'test_ids[]') {
          collectIdsFromForm.push(String(v))
        } else {
          body[k] = v
        }
      }
      if (collectIdsFromForm.length > 0 && body.test_ids === undefined && body.testIds === undefined) {
        body.test_ids = collectIdsFromForm
      }
    } catch (err) {
      return NextResponse.json(
        { success: false, message: err instanceof Error ? err.message : 'Invalid multipart form data' },
        { status: 400 }
      )
    }
  } else {
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
    }
  }

  if (!uploadedPrescription && typeof body.diagnostic_prescription === 'string' && body.diagnostic_prescription.trim()) {
    uploadedPrescription = body.diagnostic_prescription.trim().slice(0, 255)
  }

  const parsedTestIds = parseTestIdsInput(body.test_ids ?? body.testIds, body.test_id ?? body.testId)
  const dateRaw =
    typeof body.appointment_date === 'string'
      ? body.appointment_date.trim()
      : typeof body.appointmentDate === 'string'
        ? body.appointmentDate.trim()
        : ''
  const timeRaw =
    typeof body.appointment_time === 'string'
      ? body.appointment_time.trim()
      : typeof body.appointmentTime === 'string'
        ? body.appointmentTime.trim()
        : ''

  const collectionTypeRaw =
    typeof body.collection_type === 'string' ? body.collection_type.trim().toLowerCase() : 'center_visit'
  const collectionType = COLLECTION_TYPES.includes(collectionTypeRaw)
    ? collectionTypeRaw === 'lab_visit'
      ? 'center_visit'
      : collectionTypeRaw
    : 'center_visit'
  const address =
    typeof body.collection_address === 'string'
      ? body.collection_address.trim().slice(0, 500)
      : typeof body.address === 'string'
        ? body.address.trim().slice(0, 500)
        : ''

  const isPrescriptionOnly = parsedTestIds.length === 0 && Boolean(uploadedPrescription)

  if (!dateRaw) {
    return NextResponse.json({ success: false, message: 'Appointment date is required' }, { status: 400 })
  }
  if (parsedTestIds.length === 0 && !uploadedPrescription) {
    return NextResponse.json(
      {
        success: false,
        message: 'Please select at least one test or upload a doctor prescription image / PDF',
      },
      { status: 400 }
    )
  }
  if (collectionType === 'home_collection' && !address) {
    return NextResponse.json({ success: false, message: 'Collection address is required for home collection' }, { status: 400 })
  }

  const appointmentDate = new Date(dateRaw.length <= 10 ? `${dateRaw}T00:00:00` : dateRaw)
  if (Number.isNaN(appointmentDate.getTime())) {
    return NextResponse.json({ success: false, message: 'Invalid date' }, { status: 400 })
  }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (appointmentDate < today) {
    return NextResponse.json({ success: false, message: 'Date cannot be in the past' }, { status: 400 })
  }

  try {
    const me = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: {
        fullName: true,
        email: true,
        mobileNo: true,
        hospital_id: true,
        gender: true,
        age: true,
      },
    })
    if (!me) {
      return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
    }
    const hospitalId = await resolvePatientHospital(session, me.hospital_id)
    const includeLegacy = await legacyCatalogBelongsTo(hospitalId)

    const latRaw = body.collection_lat ?? body.lat
    const lngRaw = body.collection_lng ?? body.lng
    const cLat = latRaw !== undefined && latRaw !== null && latRaw !== '' ? Number(latRaw) : null
    const cLng = lngRaw !== undefined && lngRaw !== null && lngRaw !== '' ? Number(lngRaw) : null
    let calculatedDistance: number | null = null

    if (collectionType === 'home_collection' && cLat !== null && cLng !== null && Number.isFinite(cLat) && Number.isFinite(cLng)) {
      let hLat = DEFAULT_HOSPITAL_LAT
      let hLng = DEFAULT_HOSPITAL_LNG
      let maxRadius = DEFAULT_HOME_RADIUS_KM
      try {
        const sRows = await prisma.$queryRawUnsafe<
          Array<{ hospital_lat: unknown; hospital_lng: unknown; home_collection_radius_km: unknown }>
        >(
          hospitalId
            ? `SELECT hospital_lat, hospital_lng, home_collection_radius_km FROM diagnostic_settings WHERE hospital_id = $1 OR hospital_id IS NULL ORDER BY (hospital_id IS NULL) ASC, id DESC LIMIT 1`
            : `SELECT hospital_lat, hospital_lng, home_collection_radius_km FROM diagnostic_settings ORDER BY id DESC LIMIT 1`,
          ...(hospitalId ? [hospitalId] : [])
        )
        if (sRows[0]) {
          if (sRows[0].hospital_lat != null) hLat = Number(sRows[0].hospital_lat)
          if (sRows[0].hospital_lng != null) hLng = Number(sRows[0].hospital_lng)
          if (sRows[0].home_collection_radius_km != null) maxRadius = Number(sRows[0].home_collection_radius_km)
        }
      } catch {
        // fallback defaults
      }
      calculatedDistance = calculateDistanceKm(hLat, hLng, cLat, cLng)
      if (calculatedDistance > maxRadius) {
        return NextResponse.json(
          {
            success: false,
            within_range: false,
            distance_km: calculatedDistance,
            max_distance_km: maxRadius,
            message: `Home sample collection is limited to ${maxRadius} km of the hospital (detected ${calculatedDistance} km). Please choose Center / Lab Visit.`,
          },
          { status: 400 }
        )
      }
    }

    const tests = parsedTestIds.length
      ? await prisma.test.findMany({
          where: {
            AND: [
              { TestId: { in: parsedTestIds } },
              { OR: [{ Active: 1 }, { Active: null }] },
              ...(hospitalId === null
                ? []
                : [includeLegacy ? { OR: [{ hospital_id: hospitalId }, { hospital_id: null }] } : { hospital_id: hospitalId }]),
            ],
          },
          select: { TestId: true, Test: true, Rate: true, Delivery: true, DeliveryAfter: true },
        })
      : []

    if (parsedTestIds.length > 0 && tests.length === 0) {
      return NextResponse.json({ success: false, message: 'Selected test(s) not found' }, { status: 404 })
    }

    const totalRate = tests.reduce((sum, t) => sum + Number(t.Rate ?? 0), 0)
    const testNames = tests.map((t) => t.Test ?? `Test #${t.TestId}`)
    const primaryTestId = tests.length > 0 ? tests[0].TestId : 0
    const bookingGroupId = `DIAG-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`
    const receiptNo = `RCP-${Date.now().toString().slice(-8)}`

    const bookingFor =
      typeof body.booking_for === 'string' && body.booking_for.trim()
        ? body.booking_for.trim().slice(0, 20)
        : 'myself'
    const relationship =
      typeof body.relationship === 'string' && body.relationship.trim()
        ? body.relationship.trim().slice(0, 50)
        : null
    const patientName =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim().slice(0, 100)
        : (me.fullName ?? 'Patient').slice(0, 100)
    const patientPhone =
      typeof body.phone === 'string' && body.phone.trim()
        ? body.phone.trim().slice(0, 20)
        : (me.mobileNo ?? '').slice(0, 20)
    const patientAge =
      body.patient_age !== undefined && body.patient_age !== null && body.patient_age !== ''
        ? Number(body.patient_age)
        : me.age ?? undefined
    const patientGender =
      typeof body.patient_gender === 'string' && body.patient_gender.trim()
        ? body.patient_gender.trim().slice(0, 10)
        : me.gender ?? undefined

    const appointmentTime = /^\d{2}:\d{2}$/.test(timeRaw)
      ? new Date(`1970-01-01T${timeRaw}:00.000Z`)
      : null

    const created = await prisma.diagnostic_bookings.create({
      data: {
        hospital_id: hospitalId,
        name: patientName,
        email: (me.email ?? '').slice(0, 100),
        phone: patientPhone,
        test_id: primaryTestId,
        test_ids: tests.map((t) => t.TestId),
        booking_group_id: bookingGroupId,
        receipt_no: receiptNo,
        patient_id: session.patientId,
        status: 'pending',
        appointment_date: appointmentDate,
        ...(appointmentTime ? { appointment_time: appointmentTime } : {}),
        collection_type: collectionType,
        collection_address: collectionType === 'home_collection' ? address : null,
        ...(cLat !== null && Number.isFinite(cLat) ? { collection_lat: cLat } : {}),
        ...(cLng !== null && Number.isFinite(cLng) ? { collection_lng: cLng } : {}),
        ...(calculatedDistance !== null ? { collection_distance_km: calculatedDistance } : {}),
        booking_for: bookingFor,
        relationship,
        patient_gender: patientGender,
        patient_age: Number.isFinite(patientAge) ? patientAge : undefined,
        total_rate: totalRate,
        advance_amount: 0,
        due_amount: totalRate,
        ...(uploadedPrescription ? { diagnostic_prescription: uploadedPrescription.slice(0, 255) } : {}),
      },
      select: {
        id: true,
        hospital_id: true,
        patient_id: true,
        test_id: true,
        test_ids: true,
        booking_group_id: true,
        receipt_no: true,
        name: true,
        email: true,
        phone: true,
        status: true,
        collection_type: true,
        collection_address: true,
        collection_distance_km: true,
        booking_for: true,
        relationship: true,
        patient_gender: true,
        patient_age: true,
        total_rate: true,
        advance_amount: true,
        due_amount: true,
        razorpay_order_id: true,
        razorpay_payment_id: true,
        diagnostic_prescription: true,
        booking_date: true,
        appointment_date: true,
        appointment_time: true,
      },
    })

    const label = isPrescriptionOnly
      ? 'Prescription Slip Diagnostic Booking'
      : testNames.join(', ')

    await createHospitalNotification({
      hospitalId,
      category: 'diagnostic',
      title: isPrescriptionOnly ? '📄 New Prescription Diagnostic Booking' : '🔬 New Diagnostic Booking',
      description: `${patientName} booked ${label} on ${dateRaw}${totalRate > 0 ? ` (₹${totalRate})` : ' (rate pending admin review)'}.`,
      bookingId: created.id,
      redirectLink: '/DiagnosticBookingList',
    })

    const finalTotal = Number(created.total_rate ?? totalRate)
    const advanceAmount = Number(created.advance_amount ?? 0)
    const dueAmount = Number(created.due_amount ?? finalTotal)

    return NextResponse.json(
      {
        success: true,
        message: isPrescriptionOnly
          ? 'Diagnostic booking with prescription slip submitted successfully'
          : `${testNames.length > 1 ? `${testNames.length} tests` : testNames[0]} booked successfully`,
        booking: {
          ...created,
          test_name: isPrescriptionOnly ? 'Prescription Upload (Doctor Slip)' : testNames.join(', '),
          tests: tests.map((t) => ({
            id: t.TestId,
            name: t.Test,
            rate: Number(t.Rate ?? 0),
            delivery: t.Delivery ?? '',
            deliveryAfter: t.DeliveryAfter ?? null,
          })),
          is_prescription_only: isPrescriptionOnly,
          diagnostic_prescription_url: resolvePrescriptionPath(created.diagnostic_prescription),
          total_rate: finalTotal,
          advance_amount: advanceAmount,
          due_amount: dueAmount,
          payment_status: created.razorpay_payment_id ? 'paid' : 'unpaid',
          canPayOnline: dueAmount > 0 && !created.razorpay_payment_id,
        },
      },
      { status: 201 }
    )
  } catch (e) {
    console.error('patient diagnostic booking error:', e)
    return NextResponse.json({ success: false, message: 'Could not book diagnostic test' }, { status: 500 })
  }
}
