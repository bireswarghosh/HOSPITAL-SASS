import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'

/**
 * `GET /api/saas-admin/reports/usage`
 *
 * Per-hospital feature usage over a date range. The four metrics map to real,
 * verified date columns on tenant tables (every table filtered below carries
 * `hospital_id` after migration 0010):
 *
 *   - patients  -> patientregistration.RegistrationDate
 *   - visits    -> patientvisit.PVisitDate
 *   - bills     -> finalbill.BillDate
 *   - estimates -> test_estimate.created_at
 *
 * With `hospitalId` set, a monthly series for that one hospital is returned
 * (for the detail screen); without it, a cross-hospital matrix. `from`/`to`
 * default to the last 90 days.
 */

type CountRow = { hospital_id: number; hospital: string; n: number }
type HospitalUsage = { hospital_id: number; hospital: string; patients: number; visits: number; bills: number; estimates: number }
type SeriesRow = { month: string; patients: number; visits: number; bills: number; estimates: number }

export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  const now = new Date()
  const defaultFrom = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const from = new Date(`${request.nextUrl.searchParams.get('from') ?? defaultFrom}T00:00:00`)
  const to = new Date(`${request.nextUrl.searchParams.get('to') ?? now.toISOString().slice(0, 10)}T23:59:59`)
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    return NextResponse.json({ success: false, message: 'Invalid date range' }, { status: 400 })
  }

  const hospitalParam = request.nextUrl.searchParams.get('hospitalId')
  const hospitalId = hospitalParam ? Number(hospitalParam) : null

  try {
    if (hospitalId && Number.isInteger(hospitalId)) {
      const rows = await prisma.$queryRawUnsafe<SeriesRow[]>(
        `WITH m AS (
            SELECT to_char(generate_series($1::date, $2::date, interval '1 month'), 'YYYY-MM') AS month
         )
         SELECT m.month,
                (SELECT COUNT(*)::int FROM patientregistration p WHERE p."hospital_id" = $3::integer
                   AND p."RegistrationDate" >= $1::timestamp AND p."RegistrationDate" <= $2::timestamp
                   AND to_char(p."RegistrationDate", 'YYYY-MM') = m.month) AS patients,
                (SELECT COUNT(*)::int FROM patientvisit p WHERE p."hospital_id" = $3::integer
                   AND p."PVisitDate" >= $1::timestamp AND p."PVisitDate" <= $2::timestamp
                   AND to_char(p."PVisitDate", 'YYYY-MM') = m.month) AS visits,
                (SELECT COUNT(*)::int FROM finalbill f WHERE f."hospital_id" = $3::integer
                   AND f."BillDate" >= $1::timestamp AND f."BillDate" <= $2::timestamp
                   AND to_char(f."BillDate", 'YYYY-MM') = m.month) AS bills,
                (SELECT COUNT(*)::int FROM test_estimate t WHERE t."hospital_id" = $3::integer
                   AND t."created_at" >= $1::timestamp AND t."created_at" <= $2::timestamp
                   AND to_char(t."created_at", 'YYYY-MM') = m.month) AS estimates
           FROM m ORDER BY m.month`,
        from,
        to,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: {
          hospitalId,
          series: rows.map((r) => ({
            month: r.month,
            patients: Number(r.patients),
            visits: Number(r.visits),
            bills: Number(r.bills),
            estimates: Number(r.estimates),
          })),
        },
      })
    }

    const [patients, visits, bills, estimates] = await Promise.all([
      prisma.$queryRawUnsafe<CountRow[]>(
        `SELECT p."hospital_id", h.hospital_name AS hospital, COUNT(*)::int AS n
           FROM patientregistration p JOIN hospital h ON h.hospital_id = p."hospital_id"
          WHERE p."RegistrationDate" BETWEEN $1::timestamp AND $2::timestamp
          GROUP BY p."hospital_id", h.hospital_name ORDER BY n DESC`,
        from,
        to
      ),
      prisma.$queryRawUnsafe<CountRow[]>(
        `SELECT p."hospital_id", h.hospital_name AS hospital, COUNT(*)::int AS n
           FROM patientvisit p JOIN hospital h ON h.hospital_id = p."hospital_id"
          WHERE p."PVisitDate" BETWEEN $1::timestamp AND $2::timestamp
          GROUP BY p."hospital_id", h.hospital_name ORDER BY n DESC`,
        from,
        to
      ),
      prisma.$queryRawUnsafe<CountRow[]>(
        `SELECT f."hospital_id", h.hospital_name AS hospital, COUNT(*)::int AS n
           FROM finalbill f JOIN hospital h ON h.hospital_id = f."hospital_id"
          WHERE f."BillDate" BETWEEN $1::timestamp AND $2::timestamp
          GROUP BY f."hospital_id", h.hospital_name ORDER BY n DESC`,
        from,
        to
      ),
      prisma.$queryRawUnsafe<CountRow[]>(
        `SELECT t."hospital_id", h.hospital_name AS hospital, COUNT(*)::int AS n
           FROM test_estimate t JOIN hospital h ON h.hospital_id = t."hospital_id"
          WHERE t."created_at" BETWEEN $1::timestamp AND $2::timestamp
          GROUP BY t."hospital_id", h.hospital_name ORDER BY n DESC`,
        from,
        to
      ),
    ])

    const byHospital = new Map<number, HospitalUsage>()
    for (const row of [...patients, ...visits, ...bills, ...estimates]) {
      const entry = byHospital.get(row.hospital_id) ?? {
        hospital_id: row.hospital_id,
        hospital: row.hospital,
        patients: 0,
        visits: 0,
        bills: 0,
        estimates: 0,
      }
      if (patients.find((p) => p.hospital_id === row.hospital_id)) entry.patients = patients.find((p) => p.hospital_id === row.hospital_id)!.n as number
      if (visits.find((v) => v.hospital_id === row.hospital_id)) entry.visits = visits.find((v) => v.hospital_id === row.hospital_id)!.n as number
      if (bills.find((b) => b.hospital_id === row.hospital_id)) entry.bills = bills.find((b) => b.hospital_id === row.hospital_id)!.n as number
      if (estimates.find((e) => e.hospital_id === row.hospital_id)) entry.estimates = estimates.find((e) => e.hospital_id === row.hospital_id)!.n as number
      byHospital.set(row.hospital_id, entry)
    }

    return NextResponse.json({
      success: true,
      data: { byHospital: [...byHospital.values()].sort((a, b) => b.patients + b.visits + b.bills - (a.patients + a.visits + a.bills)) },
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Report failed' },
      { status: 500 }
    )
  }
}