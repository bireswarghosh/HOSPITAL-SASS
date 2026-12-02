import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type IpdRow = {
  id: string
  name: string | null
  phone: string | null
  age: number | null
  gender: string | null
  department: string | null
  bed: string | null
  doctor: string | null
  admitted: Date | null
  status: string | null
}

type OpdRow = {
  id: string
  name: string | null
  phone: string | null
  age: number | null
  gender: string | null
  department: string | null
  doctor: string | null
  admitted: Date | null
  status: string | null
  regNo: string | null
}

type AppRow = {
  id: number
  fullName: string | null
  mobileNo: string | null
  email: string | null
  age: number | null
  gender: string | null
  status: string | null
  createdAt: Date | null
}

/**
 * GET /api/ai/patients?q=&source=all|ipd|opd|app&limit=
 *
 * Unified real patient search for the AI Copilot selector. IPD rows come from
 * active `admition` records; OPD rows come from `patientregistration`;
 * APP rows come from the Booking App (`appointment_booking_app_patient`,
 * which has no hospital column — same as the staff `/Patient-list` drawer).
 *
 * `limit` mirrors the broadcast audience pool: a number clamps to [1, 2000]
 * rows per source, `all` takes the 2000 cap. `totals` always carries the
 * un-capped per-source match counts so pickers can show "N of M".
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const sp = request.nextUrl.searchParams
  const q = (sp.get('q') ?? '').trim()
  const source = (sp.get('source') ?? 'all').toLowerCase()
  // Mirrors the broadcast audience pool (`limit=all` sweeps the whole tenant):
  // a number clamps to [1, 2000] rows per source, `all` takes the 2000 cap.
  const rawLimit = (sp.get('limit') ?? '').trim().toLowerCase()
  const limit = rawLimit === 'all' ? 2000 : Math.min(2000, Math.max(1, Number(rawLimit) || 30))

  try {
    const skipIpd = source === 'opd' || source === 'app'
    const skipOpd = source === 'ipd' || source === 'app'
    const ipdPromise = skipIpd
      ? Promise.resolve([] as IpdRow[])
      : prisma.$queryRawUnsafe<IpdRow[]>(
          `SELECT a."AdmitionId" AS id, a."PatientName" AS name, a."PhoneNo" AS phone,
                  a."Age" AS age, a."Sex" AS gender, d."Department" AS department,
                  b."Bed" AS bed, dm."Doctor" AS doctor, a."AdmitionDate" AS admitted,
                  a."Status" AS status
             FROM "admition" a
             LEFT JOIN "departmentindoor" d ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = $1::integer
             LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = $1::integer
             LEFT JOIN "doctormaster" dm ON dm."DoctorId" = a."UCDoctor1Id"
            WHERE a."hospital_id" = $1::integer
              AND (a."Discharge" IS NULL OR a."Discharge" <> 'Y')
              AND ($2::text = '' OR a."PatientName" ILIKE $3 OR a."PhoneNo" ILIKE $3 OR a."AdmitionId" ILIKE $3 OR a."AdmitionNo" ILIKE $3)
            ORDER BY a."AdmitionDate" DESC NULLS LAST
            LIMIT $4`,
          session.hospitalId,
          q,
          `%${q}%`,
          limit
        )

    const opdPromise = skipOpd
      ? Promise.resolve([] as OpdRow[])
      : prisma.$queryRawUnsafe<OpdRow[]>(
          `SELECT p."RegistrationId" AS id, p."PatientName" AS name, p."PhoneNo" AS phone,
                  p."Age" AS age, p."Sex" AS gender, sp."Speciality" AS department,
                  dm."Doctor" AS doctor, p."RegistrationDate" AS admitted, 'OPD' AS status,
                  p."RegistrationNo" AS "regNo"
             FROM "patientregistration" p
             LEFT JOIN "speciality" sp ON sp."SpecialityId" = p."SpecialityId"
             LEFT JOIN "doctormaster" dm ON dm."DoctorId" = p."DoctorId"
            WHERE p."hospital_id" = $1::integer
              AND ($2::text = '' OR p."PatientName" ILIKE $3 OR p."PhoneNo" ILIKE $3 OR p."RegistrationId" ILIKE $3 OR p."RegistrationNo" ILIKE $3)
            ORDER BY p."RegistrationDate" DESC NULLS LAST
            LIMIT $4`,
          session.hospitalId,
          q,
          `%${q}%`,
          limit
        )

    const skipApp = source === 'ipd' || source === 'opd'
    const [ipd, opd, appRows, ipdTotal, opdTotal, appTotal] = await Promise.all([
      ipdPromise,
      opdPromise,
      skipApp
        ? Promise.resolve([] as AppRow[])
        : prisma.appointment_booking_app_patient.findMany({
            where:
              q === ''
                ? undefined
                : {
                    OR: [
                      { fullName: { contains: q, mode: 'insensitive' } },
                      { mobileNo: { contains: q } },
                      { email: { contains: q, mode: 'insensitive' } },
                    ],
                  },
            orderBy: { id: 'desc' },
            take: limit,
            select: {
              id: true,
              fullName: true,
              mobileNo: true,
              email: true,
              age: true,
              gender: true,
              status: true,
              createdAt: true,
            },
          }),
      // Totals (same filters, no row cap) so pickers can show "N of M".
      prisma.$queryRawUnsafe<{ n: number }[]>(
        `SELECT COUNT(*)::int AS n FROM "admition" a
          WHERE a."hospital_id" = $1::integer
            AND (a."Discharge" IS NULL OR a."Discharge" <> 'Y')
            AND ($2::text = '' OR a."PatientName" ILIKE $3 OR a."PhoneNo" ILIKE $3 OR a."AdmitionId" ILIKE $3 OR a."AdmitionNo" ILIKE $3)`,
        session.hospitalId,
        q,
        `%${q}%`
      ).then((rows) => Number(rows[0]?.n ?? 0)),
      prisma.$queryRawUnsafe<{ n: number }[]>(
        `SELECT COUNT(*)::int AS n FROM "patientregistration" p
          WHERE p."hospital_id" = $1::integer
            AND ($2::text = '' OR p."PatientName" ILIKE $3 OR p."PhoneNo" ILIKE $3 OR p."RegistrationId" ILIKE $3 OR p."RegistrationNo" ILIKE $3)`,
        session.hospitalId,
        q,
        `%${q}%`
      ).then((rows) => Number(rows[0]?.n ?? 0)),
      prisma.appointment_booking_app_patient.count({
        where:
          q === ''
            ? undefined
            : {
                OR: [
                  { fullName: { contains: q, mode: 'insensitive' } },
                  { mobileNo: { contains: q } },
                  { email: { contains: q, mode: 'insensitive' } },
                ],
              },
      }),
    ])
    const data = [
      ...ipd.map((row) => ({
        source: 'IPD',
        id: row.id,
        name: row.name ?? 'Unnamed patient',
        phone: row.phone,
        age: row.age,
        gender: row.gender,
        department: row.department,
        bed: row.bed,
        doctor: row.doctor,
        date: row.admitted,
        status: row.status,
        display: `${row.name ?? 'Unnamed'} · ${row.id} · ${row.department ?? 'IPD'}`,
      })),
      ...opd.map((row) => ({
        source: 'OPD',
        id: row.id,
        name: row.name ?? 'Unnamed patient',
        phone: row.phone,
        age: row.age,
        gender: row.gender,
        department: row.department,
        bed: null,
        doctor: row.doctor,
        date: row.admitted,
        status: 'OPD',
        display: `${row.name ?? 'Unnamed'} · ${row.regNo ?? row.id} · ${row.department ?? 'OPD'}`,
      })),
      ...appRows.map((row) => ({
        source: 'APP',
        id: String(row.id),
        name: row.fullName ?? 'Unnamed patient',
        phone: row.mobileNo,
        age: row.age,
        gender: row.gender,
        department: 'Booking App',
        bed: null,
        doctor: null,
        date: row.createdAt,
        status: row.status ?? 'ACTIVE',
        display: `${row.fullName ?? 'Unnamed'} · #${row.id} · Booking App`,
      })),
    ].sort((a, b) => {
      const at = a.date ? new Date(a.date).getTime() : 0
      const bt = b.date ? new Date(b.date).getTime() : 0
      return bt - at
    })

    return NextResponse.json(
      { success: true, data, totals: { ipd: ipdTotal, opd: opdTotal, app: appTotal } },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('AI patient search error:', error)
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Failed to load patients' },
      { status: 500 }
    )
  }
}
