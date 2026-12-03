import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getPatientSession } from '@/lib/patient-session'
import { catalogScope, legacyCatalogBelongsTo } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

type RzpRow = { razorpay_key: string | null; razorpay_secret: string | null }

/**
 * `POST /api/nursing-bookings/payment/create-order` — create a Razorpay order
 * for a nursing care package (supports both hospital staff and patient app
 * sessions, scoped by `hospital_id`).
 */
export async function POST(request: NextRequest) {
  const [hospitalSession, patientSession] = await Promise.all([
    getHospitalSession().catch(() => null),
    getPatientSession().catch(() => null),
  ])
  if (!hospitalSession && !patientSession) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  let body: { package_id?: unknown; patient_id?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const packageId = Number(body.package_id)
  if (!Number.isInteger(packageId) || packageId <= 0) {
    return NextResponse.json({ success: false, message: 'package_id is required' }, { status: 400 })
  }

  try {
    let hospitalId: number | null = hospitalSession?.hospitalId ?? patientSession?.hospitalId ?? null
    if (hospitalId === null && patientSession) {
      const p = await prisma.appointment_booking_app_patient.findUnique({
        where: { id: patientSession.patientId },
        select: { hospital_id: true },
      })
      hospitalId = p?.hospital_id ?? null
    }

    const pkg = await prisma.appointment_booking_app_nursing_packages.findFirst({
      where: hospitalId
        ? { AND: [{ id: packageId }, catalogScope(hospitalId, await legacyCatalogBelongsTo(hospitalId))] }
        : { id: packageId },
      select: { id: true, price: true, advance_booking_price: true, hospital_id: true },
    })
    if (!pkg) {
      return NextResponse.json({ success: false, message: 'Nursing package not found' }, { status: 404 })
    }

    const effectiveHospitalId = hospitalId ?? pkg.hospital_id ?? null
    const unitPrice = Number(pkg.price ?? 0)
    const advancePrice = Number(pkg.advance_booking_price ?? 0)
    const payAmount = advancePrice > 0 ? advancePrice : unitPrice > 0 ? unitPrice : 500

    const rzpRows = await prisma.$queryRawUnsafe<RzpRow[]>(
      effectiveHospitalId
        ? `SELECT razorpay_key, razorpay_secret
             FROM appointment_booking_app_rozerpaysecrect
            WHERE hospital_id = $1 OR hospital_id IS NULL
            ORDER BY (hospital_id IS NULL) ASC, id DESC
            LIMIT 1`
        : `SELECT razorpay_key, razorpay_secret
             FROM appointment_booking_app_rozerpaysecrect
            ORDER BY id DESC
            LIMIT 1`,
      ...(effectiveHospitalId ? [effectiveHospitalId] : [])
    )

    const rzp = rzpRows[0]
    if (!rzp?.razorpay_key || !rzp?.razorpay_secret) {
      return NextResponse.json({ success: false, message: 'Razorpay payment gateway not configured' }, { status: 400 })
    }

    const receiptNo = `REC-NURSE-${Date.now().toString().slice(-6)}`
    const amountInPaise = Math.round(payAmount * 100)
    const basicAuth = Buffer.from(`${rzp.razorpay_key}:${rzp.razorpay_secret}`).toString('base64')

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: 'INR',
        receipt: receiptNo,
        notes: {
          package_id: String(packageId),
          patient_id: String(body.patient_id ?? patientSession?.patientId ?? 'N/A'),
          service: 'Home Nursing Care Package',
        },
      }),
    })
    const rzpData = (await rzpRes.json().catch(() => ({}))) as { id?: string; error?: { description?: string } }
    if (!rzpRes.ok || !rzpData.id) {
      return NextResponse.json(
        { success: false, message: rzpData.error?.description ?? 'Razorpay order creation failed' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      data: {
        order_id: rzpData.id,
        amount: payAmount,
        amount_in_paise: amountInPaise,
        currency: 'INR',
        receipt_no: receiptNo,
        key_id: rzp.razorpay_key,
      },
    })
  } catch (err) {
    console.error('Nursing Razorpay create order error:', err)
    return NextResponse.json({ success: false, message: 'Failed to create Razorpay order' }, { status: 500 })
  }
}
