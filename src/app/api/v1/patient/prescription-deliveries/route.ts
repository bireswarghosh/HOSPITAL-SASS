import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { DELIVERY_TYPES, savePrescriptionFile } from '@/lib/prescription-upload'
import { createHospitalNotification } from '@/lib/hospital-notifications'
import {
  calculateDistanceKm,
  DEFAULT_HOME_RADIUS_KM,
  DEFAULT_HOSPITAL_LAT,
  DEFAULT_HOSPITAL_LNG,
} from '@/lib/geo-distance'

export const dynamic = 'force-dynamic'

function resolvePrescriptionUrl(val: string | null | undefined): string | null {
  if (!val) return null
  if (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/') || val.startsWith('data:')) {
    return val
  }
  return `/uploads/prescriptions/${val}`
}

/**
 * `GET /api/v1/patient/prescription-deliveries` - the signed-in patient's own
 * prescription delivery requests, newest first, returning full patient and
 * delivery fields matching legacy `prescriptionDelivery.controller.js`.
 */
export async function GET() {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }
  try {
    const [me, deliveries] = await Promise.all([
      prisma.appointment_booking_app_patient.findUnique({
        where: { id: session.patientId },
        select: { fullName: true, email: true, gender: true, age: true, bloodGroup: true, mobileNo: true, weight: true },
      }),
      prisma.appointment_booking_app_prescription_delivery.findMany({
        where: { patient_id: session.patientId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ])

    return NextResponse.json({
      success: true,
      count: deliveries.length,
      deliveries: deliveries.map((d) => ({
        id: d.id,
        patient_id: d.patient_id,
        hospital_id: d.hospital_id,
        name: d.name,
        phone_number: d.phone_number,
        patient_full_name: me?.fullName ?? d.name,
        patient_email: me?.email ?? null,
        patient_gender: me?.gender ?? null,
        patient_age: me?.age ?? null,
        patient_blood_group: me?.bloodGroup ?? null,
        patient_mobile: me?.mobileNo ?? d.phone_number,
        patient_weight: me?.weight ?? null,
        delivery_type: d.delivery_type,
        home_delivery_location: d.home_delivery_location,
        home_delivery_address: d.home_delivery_address,
        status: d.status,
        payment_status: d.status === 'confirmed' || d.status === 'paid' || d.status === 'delivered' ? 'paid' : d.status === 'cash_pending' ? 'cash_pending' : 'unpaid',
        prescription_image: resolvePrescriptionUrl(d.prescription_image),
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      })),
    })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load deliveries' }, { status: 500 })
  }
}

/**
 * `POST /api/v1/patient/prescription-deliveries` - submit a pharmacy
 * prescription delivery order (`home_delivery` or `hospital_pickup`), matching
 * legacy `prescriptionDelivery.controller.js`. Accepts `multipart/form-data`
 * (jpeg/png/pdf, max 5 MB) OR `application/json`.
 */
export async function POST(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  try {
    const me = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: {
        id: true,
        hospital_id: true,
        fullName: true,
        mobileNo: true,
        email: true,
        gender: true,
        age: true,
        bloodGroup: true,
        weight: true,
      },
    })
    if (!me) {
      return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
    }

    const contentType = request.headers.get('content-type') ?? ''
    const fields: Record<string, string> = {}
    let filename: string | null = null

    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData()
      for (const [k, v] of form.entries()) {
        if (v instanceof File) {
          if (v.size > 0 && (k === 'prescription_image' || k === 'prescription' || k === 'file')) {
            try {
              filename = await savePrescriptionFile(v)
            } catch (err) {
              return NextResponse.json(
                { success: false, message: err instanceof Error ? err.message : 'Invalid file' },
                { status: 400 }
              )
            }
          }
        } else {
          fields[k] = String(v)
        }
      }
    } else {
      const json = (await request.json().catch(() => ({}))) as Record<string, unknown>
      for (const [k, v] of Object.entries(json)) {
        if (v !== undefined && v !== null) fields[k] = String(v)
      }
      if (typeof json.prescription_image === 'string' && json.prescription_image.trim()) {
        filename = json.prescription_image.trim()
      }
    }

    const name = (fields.name ?? me.fullName ?? '').trim()
    const phone = (fields.phone_number ?? me.mobileNo ?? '').trim()
    const deliveryType = (fields.delivery_type ?? 'home_delivery').trim()
    const location = (fields.home_delivery_location ?? '').trim()
    const address = (fields.home_delivery_address ?? '').trim()

    if (!name || !phone) {
      return NextResponse.json({ success: false, message: 'Name and phone number are required' }, { status: 400 })
    }
    if (!DELIVERY_TYPES.includes(deliveryType as (typeof DELIVERY_TYPES)[number])) {
      return NextResponse.json(
        { success: false, message: 'delivery_type must be home_delivery or hospital_pickup' },
        { status: 400 }
      )
    }
    if (deliveryType === 'home_delivery' && (!location || !address)) {
      return NextResponse.json(
        { success: false, message: 'Home delivery location and address are required for home delivery' },
        { status: 400 }
      )
    }

    const hospitalId = await resolvePatientHospital(session, me.hospital_id)

    const dLat = fields.lat ? Number(fields.lat) : null
    const dLng = fields.lng ? Number(fields.lng) : null
    if (deliveryType === 'home_delivery' && dLat !== null && dLng !== null && Number.isFinite(dLat) && Number.isFinite(dLng)) {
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
      const dist = calculateDistanceKm(hLat, hLng, dLat, dLng)
      if (dist > maxRadius) {
        return NextResponse.json(
          {
            success: false,
            within_range: false,
            distance_km: dist,
            max_distance_km: maxRadius,
            message: `Home medicine delivery is limited to ${maxRadius} km of the hospital (detected ${dist} km). Please select Hospital Pickup.`,
          },
          { status: 400 }
        )
      }
    }

    const created = await prisma.appointment_booking_app_prescription_delivery.create({
      data: {
        patient_id: session.patientId,
        hospital_id: hospitalId,
        name: name.slice(0, 100),
        phone_number: phone.slice(0, 20),
        prescription_image: filename,
        delivery_type: deliveryType,
        home_delivery_location: deliveryType === 'home_delivery' && location ? location.slice(0, 255) : null,
        home_delivery_address: deliveryType === 'home_delivery' && address ? address : null,
        status: 'pending',
      },
    })

    await createHospitalNotification({
      hospitalId,
      category: 'prescription',
      title: '💊 New Prescription Delivery Request',
      description: `${name} (${phone}) requested ${deliveryType.replace('_', ' ')} prescription delivery.`,
      bookingId: created.id,
      redirectLink: '/prescription-delivery',
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Prescription delivery created successfully',
        delivery: {
          id: created.id,
          patient_id: created.patient_id,
          hospital_id: created.hospital_id,
          name: created.name,
          phone_number: created.phone_number,
          patient_full_name: me.fullName ?? created.name,
          patient_email: me.email ?? null,
          patient_gender: me.gender ?? null,
          patient_age: me.age ?? null,
          patient_blood_group: me.bloodGroup ?? null,
          patient_mobile: me.mobileNo ?? created.phone_number,
          patient_weight: me.weight ?? null,
          delivery_type: created.delivery_type,
          home_delivery_location: created.home_delivery_location,
          home_delivery_address: created.home_delivery_address,
          status: created.status,
          payment_status: 'unpaid',
          prescription_image: resolvePrescriptionUrl(created.prescription_image),
          createdAt: created.createdAt,
          updatedAt: created.updatedAt,
        },
      },
      { status: 201 }
    )
  } catch (e) {
    console.error('patient prescription delivery error:', e)
    return NextResponse.json({ success: false, message: 'Could not request delivery' }, { status: 500 })
  }
}
