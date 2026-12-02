import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const fromDate = searchParams.get('fromDate')
  const toDate = searchParams.get('toDate')
  if (!fromDate || !toDate) {
    return NextResponse.json({ success: false, message: 'fromDate and toDate required' }, { status: 400 })
  }

  const listLimit = Math.min(500, Math.max(1, parseInt(searchParams.get('listLimit') ?? '500', 10) || 500))
  const detailLimit = Math.min(3000, Math.max(1, parseInt(searchParams.get('detailLimit') ?? '3000', 10) || 3000))

  try {
    const [stats, patientList, statsCompare, areas, depts, detailedAdmissions] = await Promise.all([
      prisma.$queryRawUnsafe<{
        total_patients: number; from_opd: number; insured: number; female: number; male: number
      }[]>(
        `SELECT COUNT(*)::int AS total_patients,
                COUNT(*) FILTER (WHERE "OPD" = 'Y')::int AS from_opd,
                COUNT(*) FILTER (WHERE "Company" = 'Y')::int AS insured,
                COUNT(*) FILTER (WHERE "Sex" = 'F')::int AS female,
                COUNT(*) FILTER (WHERE "Sex" = 'M')::int AS male
         FROM admition
         WHERE CAST("AdmitionDate" AS date) BETWEEN $1::date AND $2::date
           AND "hospital_id" = $3::integer`,
        fromDate,
        toDate,
        session.hospitalId
      ),
      prisma.$queryRawUnsafe(
        `SELECT "AdmitionNo", "PatientName", "AdmitionDate", "PhoneNo"
         FROM admition
         WHERE CAST("AdmitionDate" AS date) BETWEEN $1::date AND $2::date
           AND "hospital_id" = $3::integer
         ORDER BY "AdmitionDate" DESC
         LIMIT $4`,
        fromDate,
        toDate,
        session.hospitalId,
        listLimit
      ),
      prisma.$queryRawUnsafe<{
        today: number; yesterday: number; this_month: number; last_month: number; this_year: number; last_year: number
      }[]>(
        `SELECT
           COUNT(*) FILTER (WHERE "AdmitionDate" >= CURRENT_DATE AND "AdmitionDate" < CURRENT_DATE + INTERVAL '1 day')::int AS today,
           COUNT(*) FILTER (WHERE "AdmitionDate" >= CURRENT_DATE - INTERVAL '1 day' AND "AdmitionDate" < CURRENT_DATE)::int AS yesterday,
           COUNT(*) FILTER (WHERE "AdmitionDate" >= date_trunc('month', CURRENT_DATE))::int AS this_month,
           COUNT(*) FILTER (WHERE "AdmitionDate" >= date_trunc('month', CURRENT_DATE - INTERVAL '1 month') AND "AdmitionDate" < date_trunc('month', CURRENT_DATE))::int AS last_month,
           COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM "AdmitionDate") = EXTRACT(YEAR FROM CURRENT_DATE))::int AS this_year,
           COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM "AdmitionDate") = EXTRACT(YEAR FROM CURRENT_DATE) - 1)::int AS last_year
         FROM admition
         WHERE "hospital_id" = $1::integer`,
        session.hospitalId
      ),
      prisma.$queryRawUnsafe(
        `SELECT a."Area", COUNT(*)::int AS total_patients
         FROM admition ad
         JOIN area a ON ad."AreaId" = a."AreaId"
         WHERE CAST(ad."AdmitionDate" AS date) BETWEEN $1::date AND $2::date
           AND ad."hospital_id" = $3::integer
         GROUP BY a."Area"
         ORDER BY total_patients DESC
         LIMIT 5`,
        fromDate,
        toDate,
        session.hospitalId
      ),
      prisma.$queryRawUnsafe(
        `SELECT d."Department", COUNT(*)::int AS total_patients,
                COALESCE(SUM(COALESCE(pay.amt, 0)), 0)::float8 AS total_amount
         FROM admition a
         INNER JOIN departmentindoor d ON a."DepartmentId" = d."DepartmentId" AND d."hospital_id" = $3::integer
         LEFT JOIN LATERAL (
           -- Payments received for the admission, matched the same way the
           -- Final Bill matches advances: by admission id or admission number.
           SELECT SUM(im."Amount")::float8 AS amt
           FROM indoormoneyreecipt im
           WHERE im."hospital_id" = $3::integer
             AND (im."RefferenceId" = a."AdmitionId" OR im."RefferenceId" = a."AdmitionNo")
         ) pay ON true
         WHERE CAST(a."AdmitionDate" AS date) BETWEEN $1::date AND $2::date
           AND a."hospital_id" = $3::integer
         GROUP BY d."Department"
         ORDER BY total_patients DESC
         LIMIT 5`,
        fromDate,
        toDate,
        session.hospitalId
      ),
      prisma.$queryRawUnsafe(
        `SELECT a."AdmitionId", a."AdmitionNo", a."PatientName", a."AdmitionDate", a."PhoneNo",
                a."Add1", a."Add2", a."Add3", a."MEXECUTIVE", a."Status", a."Company",
                COALESCE(mx."MExecutive", 'DIRECT')::varchar AS "MExecutiveName",
                COALESCE(d."Department", '')::varchar AS "DepartmentName",
                COALESCE(doc."Doctor", '')::varchar AS "DoctorName"
         FROM admition a
         LEFT JOIN mexecutive mx ON a."MEXECUTIVE" = mx."MExecutiveId" AND mx."hospital_id" = $3::integer
         LEFT JOIN department d ON a."DepartmentId" = d."DepartmentId" AND d."hospital_id" = $3::integer
         LEFT JOIN doctormaster doc ON a."UCDoctor1Id" = doc."DoctorId" AND doc."hospital_id" = $3::integer
         WHERE CAST(a."AdmitionDate" AS date) BETWEEN $1::date AND $2::date
           AND a."hospital_id" = $3::integer
         ORDER BY COALESCE(mx."MExecutive", 'DIRECT') ASC, a."AdmitionDate" ASC
         LIMIT $4`,
        fromDate,
        toDate,
        session.hospitalId,
        detailLimit
      ),
    ])

    const s = stats[0] ?? { total_patients: 0, from_opd: 0, insured: 0, female: 0, male: 0 }
    const sc = statsCompare[0] ?? { today: 0, yesterday: 0, this_month: 0, last_month: 0, this_year: 0, last_year: 0 }

    return NextResponse.json({
      success: true,
      data: {
        totalPatients: s.total_patients,
        totalOpd: s.from_opd,
        insured: s.insured,
        totalFemale: s.female,
        totalMale: s.male,
        patientList: patientList ?? [],
        statsCompare: sc,
        areas: areas ?? [],
        depts: depts ?? [],
        detailedAdmissions: detailedAdmissions ?? [],
      },
    })
  } catch (e) {
    console.error('ipd-dashboard error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}