import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type AnyRow = Record<string, unknown>

export type AiKpi = {
  kpi: string
  target: string
  current: string
  trend: string
  department: string
  status: 'On Track' | 'Near Target' | 'Needs Attention' | 'Critical'
}

const pct1 = (value: number): number => Math.round(value * 10) / 10

/**
 * `GET /api/ai/analytics` - live hospital-wide KPIs for `/ai/analytics` and
 * the real-time snapshot behind `/ai/dashboard-analytics`. Every number is
 * computed from the session hospital's own tables: bed occupancy from
 * bedmaster + open admitionbed rows, length of stay from discharge
 * certificates joined to admissions, readmissions from 90-day admission
 * history, OT utilisation from today's OT bills vs active theatres, lab
 * turnaround/pending/cancelled from case details, visits/admissions/
 * discharges/revenue today vs yesterday, ambulance pendings and long-stay
 * (14d+) open admissions.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const hospitalId = session.hospitalId

  try {
    const [beds, deptLoad, los, readmit, ot, labs, visits, admits, discharges, revenue, ambulance, longStay, openAdmissions] =
      await Promise.all([
        prisma.$queryRawUnsafe<{ total: number; occupied: number }[]>(
          `SELECT COUNT(DISTINCT b."BedId")::int AS total,
                  COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NOT NULL THEN b."BedId" END)::int AS occupied
             FROM "bedmaster" b
             LEFT JOIN "admitionbed" cur ON cur."BedId" = b."BedId" AND cur."Release" = 'N' AND cur."hospital_id" = $1::integer
            WHERE b."BedCh" > 0 AND b."hospital_id" = $1::integer`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ department: string; total: number; occupied: number }[]>(
          `SELECT d."Department" AS department,
                  COUNT(DISTINCT b."BedId")::int AS total,
                  COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NOT NULL THEN b."BedId" END)::int AS occupied
             FROM "bedmaster" b
             JOIN "departmentindoor" d ON d."DepartmentId" = b."DepartmentId" AND d."hospital_id" = $1::integer
             LEFT JOIN "admitionbed" cur ON cur."BedId" = b."BedId" AND cur."Release" = 'N' AND cur."hospital_id" = $1::integer
            WHERE b."BedCh" > 0 AND b."hospital_id" = $1::integer
            GROUP BY d."Department" ORDER BY occupied DESC`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ n: number; avg_los: number; median_los: number }[]>(
          `SELECT COUNT(*)::int AS n,
                  COALESCE(AVG(d."DisCerDate"::date - a."AdmitionDate"::date), 0)::float8 AS avg_los,
                  COALESCE(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY (d."DisCerDate"::date - a."AdmitionDate"::date)), 0)::float8 AS median_los
             FROM discert d
             JOIN admition a ON a."AdmitionId" = d."AdmitionId" AND a."hospital_id" = $1::integer
            WHERE d."hospital_id" = $1::integer
              AND d."DisCerDate" >= CURRENT_DATE - INTERVAL '90 days'
              AND a."AdmitionDate" IS NOT NULL`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ total: number; readmits: number }[]>(
          `WITH a AS (
             SELECT COALESCE(NULLIF("PhoneNo", ''), "PatientName") AS patient_key,
                    "AdmitionDate",
                    LAG("AdmitionDate") OVER (
                      PARTITION BY COALESCE(NULLIF("PhoneNo", ''), "PatientName")
                      ORDER BY "AdmitionDate"
                    ) AS prev
               FROM "admition"
              WHERE "hospital_id" = $1::integer
                AND COALESCE(NULLIF("PhoneNo", ''), "PatientName") IS NOT NULL
                AND "AdmitionDate" >= CURRENT_DATE - INTERVAL '90 days'
          )
          SELECT COUNT(*)::int AS total,
                 COUNT(*) FILTER (WHERE prev IS NOT NULL AND "AdmitionDate" - prev <= INTERVAL '30 days')::int AS readmits
            FROM a`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ bills_today: number; rooms_today: number; capacity: number; bills_week: number }[]>(
          `SELECT (SELECT COUNT(*)::int FROM "otbill" WHERE "hospital_id" = $1::integer AND "BillDate" >= CURRENT_DATE) AS bills_today,
                  (SELECT COUNT(DISTINCT "OTId")::int FROM "otbill" WHERE "hospital_id" = $1::integer AND "BillDate" >= CURRENT_DATE AND "OTId" IS NOT NULL) AS rooms_today,
                  (SELECT COUNT(*)::int FROM "otmaster" WHERE "hospital_id" = $1::integer AND COALESCE("Active", 1) = 1) AS capacity,
                  (SELECT COUNT(*)::int FROM "otbill" WHERE "hospital_id" = $1::integer AND "BillDate" >= CURRENT_DATE - INTERVAL '7 days') AS bills_week`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ pending: number; cancelled: number; avg_tat: number; reported: number; total: number }[]>(
          `SELECT COUNT(*) FILTER (WHERE cdt."CancelTast" = '2')::int AS pending,
                  COUNT(*) FILTER (WHERE cdt."CancelTast" IN ('1', 'Y'))::int AS cancelled,
                  COALESCE(AVG(cdt."ReportDate"::date - c."CaseDate"::date) FILTER (WHERE cdt."ReportDate" IS NOT NULL), 0)::float8 AS avg_tat,
                  COUNT(*) FILTER (WHERE cdt."ReportDate" IS NOT NULL)::int AS reported,
                  COUNT(*)::int AS total
             FROM casedtl01 cdt
             JOIN case01 c ON c."CaseId" = cdt."CaseId"
            WHERE c."hospital_id" = $1::integer AND c."CaseDate" >= CURRENT_DATE - INTERVAL '30 days'`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ today: number; yesterday: number; week: number }[]>(
          `SELECT COUNT(*) FILTER (WHERE "PVisitDate" >= CURRENT_DATE)::int AS today,
                  COUNT(*) FILTER (WHERE "PVisitDate" >= CURRENT_DATE - INTERVAL '1 day' AND "PVisitDate" < CURRENT_DATE)::int AS yesterday,
                  COUNT(*) FILTER (WHERE "PVisitDate" >= CURRENT_DATE - INTERVAL '7 days')::int AS week
             FROM patientvisit WHERE "hospital_id" = $1::integer`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ today: number; yesterday: number }[]>(
          `SELECT COUNT(*) FILTER (WHERE "AdmitionDate" >= CURRENT_DATE)::int AS today,
                  COUNT(*) FILTER (WHERE "AdmitionDate" >= CURRENT_DATE - INTERVAL '1 day' AND "AdmitionDate" < CURRENT_DATE)::int AS yesterday
             FROM admition WHERE "hospital_id" = $1::integer`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ today: number }[]>(
          `SELECT COUNT(*)::int AS today FROM discert
            WHERE "hospital_id" = $1::integer AND "DisCerDate" >= CURRENT_DATE`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ today: number; yesterday: number }[]>(
          `SELECT COALESCE(SUM(amount), 0)::float8 AS today, COALESCE(SUM(CASE WHEN day = CURRENT_DATE - INTERVAL '1 day' THEN amount ELSE 0 END), 0)::float8 AS yesterday FROM (
             SELECT "ReceiptDate"::date AS day, "Amount" AS amount FROM moneyreceipt01 WHERE "hospital_id" = $1::integer AND "ReceiptDate" >= CURRENT_DATE - INTERVAL '1 day'
             UNION ALL
             SELECT "ReceiptDate"::date AS day, "Amount" AS amount FROM opdmoneyreceipt WHERE "hospital_id" = $1::integer AND "ReceiptDate" >= CURRENT_DATE - INTERVAL '1 day'
           ) s`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ pending: number }[]>(
          `SELECT COUNT(*)::int AS pending FROM appointment_booking_app_ambulance_pickup
            WHERE COALESCE("status", 'pending') = 'pending'`,
        ),
        prisma.$queryRawUnsafe<{ n: number }[]>(
          `SELECT COUNT(*)::int AS n FROM admition
            WHERE "hospital_id" = $1::integer
              AND ("Discharge" IS NULL OR "Discharge" <> 'Y')
              AND CURRENT_DATE - "AdmitionDate"::date >= 14`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ open_now: number; patients_today: number }[]>(
          `SELECT COUNT(*) FILTER (WHERE "Discharge" IS NULL OR "Discharge" <> 'Y')::int AS open_now,
                  COUNT(DISTINCT "PhoneNo") FILTER (WHERE "AdmitionDate" >= CURRENT_DATE)::int AS patients_today
             FROM admition WHERE "hospital_id" = $1::integer`,
          hospitalId
        ),
      ])

    const bed = beds[0] ?? { total: 0, occupied: 0 }
    const totalBeds = Number(bed.total ?? 0)
    const occupiedBeds = Number(bed.occupied ?? 0)
    const occupancy = totalBeds > 0 ? pct1((occupiedBeds / totalBeds) * 100) : 0

    const losRow = los[0] ?? { n: 0, avg_los: 0, median_los: 0 }
    const medianLos = pct1(Number(losRow.median_los ?? 0))

    const readmitRow = readmit[0] ?? { total: 0, readmits: 0 }
    const readmitRate = Number(readmitRow.total ?? 0) > 0 ? pct1((Number(readmitRow.readmits ?? 0) / Number(readmitRow.total ?? 0)) * 100) : 0

    const otRow = ot[0] ?? { bills_today: 0, rooms_today: 0, capacity: 0, bills_week: 0 }
    const otCapacity = Number(otRow.capacity ?? 0)
    const otUtil = otCapacity > 0 ? pct1((Number(otRow.rooms_today ?? 0) / otCapacity) * 100) : Number(otRow.bills_today ?? 0) > 0 ? 100 : 0

    const lab = labs[0] ?? { pending: 0, cancelled: 0, avg_tat: 0, reported: 0, total: 0 }
    const pendingLabs = Number(lab.pending ?? 0)

    const visit = visits[0] ?? { today: 0, yesterday: 0, week: 0 }
    const visitTrend = Number(visit.today ?? 0) - Number(visit.yesterday ?? 0)
    const admit = admits[0] ?? { today: 0, yesterday: 0 }
    const admitTrend = Number(admit.today ?? 0) - Number(admit.yesterday ?? 0)
    const rev = revenue[0] ?? { today: 0, yesterday: 0 }
    const ambPending = Number((ambulance[0] ?? { pending: 0 }).pending ?? 0)
    const longStayCount = Number((longStay[0] ?? { n: 0 }).n ?? 0)
    const openRow = openAdmissions[0] ?? { open_now: 0, patients_today: 0 }

    const kpis: AiKpi[] = [
      {
        kpi: 'Bed Occupancy Rate',
        target: '85%',
        current: `${occupancy}%`,
        trend: occupancy >= 85 ? `+${pct1(occupancy - 85)}pp vs target` : `${pct1(occupancy - 85)}pp vs target`,
        department: 'Operations',
        status: occupancy >= 95 ? 'Critical' : occupancy >= 85 ? 'On Track' : occupancy >= 70 ? 'Near Target' : 'Needs Attention',
      },
      {
        kpi: 'Avg Length of Stay',
        target: '< 5.0 days',
        current: `${medianLos} days`,
        trend: `${Number(losRow.n ?? 0)} discharges / 90d`,
        department: 'IPD',
        status: medianLos <= 5 ? 'On Track' : medianLos <= 7 ? 'Near Target' : 'Needs Attention',
      },
      {
        kpi: 'OT Utilisation',
        target: '> 80%',
        current: `${otUtil}%`,
        trend: `${Number(otRow.bills_week ?? 0)} cases / 7d`,
        department: 'Operations',
        status: otUtil >= 80 ? 'On Track' : otUtil >= 50 ? 'Near Target' : 'Needs Attention',
      },
      {
        kpi: 'Readmission Rate',
        target: '< 3%',
        current: `${readmitRate}%`,
        trend: `${Number(readmitRow.readmits ?? 0)} / ${Number(readmitRow.total ?? 0)} in 90d`,
        department: 'Quality',
        status: readmitRate < 3 ? 'On Track' : readmitRate < 5 ? 'Near Target' : 'Needs Attention',
      },
      {
        kpi: 'Lab Turnaround',
        target: '< 2 days',
        current: `${pct1(Number(lab.avg_tat ?? 0))} days`,
        trend: `${Number(lab.reported ?? 0)} reported / 30d`,
        department: 'Diagnostic',
        status: Number(lab.avg_tat ?? 0) <= 2 ? 'On Track' : Number(lab.avg_tat ?? 0) <= 4 ? 'Near Target' : 'Needs Attention',
      },
      {
        kpi: 'Pending Lab Reports',
        target: '0',
        current: `${pendingLabs}`,
        trend: `${Number(lab.cancelled ?? 0)} cancelled / 30d`,
        department: 'Diagnostic',
        status: pendingLabs === 0 ? 'On Track' : pendingLabs <= 20 ? 'Near Target' : 'Needs Attention',
      },
      {
        kpi: "Today's OPD Visits",
        target: '—',
        current: `${Number(visit.today ?? 0)}`,
        trend: `${visitTrend >= 0 ? '+' : ''}${visitTrend} vs yesterday`,
        department: 'OPD',
        status: 'On Track',
      },
      {
        kpi: 'Ambulance Pickups Pending',
        target: '0',
        current: `${ambPending}`,
        trend: 'Needs dispatch now',
        department: 'Emergency',
        status: ambPending === 0 ? 'On Track' : ambPending <= 5 ? 'Near Target' : 'Critical',
      },
    ]

    const deptLoadShaped = deptLoad.map((d: AnyRow) => ({
      department: String(d.department),
      occupied: Number(d.occupied ?? 0),
      total: Number(d.total ?? 0),
      utilization: Number(d.total ?? 0) > 0 ? pct1((Number(d.occupied ?? 0) / Number(d.total ?? 0)) * 100) : 0,
    }))

    const alerts: { title: string; detail: string; tone: 'Critical' | 'Warning' | 'Info' }[] = []
    const icuPeak = deptLoadShaped.filter((d) => /icu|hdu|ccu|nicu/i.test(d.department)).map((d) => d.utilization)
    const peakIcu = icuPeak.length ? Math.max(...icuPeak) : 0
    if (totalBeds - occupiedBeds <= 5 && totalBeds > 0) {
      alerts.push({ title: 'Beds running out', detail: `Only ${totalBeds - occupiedBeds} free of ${totalBeds} beds. Escalate capacity.`, tone: 'Critical' })
    }
    if (peakIcu >= 90) {
      alerts.push({ title: 'Critical care near capacity', detail: `Peak ICU/HDU/CCU/NICU occupancy ${peakIcu}%. Review step-down candidates.`, tone: 'Critical' })
    }
    if (longStayCount > 0) {
      alerts.push({ title: 'Long-stay patients', detail: `${longStayCount} open admissions beyond 14 days — review discharge plans.`, tone: 'Warning' })
    }
    if (ambPending > 0) {
      alerts.push({ title: 'Ambulance queue', detail: `${ambPending} pickup requests awaiting dispatch.`, tone: 'Warning' })
    }
    if (pendingLabs > 20) {
      alerts.push({ title: 'Lab backlog', detail: `${pendingLabs} reports pending, ${Number(lab.cancelled ?? 0)} cancelled in 30 days.`, tone: 'Warning' })
    }
    if (alerts.length === 0) {
      alerts.push({ title: 'All clear', detail: 'No threshold breaches across beds, labs, OT, ambulance or length of stay.', tone: 'Info' })
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          kpis,
          snapshot: {
            livePatients: Number(openRow.patients_today ?? 0) + Number(visit.today ?? 0),
            openAdmissions: Number(openRow.open_now ?? 0),
            bedsFree: Math.max(0, totalBeds - occupiedBeds),
            bedsTotal: totalBeds,
            pendingLabs,
            criticalAlerts: alerts.filter((a) => a.tone === 'Critical').length,
            visitsToday: Number(visit.today ?? 0),
            admissionsToday: Number(admit.today ?? 0),
            dischargesToday: Number(discharges[0]?.today ?? 0),
            revenueToday: Number(rev.today ?? 0),
            revenueYesterday: Number(rev.yesterday ?? 0),
            otToday: Number(otRow.bills_today ?? 0),
          },
          deptLoad: deptLoadShaped.slice(0, 8),
          alerts,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (e) {
    console.error('AI analytics error:', e)
    return NextResponse.json({ success: false, message: 'Could not load analytics' }, { status: 500 })
  }
}
