import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { legacyCatalogBelongsTo } from '@/lib/patient-auth'
import { createHospitalNotification } from '@/lib/hospital-notifications'
import { savePrescriptionFile } from '@/lib/prescription-upload'

export const dynamic = 'force-dynamic'

const COLLECTION_TYPES = ['center_visit', 'home_collection']

/**
 * `POST /api/v1/patient/bookings/diagnostic` - the signed-in patient books a
 * diagnostic test. Creates a `pending` row in `diagnostic_bookings` with the
 * master test rate; the lab/front desk confirms the slot afterwards.
 */
export async function POST(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  let body: Record<string, unknown> = {}
  let uploadedPrescription: string | null = null
  const contentType = request.headers.get('content-type') ?? ''
  if (contentType.includes('multipart/form-data')) {
    try {
      const form = await request.formData()
      for (const [k, v] of form.entries()) {
        if (v instanceof File) {
          if (v.size > 0 && (k === 'diagnostic_prescription' || k === 'prescription' || k === 'prescription_image')) {
            uploadedPrescription = await savePrescriptionFile(v)
          }
        } else {
          body[k] = v
        }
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

  const testId = Number(body.test_id)
  const dateRaw = typeof body.appointment_date === 'string' ? body.appointment_date.trim() : ''
  const timeRaw = typeof body.appointment_time === 'string' ? body.appointment_time.trim() : ''
  const collectionTypeRaw =
    typeof body.collection_type === 'string' ? body.collection_type.trim() : 'center_visit'
  const collectionType = COLLECTION_TYPES.includes(collectionTypeRaw) ? collectionTypeRaw : 'center_visit'
  const address = typeof body.address === 'string' ? body.address.trim().slice(0, 500) : ''

  if (!Number.isInteger(testId) || testId <= 0 || !dateRaw) {
    return NextResponse.json(
      { success: false, message: 'Test and appointment date are required' },
      { status: 400 }
    )
  }
  if (collectionType === 'home_collection' && !address) {
    return NextResponse.json({ success: false, message: 'Collection address is required' }, { status: 400 })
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
    const test = await prisma.test.findFirst({
      where: {
        AND: [
          { TestId: testId },
          ...(hospitalId === null
            ? []
            : [includeLegacy ? { OR: [{ hospital_id: hospitalId }, { hospital_id: null }] } : { hospital_id: hospitalId }]),
        ],
      },
      select: { TestId: true, Test: true, Rate: true, Active: true },
    })
    if (!test || test.Active === 0) {
      return NextResponse.json({ success: false, message: 'Test not found' }, { status: 404 })
    }

    const rate = Number(test.Rate ?? 0)
    const appointmentTime = /^\d{2}:\d{2}$/.test(timeRaw)
      ? new Date(`1970-01-01T${timeRaw}:00.000Z`)
      : null

    const created = await prisma.diagnostic_bookings.create({
      data: {
        hospital_id: hospitalId,
        name: (me.fullName ?? 'Patient').slice(0, 100),
        email: (me.email ?? '').slice(0, 100),
        phone: (me.mobileNo ?? '').slice(0, 20),
        test_id: test.TestId,
        patient_id: session.patientId,
        status: 'pending',
        appointment_date: appointmentDate,
        ...(appointmentTime ? { appointment_time: appointmentTime } : {}),
        collection_type: collectionType,
        collection_address: collectionType === 'home_collection' ? address : null,
        booking_for: 'myself',
        patient_gender: me.gender ?? undefined,
        patient_age: me.age ?? undefined,
        total_rate: rate,
        advance_amount: 0,
        due_amount: rate,
        ...(uploadedPrescription ? { diagnostic_prescription: uploadedPrescription } : {}),
      },
      select: {
        id: true,
        hospital_id: true,
        patient_id: true,
        test_id: true,
        name: true,
        email: true,
        phone: true,
        status: true,
        collection_type: true,
        collection_address: true,
        booking_for: true,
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

    await createHospitalNotification({
      hospitalId,
      category: 'diagnostic',
      title: '🔬 New Diagnostic Booking',
      description: `${me.fullName ?? 'Patient'} booked ${test.Test ?? 'Diagnostic Test'} on ${dateRaw}.`,
      bookingId: created.id,
      redirectLink: '/DiagnosticBookingList',
    })

    const totalRate = Number(created.total_rate ?? rate)
    const advanceAmount = Number(created.advance_amount ?? 0)
    const dueAmount = Number(created.due_amount ?? totalRate)

    return NextResponse.json(
      {
        success: true,
        message: `${test.Test ?? 'Test'} booked successfully`,
        booking: {
          ...created,
          test_name: test.Test ?? 'Diagnostic Test',
          total_rate: totalRate,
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
