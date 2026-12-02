import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Ported from legacy `GET /api/v1/emr/patients`
 * (`lords_backend-main/routes/emr.router.js`).
 *
 * Same filters (`search` across id/name/phone, `registrationId`,
 * `patientName`, `doctorId`, `fromDate`/`toDate` on RegistrationDate),
 * same page size (20), same `{ data, pagination }` shape.
 *
 * Legacy differences worth naming:
 *
 * 1. Tenant scoped on `patientregistration.hospital_id` - legacy listed
 *    every hospital's patients.
 * 2. Each row also carries its latest visit (`PVisitId`, `PVisitDate`,
 *    `vTime`, `Weight`) plus `DoctorName`/`Department`, which the list
 *    renders and the detail header needs. Legacy selected registration
 *    columns only, so those cells could only work when the caller already
 *    had the visit in hand.
 */

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const search = (searchParams.get('search') ?? '').trim()
  const registrationId = (searchParams.get('registrationId') ?? '').trim()
  const patientName = (searchParams.get('patientName') ?? '').trim()
  const doctorId = (searchParams.get('doctorId') ?? '').trim()
  const fromDate = (searchParams.get('fromDate') ?? '').trim()
  const toDate = (searchParams.get('toDate') ?? '').trim()
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = 20
  const offset = (page - 1) * limit

  const conditions: string[] = ['pr."hospital_id" = $1::integer']
  const params: unknown[] = [tenant.hospitalId]
  let idx = 2

  if (search) {
    conditions.push(`(pr."RegistrationId" ILIKE $${idx} OR pr."PatientName" ILIKE $${idx} OR pr."PhoneNo" ILIKE $${idx})`)
    params.push(`%${search}%`)
    idx += 1
  }
  if (registrationId) {
    conditions.push(`pr."RegistrationId" ILIKE $${idx}`)
    params.push(`%${registrationId}%`)
    idx += 1
  }
  if (patientName) {
    conditions.push(`pr."PatientName" ILIKE $${idx}`)
    params.push(`%${patientName}%`)
    idx += 1
  }
  if (doctorId) {
    conditions.push(`pr."DoctorId" = $${idx}::integer`)
    params.push(parseInt(doctorId, 10) || 0)
    idx += 1
  }
  if (fromDate) {
    conditions.push(`CAST(pr."RegistrationDate" AS date) >= $${idx}::date`)
    params.push(fromDate)
    idx += 1
  }
  if (toDate) {
    conditions.push(`CAST(pr."RegistrationDate" AS date) <= $${idx}::date`)
    params.push(toDate)
    idx += 1
  }

  const where = conditions.join(' AND ')

  try {
    const [rows, counted] = await Promise.all([
      prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT pr."RegistrationId", pr."RegistrationNo", pr."PatientName", pr."Age", pr."Sex",
                pr."PhoneNo", pr."RegistrationDate", pr."DoctorId", pr."SpecialityId",
                lv."PVisitId", lv."PVisitDate", lv."vTime", lv."Weight",
                dm."Doctor" AS "DoctorName", sp."Speciality" AS "Department"
         FROM "patientregistration" pr
         LEFT JOIN LATERAL (
           SELECT pv."PVisitId", pv."PVisitDate", pv."vTime", pv."Weight"
           FROM "patientvisit" pv
           WHERE pv."RegistrationId" = pr."RegistrationId"
           ORDER BY pv."PVisitDate" DESC NULLS LAST, pv."PVisitId" DESC
           LIMIT 1
         ) lv ON true
         LEFT JOIN "doctormaster" dm ON dm."DoctorId" = pr."DoctorId"
         LEFT JOIN "speciality" sp ON sp."SpecialityId" = pr."SpecialityId"
         WHERE ${where}
         ORDER BY pr."RegistrationDate" DESC NULLS LAST
         LIMIT $${idx}::integer OFFSET $${idx + 1}::integer`,
        ...params,
        limit,
        offset
      ),
      prisma.$queryRawUnsafe<{ total: number }[]>(
        `SELECT COUNT(*)::int AS total FROM "patientregistration" pr WHERE ${where}`,
        ...params
      ),
    ])
    const total = counted[0]?.total ?? 0
    const totalPages = Math.max(1, Math.ceil(total / limit))
    return NextResponse.json({
      success: true,
      data: rows,
      pagination: {
        currentPage: page,
        totalPages,
        totalItems: total,
        itemsPerPage: limit,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    })
  } catch (e) {
    console.error('[emr/patients] failed', e)
    return NextResponse.json({ success: false, message: 'Could not load patients' }, { status: 500 })
  }
}
