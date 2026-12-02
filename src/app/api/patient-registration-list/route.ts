import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

function toISODateString(value: unknown): string | null {
  const s = String(value ?? '').trim()
  if (!s) return null
  return s.length >= 10 ? s.slice(0, 10) : s
}

type PatientRow = Record<string, unknown>

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  const offset = (page - 1) * limit
  const fromDate = toISODateString(searchParams.get('fromDate') ?? searchParams.get('startDate'))
  const toDate = toISODateString(searchParams.get('toDate') ?? searchParams.get('endDate'))
  const q = searchParams.get('q')?.trim()
  const stype = searchParams.get('type') ?? 'name' // name|phone|regno|bed|doctor|marketing|department

  const whereParts: string[] = ['p."hospital_id" = $1::integer']
  const params: unknown[] = [tenant.hospitalId]
  let idx = 2

  if (fromDate && toDate) {
    params.push(`${fromDate} 00:00:00`, toDate)
    whereParts.push(
      `p."RegistrationDate" >= $${idx}::timestamp`,
      `p."RegistrationDate" < ($${idx + 1}::date + INTERVAL '1 day')`
    )
    idx += 2
  }

  if (q) {
    params.push(`%${q}%`)
    switch (stype) {
      case 'phone':
        whereParts.push(`p."PhoneNo" ILIKE $${idx}`)
        break
      case 'regno':
        whereParts.push(`(p."RegistrationNo" ILIKE $${idx} OR p."RegistrationId" ILIKE $${idx})`)
        break
      case 'bed':
        whereParts.push(`b."Bed" ILIKE $${idx}`)
        break
      case 'doctor':
        whereParts.push(`d."Doctor" ILIKE $${idx}`)
        break
      case 'marketing':
        whereParts.push(`m."MExecutive" ILIKE $${idx}`)
        break
      case 'department':
        whereParts.push(`(s."Speciality" ILIKE $${idx} OR di."Department" ILIKE $${idx})`)
        break
      default:
        whereParts.push(`p."PatientName" ILIKE $${idx}`)
    }
    idx += 1
  }

  const whereSql = whereParts.join(' AND ')

  const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
    `SELECT COUNT(*)::integer AS total
     FROM "patientregistration" p
     LEFT JOIN "speciality" s ON p."SpecialityId" = s."SpecialityId"
     LEFT JOIN "admitionbed" ab ON ab."AdmitionId" = p."RegistrationId" AND ab."hospital_id" = p."hospital_id" AND COALESCE(ab."Release", '') <> 'Y' AND ab."SlNo" = (SELECT MAX(x."SlNo") FROM "admitionbed" x WHERE x."AdmitionId" = p."RegistrationId" AND x."hospital_id" = p."hospital_id" AND COALESCE(x."Release", '') <> 'Y')
     LEFT JOIN "bedmaster" b ON ab."BedId" = b."BedId" AND b."hospital_id" = p."hospital_id"
     LEFT JOIN "departmentindoor" di ON b."DepartmentId" = di."DepartmentId"
     LEFT JOIN "doctormaster" d ON p."DoctorId" = d."DoctorId"
     LEFT JOIN "mexecutive" m ON p."UserId" = m."MExecutiveId"
     WHERE ${whereSql}`,
    ...params
  )
  const total = Number(countRows[0]?.total ?? 0)

  const rows = await prisma.$queryRawUnsafe<PatientRow[]>(
    `SELECT p."RegistrationId", p."RegistrationNo", p."RegistrationDate", p."RegistrationTime",
            p."PatientName", p."Age", p."AgeType", p."Sex", p."PhoneNo",
            p."Add1", p."Add2", p."Add3", p."GurdianName",
            s."Speciality" AS "DepartmentName",
            di."Department" AS "BedDepartment",
            b."Bed", ab."Rate" AS "BedRate",
            d."Doctor" AS "DoctorName",
            m."MExecutive" AS "MarketingExec",
            ad."CashLess" AS "CashLess",
            cl."Cashless" AS "CashLessName",
            ad."Status" AS "Status"
     FROM "patientregistration" p
     LEFT JOIN "speciality" s ON p."SpecialityId" = s."SpecialityId"
     LEFT JOIN "admitionbed" ab ON ab."AdmitionId" = p."RegistrationId" AND ab."hospital_id" = p."hospital_id" AND COALESCE(ab."Release", '') <> 'Y' AND ab."SlNo" = (SELECT MAX(x."SlNo") FROM "admitionbed" x WHERE x."AdmitionId" = p."RegistrationId" AND x."hospital_id" = p."hospital_id" AND COALESCE(x."Release", '') <> 'Y')
     LEFT JOIN "bedmaster" b ON ab."BedId" = b."BedId" AND b."hospital_id" = p."hospital_id"
     LEFT JOIN "departmentindoor" di ON b."DepartmentId" = di."DepartmentId"
     LEFT JOIN "doctormaster" d ON p."DoctorId" = d."DoctorId"
     LEFT JOIN "mexecutive" m ON p."UserId" = m."MExecutiveId"
     LEFT JOIN "admition" ad ON ad."AdmitionId" = p."RegistrationId" AND ad."hospital_id" = p."hospital_id"
     LEFT JOIN "cashless" cl ON ad."CashLessId" = cl."CashlessId"
     WHERE ${whereSql}
     ORDER BY p."RegistrationDate" DESC NULLS LAST, p."RegistrationId" DESC
     LIMIT $${idx}::integer OFFSET $${idx + 1}::integer`,
    ...params,
    limit,
    offset
  )

  return NextResponse.json({
    success: true,
    data: rows,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  })
}
