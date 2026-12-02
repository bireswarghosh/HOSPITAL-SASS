import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

function generateCardNumber() {
  return 'HC-' + Date.now().toString().slice(-8) + '-' + Math.random().toString(36).substr(2, 4).toUpperCase()
}

/**
 * `GET /api/v1/health-cards` - list health cards for the signed-in hospital.
 *
 * Staff session required. Optional `search` (card number, phone, holder name) and
 * `status` filters. Tenant-scoped by `hospital_id`.
 */
export async function GET(req: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search') || ''
    const status = searchParams.get('status')

    const where: any = { hospital_id: session.hospitalId }
    if (search) {
      where.OR = [
        { card_number: { contains: search } },
        { primary_phone_no: { contains: search } },
        { primary_holder_name: { contains: search } },
      ]
    }
    if (status) where.status = status

    const data = await prisma.health_cards.findMany({
      where,
      orderBy: { created_at: 'desc' },
    })

    return NextResponse.json({ success: true, data })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}

/**
 * `POST /api/v1/health-cards` - create a health card record for the signed-in hospital.
 *
 * Staff session required. Card numbers are generated server-side.
 */
export async function POST(req: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = await req.json()
    const card_number = body.card_number || generateCardNumber()
    const data = await prisma.health_cards.create({
      data: {
        hospital_id: session.hospitalId,
        card_number,
        plan_id: body.plan_id,
        primary_holder_name: body.primary_holder_name,
        primary_phone_no: body.primary_phone_no,
        primary_email: body.primary_email || null,
        primary_address: body.primary_address || null,
        purchase_date: new Date(body.purchase_date),
        expiry_date: new Date(body.expiry_date),
        purchase_amount_paid: body.purchase_amount_paid,
        payment_mode: body.payment_mode || 'CASH',
        payment_reference: body.payment_reference || null,
        status: body.status || 'ACTIVE',
        remaining_coverage_balance: body.remaining_coverage_balance || 0,
        free_doctor_visits_remaining: body.free_doctor_visits_remaining || 0,
        issued_by: body.issued_by || null,
        notes: body.notes || null,
      },
    })
    return NextResponse.json({ success: true, data })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
