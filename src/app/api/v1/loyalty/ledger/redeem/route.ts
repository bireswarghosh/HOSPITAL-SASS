/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `POST /api/v1/loyalty/ledger/redeem` - redeem points from a loyalty account.
 *
 * Body: `card_number` or `phone_no`, `points_to_redeem` (or `points`), plus
 * optional bill details. Staff session required.
 *
 * Mirrors the legacy rule set: the programme must be enabled, the wallet must
 * hold at least the configured minimum balance, diagnostics redemptions are
 * capped by their own percentage, and every bill honours the hospital-wide
 * maximum discount percentage.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const {
      card_number,
      phone_no,
      points,
      points_to_redeem,
      bill_source = 'MANUAL',
      bill_no = null,
      bill_amount,
      created_by = 'Billing Desk',
      remarks = '',
    } = body

    if (!card_number && !phone_no) {
      return NextResponse.json(
        { success: false, message: 'Card number or phone number required' },
        { status: 400 }
      )
    }

    const requested = parseFloat(points ?? points_to_redeem)
    const billAmt = parseFloat(bill_amount)
    if (isNaN(requested) || requested <= 0) {
      return NextResponse.json(
        { success: false, message: 'Valid points amount to redeem required' },
        { status: 400 }
      )
    }

    const settings = await prisma.loyalty_settings.findFirst({
      where: { hospital_id: session.hospitalId, is_enabled: 1 },
      orderBy: { id: 'desc' },
    })
    if (!settings) {
      return NextResponse.json(
        { success: false, message: 'Loyalty program is currently disabled' },
        { status: 400 }
      )
    }

    const account = await prisma.loyalty_accounts.findFirst({
      where: {
        hospital_id: session.hospitalId,
        status: 'ACTIVE',
        ...(card_number ? { card_number: String(card_number) } : { phone_no: String(phone_no) }),
      },
    })
    if (!account) {
      return NextResponse.json(
        { success: false, message: 'Active loyalty account not found' },
        { status: 404 }
      )
    }

    const currentBalance = Number(account.current_points_balance)

    if (requested > currentBalance) {
      return NextResponse.json(
        {
          success: false,
          message: `Insufficient points balance! Available: ${currentBalance}, Requested: ${requested}`,
        },
        { status: 400 }
      )
    }

    const minThreshold = Number(settings.redeem_min_threshold ?? 0)
    if (currentBalance < minThreshold) {
      return NextResponse.json(
        {
          success: false,
          message: `Minimum ${settings.redeem_min_threshold} points balance required to start redemption.`,
        },
        { status: 400 }
      )
    }

    const pointValue = Number(settings.redeem_point_value_inr) || 0.25
    const discountAmount = requested * pointValue

    // Diagnostics: up to the configured percentage of the bill.
    if (
      String(bill_source).toUpperCase() === 'DIAGNOSTIC' &&
      settings.diagnostics_max_point_discount_pct
    ) {
      if (!isNaN(billAmt) && billAmt > 0) {
        const maxDiagDiscount =
          (billAmt * Number(settings.diagnostics_max_point_discount_pct)) / 100
        if (discountAmount > maxDiagDiscount) {
          return NextResponse.json(
            {
              success: false,
              message: `Redemption for Diagnostics exceeds maximum allowed ${settings.diagnostics_max_point_discount_pct}% (Max discount allowed: ₹${maxDiagDiscount.toFixed(2)})`,
            },
            { status: 400 }
          )
        }
      }
    }

    // Hospital-wide maximum discount percentage.
    if (!isNaN(billAmt) && billAmt > 0) {
      const maxAllowedDiscount = (billAmt * Number(settings.redeem_max_discount_pct)) / 100
      if (discountAmount > maxAllowedDiscount) {
        return NextResponse.json(
          {
            success: false,
            message: `Redemption exceeds max allowed discount of ${settings.redeem_max_discount_pct}% (Max discount allowed: ₹${maxAllowedDiscount.toFixed(2)})`,
          },
          { status: 400 }
        )
      }
    }

    const balanceBefore = currentBalance
    const balanceAfter = currentBalance - requested

    await prisma.$transaction([
      prisma.loyalty_accounts.update({
        where: { id: account.id },
        data: {
          current_points_balance: balanceAfter,
          lifetime_points_redeemed: Number(account.lifetime_points_redeemed) + requested,
        },
      }),
      prisma.loyalty_ledger.create({
        data: {
          loyalty_account_id: account.id,
          card_number: account.card_number,
          transaction_type: 'REDEEM',
          points: -requested,
          balance_before: balanceBefore,
          balance_after: balanceAfter,
          bill_source,
          bill_no,
          bill_amount: billAmt || 0,
          discount_inr_applied: discountAmount,
          remarks:
            remarks ||
            `Points redeemed for ₹${discountAmount} discount on ${bill_source} Bill #${
              bill_no || 'N/A'
            }`,
          created_by,
          hospital_id: session.hospitalId,
        },
      }),
    ])

    return NextResponse.json({
      success: true,
      message: `Successfully redeemed ${requested} points for ₹${discountAmount} discount!`,
      points_redeemed: requested,
      discount_inr: discountAmount,
      remaining_balance: balanceAfter,
      card_number: account.card_number,
    })
  } catch (error: any) {
    console.error('Error redeeming points:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to process points redemption' },
      { status: 500 }
    )
  }
}
