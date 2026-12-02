/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `POST /api/v1/health-cards/renew` - renew a health card.
 *
 * Staff session required. Body: `card_id` plus optional
 * `renewal_amount_paid`, `payment_mode`, `payment_reference`, `receipt_no`.
 *
 * Mirrors the legacy controller: the new expiry is measured from the later of
 * the current expiry and today, the coverage balance is reset from the plan,
 * the plan's free consultations are added to whatever remains, and a renewal
 * log row is written.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const {
      card_id,
      renewal_amount_paid,
      payment_mode = 'CASH',
      payment_reference = null,
      receipt_no = null,
      renewed_by = 'Hospital Staff',
    } = body

    if (!card_id) {
      return NextResponse.json({ success: false, message: 'Card ID is required' }, { status: 400 })
    }

    const card = await (prisma as any).health_cards.findFirst({
      where: { id: Number(card_id), hospital_id: session.hospitalId },
    })
    if (!card) {
      return NextResponse.json({ success: false, message: 'Health card not found' }, { status: 404 })
    }

    const plan = card.plan_id != null
      ? await (prisma as any).health_card_plans.findFirst({
          where: { id: card.plan_id, hospital_id: session.hospitalId },
        })
      : null
    if (!plan) {
      return NextResponse.json({ success: false, message: 'Health card not found' }, { status: 404 })
    }

    const validityMonths = Number(plan.validity_months) || 12
    const previousExpiry = new Date(card.expiry_date)
    const baseDate = previousExpiry > new Date() ? previousExpiry : new Date()
    const newExpiry = new Date(baseDate)
    newExpiry.setMonth(newExpiry.getMonth() + validityMonths)

    const finalPaid =
      renewal_amount_paid !== undefined && renewal_amount_paid !== ''
        ? parseFloat(renewal_amount_paid)
        : parseFloat(plan.renewal_price)

    await prisma.$transaction([
      (prisma as any).health_cards.update({
        where: { id: card.id },
        data: {
          expiry_date: newExpiry,
          status: 'ACTIVE',
          remaining_coverage_balance: Number(plan.annual_coverage_limit) || 0,
          free_doctor_visits_remaining:
            Number(card.free_doctor_visits_remaining || 0) +
            Number(plan.free_doctor_visits || 0),
        },
      }),
      (prisma as any).health_card_renewals.create({
        data: {
          health_card_id: card.id,
          previous_expiry_date: card.expiry_date,
          new_expiry_date: newExpiry,
          renewal_amount_paid: isNaN(finalPaid) ? 0 : finalPaid,
          payment_mode: payment_mode || 'CASH',
          payment_reference,
          receipt_no: receipt_no || `RNW-${Date.now()}`,
          renewed_by: renewed_by || 'Hospital Staff',
          hospital_id: session.hospitalId,
        },
      }),
    ])

    const newExpiryDate = newExpiry.toISOString().slice(0, 10)

    return NextResponse.json({
      success: true,
      message: `Card renewed successfully until ${newExpiryDate}!`,
      new_expiry_date: newExpiryDate,
      card_number: card.card_number,
    })
  } catch (error: any) {
    console.error('Error renewing health card:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to renew card' },
      { status: 500 }
    )
  }
}
