import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { DELIVERY_TYPES, savePrescriptionFile } from '@/lib/prescription-upload'
import { createHospitalNotification } from '@/lib/hospital-notifications'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/prescription-deliveries` - the signed-in patient's own
 * prescription delivery requests, newest first.
 */
export async function GET() {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }
  try {
    const deliveries = await prisma.appointment_booking_app_prescription_delivery.findMany({
      where: { patient_id: session.patientId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        delivery_type: true,
        home_delivery_location: true,
        home_delivery_address: true,
        status: true,
        createdAt: true,
        prescription_image: true,
      },
    })
    return NextResponse.json({
      success: true,
      deliveries: deliveries.map((d) => ({
        id: d.id,
        delivery_type: d.delivery_type,
        home_delivery_location: d.home_delivery_location,
        home_delivery_address: d.home_delivery_address,
        status: d.status,
        createdAt: d.createdAt,
        prescription_image: d.prescription_image
          ? d.prescription_image.startsWith('http://') ||
            d.prescription_image.startsWith('https://') ||
            d.prescription_image.startsWith('/')
            ? d.prescription_image
            : `/uploads/prescriptions/${d.prescription_image}`
          : null,
      })),
    })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load deliveries' }, { status: 500 })
  }
}

/**
 * `POST /api/v1/patient/prescription-deliveries` - multipart request for a
 * prescription delivery (home delivery or hospital pickup). The patient is
 * taken from the session; `prescription_image` is optional (jpeg/png/pdf,
 * max 5 MB).
 */
export async function POST(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  try {
    const form = await request.formData()
    const me = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: { fullName: true, mobileNo: true, email: true },
    })
    if (!me) {
      return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
    }

    const name = String(form.get('name') ?? me.fullName ?? '').trim()
    const phone = String(form.get('phone_number') ?? me.mobileNo ?? '').trim()
    const deliveryType = String(form.get('delivery_type') ?? 'home_delivery')
    const location = String(form.get('home_delivery_location') ?? '').trim()
    const address = String(form.get('home_delivery_address') ?? '').trim()

    if (!name || !phone) {
      return NextResponse.json({ success: false, message: 'Name and phone number are required' }, { status: 400 })
    }
    if (!DELIVERY_TYPES.includes(deliveryType as (typeof DELIVERY_TYPES)[number])) {
      return NextResponse.json({ success: false, message: 'Invalid delivery type' }, { status: 400 })
    }
    if (deliveryType === 'home_delivery' && (!location || !address)) {
      return NextResponse.json(
        { success: false, message: 'Location and address are required for home delivery' },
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

    const hospitalId = await resolvePatientHospital(session, null)
    const created = await prisma.appointment_booking_app_prescription_delivery.create({
      data: {
        patient_id: session.patientId,
        hospital_id: hospitalId,
        name: name.slice(0, 100),
        phone_number: phone.slice(0, 20),
        prescription_image: filename,
        delivery_type: deliveryType,
        home_delivery_location: location ? location.slice(0, 255) : null,
        home_delivery_address: address || null,
        status: 'pending',
      },
      select: { id: true, delivery_type: true, status: true, createdAt: true },
    })

    await createHospitalNotification({
      hospitalId,
      category: 'prescription',
      title: '💊 New Prescription Delivery Request',
      description: `${name} requested ${deliveryType} prescription delivery.`,
      bookingId: created.id,
      redirectLink: '/prescription-delivery',
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Prescription delivery requested',
        delivery: {
          ...created,
          prescription_image: filename ? `/uploads/prescriptions/${filename}` : null,
        },
      },
      { status: 201 }
    )
  } catch (e) {
    console.error('patient prescription delivery error:', e)
    return NextResponse.json({ success: false, message: 'Could not request delivery' }, { status: 500 })
  }
}

