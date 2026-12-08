import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { catalogScope, legacyCatalogBelongsTo } from '@/lib/patient-auth'
import { createHospitalNotification } from '@/lib/hospital-notifications'

export const dynamic = 'force-dynamic'

const ALLOWED_METHODS = ['Cash', 'UPI', 'Card', 'Online']

/**
 * `POST /api/v1/patient/bookings/package` - the signed-in portal patient books
 * a health package (`/patient` "Packages" tab). Same purchase ledger the staff
 * `/PackageManagement` screen reads (`appointment_booking_app_package_purchases`).
 * Patient identity comes from the session; the amount is always the master's
 * current `packagePrice`, never a client-supplied number. The purchase starts
 * `pending` for the front desk to confirm. Public route (portal session only,
 * no hospital login).
 */
export async function POST(request: NextRequest) {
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

  const packageId = Number(body.package_id)
  const rawMethod = typeof body.payment_method === 'string' ? body.payment_method.trim() : ''
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : ''
  const paymentMethod = ALLOWED_METHODS.includes(rawMethod) ? rawMethod : 'Online'
  if (!Number.isInteger(packageId) || packageId <= 0) {
    return NextResponse.json({ success: false, message: 'Package is required' }, { status: 400 })
  }

  try {
    const me = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: { id: true, hospital_id: true },
    })
    if (!me) {
      return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
    }
    const hospitalId = await resolvePatientHospital(session, me.hospital_id)
    const pkg = await prisma.appointment_booking_app_health_packages.findFirst({
      where: {
        AND: [
          { id: packageId },
          catalogScope(hospitalId, await legacyCatalogBelongsTo(hospitalId)),
        ],
      },
      select: { id: true, packageName: true, packagePrice: true, isActive: true },
    })
    if (!pkg) {
      return NextResponse.json({ success: false, message: 'Package not found' }, { status: 404 })
    }
    if (pkg.isActive !== null && pkg.isActive !== 1) {
      return NextResponse.json({ success: false, message: 'This package is no longer available' }, { status: 409 })
    }

    const created = await prisma.appointment_booking_app_package_purchases.create({
      data: {
        patientId: session.patientId,
        hospital_id: await resolvePatientHospital(session, me.hospital_id),
        packageId,
        purchaseAmount: pkg.packagePrice,
        paymentStatus: 'pending',
        paymentMethod,
        notes: notes || null,
      },
      select: {
        id: true,
        patientId: true,
        hospital_id: true,
        packageId: true,
        purchaseAmount: true,
        paymentStatus: true,
        paymentMethod: true,
        notes: true,
        purchaseDate: true,
      },
    })
    await createHospitalNotification({
      hospitalId,
      category: 'package',
      title: '📦 New Health Package Booking',
      description: `Patient #${session.patientId} booked ${pkg.packageName} (${paymentMethod}).`,
      bookingId: created.id,
      redirectLink: '/PackageManagement',
    })
    const amountNum = Number(created.purchaseAmount ?? pkg.packagePrice ?? 0)
    return NextResponse.json(
      {
        success: true,
        message: `${pkg.packageName} booked successfully`,
        booking: {
          ...created,
          packageName: pkg.packageName,
          purchaseAmount: amountNum,
          canPayOnline: amountNum > 0 && created.paymentStatus !== 'paid',
        },
      },
      { status: 201 }
    )
  } catch (e) {
    console.error('patient package booking error:', e)
    return NextResponse.json({ success: false, message: 'Could not book package' }, { status: 500 })
  }
}
