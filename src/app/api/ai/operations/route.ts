import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type DeptRow = {
  DepartmentId: number
  Department: string
  total: number
  occupied: number
  vacant: number
}

type ReadmitRow = { total: number; readmits: number }
type OtRow = { bills: number; rooms: number; capacity: number }

function pct(part: number, total: number): number {
  if (!total) return 0
  return Math.round((part / total) * 1000) / 10
}

/**
 * GET /api/ai/operations
 *
 * Live Operations AI feed for the current hospital. Everything is computed
 * from the tenant database — no mock values:
 *  - bed occupancy from bedmaster + admitionbed open rows
 *  - OT utilisation from otbill today vs active otmaster rooms
 *  - discharge rate from discert (today, or 7-day average when today is empty)
 *  - readmission rate from admition rows in the last 90 days
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const hospitalId = session.hospitalId

  try {
    const [deptRows, dischargeRows, readmitRows, otRows] = await Promise.all([
      prisma.$queryRawUnsafe<DeptRow[]>(
        `SELECT d."DepartmentId", d."Department",
                COUNT(DISTINCT b."BedId")::int AS total,
                COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NOT NULL THEN b."BedId" END)::int AS occupied,
                COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NULL THEN b."BedId" END)::int AS vacant
           FROM "bedmaster" b
           JOIN "departmentindoor" d
             ON d."DepartmentId" = b."DepartmentId"
            AND d."hospital_id" = $1::integer
           LEFT JOIN "admitionbed" cur
             ON cur."BedId" = b."BedId"
            AND cur."Release" = 'N'
            AND cur."hospital_id" = $1::integer
          WHERE b."BedCh" > 0
            AND b."hospital_id" = $1::integer
          GROUP BY d."DepartmentId", d."Department"
          ORDER BY d."Department" ASC`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<{ today: number; last7: number }[]>(
        `SELECT
           COUNT(*) FILTER (WHERE "DisCerDate" >= CURRENT_DATE)::int AS today,
           COUNT(*) FILTER (WHERE "DisCerDate" >= CURRENT_DATE - INTERVAL '7 days')::int AS last7
         FROM "discert"
         WHERE "hospital_id" = $1::integer`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<ReadmitRow[]>(
        // PatientId is not consistently populated in this database (it resolves
        // to a single value), so readmissions are grouped by phone number, with
        // patient name as the fallback identifier.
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
                COUNT(*) FILTER (
                  WHERE prev IS NOT NULL
                    AND "AdmitionDate" - prev <= INTERVAL '30 days'
                )::int AS readmits
           FROM a`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<OtRow[]>(
        `SELECT
           (SELECT COUNT(*)::int FROM "otbill"
             WHERE "hospital_id" = $1::integer AND "BillDate" >= CURRENT_DATE) AS bills,
           (SELECT COUNT(DISTINCT "OTId")::int FROM "otbill"
             WHERE "hospital_id" = $1::integer AND "BillDate" >= CURRENT_DATE AND "OTId" IS NOT NULL) AS rooms,
           (SELECT COUNT(*)::int FROM "otmaster"
             WHERE "hospital_id" = $1::integer AND COALESCE("Active", 1) = 1) AS capacity`,
        hospitalId
      ),
    ])

    const totalBeds = deptRows.reduce((sum, row) => sum + Number(row.total), 0)
    const occupiedBeds = deptRows.reduce((sum, row) => sum + Number(row.occupied), 0)
    const vacantBeds = deptRows.reduce((sum, row) => sum + Number(row.vacant), 0)
    const bedUtilization = pct(occupiedBeds, totalBeds)

    const dischargesToday = Number(dischargeRows[0]?.today ?? 0)
    const discharges7 = Number(dischargeRows[0]?.last7 ?? 0)
    const dischargeRate = dischargesToday > 0 ? dischargesToday : Math.round((discharges7 / 7) * 10) / 10
    const dischargeBasis = dischargesToday > 0 ? 'today' : '7-day average'

    const readmitTotal = Number(readmitRows[0]?.total ?? 0)
    const readmits = Number(readmitRows[0]?.readmits ?? 0)
    const readmissionRate = pct(readmits, readmitTotal)

    const ot = otRows[0] ?? { bills: 0, rooms: 0, capacity: 0 }
    const otUtilization = Number(ot.capacity) > 0
      ? pct(Number(ot.rooms), Number(ot.capacity))
      : Number(ot.bills) > 0
        ? 100
        : 0

    const departments = deptRows.map((row) => {
      const total = Number(row.total)
      const occupied = Number(row.occupied)
      const utilization = pct(occupied, total)
      const status = utilization >= 90 ? 'Critical' : utilization >= 85 ? 'High' : utilization >= 70 ? 'Normal' : 'Low'
      const alerts = utilization >= 90 ? 2 : utilization >= 85 ? 1 : 0
      return {
        departmentId: Number(row.DepartmentId),
        department: row.Department,
        beds: total,
        occupied,
        vacant: Number(row.vacant),
        utilization,
        status,
        alerts,
      }
    })

    const alerts: { time: string; type: 'Critical' | 'Warning' | 'Info'; message: string; department: string }[] = []

    for (const dept of departments.filter((item) => item.utilization >= 90).slice(0, 3)) {
      alerts.push({
        time: 'Live',
        type: 'Critical',
        message: `${dept.department} is at ${dept.utilization}% occupancy (${dept.vacant} bed${dept.vacant === 1 ? '' : 's'} free). Review step-down or overflow.`,
        department: dept.department,
      })
    }
    if (vacantBeds <= 5 && totalBeds > 0) {
      alerts.push({
        time: 'Live',
        type: 'Critical',
        message: `Only ${vacantBeds} bed${vacantBeds === 1 ? '' : 's'} available across the hospital. Escalate capacity planning.`,
        department: 'Hospital',
      })
    }
    if (readmissionRate > 3.2) {
      alerts.push({
        time: 'Live',
        type: 'Warning',
        message: `30-day readmission rate is ${readmissionRate}% (${readmits}/${readmitTotal} admissions in 90 days). Review discharge follow-up.`,
        department: 'Quality',
      })
    }
    if (Number(ot.bills) > 0) {
      alerts.push({
        time: 'Live',
        type: 'Info',
        message: `${Number(ot.bills)} OT bill${Number(ot.bills) === 1 ? '' : 's'} recorded today across ${Number(ot.rooms)} room${Number(ot.rooms) === 1 ? '' : 's'}.`,
        department: 'OT',
      })
    }
    if (dischargesToday === 0 && discharges7 > 0) {
      alerts.push({
        time: 'Live',
        type: 'Info',
        message: `No discharges recorded today yet. 7-day average is ${(discharges7 / 7).toFixed(1)}/day.`,
        department: 'Wards',
      })
    }
    if (alerts.length === 0) {
      alerts.push({
        time: 'Live',
        type: 'Info',
        message: 'No operational exceptions detected from the current bed, OT, discharge and readmission data.',
        department: 'Hospital',
      })
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          generatedAt: new Date().toISOString(),
          stats: {
            bedUtilization,
            otUtilization,
            dischargeRate,
            dischargeBasis,
            readmissionRate,
            totalBeds,
            occupiedBeds,
            vacantBeds,
            dischargesToday,
            discharges7,
            readmits,
            readmitTotal,
            otBillsToday: Number(ot.bills),
            otRoomsToday: Number(ot.rooms),
            otCapacity: Number(ot.capacity),
          },
          departments,
          alerts,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('AI operations error:', error)
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Failed to load operations data' },
      { status: 500 }
    )
  }
}
