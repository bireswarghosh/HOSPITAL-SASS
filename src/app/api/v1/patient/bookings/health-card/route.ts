import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

const ALLOWED_MODES = ['CASH', 'UPI', 'CARD', 'ONLINE']

function generateCardNumber() {
  return 'HC-' + Date.now().toString().slice(-8) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase()
}

/**
 * `POST /api/v1/patient/bookings/health-card` - the signed-in portal patient
 * requests a health card (`/patient` "My Cards" tab) from the same plan master
 * the staff `/cards/health-plans` screen manages. The card is created
 * `PENDING` under the session patient's own name/phone/email with nothing
 * paid yet, so it shows up in the staff `/cards/health-cards` list for the
 * front desk to collect payment and activate. A duplicate pending request for
 * the same plan is refused with 409. Public route (portal session only, no
 * hospital login).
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

  const planId = Number(body.plan_id)
  const rawMode = typeof body.payment_mode === 'string' ? body.payment_mode.trim().toUpperCase() : ''
  const paymentMode = ALLOWED_MODES.includes(rawMode) ? rawMode : 'ONLINE'
  const address = typeof body.address === 'string' ? body.address.trim().slice(0, 500) : ''
  if (!Number.isInteger(planId) || planId <= 0) {
    return NextResponse.json({ success: false, message: 'Health plan is required' }, { status: 400 })
  }

  try {
    const [plan, me] = await Promise.all([
      (prisma as any).health_card_plans.findUnique({ where: { id: planId } }),
      prisma.appointment_booking_app_patient.findUnique({
        where: { id: session.patientId },
        select: { fullName: true, mobileNo: true, email: true },
      }),
    ])
    if (!plan || plan.is_active !== 1) {
      return NextResponse.json({ success: false, message: 'Health plan not found' }, { status: 404 })
    }
    if (!me) {
      return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
    }

    const existing = await (prisma as any).health_cards.findFirst({
      where: { plan_id: planId, primary_phone_no: me.mobileNo, status: 'PENDING' },
      select: { id: true, card_number: true },
    })
    if (existing) {
      return NextResponse.json(
        { success: false, message: `You already have a pending request for this plan (${existing.card_number}). The front desk will confirm shortly.` },
        { status: 409 }
      )
    }

    const purchaseDate = new Date()
    const expiryDate = new Date(purchaseDate)
    expiryDate.setMonth(expiryDate.getMonth() + Number(plan.validity_months || 12))

    const hospitalId = await resolvePatientHospital(session, plan.hospital_id ?? null)
    const cardPrice = Number(plan.card_price ?? 0)
    let card: any = null
    for (let attempt = 0; attempt < 3 && !card; attempt++) {
      try {
        card = await (prisma as any).health_cards.create({
          data: {
            card_number: generateCardNumber(),
            plan_id: planId,
            hospital_id: hospitalId,
            primary_holder_name: me.fullName.slice(0, 150),
            primary_phone_no: me.mobileNo.slice(0, 25),
            primary_email: me.email?.slice(0, 100) ?? null,
            primary_address: address || null,
            purchase_date: purchaseDate,
            expiry_date: expiryDate,
            purchase_amount_paid: 0,
            payment_mode: paymentMode,
            status: 'PENDING',
            remaining_coverage_balance: Number(plan.annual_coverage_limit || 0),
            free_doctor_visits_remaining: Number(plan.free_doctor_visits || 0),
            issued_by: 'Patient Portal',
            notes: 'Requested via patient portal — payment pending.',
          },
          select: {
            id: true,
            card_number: true,
            plan_id: true,
            hospital_id: true,
            primary_holder_name: true,
            primary_phone_no: true,
            status: true,
            payment_mode: true,
            purchase_date: true,
            expiry_date: true,
            purchase_amount_paid: true,
            remaining_coverage_balance: true,
            free_doctor_visits_remaining: true,
          },
        })
      } catch (e) {
        if (!(e instanceof Error && 'code' in e && (e as { code?: string }).code === 'P2002')) throw e
      }
    }
    if (!card) {
      return NextResponse.json({ success: false, message: 'Could not request health card' }, { status: 500 })
    }
    return NextResponse.json(
      {
        success: true,
        message: `${plan.plan_name} requested successfully`,
        booking: {
          ...card,
          plan_name: plan.plan_name,
          card_price: cardPrice,
          canPayOnline: cardPrice > 0 && card.status === 'PENDING',
        },
      },
      { status: 201 }
    )
  } catch (e) {
    console.error('patient health card booking error:', e)
    return NextResponse.json({ success: false, message: 'Could not request health card' }, { status: 500 })
  }
}
