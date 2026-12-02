/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

function tierFor(points: number, gold: number, platinum: number) {
  if (points >= platinum) return 'PLATINUM'
  if (points >= gold) return 'GOLD'
  return 'SILVER'
}

/**
 * `POST /api/v1/loyalty/award-followup` — one-click follow-up bonus.
 *
 * Body: `card_number` (or `phone_no` / `loyalty_account_id`) and optional
 * `created_by`. Uses the follow-up bonus configured in loyalty settings.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const card_number = typeof body?.card_number === 'string' ? body.card_number.trim() : ''
    const phone_no = typeof body?.phone_no === 'string' ? body.phone_no.trim() : ''
    const account_id = Number(body?.loyalty_account_id ?? 0)
    const created_by =
      (typeof body?.created_by === 'string' && body.created_by.trim()) ||
      session.userName ||
      'Follow-up Desk'

    if (!card_number && !phone_no && !account_id) {
      return NextResponse.json(
        { success: false, message: 'Card number or phone required' },
        { status: 400 }
      )
    }

    const settings = await prisma.loyalty_settings.findFirst({
      where: { hospital_id: session.hospitalId },
      orderBy: { id: 'desc' },
    })
    const bonus = Number(settings?.followup_bonus_points ?? 100)

    const account = await prisma.loyalty_accounts.findFirst({
      where: {
        hospital_id: session.hospitalId,
        status: 'ACTIVE',
        ...(card_number
          ? { card_number }
          : phone_no
            ? { phone_no }
            : { id: account_id }),
      },
    })
    if (!account) {
      return NextResponse.json({ success: false, message: 'Active account not found' }, { status: 404 })
    }

    const before = Number(account.current_points_balance)
    const after = before + bonus
    const lifetime = Number(account.lifetime_points_earned) + bonus
    const gold = Number(settings?.gold_tier_min_points ?? 2001)
    const platinum = Number(settings?.platinum_tier_min_points ?? 7001)
    const tier = tierFor(lifetime, gold, platinum)

    await prisma.$transaction([
      prisma.loyalty_ledger.create({
        data: {
          loyalty_account_id: account.id,
          card_number: account.card_number,
          transaction_type: 'EARN',
          points: bonus,
          balance_before: before,
          balance_after: after,
          bill_source: 'MANUAL',
          remarks: `Follow-up visit bonus (+${bonus} pts) within ${
            settings?.followup_days_threshold ?? 10
          } days`,
          created_by,
          hospital_id: session.hospitalId,
        },
      }),
      prisma.loyalty_accounts.update({
        where: { id: account.id },
        data: {
          current_points_balance: after,
          lifetime_points_earned: lifetime,
          current_tier: tier,
        },
      }),
    ])

    return NextResponse.json({
      success: true,
      message: `Follow-up bonus of ${bonus} points awarded successfully!`,
      points_awarded: bonus,
      new_balance: after,
      tier,
    })
  } catch (error: any) {
    console.error('Error awarding follow-up bonus:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to award follow-up bonus' },
      { status: 500 }
    )
  }
}
