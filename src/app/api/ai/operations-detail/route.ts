import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type AnyRow = Record<string, unknown>

const ICU_MATCH = `("Department" ILIKE '%ICU%' OR "Department" ILIKE '%HDU%' OR "Department" ILIKE '%CCU%' OR "Department" ILIKE '%NICU%')`

/**
 * `GET /api/ai/operations-detail?scope=ot|icu|ipd|opd|emergency` - live
 * operations boards for the AI analysis pages.
 *
 * OT lists recent OT bills with the patient, surgeon, anaesthetist and
 * theatre joined, plus today/week volume, theatre usage and top procedures.
 * ICU reports bed occupancy per critical-care department (ICU/HDU/CCU/NICU)
 * with the current patient census. IPD covers open admissions, today's
 * activity, department census, long-stay flags and recent admissions.
 * OPD covers visit volume, revenue, trends, top doctors/specialities and
 * recent visits. Emergency covers ambulance dispatch plus critical-care
 * intake over the last 7 days. Everything clinical is scoped to the session
 * hospital (ambulance pickups use the shared booking table, like the staff
 * pickup register).
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const hospitalId = session.hospitalId
  const scope = (request.nextUrl.searchParams.get('scope') ?? '').toLowerCase()
  if (scope !== 'ot' && scope !== 'icu' && scope !== 'ipd' && scope !== 'opd' && scope !== 'emergency' && scope !== 'billing' && scope !== 'finance') {
    return NextResponse.json({ success: false, message: 'scope must be ot, icu, ipd, opd, emergency, billing or finance' }, { status: 400 })
  }

  try {
    if (scope === 'ot') {
      const [procedures, today, week, rooms] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT ob."OtBillId" AS id, ob."OtBillNo" AS bill_no, ob."BillDate" AS date,
                  ob."OTType" AS procedure, ob."OTHr" AS hours, ob."OTMinit" AS minutes,
                  ob."PreOperativeDiagonistic" AS pre_diagnosis, ob."PostOperativeDiagonistic" AS post_diagnosis,
                  ob."Findings" AS findings, ob."TotalAmt" AS amount,
                  m."OtMaster" AS theatre, sg."Doctor" AS surgeon, an."Doctor" AS anaesthetist,
                  a."PatientName" AS patient, a."AdmitionId" AS admission_id, a."Age" AS age, a."Sex" AS gender
             FROM otbill ob
             LEFT JOIN "otmaster" m ON m."OtMasterId" = ob."OTId" AND m."hospital_id" = $1::integer
             LEFT JOIN doctormaster sg ON sg."DoctorId" = ob."SergonDocId"
             LEFT JOIN doctormaster an ON an."DoctorId" = ob."AnesthesiaDocId"
             LEFT JOIN admition a ON a."AdmitionId" = ob."AdmitionId" AND a."hospital_id" = $1::integer
            WHERE ob."hospital_id" = $1::integer AND ob."BillDate" >= CURRENT_DATE - INTERVAL '30 days'
            ORDER BY ob."BillDate" DESC NULLS LAST, ob."OtBillId" DESC
            LIMIT 100`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ n: number; mins: number }[]>(
          `SELECT COUNT(*)::int AS n,
                  COALESCE(SUM(COALESCE("OTHr", 0) * 60 + COALESCE("OTMinit", 0)), 0)::int AS mins
             FROM otbill WHERE "hospital_id" = $1::integer AND "BillDate" >= CURRENT_DATE`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ n: number; mins: number }[]>(
          `SELECT COUNT(*)::int AS n,
                  COALESCE(SUM(COALESCE("OTHr", 0) * 60 + COALESCE("OTMinit", 0)), 0)::int AS mins
             FROM otbill WHERE "hospital_id" = $1::integer AND "BillDate" >= CURRENT_DATE - INTERVAL '7 days'`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ rooms: number; capacity: number }[]>(
          `SELECT COUNT(DISTINCT "OTId")::int AS rooms,
                  (SELECT COUNT(*)::int FROM "otmaster" WHERE "hospital_id" = $1::integer AND COALESCE("Active", 1) = 1) AS capacity
             FROM otbill WHERE "hospital_id" = $1::integer AND "BillDate" >= CURRENT_DATE AND "OTId" IS NOT NULL`,
          hospitalId
        ),
      ])

      const byProcedure = new Map<string, number>()
      for (const p of procedures) {
        const key = String(p.procedure ?? 'Unspecified procedure')
        byProcedure.set(key, (byProcedure.get(key) ?? 0) + 1)
      }
      const topProcedures = [...byProcedure.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)

      return NextResponse.json(
        {
          success: true,
          data: {
            procedures,
            stats: {
              today: Number(today[0]?.n ?? 0),
              todayMinutes: Number(today[0]?.mins ?? 0),
              week: Number(week[0]?.n ?? 0),
              weekMinutes: Number(week[0]?.mins ?? 0),
              roomsToday: Number(rooms[0]?.rooms ?? 0),
              roomCapacity: Number(rooms[0]?.capacity ?? 0),
            },
            topProcedures,
          },
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const [units, census] = await Promise.all([
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT d."Department" AS department,
                COUNT(DISTINCT b."BedId")::int AS total,
                COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NOT NULL THEN b."BedId" END)::int AS occupied,
                COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NULL THEN b."BedId" END)::int AS vacant
           FROM "bedmaster" b
           JOIN "departmentindoor" d ON d."DepartmentId" = b."DepartmentId" AND d."hospital_id" = $1::integer
           LEFT JOIN "admitionbed" cur ON cur."BedId" = b."BedId" AND cur."Release" = 'N' AND cur."hospital_id" = $1::integer
          WHERE b."BedCh" > 0 AND b."hospital_id" = $1::integer AND ${ICU_MATCH.replaceAll('"Department"', 'd."Department"')}
          GROUP BY d."Department" ORDER BY d."Department" ASC`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT a."PatientName" AS patient, a."AdmitionId" AS admission_id, a."AdmitionDate" AS admitted,
                a."Age" AS age, a."Sex" AS gender, b."Bed" AS bed, d."Department" AS department,
                dm."Doctor" AS doctor,
                (CURRENT_DATE - a."AdmitionDate"::date)::int AS days
           FROM admition a
           JOIN "departmentindoor" d ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = $1::integer
           LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = $1::integer
           LEFT JOIN doctormaster dm ON dm."DoctorId" = a."UCDoctor1Id"
          WHERE a."hospital_id" = $1::integer
            AND (a."Discharge" IS NULL OR a."Discharge" <> 'Y')
            AND ${ICU_MATCH.replaceAll('"Department"', 'd."Department"')}
          ORDER BY a."AdmitionDate" ASC NULLS LAST
          LIMIT 500`,
        hospitalId
      ),
    ])

    const total = units.reduce((sum, u) => sum + Number(u.total ?? 0), 0)
    const occupied = units.reduce((sum, u) => sum + Number(u.occupied ?? 0), 0)

    if (scope === 'icu') {
      return NextResponse.json(
        {
          success: true,
          data: {
            units: units.map((u) => ({
              department: String(u.department),
              total: Number(u.total ?? 0),
              occupied: Number(u.occupied ?? 0),
              vacant: Number(u.vacant ?? 0),
              utilization: Number(u.total ?? 0) > 0 ? Math.round((Number(u.occupied ?? 0) / Number(u.total ?? 0)) * 1000) / 10 : 0,
            })),
            census,
            stats: {
              total,
              occupied,
              vacant: Math.max(0, total - occupied),
              patients: census.length,
            },
          },
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    if (scope === 'ipd') {
      const [counts, deptCensus, recent, longStay] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(*) FILTER (WHERE a."Discharge" IS NULL OR a."Discharge" <> 'Y')::int AS open_now,
                  COUNT(*) FILTER (WHERE a."AdmitionDate" >= CURRENT_DATE)::int AS admitted_today,
                  COUNT(*) FILTER (WHERE a."AdmitionDate" >= CURRENT_DATE - INTERVAL '7 days')::int AS admitted_week,
                  COALESCE(AVG(CURRENT_DATE - a."AdmitionDate"::date) FILTER (WHERE a."Discharge" IS NULL OR a."Discharge" <> 'Y'), 0)::float8 AS avg_stay
             FROM admition a WHERE a."hospital_id" = $1::integer`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COALESCE(d."Department", 'Unassigned') AS department,
                  COUNT(*)::int AS open_count,
                  COALESCE(AVG(CURRENT_DATE - a."AdmitionDate"::date), 0)::float8 AS avg_days
             FROM admition a
             LEFT JOIN "departmentindoor" d ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = $1::integer
            WHERE a."hospital_id" = $1::integer AND (a."Discharge" IS NULL OR a."Discharge" <> 'Y')
            GROUP BY 1 ORDER BY open_count DESC`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT a."PatientName" AS patient, a."AdmitionId" AS admission_id, a."AdmitionNo" AS admission_no,
                  a."AdmitionDate" AS admitted, a."AdmitionTime" AS time, a."Age" AS age, a."Sex" AS gender,
                  a."PhoneNo" AS phone, COALESCE(d."Department", '—') AS department,
                  COALESCE(b."Bed", '—') AS bed, COALESCE(dm."Doctor", '—') AS doctor,
                  COALESCE(a."Status", '—') AS status,
                  (CURRENT_DATE - a."AdmitionDate"::date)::int AS days
             FROM admition a
             LEFT JOIN "departmentindoor" d ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = $1::integer
             LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = $1::integer
             LEFT JOIN doctormaster dm ON dm."DoctorId" = a."UCDoctor1Id"
            WHERE a."hospital_id" = $1::integer
            ORDER BY a."AdmitionDate" DESC NULLS LAST, a."AdmitionId" DESC
            LIMIT 100`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT a."PatientName" AS patient, a."AdmitionId" AS admission_id,
                  COALESCE(d."Department", '—') AS department, COALESCE(b."Bed", '—') AS bed,
                  (CURRENT_DATE - a."AdmitionDate"::date)::int AS days
             FROM admition a
             LEFT JOIN "departmentindoor" d ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = $1::integer
             LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = $1::integer
            WHERE a."hospital_id" = $1::integer
              AND (a."Discharge" IS NULL OR a."Discharge" <> 'Y')
              AND CURRENT_DATE - a."AdmitionDate"::date >= 14
            ORDER BY days DESC LIMIT 10`,
          hospitalId
        ),
      ])
      const c = counts[0] ?? {}
      return NextResponse.json(
        {
          success: true,
          data: {
            stats: {
              open: Number(c.open_now ?? 0),
              admittedToday: Number(c.admitted_today ?? 0),
              admittedWeek: Number(c.admitted_week ?? 0),
              avgStay: Math.round(Number(c.avg_stay ?? 0) * 10) / 10,
            },
            departments: deptCensus.map((d) => ({
              department: String(d.department),
              open: Number(d.open_count ?? 0),
              avgDays: Math.round(Number(d.avg_days ?? 0) * 10) / 10,
            })),
            recent,
            longStay,
          },
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    if (scope === 'opd') {
      const [counts, trend, topDoctors, topSpecialities, recent] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(*) FILTER (WHERE pv."PVisitDate" >= CURRENT_DATE)::int AS today,
                  COUNT(*) FILTER (WHERE pv."PVisitDate" >= CURRENT_DATE - INTERVAL '7 days')::int AS week,
                  COALESCE(SUM(pv."FinalRecAmt") FILTER (WHERE pv."PVisitDate" >= CURRENT_DATE), 0)::float8 AS revenue_today,
                  COUNT(DISTINCT pv."RegistrationId") FILTER (WHERE pv."PVisitDate" >= CURRENT_DATE)::int AS patients_today
             FROM patientvisit pv WHERE pv."hospital_id" = $1::integer`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT pv."PVisitDate"::date AS day, COUNT(*)::int AS visits
             FROM patientvisit pv WHERE pv."hospital_id" = $1::integer
               AND pv."PVisitDate" >= CURRENT_DATE - INTERVAL '13 days'
             GROUP BY 1 ORDER BY 1`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COALESCE(dm."Doctor", 'Unassigned') AS name, COUNT(*)::int AS visits
             FROM patientvisit pv
             LEFT JOIN doctormaster dm ON dm."DoctorId" = pv."DoctorId"
            WHERE pv."hospital_id" = $1::integer AND pv."PVisitDate" >= CURRENT_DATE - INTERVAL '7 days'
            GROUP BY 1 ORDER BY visits DESC LIMIT 5`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COALESCE(sp."Speciality", 'General') AS name, COUNT(*)::int AS visits
             FROM patientvisit pv
             LEFT JOIN speciality sp ON sp."SpecialityId" = pv."SpecialityId"
            WHERE pv."hospital_id" = $1::integer AND pv."PVisitDate" >= CURRENT_DATE - INTERVAL '7 days'
            GROUP BY 1 ORDER BY visits DESC LIMIT 5`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT pv."PVisitDate" AS date, pv."vTime" AS time, pv."Rate" AS rate,
                  COALESCE(pv."CancelYN"::text, 'N') AS cancelled,
                  pr."PatientName" AS patient, pr."PhoneNo" AS phone, pr."RegistrationNo" AS reg_no,
                  COALESCE(sp."Speciality", '—') AS speciality, COALESCE(dm."Doctor", '—') AS doctor,
                  COALESCE(vt."VisitType", '—') AS visit_type
             FROM patientvisit pv
             LEFT JOIN patientregistration pr ON pr."RegistrationId" = pv."RegistrationId" AND pr."hospital_id" = $1::integer
             LEFT JOIN speciality sp ON sp."SpecialityId" = pv."SpecialityId"
             LEFT JOIN doctormaster dm ON dm."DoctorId" = pv."DoctorId"
             LEFT JOIN visittype vt ON vt."VisitTypeId" = pv."VisitTypeId"
            WHERE pv."hospital_id" = $1::integer
            ORDER BY pv."PVisitDate" DESC NULLS LAST, pv."PVisitId" DESC
            LIMIT 100`,
          hospitalId
        ),
      ])
      const s = counts[0] ?? {}
      return NextResponse.json(
        {
          success: true,
          data: {
            stats: {
              today: Number(s.today ?? 0),
              week: Number(s.week ?? 0),
              revenueToday: Number(s.revenue_today ?? 0),
              patientsToday: Number(s.patients_today ?? 0),
            },
            trend: trend.map((t) => ({ day: String(t.day).slice(0, 10), visits: Number(t.visits ?? 0) })),
            topDoctors: topDoctors.map((d) => ({ name: String(d.name), visits: Number(d.visits ?? 0) })),
            topSpecialities: topSpecialities.map((d) => ({ name: String(d.name), visits: Number(d.visits ?? 0) })),
            recent,
          },
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    // scope === 'emergency'
    const [pickupStats, pickups, criticalIntake] = await Promise.all([
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE COALESCE("status", 'pending') = 'pending')::int AS pending,
                COUNT(*) FILTER (WHERE "createdAt" >= CURRENT_DATE)::int AS today,
                COUNT(*) FILTER (WHERE COALESCE("status", '') IN ('completed', 'Completed', 'COMPLETED'))::int AS completed,
                COUNT(*) FILTER (WHERE COALESCE("status", '') IN ('confirmed', 'accepted', 'in_transit'))::int AS active
           FROM appointment_booking_app_ambulance_pickup`,
      ),
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT p."id", p."name", p."phone_number" AS phone, p."pickup_area", p."destination_area",
                p."status", p."createdAt" AS created_at, p."fare_amount" AS fare,
                COALESCE(a."name", '—') AS ambulance, COALESCE(p."driver_name", '—') AS driver,
                COALESCE(p."vehicle_number", '—') AS vehicle
           FROM appointment_booking_app_ambulance_pickup p
           LEFT JOIN appointment_booking_app_ambulance a ON a."id" = p."ambulance_id"
          ORDER BY p."id" DESC LIMIT 100`,
      ),
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT a."PatientName" AS patient, a."AdmitionId" AS admission_id, a."AdmitionDate" AS admitted,
                COALESCE(d."Department", '—') AS department, COALESCE(b."Bed", '—') AS bed,
                COALESCE(dm."Doctor", '—') AS doctor
           FROM admition a
           JOIN "departmentindoor" d ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = $1::integer
           LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = $1::integer
           LEFT JOIN doctormaster dm ON dm."DoctorId" = a."UCDoctor1Id"
          WHERE a."hospital_id" = $1::integer
            AND a."AdmitionDate" >= CURRENT_DATE - INTERVAL '7 days'
            AND ${ICU_MATCH.replaceAll('"Department"', 'd."Department"')}
          ORDER BY a."AdmitionDate" DESC NULLS LAST LIMIT 25`,
        hospitalId
      ),
    ])
    const ps = pickupStats[0] ?? {}
    if (scope === 'emergency') {
      return NextResponse.json(
        {
          success: true,
          data: {
            stats: {
              total: Number(ps.total ?? 0),
              pending: Number(ps.pending ?? 0),
              today: Number(ps.today ?? 0),
              completed: Number(ps.completed ?? 0),
              active: Number(ps.active ?? 0),
            },
            pickups,
            criticalIntake,
          },
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    if (scope === 'billing') {
      const [statsRows, dues, receipts, companies] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT
             ((SELECT COALESCE(SUM("Amount"), 0) FROM moneyreceipt01 WHERE "hospital_id" = $1::integer AND "ReceiptDate"::date = CURRENT_DATE)
              + (SELECT COALESCE(SUM("Amount"), 0) FROM opdmoneyreceipt WHERE "hospital_id" = $1::integer AND "ReceiptDate"::date = CURRENT_DATE))::float8 AS collected_today,
             ((SELECT COALESCE(SUM("Amount"), 0) FROM moneyreceipt01 WHERE "hospital_id" = $1::integer AND "ReceiptDate"::date >= CURRENT_DATE - INTERVAL '7 days')
              + (SELECT COALESCE(SUM("Amount"), 0) FROM opdmoneyreceipt WHERE "hospital_id" = $1::integer AND "ReceiptDate"::date >= CURRENT_DATE - INTERVAL '7 days'))::float8 AS collected_week,
             ((SELECT COALESCE(SUM("BalanceAmt"), 0) FROM moneyreceipt01 WHERE "hospital_id" = $1::integer AND "BalanceAmt" > 0)
              + (SELECT COALESCE(SUM("BalanceAmt"), 0) FROM opdmoneyreceipt WHERE "hospital_id" = $1::integer AND "BalanceAmt" > 0))::float8 AS outstanding,
             (SELECT COUNT(*)::int FROM duebillmst WHERE "hospital_id" = $1::integer) AS due_count,
             (SELECT COALESCE(SUM("BillAmt"), 0)::float8 FROM duebillmst WHERE "hospital_id" = $1::integer) AS due_amount`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT "OldBillNo" AS bill_no, "BillDate" AS date, "PatientName" AS patient,
                  "AdmissionNo" AS admission, "BillAmt" AS amount, "Remarks" AS remarks
             FROM duebillmst WHERE "hospital_id" = $1::integer
             ORDER BY "BillDate" DESC NULLS LAST LIMIT 50`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT * FROM (
             SELECT 'IPD' AS stream, "ReceiptNo" AS receipt_no, "ReceiptDate" AS date,
                    "BillAmount" AS billed, "Amount" AS collected, "BalanceAmt" AS balance,
                    COALESCE(NULLIF("paymentMethods", ''), COALESCE(NULLIF("TypeofReceipt"::text, ''), '—')) AS mode,
                    COALESCE(NULLIF("CompName", ''), '—') AS company
               FROM moneyreceipt01 WHERE "hospital_id" = $1::integer
             UNION ALL
             SELECT 'OPD' AS stream, "ReceiptNo" AS receipt_no, "ReceiptDate" AS date,
                    "BillAmount" AS billed, "Amount" AS collected, "BalanceAmt" AS balance,
                    COALESCE(NULLIF("TypeofReceipt"::text, ''), '—') AS mode,
                    COALESCE(NULLIF("CompName", ''), '—') AS company
               FROM opdmoneyreceipt WHERE "hospital_id" = $1::integer
           ) s ORDER BY date DESC NULLS LAST LIMIT 50`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT company, COUNT(*)::int AS bills, COALESCE(SUM(balance), 0)::float8 AS outstanding FROM (
             SELECT COALESCE(NULLIF("CompName", ''), 'Self') AS company, "BalanceAmt" AS balance
               FROM moneyreceipt01 WHERE "hospital_id" = $1::integer AND "BalanceAmt" > 0
             UNION ALL
             SELECT COALESCE(NULLIF("CompName", ''), 'Self') AS company, "BalanceAmt" AS balance
               FROM opdmoneyreceipt WHERE "hospital_id" = $1::integer AND "BalanceAmt" > 0
           ) s GROUP BY 1 ORDER BY outstanding DESC LIMIT 10`,
          hospitalId
        ),
      ])
      const b = statsRows[0] ?? {}
      return NextResponse.json(
        {
          success: true,
          data: {
            stats: {
              collectedToday: Number(b.collected_today ?? 0),
              collectedWeek: Number(b.collected_week ?? 0),
              outstanding: Number(b.outstanding ?? 0),
              dueCount: Number(b.due_count ?? 0),
              dueAmount: Number(b.due_amount ?? 0),
            },
            dues,
            receipts: receipts.map((r) => ({ ...r, date: r.date })),
            companies,
          },
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    // scope === 'finance'
    const [opdTrend, diagTrend, ipdTrend, otTrend, monthCompare, outstanding] = await Promise.all([
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT pv."PVisitDate"::date AS day, COALESCE(SUM(pv."FinalRecAmt"), 0)::float8 AS collected,
                COALESCE(SUM(pv."TotAmount"), 0)::float8 AS billed
           FROM patientvisit pv WHERE pv."hospital_id" = $1::integer
             AND pv."PVisitDate" >= CURRENT_DATE - INTERVAL '29 days'
           GROUP BY 1 ORDER BY 1`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT c."CaseDate"::date AS day, COALESCE(SUM(c."ReceiptAmt"), 0)::float8 AS collected,
                COALESCE(SUM(c."Total"), 0)::float8 AS billed
           FROM case01 c WHERE c."hospital_id" = $1::integer
             AND c."CaseDate" >= CURRENT_DATE - INTERVAL '29 days'
           GROUP BY 1 ORDER BY 1`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT f."BillDate"::date AS day, COALESCE(SUM(f."ReciptAmt"), 0)::float8 AS collected,
                COALESCE(SUM(f."BillAmt"), 0)::float8 AS billed
           FROM finalbill f WHERE f."hospital_id" = $1::integer
             AND f."BillDate" >= CURRENT_DATE - INTERVAL '29 days'
           GROUP BY 1 ORDER BY 1`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT ob."BillDate"::date AS day, COALESCE(SUM(ob."TotalAmt"), 0)::float8 AS collected,
                COALESCE(SUM(ob."TotalAmt"), 0)::float8 AS billed
           FROM otbill ob WHERE ob."hospital_id" = $1::integer
             AND ob."BillDate" >= CURRENT_DATE - INTERVAL '29 days'
           GROUP BY 1 ORDER BY 1`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT stream, this_month, last_month FROM (
           SELECT 'OPD' AS stream,
             COALESCE(SUM(pv."FinalRecAmt") FILTER (WHERE date_trunc('month', pv."PVisitDate") = date_trunc('month', CURRENT_DATE)), 0)::float8 AS this_month,
             COALESCE(SUM(pv."FinalRecAmt") FILTER (WHERE date_trunc('month', pv."PVisitDate") = date_trunc('month', CURRENT_DATE - INTERVAL '1 month')), 0)::float8 AS last_month
             FROM patientvisit pv WHERE pv."hospital_id" = $1::integer
               AND pv."PVisitDate" >= date_trunc('month', CURRENT_DATE - INTERVAL '1 month')
         ) s
         UNION ALL
         SELECT 'Diagnostic' AS stream,
             COALESCE(SUM(c."ReceiptAmt") FILTER (WHERE date_trunc('month', c."CaseDate") = date_trunc('month', CURRENT_DATE)), 0)::float8,
             COALESCE(SUM(c."ReceiptAmt") FILTER (WHERE date_trunc('month', c."CaseDate") = date_trunc('month', CURRENT_DATE - INTERVAL '1 month')), 0)::float8
             FROM case01 c WHERE c."hospital_id" = $1::integer
               AND c."CaseDate" >= date_trunc('month', CURRENT_DATE - INTERVAL '1 month')
         UNION ALL
         SELECT 'IPD' AS stream,
             COALESCE(SUM(f."ReciptAmt") FILTER (WHERE date_trunc('month', f."BillDate") = date_trunc('month', CURRENT_DATE)), 0)::float8,
             COALESCE(SUM(f."ReciptAmt") FILTER (WHERE date_trunc('month', f."BillDate") = date_trunc('month', CURRENT_DATE - INTERVAL '1 month')), 0)::float8
             FROM finalbill f WHERE f."hospital_id" = $1::integer
               AND f."BillDate" >= date_trunc('month', CURRENT_DATE - INTERVAL '1 month')
         UNION ALL
         SELECT 'OT' AS stream,
             COALESCE(SUM(ob."TotalAmt") FILTER (WHERE date_trunc('month', ob."BillDate") = date_trunc('month', CURRENT_DATE)), 0)::float8,
             COALESCE(SUM(ob."TotalAmt") FILTER (WHERE date_trunc('month', ob."BillDate") = date_trunc('month', CURRENT_DATE - INTERVAL '1 month')), 0)::float8
             FROM otbill ob WHERE ob."hospital_id" = $1::integer
               AND ob."BillDate" >= date_trunc('month', CURRENT_DATE - INTERVAL '1 month')`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT
           (SELECT COALESCE(SUM("BalanceAmt"), 0)::float8 FROM moneyreceipt01 WHERE "hospital_id" = $1::integer AND "BalanceAmt" > 0)
           + (SELECT COALESCE(SUM("BalanceAmt"), 0)::float8 FROM opdmoneyreceipt WHERE "hospital_id" = $1::integer AND "BalanceAmt" > 0) AS receipt_balance,
           (SELECT COALESCE(SUM("Balance"), 0)::float8 FROM case01 WHERE "hospital_id" = $1::integer AND "Balance" > 0) AS diag_balance,
           (SELECT COALESCE(SUM("DueAmt"), 0)::float8 FROM patientvisit WHERE "hospital_id" = $1::integer AND "DueAmt" > 0) AS opd_due,
           (SELECT COALESCE(SUM("BillAmt" - "ReciptAmt"), 0)::float8 FROM finalbill WHERE "hospital_id" = $1::integer AND "BillAmt" > COALESCE("ReciptAmt", 0)) AS ipd_due`,
        hospitalId
      ),
    ])

    const dayKey = (value: unknown): string => {
      const d = value ? new Date(String(value)) : null
      if (!d || Number.isNaN(d.getTime())) return ''
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const days: string[] = []
    for (let i = 29; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      days.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    }
    const pick = (rows: AnyRow[], day: string, key: string): number => {
      const row = rows.find((r) => dayKey(r.day) === day)
      return Number(row?.[key] ?? 0)
    }
    const trend = days.map((day) => ({
      day,
      opd: pick(opdTrend, day, 'collected'),
      diagnostic: pick(diagTrend, day, 'collected'),
      ipd: pick(ipdTrend, day, 'collected'),
      ot: pick(otTrend, day, 'collected'),
    }))
    const streamTotal = (key: string): number =>
      trend.reduce((sum, t) => sum + Number((t as Record<string, unknown>)[key] ?? 0), 0)
    const billedTotal =
      opdTrend.reduce((s, r) => s + Number(r.billed ?? 0), 0) +
      diagTrend.reduce((s, r) => s + Number(r.billed ?? 0), 0) +
      ipdTrend.reduce((s, r) => s + Number(r.billed ?? 0), 0) +
      otTrend.reduce((s, r) => s + Number(r.billed ?? 0), 0)
    const collectedTotal = streamTotal('opd') + streamTotal('diagnostic') + streamTotal('ipd') + streamTotal('ot')
    const out = outstanding[0] ?? {}

    return NextResponse.json(
      {
        success: true,
        data: {
          stats: {
            collected30d: collectedTotal,
            billed30d: billedTotal,
            collectionRate: billedTotal > 0 ? Math.round((collectedTotal / billedTotal) * 1000) / 10 : 0,
            opd30d: streamTotal('opd'),
            diagnostic30d: streamTotal('diagnostic'),
            ipd30d: streamTotal('ipd'),
            ot30d: streamTotal('ot'),
          },
          trend,
          monthCompare: monthCompare.map((m) => ({
            stream: String(m.stream),
            thisMonth: Number(m.this_month ?? 0),
            lastMonth: Number(m.last_month ?? 0),
          })),
          outstanding: {
            receipts: Number(out.receipt_balance ?? 0),
            diagnostic: Number(out.diag_balance ?? 0),
            opd: Number(out.opd_due ?? 0),
            ipd: Number(out.ipd_due ?? 0),
          },
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (e) {
    console.error('AI operations detail error:', e)
    return NextResponse.json({ success: false, message: 'Could not load board data' }, { status: 500 })
  }
}
