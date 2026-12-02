/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `GET /api/v1/loyalty/settings` - loyalty programme settings for the signed-in hospital.
 *
 * Staff session required. Returns the earning/redeeming rules and tier thresholds.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const settings = await (prisma as any).loyalty_settings.findFirst({
      where: { hospital_id: session.hospitalId },
      orderBy: { id: 'desc' },
    })
    // Legacy React expects `settings`; newer consumers read `data`.
    return NextResponse.json({ success: true, settings, data: settings })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}

/**
 * `PUT /api/v1/loyalty/settings` - update the hospital's loyalty settings.
 *
 * Staff session required. Creates the settings row when the hospital has none yet.
 */
export async function PUT(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const existing = await (prisma as any).loyalty_settings.findFirst({
      where: { hospital_id: session.hospitalId },
      orderBy: { id: 'asc' },
    })
    // The legacy form posts every value as a string. Coerce numerics so Prisma
    // receives the Int/Decimal types it expects.
    const n = (v: unknown, fallback: unknown) => {
      if (v === undefined || v === null || v === '') return fallback
      const parsed = Number(v)
      return Number.isFinite(parsed) ? parsed : fallback
    }
    const s = (v: unknown, fallback: unknown) =>
      typeof v === 'string' ? v : fallback

    const data = {
      is_enabled: n(body.is_enabled, existing?.is_enabled ?? 1),
      earn_min_bill_amount: n(body.earn_min_bill_amount, existing?.earn_min_bill_amount),
      earn_spend_amount: n(body.earn_spend_amount, existing?.earn_spend_amount),
      earn_points: n(body.earn_points, existing?.earn_points),
      redeem_point_value_inr: n(body.redeem_point_value_inr, existing?.redeem_point_value_inr),
      redeem_min_threshold: n(body.redeem_min_threshold, existing?.redeem_min_threshold),
      redeem_max_discount_pct: n(body.redeem_max_discount_pct, existing?.redeem_max_discount_pct),
      points_validity_days: n(body.points_validity_days, existing?.points_validity_days),
      silver_tier_min_points: n(body.silver_tier_min_points, existing?.silver_tier_min_points),
      silver_tier_max_points: n(body.silver_tier_max_points, existing?.silver_tier_max_points),
      silver_discount_pct: n(body.silver_discount_pct, existing?.silver_discount_pct),
      silver_benefits: s(body.silver_benefits, existing?.silver_benefits),
      gold_tier_min_points: n(body.gold_tier_min_points, existing?.gold_tier_min_points),
      gold_tier_max_points: n(body.gold_tier_max_points, existing?.gold_tier_max_points),
      gold_discount_pct: n(body.gold_discount_pct, existing?.gold_discount_pct),
      gold_benefits: s(body.gold_benefits, existing?.gold_benefits),
      platinum_tier_min_points: n(
        body.platinum_tier_min_points,
        existing?.platinum_tier_min_points
      ),
      platinum_family_min_points: n(
        body.platinum_family_min_points,
        existing?.platinum_family_min_points
      ),
      platinum_discount_pct: n(body.platinum_discount_pct, existing?.platinum_discount_pct),
      platinum_benefits: s(body.platinum_benefits, existing?.platinum_benefits),
      tier_downgrade_months: n(body.tier_downgrade_months, existing?.tier_downgrade_months),
      diagnostics_max_point_discount_pct: n(
        body.diagnostics_max_point_discount_pct,
        existing?.diagnostics_max_point_discount_pct
      ),
      followup_bonus_points: n(body.followup_bonus_points, existing?.followup_bonus_points),
      followup_days_threshold: n(
        body.followup_days_threshold,
        existing?.followup_days_threshold
      ),
      followup_message: s(body.followup_message, existing?.followup_message),
      birthday_bonus_points: n(body.birthday_bonus_points, existing?.birthday_bonus_points),
      expiry_reminder_days: n(body.expiry_reminder_days, existing?.expiry_reminder_days),
      campaign_dept: s(body.campaign_dept, existing?.campaign_dept),
      campaign_multiplier: n(body.campaign_multiplier, existing?.campaign_multiplier),
      campaign_is_active: n(body.campaign_is_active, existing?.campaign_is_active),
      campaign_text: s(body.campaign_text, existing?.campaign_text),
      bill_footer_message: s(body.bill_footer_message, existing?.bill_footer_message),
      senior_corporate_annual_fee: n(
        body.senior_corporate_annual_fee,
        existing?.senior_corporate_annual_fee
      ),
      senior_corporate_welcome_points: n(
        body.senior_corporate_welcome_points,
        existing?.senior_corporate_welcome_points
      ),
      family_floater_max_members: n(
        body.family_floater_max_members,
        existing?.family_floater_max_members
      ),
      updated_by: body.updated_by || 'Admin',
    }
    const result = existing
      ? await (prisma as any).loyalty_settings.update({ where: { id: existing.id }, data })
      : await (prisma as any).loyalty_settings.create({ data: { ...data, hospital_id: session.hospitalId } })
    return NextResponse.json({ success: true, data: result })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
