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
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(10000, Math.max(1, parseInt(searchParams.get('limit') ?? '100', 10) || 100))
  const offset = (page - 1) * limit

  const singleDate = toISODateString(searchParams.get('date'))
  const startDate = toISODateString(searchParams.get('startDate'))
  const endDate = toISODateString(searchParams.get('endDate'))

  // Mirrors the legacy controller: `date` wins, otherwise a from/to range is
  // applied to the patient registration date.
  const fromDate = singleDate ?? startDate
  const toDate = singleDate ?? endDate

  const whereParts = ['p."hospital_id" = $1::integer']
  const params: unknown[] = [tenant.hospitalId]

  if (fromDate && toDate) {
    params.push(`${fromDate} 00:00:00`, toDate)
    whereParts.push(
      `p."RegistrationDate" >= $${params.length - 1}::timestamp`,
      `p."RegistrationDate" < ($${params.length}::date + INTERVAL '1 day')`
    )
  }

  const whereSql = whereParts.join(' AND ')

  const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
    `SELECT COUNT(*) AS total FROM "patientregistration" p WHERE ${whereSql}`,
    ...params
  )
  const total = Number(countRows[0]?.total ?? 0)

  const rows = await prisma.$queryRawUnsafe<PatientRow[]>(
    `SELECT p."RegistrationId", p."RegistrationNo", p."PatientName", p."PhoneNo", p."Age",
            p."AgeType", p."Sex", p."Add1", p."Add2", p."Add3", p."GurdianName",
            p."RegistrationDate", p."RegistrationDate" AS "RegDate",
            COUNT(b."OutBillId")::integer AS "billCount"
     FROM "patientregistration" p
     LEFT JOIN "outdoorbillmst" b
            ON b."RegistrationId" = p."RegistrationId"
           AND b."hospital_id" = p."hospital_id"
     WHERE ${whereSql}
     GROUP BY p."RegistrationId"
     ORDER BY p."PatientName" ASC NULLS LAST, p."RegistrationId" ASC
     LIMIT $${params.length + 1}::integer OFFSET $${params.length + 2}::integer`,
    ...params,
    limit,
    offset
  )

  return NextResponse.json({
    success: true,
    count: rows.length,
    data: rows,
    page,
    totalPages: Math.ceil(total / limit),
    totalPatients: total,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  })
}
