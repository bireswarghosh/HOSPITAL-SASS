/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `POST /api/v1/health-cards/apply-benefit` - apply a health card benefit to a
 * bill and record the usage.
 *
 * Staff session required. Body: `card_number` or `phone_no`, `department`
 * (OPD / IPD / DIAGNOSTIC / PHARMACY), `bill_no`, `bill_amount`,
 * `use_free_consultation`, `member_id`, `served_by`.
 *
 * Mirrors the legacy controller: expired/inactive cards are rejected, OPD
 * consultations can consume a free visit, annual coverage is capped by the
 * remaining balance, and every application is written to
 * `health_card_usage_logs`.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const {
      card_number,
      phone_no,
      member_id = null,
      department,
      bill_no,
      bill_amount,
      use_free_consultation = false,
      served_by = 'Billing Desk',
    } = body

    const amount = parseFloat(bill_amount)
    if (isNaN(amount) || amount <= 0 || !department) {
      return NextResponse.json(
        { success: false, message: 'Valid bill amount and department required' },
        { status: 400 }
      )
    }

    const card = await (prisma as any).health_cards.findFirst({
      where: {
        hospital_id: session.hospitalId,
        ...(card_number
          ? { card_number: String(card_number) }
          : { primary_phone_no: String(phone_no) }),
      },
    })
    if (!card) {
      return NextResponse.json({ success: false, message: 'Health Card not found' }, { status: 404 })
    }

    const plan = card.plan_id != null
      ? await (prisma as any).health_card_plans.findFirst({
          where: { id: card.plan_id, hospital_id: session.hospitalId },
        })
      : null
    if (!plan) {
      return NextResponse.json(
        { success: false, message: 'Plan not found for this card' },
        { status: 404 }
      )
    }

    if (card.status !== 'ACTIVE' || new Date(card.expiry_date) < new Date()) {
      return NextResponse.json(
        {
          success: false,
          message: `Health Card is ${
            card.status === 'ACTIVE' ? 'EXPIRED' : card.status
          }. Please renew before applying benefits.`,
        },
        { status: 400 }
      )
    }

    let discountPercent = 0
    let benefitDetails = ''
    let discountAmount = 0
    let consumeFreeVisit = false

    if (
      String(department).toUpperCase() === 'OPD' &&
      use_free_consultation &&
      Number(card.free_doctor_visits_remaining) > 0
    ) {
      // 100% off the consultation.
      discountAmount = amount
      benefitDetails = 'Complimentary Free Doctor Consultation'
      consumeFreeVisit = true
    } else {
      switch (String(department).toUpperCase()) {
        case 'OPD':
          discountPercent = Number(plan.opd_discount_percent) || 0
          benefitDetails = `${discountPercent}% OPD Benefit`
          break
        case 'IPD':
          discountPercent = Number(plan.ipd_service_discount_percent) || 0
          benefitDetails = `${discountPercent}% IPD Service Benefit`
          break
        case 'DIAGNOSTIC':
          discountPercent = Number(plan.diagnostic_discount_percent) || 0
          benefitDetails = `${discountPercent}% Diagnostic Test Benefit`
          break
        case 'PHARMACY':
          discountPercent = Number(plan.pharmacy_discount_percent) || 0
          benefitDetails = `${discountPercent}% Pharmacy Benefit`
          break
        default:
          discountPercent = 0
      }
      discountAmount = (amount * discountPercent) / 100
    }

    // Annual coverage cap, deducted from the card's remaining balance.
    let deductCoverage = 0
    if (Number(plan.annual_coverage_limit) > 0) {
      const remainingCoverage = Number(card.remaining_coverage_balance)
      if (discountAmount > remainingCoverage) {
        discountAmount = remainingCoverage
        benefitDetails += ' (Capped to remaining coverage balance)'
      }
      deductCoverage = discountAmount
    }

    const payableAmount = Math.max(0, amount - discountAmount)

    await prisma.$transaction(async (tx) => {
      if (consumeFreeVisit) {
        await (tx as any).health_cards.update({
          where: { id: card.id },
          data: {
            free_doctor_visits_remaining: {
              decrement: 1,
            },
          },
        })
      }
      if (deductCoverage > 0) {
        await (tx as any).health_cards.update({
          where: { id: card.id },
          data: {
            remaining_coverage_balance: {
              decrement: deductCoverage,
            },
          },
        })
      }
      await (tx as any).health_card_usage_logs.create({
        data: {
          health_card_id: card.id,
          member_id: member_id ? Number(member_id) : null,
          department: String(department),
          bill_no: bill_no || `BILL-${Date.now()}`,
          original_amount: amount,
          discount_amount: discountAmount,
          payable_amount: payableAmount,
          benefit_details: benefitDetails,
          served_by,
          hospital_id: session.hospitalId,
        },
      })
    })

    return NextResponse.json({
      success: true,
      message: `Benefit applied: ₹${discountAmount.toFixed(2)} discount`,
      original_amount: amount,
      discount_amount: discountAmount,
      payable_amount: payableAmount,
      discount_percent: discountPercent,
      benefit_details: benefitDetails,
      card_number: card.card_number,
    })
  } catch (error: any) {
    console.error('Error applying health card benefit:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to apply benefit' },
      { status: 500 }
    )
  }
}
