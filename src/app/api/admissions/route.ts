import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { nowTimeText } from '@/lib/bed-transfer'

export const dynamic = 'force-dynamic'

function toISODate(value: unknown): string | null {
  const s = String(value ?? '').trim().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}

function toIntOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? Math.trunc(n) : null
}

function toFloatOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function strOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const s = String(value).trim()
  return s === '' ? null : s
}

/** `YYYY-MM-DD` (or a full ISO string) to a Date, else null. */
function toDateOrNull(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null
  const s = String(value).trim()
  if (!s) return null
  const d = new Date(s.length === 10 ? `${s}T00:00:00` : s)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * IPD admission register — the data source behind `/othercharges` and
 * `/BedTransfer` (legacy `GET /admissions?page&limit&search&date` on the
 * `admition` table).
 *
 * Tenant-scoped by `hospital_id`, server-paginated, with name/phone/id
 * search plus single-date and from/to-date filters on `AdmitionDate`.
 * Newest admissions first, matching the legacy ordering.
 *
 * `?status=` is an optional exact filter on the one-letter `admition.Status`
 * code; omit it for every status. It is applied as a bound parameter, never
 * interpolated. The response also carries `statuses`, the status breakdown for
 * the current search and date range but *ignoring* the status filter, so a
 * filter control can show every option with a live count - counting under the
 * active filter would zero out every option the user has not picked.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') ?? '100', 10) || 100))
  const offset = (page - 1) * limit

  const search = (searchParams.get('q') ?? searchParams.get('search') ?? '').trim()
  const searchType = (searchParams.get('searchType') ?? '').trim().toLowerCase()
  const name = searchParams.get('name')?.trim() || ''
  const phone = searchParams.get('phone')?.trim() || ''
  const date = toISODate(searchParams.get('date'))
  const fromDate = toISODate(searchParams.get('fromDate') ?? searchParams.get('startDate'))
  const toDate = toISODate(searchParams.get('toDate') ?? searchParams.get('endDate'))

  const whereParts: string[] = ['a."hospital_id" = $1::integer']
  const params: unknown[] = [tenant.hospitalId]
  let idx = 2

  const likeClauses: string[] = []
  if (search) {
    params.push(`%${search}%`)
    const p = `$${idx}`
    switch (searchType) {
      case 'name':
        likeClauses.push(`a."PatientName" ILIKE ${p}`)
        break
      case 'phone':
        likeClauses.push(`a."PhoneNo" ILIKE ${p}`)
        break
      case 'reg':
        likeClauses.push(`(a."AdmitionId" ILIKE ${p} OR a."AdmitionNo" ILIKE ${p})`)
        break
      case 'bed':
        likeClauses.push(`b."Bed" ILIKE ${p}`)
        break
      case 'doctor':
        likeClauses.push(`d1."Doctor" ILIKE ${p}`)
        break
      case 'marketing':
        likeClauses.push(`mex."MExecutive" ILIKE ${p}`)
        break
      case 'dept':
        likeClauses.push(`di."Department" ILIKE ${p}`)
        break
      default:
        likeClauses.push(
          `a."PatientName" ILIKE ${p}`,
          `a."PhoneNo" ILIKE ${p}`,
          `a."AdmitionId" ILIKE ${p}`,
          `a."AdmitionNo" ILIKE ${p}`
        )
    }
    idx += 1
  }
  if (name) {
    params.push(`%${name}%`)
    likeClauses.push(`a."PatientName" ILIKE $${idx}`)
    idx += 1
  }
  if (phone) {
    params.push(`%${phone}%`)
    likeClauses.push(`a."PhoneNo" ILIKE $${idx}`)
    idx += 1
  }
  if (likeClauses.length > 0) whereParts.push(`(${likeClauses.join(' OR ')})`)

  if (date) {
    params.push(date)
    whereParts.push(`CAST(a."AdmitionDate" AS date) = $${idx}::date`)
    idx += 1
  } else {
    if (fromDate) {
      params.push(fromDate)
      whereParts.push(`CAST(a."AdmitionDate" AS date) >= $${idx}::date`)
      idx += 1
    }
    if (toDate) {
      params.push(toDate)
      whereParts.push(`CAST(a."AdmitionDate" AS date) <= $${idx}::date`)
      idx += 1
    }
  }

  const whereSql = whereParts.join(' AND ')
  const joins = `FROM "admition" a
    LEFT JOIN "bedmaster" b ON a."BedId" = b."BedId" AND b."hospital_id" = a."hospital_id"
    LEFT JOIN "departmentindoor" di ON a."DepartmentId" = di."DepartmentId" AND di."hospital_id" = a."hospital_id"
    LEFT JOIN "doctormaster" d1 ON a."UCDoctor1Id" = d1."DoctorId" AND d1."hospital_id" = a."hospital_id"
    LEFT JOIN "mexecutive" mex ON a."MEXECUTIVE" = mex."MExecutiveId" AND mex."hospital_id" = a."hospital_id"
    LEFT JOIN "cashless" cl ON a."CashLessId" = cl."CashlessId" AND cl."hospital_id" = a."hospital_id"
    LEFT JOIN "patientregistration" pr ON a."PatientId" = pr."RegistrationId" AND pr."hospital_id" = a."hospital_id"`

  // Length-capped before use. Bound as a parameter so it is already injection
  // safe; the cap is just to stop a long string being pushed into the planner.
  const status = (searchParams.get('status') ?? '').trim().slice(0, 8)
  // `null` reaches rows that have no status set. It is spelt out rather than
  // compared, because `= NULL` never matches in SQL, so a plain parameter would
  // return nothing and the option would look broken.
  const isNullStatus = status.toLowerCase() === 'null'

  try {
    // The breakdown is counted without the status filter, so each option keeps
    // a meaningful number while one of them is selected.
    const statusRows = await prisma.$queryRawUnsafe<{ Status: string | null; count: number }[]>(
      `SELECT a."Status", COUNT(*)::integer AS count ${joins}
        WHERE ${whereSql}
        GROUP BY 1
        ORDER BY 2 DESC`,
      ...params
    )
    const statuses = statusRows
      .map((r) => ({ Status: r.Status ?? '', count: Number(r.count) }))
      // Merge the rare null/empty bucket into a single `''` row.
      .reduce<{ Status: string; count: number }[]>((acc, r) => {
        const hit = acc.find((a) => a.Status === r.Status)
        if (hit) hit.count += r.count
        else acc.push(r)
        return acc
      }, [])

    // Appended last so the shared prefix keeps its parameter numbering.
    let rowsIdx = idx
    let statusSql = ''
    if (isNullStatus) {
      statusSql = ' AND a."Status" IS NULL'
    } else if (status) {
      params.push(status)
      statusSql = ` AND a."Status" = $${rowsIdx}::text`
      rowsIdx += 1
    }
    const filteredWhere = `${whereSql}${statusSql}`

    const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
      `SELECT COUNT(*)::integer AS total ${joins} WHERE ${filteredWhere}`,
      ...params
    )
    const total = Number(countRows[0]?.total ?? 0)

    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT a."AdmitionId", a."AdmitionNo", a."AdmitionDate", a."AdmitionTime",
              a."PatientName", a."Age", a."AgeType", a."Sex", a."PhoneNo",
              a."Add1", a."Add2", a."Add3", a."GurdianName", a."DepartmentId",
              a."BedId", a."BedRate", a."Status", a."CashLess", a."CashLessId",
              a."MEXECUTIVE", a."UCDoctor1Id",
              a."AdmitionDate" AS "RegistrationDate", a."CompanyId",
              b."Bed" AS "Bed",
              di."Department" AS "DepartmentName",
              d1."Doctor" AS "DoctorName",
              mex."MExecutive" AS "MarketingExec",
              cl."Cashless" AS "CashLessName",
              pr."BloodGroup" AS "BloodGroup",
              (SELECT COUNT(*)::integer
                 FROM "admitionotherscharg" oc
                 WHERE oc."AdmitionId" = a."AdmitionId"
                   AND oc."hospital_id" = $1::integer) AS "OtherChargesCount"
       ${joins}
       WHERE ${filteredWhere}
       ORDER BY a."AdmitionDate" DESC NULLS LAST, a."AdmitionId" DESC
       LIMIT $${rowsIdx}::integer OFFSET $${rowsIdx + 1}::integer`,
      ...params,
      limit,
      offset
    )

    return NextResponse.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      statuses,
    })
  } catch (e) {
    console.error('admissions error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}

/**
 * IPD admission creation — the server side of the legacy `POST /admissions`
 * form, tenant-scoped by `hospital_id`.
 *
 * `AdmitionId` is not a database sequence: it is `<6-digit serial>/<fy>`, where
 * `<fy>` is the fiscal-year label (`26-27`), so the next serial is read from the
 * newest row of the same fiscal year and incremented inside the transaction.
 * `AdmitionNo` and `AdmitionNo1` mirror the full id prefixed with `A-`.
 *
 * When a bed is selected, its `admitionbed` opening row and the `bedmaster`
 * occupancy flag are written in the same transaction, so the bed grid and the
 * admission register can never disagree.
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ success: false, message: 'Request body must be a JSON object' }, { status: 400 })
  }

  const patientName = strOrNull(body.PatientName)
  if (!patientName) {
    return NextResponse.json({ success: false, message: 'PatientName is required' }, { status: 400 })
  }

  // Resolve the date first so the fiscal year comes from the admission date.
  const isoDate = toISODate(body.AdmitionDate)
  let admDate =
    isoDate !== null
      ? new Date(`${isoDate}T00:00:00`)
      : body.AdmitionDate
        ? new Date(body.AdmitionDate)
        : new Date()
  if (Number.isNaN(admDate.getTime())) admDate = new Date()

  const year = admDate.getFullYear()
  const startY = admDate.getMonth() >= 3 ? year : year - 1
  const sessionYr = `${String(startY).slice(-2)}-${String(startY + 1).slice(-2)}`

  const admTime = strOrNull(body.AdmitionTime) ?? nowTimeText(new Date())
  const bedId = toIntOrNull(body.BedId)
  const bedRate = toFloatOrNull(body.BedRate) ?? 0

  try {
    const created = await prisma.$transaction(async (tx) => {
      // Newest id of this fiscal year; its numeric prefix + 1 is the next serial.
      const lastRows = await tx.$queryRawUnsafe<{ AdmitionId: string }[]>(
        `SELECT "AdmitionId" FROM "admition"
          WHERE "hospital_id" = $1::integer AND "AdmitionId" LIKE $2
          ORDER BY "AdmitionId" DESC LIMIT 1`,
        tenant.hospitalId,
        `%/${sessionYr}`
      )
      const lastPrefix = String(lastRows[0]?.AdmitionId ?? '').split('/')[0]
      const nextNum = (parseInt(lastPrefix, 10) || 0) + 1
      const admitionId = `${String(nextNum).padStart(6, '0')}/${sessionYr}`
      const admitionNo = `A-${admitionId}`

      const admission = await tx.admition.create({
        data: {
          AdmitionId: admitionId,
          AdmitionNo: admitionNo,
          AdmitionNo1: admitionNo,
          AdmitionDate: admDate,
          AdmitionTime: admTime,
          BillTime: strOrNull(body.BillTime),
          OPD: strOrNull(body.OPD) ?? 'N',
          OPDId: strOrNull(body.OPDId),
          Booking: strOrNull(body.Booking) ?? 'N',
          BookingId: strOrNull(body.BookingId),
          RelativeName: strOrNull(body.RelativeName),
          RelativePhoneNo: strOrNull(body.RelativePhoneNo),
          DiseaseId: toIntOrNull(body.DiseaseId),
          RMOId: toIntOrNull(body.RMOId),
          Referral: strOrNull(body.Referral) ?? 'N',
          ReferralId: toIntOrNull(body.ReferralId),
          Package: strOrNull(body.Package) ?? 'N',
          PackageId: toIntOrNull(body.PackageId),
          PackageAmount: toFloatOrNull(body.PackageAmount),
          PackageId2: toIntOrNull(body.PackageId2),
          PackageAmount2: toFloatOrNull(body.PackageAmount2),
          PackageId3: toIntOrNull(body.PackageId3),
          PackageAmount3: toFloatOrNull(body.PackageAmount3),
          PackageId4: toIntOrNull(body.PackageId4),
          PackageAmount4: toFloatOrNull(body.PackageAmount4),
          PackagesList: strOrNull(body.PackagesList),
          InsComp: strOrNull(body.InsComp),
          DayCareYN: strOrNull(body.DayCareYN) ?? 'N',
          DayCareId: toIntOrNull(body.DayCareId),
          DietChartId: toIntOrNull(body.DietChartId),
          optotinc: toIntOrNull(body.optotinc),
          optotherchargeinc: toIntOrNull(body.optotherchargeinc),
          optmediinc: toIntOrNull(body.optmediinc),
          optdiagoinc: toIntOrNull(body.optdiagoinc),
          optime: strOrNull(body.optime),
          Nameemp: strOrNull(body.Nameemp),
          URN: strOrNull(body.URN),
          PanNo: strOrNull(body.PanNo),
          Passport: strOrNull(body.Passport),
          AdmType: toIntOrNull(body.AdmType) ?? 0,
          AgeD: toFloatOrNull(body.AgeD),
          AgeN: toFloatOrNull(body.AgeN),
          AgeTypeD: strOrNull(body.AgeTypeD),
          AgeTypeN: strOrNull(body.AgeTypeN),
          oprationdate: toDateOrNull(body.oprationdate),
          packagestart: toDateOrNull(body.packagestart),
          packagevalid: toDateOrNull(body.packagevalid),
          packagestart2: toDateOrNull(body.packagestart2),
          packagevalid2: toDateOrNull(body.packagevalid2),
          packagestart3: toDateOrNull(body.packagestart3),
          packagevalid3: toDateOrNull(body.packagevalid3),
          packagestart4: toDateOrNull(body.packagestart4),
          packagevalid4: toDateOrNull(body.packagevalid4),
          PatientName: patientName,
          Add1: strOrNull(body.Add1),
          Add2: strOrNull(body.Add2),
          Add3: strOrNull(body.Add3),
          Age: toFloatOrNull(body.Age),
          AgeType: strOrNull(body.AgeType),
          Sex: strOrNull(body.Sex),
          MStatus: strOrNull(body.MStatus),
          PhoneNo: strOrNull(body.PhoneNo),
          GurdianName: strOrNull(body.GurdianName),
          Relation: strOrNull(body.Relation),
          Company: strOrNull(body.Company),
          CompanyId: toIntOrNull(body.CompanyId),
          DepartmentId: toIntOrNull(body.DepartmentId),
          BedId: bedId,
          BedRate: toFloatOrNull(body.BedRate),
          AreaId: toIntOrNull(body.AreaId),
          ReligionId: toIntOrNull(body.ReligionId),
          UCDoctor1Id: toIntOrNull(body.UCDoctor1Id),
          UCDoctor2Id: toIntOrNull(body.UCDoctor2Id),
          UCDoctor3Id: toIntOrNull(body.UCDoctor3Id),
          CashLess: strOrNull(body.CashLess),
          CashLessId: toIntOrNull(body.CashLessId),
          MEXECUTIVE: toIntOrNull(body.MEXECUTIVE),
          PatientId: strOrNull(body.PatientId),
          Remarks: strOrNull(body.Remarks),
          SpRemarks: strOrNull(body.SpRemarks),
          Occupation: strOrNull(body.Occupation),
          IdentNo: strOrNull(body.IdentNo),
          CardNo: strOrNull(body.CardNo),
          Weight: strOrNull(body.Weight),
          Status: strOrNull(body.Status) ?? 'O',
          Discharge: strOrNull(body.Discharge) ?? 'N',
          IPD: strOrNull(body.IPD) ?? 'N',
          IPDId: strOrNull(body.IPDId) ?? '',
          UserId: session.userId,
          hospital_id: tenant.hospitalId,
        },
      })

      if (bedId !== null && bedId > 0) {
        await tx.$executeRawUnsafe(
          `INSERT INTO "admitionbed"
             ("SlNo", "AdmitionId", "BedId", "AdmitionDate", "Release", "AdmitionTime",
              "ToDayRate", "Rate", "Userid", "RMOCh", "AtttndantCh", "hospital_id")
           VALUES (1, $1, $2::integer, $3::date, 'N', $4,
                   $5::double precision, $6::double precision, $7::integer, 0, 0, $8::integer)`,
          admitionId,
          bedId,
          admDate,
          admTime,
          bedRate,
          bedRate,
          session.userId,
          tenant.hospitalId
        )
        await tx.$executeRawUnsafe(
          `UPDATE "bedmaster" SET "Vacant" = 'N'
            WHERE "BedId" = $1::integer AND "hospital_id" = $2::integer`,
          bedId,
          tenant.hospitalId
        )
      }

      return admission
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Admission created successfully',
        data: { AdmitionId: created.AdmitionId, AdmitionNo: created.AdmitionNo },
      },
      { status: 201 }
    )
  } catch (e) {
    console.error('admission create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
