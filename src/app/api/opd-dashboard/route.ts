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

  const limit = Math.min(3000, Math.max(1, parseInt(searchParams.get('limit') ?? '3000', 10) || 3000))

  try {
    const [records, totals, doctorCounts] = await Promise.all([
    prisma.$queryRawUnsafe(
      `SELECT pv."PVisitId", pv."RegistrationId", pv."PVisitDate", pv."FinalRecAmt",
              pr."PatientName", pr."PhoneNo",
              pr."Add1" AS "PatientAdd1", pr."Add2" AS "PatientAdd2", pr."Add3" AS "PatientAdd3",
              pr."Age", pr."AgeType", pr."Sex",
              dm."Doctor" AS "DoctorName", dm."DoctorId",
              sp."Speciality" AS "SpecialityName", pv."SpecialityId"
       FROM patientvisit pv
       LEFT JOIN patientregistration pr ON pv."RegistrationId" = pr."RegistrationId" AND pr."hospital_id" = $3::integer
       LEFT JOIN doctormaster dm ON pv."DoctorId" = dm."DoctorId" AND dm."hospital_id" = $3::integer
       LEFT JOIN speciality sp ON pv."SpecialityId" = sp."SpecialityId" AND sp."hospital_id" = $3::integer
       WHERE CAST(pv."PVisitDate" AS date) BETWEEN $1::date AND $2::date
         AND pv."hospital_id" = $3::integer
       ORDER BY pv."PVisitDate" DESC, pv."PVisitId" DESC
       LIMIT $4`,
      fromDate,
      toDate,
      session.hospitalId,
      limit
    ),
    prisma.$queryRawUnsafe<{ total: number; revenue: number }[]>(
      `SELECT COUNT(*)::int AS total, COALESCE(SUM(pv."FinalRecAmt"), 0)::float AS revenue
       FROM patientvisit pv
       WHERE CAST(pv."PVisitDate" AS date) BETWEEN $1::date AND $2::date
         AND pv."hospital_id" = $3::integer`,
      fromDate,
      toDate,
      session.hospitalId
    ),
    prisma.$queryRawUnsafe(
      `SELECT d."DoctorId", d."Doctor", COUNT(pv."PVisitId")::int AS total_patients
       FROM patientvisit pv
       LEFT JOIN doctormaster d ON pv."DoctorId" = d."DoctorId" AND d."hospital_id" = $3::integer
       WHERE CAST(pv."PVisitDate" AS date) BETWEEN $1::date AND $2::date
         AND pv."hospital_id" = $3::integer
       GROUP BY d."DoctorId", d."Doctor"
       ORDER BY total_patients DESC, d."Doctor" ASC`,
      fromDate,
      toDate,
      session.hospitalId
    ),
  ])

    return NextResponse.json({
      success: true,
      data: {
        records: records ?? [],
        totalVisits: totals[0]?.total ?? 0,
        totalRevenue: totals[0]?.revenue ?? 0,
        doctorCounts: doctorCounts ?? [],
      },
    })
  } catch (e) {
    console.error('opd-dashboard error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}