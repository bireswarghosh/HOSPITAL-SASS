/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/** Tier from lifetime points, mirroring the legacy controller. */
function calculateTier(
  lifetimePoints: number,
  settings: { gold_tier_min_points?: number | null; platinum_tier_min_points?: number | null } | null
) {
  const gold = Number(settings?.gold_tier_min_points ?? 2001)
  const platinum = Number(settings?.platinum_tier_min_points ?? 7001)
  if (lifetimePoints >= platinum) return 'PLATINUM'
  if (lifetimePoints >= gold) return 'GOLD'
  return 'SILVER'
}

/**
 * `POST /api/v1/loyalty/ledger/earn` - credit points to a loyalty account.
 *
 * Body: `card_number` or `phone_no`, plus `bill_source`, `bill_no`,
 * `bill_amount`, `remarks`. Staff session required.
 *
 * Mirrors the legacy billing-desk logic:
 * - refuses to run when the programme is disabled or the bill is below the
 *   minimum qualifying amount;
 * - carries the unrewarded spend forward between bills so fractional spend is
 *   never lost;
 * - applies the active department campaign multiplier;
 * - writes a `SPEND_ACCUMULATE` ledger row when a bill does not yet earn a
 *   point, and an `EARN` row when it does.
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
      bill_amount,
      bill_source = 'MANUAL',
      bill_no = null,
      created_by = 'Billing Desk',
      remarks = '',
    } = body

    if (!card_number && !phone_no) {
      return NextResponse.json(
        { success: false, message: 'Card number or phone number required' },
        { status: 400 }
      )
    }

    const amount = parseFloat(bill_amount)
    if (isNaN(amount) || amount <= 0) {
      return NextResponse.json(
        { success: false, message: 'Valid bill amount required' },
        { status: 400 }
      )
    }

    const settings = await prisma.loyalty_settings.findFirst({
      where: { hospital_id: session.hospitalId, is_enabled: 1 },
      orderBy: { id: 'desc' },
    })
    if (!settings) {
      return NextResponse.json(
        { success: false, message: 'Loyalty program is currently disabled by Admin' },
        { status: 400 }
      )
    }

    if (amount < Number(settings.earn_min_bill_amount ?? 0)) {
      return NextResponse.json({
        success: false,
        message: `Bill amount ₹${amount} is below the minimum qualifying amount ₹${settings.earn_min_bill_amount}`,
      })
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

    const spendStep = Number(settings.earn_spend_amount) || 100
    let pointsPerStep = Number(settings.earn_points) || 1

    // Department campaign bonus (e.g. 2X for Cardiology screening this week).
    let campBonusMsg = ''
    if (settings.campaign_is_active && settings.campaign_dept) {
      const deptStr = String(settings.campaign_dept).toUpperCase()
      const matchSource = String(bill_source || '').toUpperCase().includes(deptStr)
      const matchRemarks = String(remarks || '').toUpperCase().includes(deptStr)
      if (matchSource || matchRemarks) {
        const mult = Number(settings.campaign_multiplier) || 2.0
        pointsPerStep = pointsPerStep * mult
        campBonusMsg = ` [${settings.campaign_dept} Campaign ${mult}X Applied]`
      }
    }

    // Cumulative spend pool accumulation.
    const prevUnrewarded = Number(account.unrewarded_spend) || 0
    const totalSpendPool = prevUnrewarded + amount
    const pointsEarned = Math.floor(totalSpendPool / spendStep) * pointsPerStep
    const remainingUnrewarded = Number((totalSpendPool % spendStep).toFixed(2))

    const balanceBefore = Number(account.current_points_balance)
    const balanceAfter = balanceBefore + pointsEarned
    const newLifetimeEarned = Number(account.lifetime_points_earned) + pointsEarned
    const newTier = calculateTier(newLifetimeEarned, settings)

    const txnType = pointsEarned > 0 ? 'EARN' : 'SPEND_ACCUMULATE'
    const autoRemark =
      pointsEarned > 0
        ? `Earned ${pointsEarned} pts on ₹${amount.toFixed(2)} payment (Cumulative: ₹${totalSpendPool.toFixed(
            2
          )}, Carryover: ₹${remainingUnrewarded.toFixed(2)})${campBonusMsg} [${bill_source} #${
            bill_no || 'N/A'
          }]`
        : `Paid ₹${amount.toFixed(2)} (Accumulated: ₹${remainingUnrewarded.toFixed(
            2
          )}/₹${spendStep.toFixed(2)} toward next point) [${bill_source} #${bill_no || 'N/A'}]`

    await prisma.$transaction([
      prisma.loyalty_accounts.update({
        where: { id: account.id },
        data: {
          current_points_balance: balanceAfter,
          lifetime_points_earned: newLifetimeEarned,
          current_tier: newTier,
          unrewarded_spend: remainingUnrewarded,
        },
      }),
      prisma.loyalty_ledger.create({
        data: {
          loyalty_account_id: account.id,
          card_number: account.card_number,
          transaction_type: txnType,
          points: pointsEarned,
          balance_before: balanceBefore,
          balance_after: balanceAfter,
          bill_source,
          bill_no,
          bill_amount: amount,
          remarks: remarks ? `${remarks} - ${autoRemark}` : autoRemark,
          created_by,
          hospital_id: session.hospitalId,
        },
      }),
    ])

    return NextResponse.json({
      success: true,
      message: `Successfully earned ${pointsEarned} points!${campBonusMsg}`,
      points_earned: pointsEarned,
      new_balance: balanceAfter,
      tier: newTier,
      card_number: account.card_number,
      followup_note:
        settings.followup_message ||
        'Please come for follow-up within 10 days to earn 100 points and maintain Gold status.',
      bill_footer: settings.bill_footer_message || 'Points printed on bill + WhatsApp auto-sent.',
    })
  } catch (error: any) {
    console.error('Error earning points:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to process points earning' },
      { status: 500 }
    )
  }
}
