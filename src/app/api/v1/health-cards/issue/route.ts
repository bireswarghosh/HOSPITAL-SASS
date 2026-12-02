/* eslint-disable @typescript-eslint/no-explicit-any */
import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/** Generate a card number in the legacy `LHC-HC-YYYY-NNNNN` format. */
function generateCardNumber() {
  const year = new Date().getFullYear()
  const randomNum = Math.floor(10000 + Math.random() * 90000)
  return `LHC-HC-${year}-${randomNum}`
}

/**
 * `POST /api/v1/health-cards/issue` - issue a health card against a plan.
 *
 * Staff session required. Mirrors the legacy controller:
 * - only active plans can be issued;
 * - the primary holder counts toward the plan's member limit;
 * - expiry is computed from today plus the plan validity;
 * - the primary holder is stored as the `SELF` member and a QR token is
 *   generated for the digital card.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const {
      plan_id,
      primary_holder_name,
      primary_phone_no,
      primary_registration_id = null,
      primary_email = null,
      primary_address = null,
      purchase_amount_paid,
      payment_mode = 'CASH',
      payment_reference = null,
      issued_by = 'Hospital Staff',
      notes = '',
      members = [],
    } = body

    if (!plan_id || !primary_holder_name || !primary_phone_no) {
      return NextResponse.json(
        {
          success: false,
          message: 'Plan, Primary Holder Name, and Phone Number are required',
        },
        { status: 400 }
      )
    }

    const plan = await (prisma as any).health_card_plans.findFirst({
      where: { id: Number(plan_id), is_active: 1, hospital_id: session.hospitalId },
    })
    if (!plan) {
      return NextResponse.json(
        { success: false, message: 'Selected plan is inactive or not found' },
        { status: 404 }
      )
    }

    const totalMembers = 1 + (Array.isArray(members) ? members.length : 0)
    const maxMembers = Number(plan.max_members_allowed || 4)
    if (totalMembers > maxMembers) {
      return NextResponse.json(
        {
          success: false,
          message: `Selected plan allows maximum ${maxMembers} member(s). You provided ${totalMembers}.`,
        },
        { status: 400 }
      )
    }

    // Dates: purchase today, expiry after the plan validity.
    const purchaseDate = new Date()
    const expiryDate = new Date()
    expiryDate.setMonth(expiryDate.getMonth() + (Number(plan.validity_months) || 12))

    let cardNumber = generateCardNumber()
    const collision = await (prisma as any).health_cards.findFirst({
      where: { card_number: cardNumber },
      select: { id: true },
    })
    if (collision) cardNumber = generateCardNumber()

    const qrToken = crypto.randomBytes(16).toString('hex')

    const cleanHolderName = String(primary_holder_name).trim()
    const cleanPhone = String(primary_phone_no).trim()
    const cleanRegId =
      primary_registration_id && String(primary_registration_id).trim()
        ? String(primary_registration_id).trim()
        : null
    const cleanEmail =
      primary_email && String(primary_email).trim() ? String(primary_email).trim() : null
    const cleanAddress =
      primary_address && String(primary_address).trim() ? String(primary_address).trim() : null
    const parsedAmountPaid =
      purchase_amount_paid !== undefined && purchase_amount_paid !== ''
        ? parseFloat(purchase_amount_paid)
        : parseFloat(plan.card_price)
    const amountPaid = isNaN(parsedAmountPaid) ? Number(plan.card_price) : parsedAmountPaid

    const card = await prisma.$transaction(async (tx) => {
      const created = await (tx as any).health_cards.create({
        data: {
          card_number: cardNumber,
          plan_id: Number(plan.id),
          primary_holder_name: cleanHolderName,
          primary_registration_id: cleanRegId,
          primary_phone_no: cleanPhone,
          primary_email: cleanEmail,
          primary_address: cleanAddress,
          purchase_date: purchaseDate,
          expiry_date: expiryDate,
          purchase_amount_paid: amountPaid,
          payment_mode: payment_mode || 'CASH',
          payment_reference: payment_reference ? String(payment_reference).trim() : null,
          status: 'ACTIVE',
          remaining_coverage_balance: Number(plan.annual_coverage_limit) || 0,
          free_doctor_visits_remaining: Number(plan.free_doctor_visits) || 0,
          card_qr_token: qrToken,
          issued_by: issued_by || 'Hospital Staff',
          notes: notes ? String(notes).trim() : '',
          hospital_id: session.hospitalId,
        },
      })

      // Primary holder = member #1 (SELF).
      await (tx as any).health_card_members.create({
        data: {
          health_card_id: created.id,
          member_name: cleanHolderName,
          relationship: 'SELF',
          phone_no: cleanPhone,
          patient_registration_id: cleanRegId,
          status: 'ACTIVE',
          hospital_id: session.hospitalId,
        },
      })

      if (Array.isArray(members) && members.length > 0) {
        for (const m of members) {
          if (!m?.member_name) continue
          await (tx as any).health_card_members.create({
            data: {
              health_card_id: created.id,
              member_name: String(m.member_name),
              relationship: String(m.relationship || 'OTHER'),
              age: m.age ? Number(m.age) : null,
              gender: m.gender ? String(m.gender) : null,
              phone_no: m.phone_no ? String(m.phone_no) : null,
              gov_id_type: m.gov_id_type ? String(m.gov_id_type) : null,
              gov_id_number: m.gov_id_number ? String(m.gov_id_number) : null,
              status: 'ACTIVE',
              hospital_id: session.hospitalId,
            },
          })
        }
      }

      return created
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Health Card issued successfully!',
        card_number: cardNumber,
        health_card_id: card.id,
        expiry_date: expiryDate.toISOString().slice(0, 10),
        qr_token: qrToken,
      },
      { status: 201 }
    )
  } catch (error: any) {
    console.error('Error issuing health card:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to issue health card' },
      { status: 500 }
    )
  }
}
