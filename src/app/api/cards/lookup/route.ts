import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `GET /api/cards/lookup?phone=9876543210` - what the "Cards & Loyalty
 * Privileges" panel shows for the patient on the bill.
 *
 * Returns the active health card (with its plan percentages and members) and
 * the loyalty account, both matched on the last 10 digits of the phone number.
 * Legacy matched on the raw string, which missed numbers stored with spaces,
 * +91 or dashes; the normalised comparison is deliberately looser.
 *
 * Tenant-scoped and staff-only: these rows carry phone numbers and benefits.
 */

const digits10 = (value: unknown): string => String(value ?? '').replace(/\D/g, '').slice(-10)

type Row = Record<string, unknown>

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const phone = digits10(new URL(request.url).searchParams.get('phone'))
  if (phone.length !== 10) {
    return NextResponse.json({ success: true, healthCard: null, loyalty: null })
  }

  const hospitalId = session.hospitalId

  const cards = await prisma.$queryRawUnsafe<Row[]>(
    `SELECT hc.id, hc.card_number, hc.plan_id, hc.primary_holder_name, hc.primary_phone_no,
            hc.purchase_date, hc.expiry_date, hc.status, hc.remaining_coverage_balance,
            hc.free_doctor_visits_remaining, hc.primary_registration_id
     FROM "health_cards" hc
     WHERE hc."hospital_id" = $1
       AND (
         RIGHT(regexp_replace(COALESCE(hc."primary_phone_no", ''), '[^0-9]', '', 'g'), 10) = $2
         OR EXISTS (
           SELECT 1 FROM "health_card_members" m
           WHERE m."health_card_id" = hc.id
             AND RIGHT(regexp_replace(COALESCE(m."phone_no", ''), '[^0-9]', '', 'g'), 10) = $2
         )
       )
     ORDER BY (hc."status" = 'ACTIVE') DESC, hc."expiry_date" DESC
     LIMIT 1`,
    hospitalId,
    phone
  )

  let healthCard: Row | null = null
  if (cards.length > 0) {
    const card = cards[0]
    const plan = card.plan_id
      ? await prisma.health_card_plans.findFirst({
          where: { id: Number(card.plan_id), hospital_id: hospitalId },
        })
      : null
    const members = await prisma.$queryRawUnsafe<Row[]>(
      `SELECT id, member_name, relationship, age, gender, phone_no, patient_registration_id
       FROM "health_card_members"
       WHERE "health_card_id" = $1 AND COALESCE("status", 'ACTIVE') = 'ACTIVE'
       ORDER BY id`,
      Number(card.id)
    )

    healthCard = {
      id: Number(card.id),
      card_number: String(card.card_number),
      plan_name: plan?.plan_name ?? 'Health Card',
      status: String(card.status ?? 'ACTIVE'),
      is_expired: card.expiry_date ? new Date(String(card.expiry_date)) < new Date() : false,
      expiry_date: card.expiry_date,
      opd_discount_percent: Number(plan?.opd_discount_percent ?? 0),
      ipd_service_discount_percent: Number(plan?.ipd_service_discount_percent ?? 0),
      ipd_bed_discount_percent: Number(plan?.ipd_bed_discount_percent ?? 0),
      diagnostic_discount_percent: Number(plan?.diagnostic_discount_percent ?? 0),
      pharmacy_discount_percent: Number(plan?.pharmacy_discount_percent ?? 0),
      free_doctor_visits_remaining: Number(card.free_doctor_visits_remaining ?? 0),
      remaining_coverage_balance: Number(card.remaining_coverage_balance ?? 0),
      members,
    }
  }

  const loyaltyRows = await prisma.$queryRawUnsafe<Row[]>(
    `SELECT la.id, la.card_number, la.patient_name, la.phone_no, la.current_points_balance,
            la.lifetime_points_earned, la.current_tier, la.status
     FROM "loyalty_accounts" la
     WHERE la."hospital_id" = $1
       AND RIGHT(regexp_replace(COALESCE(la."phone_no", ''), '[^0-9]', '', 'g'), 10) = $2
     ORDER BY (la."status" = 'ACTIVE') DESC, la.id DESC
     LIMIT 1`,
    hospitalId,
    phone
  )

  let loyalty: Row | null = null
  if (loyaltyRows.length > 0) {
    const account = loyaltyRows[0]
    const settings = await prisma.loyalty_settings.findFirst({
      where: { hospital_id: hospitalId },
      orderBy: { id: 'desc' },
    })
    loyalty = {
      id: Number(account.id),
      card_number: String(account.card_number),
      patient_name: account.patient_name,
      current_points_balance: Number(account.current_points_balance ?? 0),
      lifetime_points_earned: Number(account.lifetime_points_earned ?? 0),
      current_tier: account.current_tier,
      status: account.status,
      point_value_inr: Number(settings?.redeem_point_value_inr ?? 1),
      redeem_min_threshold: Number(settings?.redeem_min_threshold ?? 0),
      redeem_max_discount_pct: Number(settings?.redeem_max_discount_pct ?? 50),
      diagnostics_max_point_discount_pct: 15,
      is_enabled: Number(settings?.is_enabled ?? 1) === 1,
    }
  }

  return NextResponse.json({ success: true, healthCard, loyalty })
}
