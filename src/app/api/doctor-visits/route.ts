import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { computeAmount, financialYear, toISODate, toIntOrNull, toNum } from '@/lib/doctor-visit'

export const dynamic = 'force-dynamic'

/**
 * IPD doctor visits - the data source behind `/DoctorVisit`
 * (legacy `GET/POST /doctor-visits` plus `GET /doctor-visits/search/admission`).
 *
 * `doctorvisit` is keyed by a *string* `DoctorVisitId` shaped like
 * `000618/26-27` - six digits, a slash, then the financial year - and the table
 * carries no sequence, so the id is allocated as MAX+1 per financial year
 * inside the insert transaction. See `financialYear()` and `POST`.
 *
 * Every read and write is scoped to the caller's `hospital_id`. A platform
 * (super-admin) session is rejected by `getHospitalSession`, so a portal cookie
 * can never be mistaken for permission to read or write tenant data.
 *
 * The amount, date and id rules shared with `/api/doctor-visits/[id]` live in
 * `@/lib/doctor-visit`; a route module may only export handlers.
 */

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const admissionId = (searchParams.get('admissionId') ?? '').trim()
  const doctorId = toIntOrNull(searchParams.get('doctorId'))
  const search = (searchParams.get('search') ?? '').trim()
  const fromDate = toISODate(searchParams.get('fromDate'))
  const toDate = toISODate(searchParams.get('toDate'))
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') ?? '100', 10) || 100))
  const offset = (page - 1) * limit

  const whereParts: string[] = ['v."hospital_id" = $1::integer']
  const params: unknown[] = [session.hospitalId]
  let idx = 2

  // Exact admission match. The legacy used `LIKE %id%`, which let a search for
  // `0006` silently pull in every admission whose id merely contains those
  // digits - and visits are billed against one admission, so exact is correct.
  if (admissionId) {
    params.push(admissionId)
    whereParts.push(`v."AdmitionId" = $${idx}`)
    idx += 1
  }
  if (doctorId !== null) {
    params.push(doctorId)
    whereParts.push(`v."DoctorId" = $${idx}::integer`)
    idx += 1
  }
  if (search) {
    params.push(`%${search}%`)
    whereParts.push(
      `(v."DoctorVisitId" ILIKE $${idx} OR v."AdmitionId" ILIKE $${idx} OR a."PatientName" ILIKE $${idx} OR v."TypeOfVisit" ILIKE $${idx})`
    )
    idx += 1
  }
  if (fromDate) {
    params.push(fromDate)
    whereParts.push(`CAST(v."VisitDate" AS date) >= $${idx}::date`)
    idx += 1
  }
  if (toDate) {
    params.push(toDate)
    whereParts.push(`CAST(v."VisitDate" AS date) <= $${idx}::date`)
    idx += 1
  }

  const whereSql = whereParts.join(' AND ')

  // `a` is joined on the same hospital as the visit, so a stray cross-tenant
  // AdmitionId can never pull another hospital's patient details into the list.
  const joins = `FROM doctorvisit v
    LEFT JOIN doctormaster d ON d."DoctorId" = v."DoctorId" AND d."hospital_id" = v."hospital_id"
    LEFT JOIN admition a ON a."AdmitionId" = v."AdmitionId" AND a."hospital_id" = v."hospital_id"
    LEFT JOIN area ar ON ar."AreaId" = a."AreaId"
    LEFT JOIN bedmaster b ON b."BedId" = a."BedId"`

  try {
    const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
      `SELECT COUNT(*)::integer AS total ${joins} WHERE ${whereSql}`,
      ...params
    )
    const total = Number(countRows[0]?.total ?? 0)

    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT v."DoctorVisitId", v."AdmitionId", v."DoctorId", v."Rate", v."NoOfVisit",
              v."Amount", v."VisitDate", v."VisitTime", v."UserId", v."TypeOfVisit",
              v."VUNIT", v."Package", v."payAmount", v."Adv1", v."Adv2",
              v."paidAmount", v."paiddate", v."Clearing", v."cashno",
              d."Doctor" AS "DoctorName",
              a."PatientName", a."PhoneNo", a."Age", a."Sex", a."Add1", a."MStatus",
              ar."Area" AS "AreaName",
              b."Bed" AS "BedName"
       ${joins}
       WHERE ${whereSql}
       ORDER BY v."VisitDate" DESC NULLS LAST, v."DoctorVisitId" DESC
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
  } catch (e) {
    console.error('doctor-visits list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const admitionId = String(body?.AdmitionId ?? '').trim()
  if (!admitionId) {
    return NextResponse.json({ success: false, message: 'Admission No is required' }, { status: 400 })
  }

  const doctorId = toIntOrNull(body?.DoctorId)
  if (doctorId === null) {
    return NextResponse.json({ success: false, message: 'Doctor Name is required' }, { status: 400 })
  }

  const rate = toNum(body?.Rate)
  const noOfVisit = toIntOrNull(body?.NoOfVisit) ?? 1
  const amount = computeAmount(rate, noOfVisit)
  const visitDate = toISODate(body?.VisitDate)
  const visitTime = String(body?.VisitTime ?? '').trim()
  const typeOfVisit = String(body?.TypeOfVisit ?? '').trim() || 'DOCTOR VISIT'
  const vunit = String(body?.VUNIT ?? '').trim()
  const pkg = String(body?.Package ?? '').trim()
  const adv1 = String(body?.Adv1 ?? '')
  const adv2 = String(body?.Adv2 ?? '')
  const payAmount = toNum(body?.payAmount)

  try {
    // A visit is always billed against a real admission of this tenant. Checked
    // up front so a typo cannot create an orphan charge row.
    const admission = await prisma.$queryRawUnsafe<{ AdmitionId: string }[]>(
      `SELECT "AdmitionId" FROM admition
        WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`,
      admitionId,
      session.hospitalId
    )
    if (admission.length === 0) {
      return NextResponse.json(
        { success: false, message: `Admission ${admitionId} was not found` },
        { status: 404 }
      )
    }

    const fy = financialYear()

    const row = await prisma.$transaction(async (tx) => {
      // MAX+1 is only safe if two concurrent inserts cannot both read the same
      // max. `DoctorVisitId` is the primary key with no sequence, so the table
      // is locked for the read-and-insert critical section; the loser waits and
      // then allocates the next number instead of colliding on the key.
      await tx.$executeRawUnsafe(`LOCK TABLE doctorvisit IN EXCLUSIVE MODE`)

      const [max] = await tx.$queryRawUnsafe<{ lastId: string | null }[]>(
        `SELECT "DoctorVisitId" AS "lastId" FROM doctorvisit
          WHERE "DoctorVisitId" LIKE $1
          ORDER BY "DoctorVisitId" DESC LIMIT 1`,
        `%/${fy}`
      )
      const nextNumber = max?.lastId ? parseInt(String(max.lastId).split('/')[0], 10) + 1 : 1
      const doctorVisitId = `${String(nextNumber).padStart(6, '0')}/${fy}`

      return tx.$queryRawUnsafe<Record<string, unknown>[]>(
        `INSERT INTO doctorvisit
           ("DoctorVisitId", "AdmitionId", "DoctorId", "Rate", "VisitDate", "VisitTime",
            "UserId", "NoOfVisit", "Amount", "TypeOfVisit", "Adv1", "Adv2",
            "payAmount", "VUNIT", "Package", "hospital_id")
         VALUES ($1, $2, $3::integer, $4::double precision, $5::date, $6,
                 $7::integer, $8::integer, $9::double precision, $10, $11, $12,
                 $13::double precision, $14, $15, $16::integer)
         RETURNING *`,
        doctorVisitId,
        admitionId,
        doctorId,
        rate,
        visitDate,
        visitTime,
        session.userId,
        noOfVisit,
        amount,
        typeOfVisit,
        adv1,
        adv2,
        payAmount,
        vunit,
        pkg,
        session.hospitalId
      )
    })

    return NextResponse.json(
      { success: true, data: row[0], message: 'Doctor visit saved successfully' },
      { status: 201 }
    )
  } catch (e) {
    console.error('doctor-visits create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
