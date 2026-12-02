/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

function parseFreeTests(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v))
  if (typeof value !== 'string' || !value.trim()) return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : []
  } catch {
    return []
  }
}

/**
 * `GET /api/v1/health-cards/card/[card_number]` - full card details.
 *
 * `card_number` may be a card number, the primary phone number or the QR
 * token, matching the legacy `/health-cards/card/:identifier` endpoint. The
 * response flattens the plan benefits onto `card` (as production does) and
 * includes `members`, `renewals` and the latest 50 `usageLogs`.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ card_number: string }> }
) {
  try {
    const session = await getHospitalSession()
    if (!session) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }

    const { card_number: raw } = await params
    const identifier = decodeURIComponent(raw || '').trim()

    const card = await (prisma as any).health_cards.findFirst({
      where: {
        hospital_id: session.hospitalId,
        OR: [
          { card_number: identifier },
          { primary_phone_no: identifier },
          { card_qr_token: identifier },
        ],
      },
    })

    if (!card) {
      return NextResponse.json({ success: false, message: 'Health Card not found' }, { status: 404 })
    }

    const [plan, members, renewals, usageLogs] = await Promise.all([
      card.plan_id != null
        ? (prisma as any).health_card_plans.findFirst({
            where: { id: card.plan_id, hospital_id: session.hospitalId },
          })
        : null,
      (prisma as any).health_card_members.findMany({
        where: { health_card_id: card.id },
        orderBy: { id: 'asc' },
      }),
      (prisma as any).health_card_renewals.findMany({
        where: { health_card_id: card.id },
        orderBy: { id: 'desc' },
      }),
      (prisma as any).health_card_usage_logs.findMany({
        where: { health_card_id: card.id },
        orderBy: { id: 'desc' },
        take: 50,
      }),
    ])

    // Flatten plan fields onto the card, exactly like the legacy JOIN select.
    const flattened = {
      ...card,
      plan_name: plan?.plan_name ?? null,
      plan_code: plan?.plan_code ?? null,
      card_price: plan?.card_price ?? null,
      renewal_price: plan?.renewal_price ?? null,
      validity_months: plan?.validity_months ?? null,
      max_members_allowed: plan?.max_members_allowed ?? null,
      annual_coverage_limit: plan?.annual_coverage_limit ?? null,
      opd_discount_percent: plan?.opd_discount_percent ?? null,
      ipd_bed_discount_percent: plan?.ipd_bed_discount_percent ?? null,
      ipd_service_discount_percent: plan?.ipd_service_discount_percent ?? null,
      diagnostic_discount_percent: plan?.diagnostic_discount_percent ?? null,
      pharmacy_discount_percent: plan?.pharmacy_discount_percent ?? null,
      plan_free_visits: plan?.free_doctor_visits ?? null,
      free_tests_included: parseFreeTests(plan?.free_tests_included),
      plan: plan ?? null,
    }

    // Surface an expired card without mutating the stored row.
    if (new Date(card.expiry_date) < new Date() && card.status === 'ACTIVE') {
      flattened.status = 'EXPIRED'
    }

    return NextResponse.json({
      success: true,
      card: flattened,
      members: members ?? [],
      renewals: renewals ?? [],
      usageLogs: usageLogs ?? [],
    })
  } catch (error: any) {
    console.error('health-card detail error:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to fetch card details' },
      { status: 500 }
    )
  }
}
