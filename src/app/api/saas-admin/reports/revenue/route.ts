import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'

/**
 * `GET /api/saas-admin/reports/revenue`
 *
 * Revenue from `subscription_payment` rows marked `paid` - the only signal that
 * money actually moved. `from`/`to` are inclusive ISO dates; without them the
 * default window is the last 12 months.
 *
 * Three cuts of the same ledger: a monthly series for the trend chart, revenue
 * by plan (which plans actually make money), and revenue by hospital (which
 * hospitals are paying). Decimal columns arrive as strings from the driver and
 * are re-typed to numbers on the way out.
 */

type Row = { month: string; amount: string; payments: number }

function monthKey(d: Date): string {
  const s = d.toISOString().slice(0, 7)
  return s
}

export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  const now = new Date()
  const defaultFrom = new Date(now.getFullYear(), now.getMonth() - 11, 1)
  const fromRaw = request.nextUrl.searchParams.get('from') ?? defaultFrom.toISOString().slice(0, 10)
  const toRaw = request.nextUrl.searchParams.get('to') ?? now.toISOString().slice(0, 10)
  const from = new Date(`${fromRaw}T00:00:00`)
  const to = new Date(`${toRaw}T23:59:59`)
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    return NextResponse.json({ success: false, message: 'Invalid date range' }, { status: 400 })
  }

  try {
    const [seriesRaw, byPlanRaw, byHospitalRaw] = await Promise.all([
      prisma.$queryRawUnsafe<Row[]>(
        `SELECT to_char(date_trunc('month', paid_at), 'YYYY-MM') AS month,
                SUM(amount)::text AS amount, COUNT(*)::int AS payments
           FROM subscription_payment
          WHERE status = 'paid' AND paid_at BETWEEN $1::timestamp AND $2::timestamp
          GROUP BY 1 ORDER BY 1`,
        from,
        to
      ),
      prisma.$queryRawUnsafe<{ plan: string; count: number; amount: string }[]>(
        `SELECT p.name AS plan, COUNT(*)::int AS count, SUM(sp.amount)::text AS amount
           FROM subscription_payment sp
           JOIN subscription s ON s.subscription_id = sp.subscription_id
           JOIN plan p ON p.plan_id = s.plan_id
          WHERE sp.status = 'paid' AND sp.paid_at BETWEEN $1::timestamp AND $2::timestamp
          GROUP BY p.name ORDER BY amount DESC`,
        from,
        to
      ),
      prisma.$queryRawUnsafe<{ hospital_id: number; hospital: string; count: number; amount: string }[]>(
        `SELECT h.hospital_id, h.hospital_name AS hospital, COUNT(*)::int AS count, SUM(sp.amount)::text AS amount
           FROM subscription_payment sp
           JOIN hospital h ON h.hospital_id = sp.hospital_id
          WHERE sp.status = 'paid' AND sp.paid_at BETWEEN $1::timestamp AND $2::timestamp
          GROUP BY h.hospital_id, h.hospital_name ORDER BY amount DESC`,
        from,
        to
      ),
    ])

    const series = seriesRaw.map((r) => ({ month: r.month, amount: Number(r.amount), payments: r.payments }))
    const byPlan = byPlanRaw.map((r) => ({ plan: r.plan, count: r.count, amount: Number(r.amount) }))
    const byHospital = byHospitalRaw.map((r) => ({ hospital_id: r.hospital_id, hospital: r.hospital, count: r.count, amount: Number(r.amount) }))

    const totals = {
      amount: series.reduce((a, m) => a + m.amount, 0),
      payments: series.reduce((a, m) => a + m.payments, 0),
      payingHospitals: byHospital.length,
    }

    // Backfill empty months in the window so the chart does not invent gaps.
    const start = new Date(`${fromRaw.slice(0, 7)}-01T00:00:00`)
    const end = new Date(`${toRaw.slice(0, 7)}-01T00:00:00`)
    const filled: typeof series = []
    const byMonth = new Map(series.map((s) => [s.month, s]))
    for (let d = start; d <= end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      const key = monthKey(d)
      filled.push(byMonth.get(key) ?? { month: key, amount: 0, payments: 0 })
    }

    return NextResponse.json({
      success: true,
      data: { series: filled, byPlan, byHospital, totals },
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Report failed' },
      { status: 500 }
    )
  }
}