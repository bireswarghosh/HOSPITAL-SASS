import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * `GET /api/cards/outdoor-report?fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD`
 *
 * Cards & Loyalty privilege usage for the OPD report's "Cards & Loyalty
 * Privileges" tab. Two sources are merged into one chronological ledger:
 *
 * - `health_card_usage_logs` - every health-card benefit applied to a bill
 *   (written by `/api/v1/health-cards/apply-benefit`),
 * - `loyalty_ledger` rows of type `REDEEM` - points burnt against a bill.
 *
 * The legacy endpoint returned the same two sets already unioned; keeping the
 * shapes identical here means the report table/PDF/CSV render without special
 * cases. `department` is normalised to OPD / DIAGNOSTIC so the tab's source
 * filter works for both sources.
 */

type PrivilegeRecord = {
  id: string
  date: string | null
  bill_no: string | null
  patient_name: string | null
  phone_no: string | null
  type: 'HEALTH_CARD' | 'LOYALTY_POINTS'
  card_number: string | null
  plan_name: string | null
  department: string
  original_amount: number
  discount_amount: number
  payable_amount: number
  benefit_details: string | null
  served_by: string | null
}

function isoDate(value: string | null): string {
  const raw = String(value ?? '').trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : ''
}

/** OPD_OTHER_CHARGES / OPD_VISIT -> OPD, DIAGNOSTIC_OUTDOOR -> DIAGNOSTIC. */
function normaliseDepartment(raw: unknown): string {
  const value = String(raw ?? '').trim().toUpperCase()
  if (!value) return 'OPD'
  if (value.includes('DIAG')) return 'DIAGNOSTIC'
  if (value.includes('OPD')) return 'OPD'
  return value
}

const toNumber = (value: unknown): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const fromDate = isoDate(searchParams.get('fromDate') || searchParams.get('startDate'))
  const toDate = isoDate(searchParams.get('toDate') || searchParams.get('endDate'))
  if (!fromDate || !toDate) {
    return NextResponse.json(
      { success: false, message: 'fromDate and toDate are required' },
      { status: 400 }
    )
  }

  const hospitalId = tenant.hospitalId

  const [healthRows, loyaltyRows] = await Promise.all([
    prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT u.id, u."used_at" AS "date", u."bill_no", u."department",
              u."original_amount", u."discount_amount", u."payable_amount",
              u."benefit_details", u."served_by",
              hc."card_number", hc."primary_holder_name" AS "patient_name",
              hc."primary_phone_no" AS "phone_no", pl."plan_name"
       FROM "health_card_usage_logs" u
       JOIN "health_cards" hc ON hc.id = u."health_card_id"
       LEFT JOIN "health_card_plans" pl ON pl.id = hc."plan_id"
       WHERE u."hospital_id" = $1
         AND u."used_at" >= $2::date
         AND u."used_at" < ($3::date + INTERVAL '1 day')
       ORDER BY u."used_at" DESC`,
      hospitalId,
      fromDate,
      toDate
    ),
    prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT l.id, l."created_at" AS "date", l."bill_no", l."bill_source" AS "department",
              COALESCE(l."bill_amount", 0) AS "original_amount",
              COALESCE(l."discount_inr_applied", 0) AS "discount_amount",
              GREATEST(COALESCE(l."bill_amount", 0) - COALESCE(l."discount_inr_applied", 0), 0) AS "payable_amount",
              l."remarks" AS "benefit_details", l."created_by" AS "served_by",
              l."card_number", la."patient_name", la."phone_no",
              COALESCE(la."current_tier", 'SILVER') AS "plan_name",
              l."points"
       FROM "loyalty_ledger" l
       LEFT JOIN "loyalty_accounts" la ON la.id = l."loyalty_account_id"
       WHERE l."hospital_id" = $1
         AND l."transaction_type" = 'REDEEM'
         AND l."created_at" >= $2::date
         AND l."created_at" < ($3::date + INTERVAL '1 day')
       ORDER BY l."created_at" DESC`,
      hospitalId,
      fromDate,
      toDate
    ),
  ])

  const records: PrivilegeRecord[] = [
    ...healthRows.map((r) => ({
      id: `HC-${r.id}`,
      date: r.date ? new Date(String(r.date)).toISOString() : null,
      bill_no: r.bill_no ? String(r.bill_no) : null,
      patient_name: r.patient_name ? String(r.patient_name) : null,
      phone_no: r.phone_no ? String(r.phone_no) : null,
      type: 'HEALTH_CARD' as const,
      card_number: r.card_number ? String(r.card_number) : null,
      plan_name: r.plan_name ? String(r.plan_name) : null,
      department: normaliseDepartment(r.department),
      original_amount: toNumber(r.original_amount),
      discount_amount: toNumber(r.discount_amount),
      payable_amount: toNumber(r.payable_amount),
      benefit_details: r.benefit_details ? String(r.benefit_details) : null,
      served_by: r.served_by ? String(r.served_by) : null,
    })),
    ...loyaltyRows.map((r) => ({
      id: `LP-${r.id}`,
      date: r.date ? new Date(String(r.date)).toISOString() : null,
      bill_no: r.bill_no ? String(r.bill_no) : null,
      patient_name: r.patient_name ? String(r.patient_name) : null,
      phone_no: r.phone_no ? String(r.phone_no) : null,
      type: 'LOYALTY_POINTS' as const,
      card_number: r.card_number ? String(r.card_number) : null,
      plan_name: r.plan_name ? `${String(r.plan_name)}${Number(r.points) ? ` · ${Math.abs(Number(r.points))} pts` : ''}` : null,
      department: normaliseDepartment(r.department),
      original_amount: toNumber(r.original_amount),
      discount_amount: toNumber(r.discount_amount),
      payable_amount: toNumber(r.payable_amount),
      benefit_details: r.benefit_details ? String(r.benefit_details) : null,
      served_by: r.served_by ? String(r.served_by) : null,
    })),
  ]

  records.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))

  const totals = records.reduce(
    (acc, r) => {
      acc.totalOriginal += r.original_amount
      acc.totalDiscount += r.discount_amount
      acc.totalPaid += r.payable_amount
      if (r.type === 'HEALTH_CARD') acc.totalHealthCardDisc += r.discount_amount
      else acc.totalLoyaltyDisc += r.discount_amount
      return acc
    },
    {
      totalOriginal: 0,
      totalDiscount: 0,
      totalPaid: 0,
      totalHealthCardDisc: 0,
      totalLoyaltyDisc: 0,
    }
  )

  return NextResponse.json({
    success: true,
    records,
    total: records.length,
    totals,
    range: { fromDate, toDate },
  })
}
