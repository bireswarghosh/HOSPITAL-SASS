import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/** `YYYY-MM-DD` or null, so a malformed date never reaches a `::date` cast. */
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
 * Single admission, ported from the legacy `GET /admissions/:id` which the OT
 * billing drawer used to resolve package inclusion and cashless details.
 *
 * `AdmitionId` embeds the fiscal year (`000649/26-27`), so the id arrives
 * percent-encoded and the catch-all segment is decoded before querying.
 *
 * The `optotinc` / package columns are returned verbatim: the drawer decides
 * itself whether the OT package is active for the bill date, exactly as the
 * legacy `isOtPackageActive` did.
 */
type Ctx = { params: Promise<{ id: string[] }> }

export async function GET(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const segments = Array.isArray(id) ? id : [id]
  const admitionId = decodeURIComponent(segments.join('/')).trim()
  if (!admitionId) {
    return NextResponse.json({ success: false, message: 'Admission id is required' }, { status: 400 })
  }

  try {
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT a.*,
              b."Bed" AS "Bed",
              di."Department" AS "DepartmentName",
              doc."Doctor" AS "DoctorName",
              cl."Cashless" AS "CashLessName",
              ar."Area" AS "AreaName"
       FROM "admition" a
       LEFT JOIN "bedmaster" b
         ON b."BedId" = a."BedId" AND b."hospital_id" = a."hospital_id"
       LEFT JOIN "departmentindoor" di
         ON di."DepartmentId" = a."DepartmentId" AND di."hospital_id" = a."hospital_id"
       LEFT JOIN "doctormaster" doc
         ON doc."DoctorId" = a."UCDoctor1Id" AND doc."hospital_id" = a."hospital_id"
       LEFT JOIN "cashless" cl
         ON cl."CashlessId" = a."CashLessId" AND cl."hospital_id" = a."hospital_id"
       LEFT JOIN "area" ar ON ar."AreaId" = a."AreaId"
       WHERE a."AdmitionId" = $1 AND a."hospital_id" = $2::integer
       LIMIT 1`,
      admitionId,
      tenant.hospitalId
    )

    if (rows.length === 0) {
      return NextResponse.json({ success: false, message: 'Admission not found' }, { status: 404 })
    }

    const bedData = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT "SlNo", "AdmitionId", "BedId", "AdmitionDate", "ReleaseDate", "Release",
              "AdmitionTime", "ReleaseTime", "ToDayRate", "Rate", "Userid", "RMOCh",
              "AtttndantCh", "packagevalid", "packagestart", "hospital_id"
         FROM "admitionbed"
        WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer
        ORDER BY "SlNo" ASC`,
      admitionId,
      tenant.hospitalId
    )

    return NextResponse.json({ success: true, data: { admission: rows[0], bedData } })
  } catch (e) {
    console.error('admission detail error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * `PUT /api/admissions/:id` - update one admission and keep its bed history in
 * step, all inside a single tenant-scoped transaction.
 *
 * Only the fields present in the body are changed, so a screen can save a rate
 * edit without resending the whole admission. When `BedId` moves, the previous
 * bed is freed and the new one marked occupied in `bedmaster`, and the active
 * `admitionbed` row is repointed; `BedRate` additionally refreshes the active
 * row's `Rate` / `ToDayRate`.
 */
export async function PUT(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const segments = Array.isArray(id) ? id : [id]
  const admitionId = decodeURIComponent(segments.join('/')).trim()
  if (!admitionId) {
    return NextResponse.json({ success: false, message: 'Admission id is required' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ success: false, message: 'Request body must be a JSON object' }, { status: 400 })
  }

  try {
    const existing = await prisma.admition.findFirst({
      where: { AdmitionId: admitionId, hospital_id: tenant.hospitalId },
      select: { AdmitionId: true, BedId: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Admission not found' }, { status: 404 })
    }

    const data: Record<string, unknown> = {}
    if ('PatientName' in body) data.PatientName = strOrNull(body.PatientName)
    if ('Age' in body) data.Age = toFloatOrNull(body.Age)
    if ('AgeType' in body) data.AgeType = strOrNull(body.AgeType)
    if ('Sex' in body) data.Sex = strOrNull(body.Sex)
    if ('MStatus' in body) data.MStatus = strOrNull(body.MStatus)
    if ('PhoneNo' in body) data.PhoneNo = strOrNull(body.PhoneNo)
    if ('Add1' in body) data.Add1 = strOrNull(body.Add1)
    if ('Add2' in body) data.Add2 = strOrNull(body.Add2)
    if ('Add3' in body) data.Add3 = strOrNull(body.Add3)
    if ('GurdianName' in body) data.GurdianName = strOrNull(body.GurdianName)
    if ('Relation' in body) data.Relation = strOrNull(body.Relation)
    if ('Company' in body) data.Company = strOrNull(body.Company)
    if ('CompanyId' in body) data.CompanyId = toIntOrNull(body.CompanyId)
    if ('DepartmentId' in body) data.DepartmentId = toIntOrNull(body.DepartmentId)
    if ('BedId' in body) data.BedId = toIntOrNull(body.BedId)
    if ('BedRate' in body) data.BedRate = toFloatOrNull(body.BedRate)
    if ('AreaId' in body) data.AreaId = toIntOrNull(body.AreaId)
    if ('ReligionId' in body) data.ReligionId = toIntOrNull(body.ReligionId)
    if ('UCDoctor1Id' in body) data.UCDoctor1Id = toIntOrNull(body.UCDoctor1Id)
    if ('UCDoctor2Id' in body) data.UCDoctor2Id = toIntOrNull(body.UCDoctor2Id)
    if ('UCDoctor3Id' in body) data.UCDoctor3Id = toIntOrNull(body.UCDoctor3Id)
    if ('CashLess' in body) data.CashLess = strOrNull(body.CashLess)
    if ('CashLessId' in body) data.CashLessId = toIntOrNull(body.CashLessId)
    if ('MEXECUTIVE' in body) data.MEXECUTIVE = toIntOrNull(body.MEXECUTIVE)
    if ('PatientId' in body) data.PatientId = strOrNull(body.PatientId)
    if ('Remarks' in body) data.Remarks = strOrNull(body.Remarks)
    if ('Occupation' in body) data.Occupation = strOrNull(body.Occupation)
    if ('Status' in body) data.Status = strOrNull(body.Status)
    if ('Discharge' in body) data.Discharge = strOrNull(body.Discharge)
    if ('IPD' in body) data.IPD = strOrNull(body.IPD) ?? 'N'
    if ('IPDId' in body) data.IPDId = strOrNull(body.IPDId) ?? ''
    if ('AdmitionTime' in body) data.AdmitionTime = strOrNull(body.AdmitionTime)
    if ('BillTime' in body) data.BillTime = strOrNull(body.BillTime)
    if ('OPD' in body) data.OPD = strOrNull(body.OPD)
    if ('OPDId' in body) data.OPDId = strOrNull(body.OPDId)
    if ('Booking' in body) data.Booking = strOrNull(body.Booking)
    if ('BookingId' in body) data.BookingId = strOrNull(body.BookingId)
    if ('AgeD' in body) data.AgeD = toFloatOrNull(body.AgeD)
    if ('AgeN' in body) data.AgeN = toFloatOrNull(body.AgeN)
    if ('AgeTypeD' in body) data.AgeTypeD = strOrNull(body.AgeTypeD)
    if ('AgeTypeN' in body) data.AgeTypeN = strOrNull(body.AgeTypeN)
    if ('URN' in body) data.URN = strOrNull(body.URN)
    if ('PanNo' in body) data.PanNo = strOrNull(body.PanNo)
    if ('Passport' in body) data.Passport = strOrNull(body.Passport)
    if ('RelativeName' in body) data.RelativeName = strOrNull(body.RelativeName)
    if ('RelativePhoneNo' in body) data.RelativePhoneNo = strOrNull(body.RelativePhoneNo)
    if ('AdmType' in body) data.AdmType = toIntOrNull(body.AdmType) ?? 0
    if ('DiseaseId' in body) data.DiseaseId = toIntOrNull(body.DiseaseId)
    if ('RMOId' in body) data.RMOId = toIntOrNull(body.RMOId)
    if ('Referral' in body) data.Referral = strOrNull(body.Referral)
    if ('ReferralId' in body) data.ReferralId = toIntOrNull(body.ReferralId)
    if ('Package' in body) data.Package = strOrNull(body.Package)
    if ('PackageId' in body) data.PackageId = toIntOrNull(body.PackageId)
    if ('PackageAmount' in body) data.PackageAmount = toFloatOrNull(body.PackageAmount)
    if ('PackageId2' in body) data.PackageId2 = toIntOrNull(body.PackageId2)
    if ('PackageId3' in body) data.PackageId3 = toIntOrNull(body.PackageId3)
    if ('PackageId4' in body) data.PackageId4 = toIntOrNull(body.PackageId4)
    if ('PackageAmount2' in body) data.PackageAmount2 = toFloatOrNull(body.PackageAmount2)
    if ('PackageAmount3' in body) data.PackageAmount3 = toFloatOrNull(body.PackageAmount3)
    if ('PackageAmount4' in body) data.PackageAmount4 = toFloatOrNull(body.PackageAmount4)
    if ('PackagesList' in body) data.PackagesList = strOrNull(body.PackagesList)
    if ('InsComp' in body) data.InsComp = strOrNull(body.InsComp)
    if ('DayCareYN' in body) data.DayCareYN = strOrNull(body.DayCareYN)
    if ('DayCareId' in body) data.DayCareId = toIntOrNull(body.DayCareId)
    if ('DietChartId' in body) data.DietChartId = toIntOrNull(body.DietChartId)
    if ('optotinc' in body) data.optotinc = toIntOrNull(body.optotinc)
    if ('optotherchargeinc' in body) data.optotherchargeinc = toIntOrNull(body.optotherchargeinc)
    if ('optmediinc' in body) data.optmediinc = toIntOrNull(body.optmediinc)
    if ('optdiagoinc' in body) data.optdiagoinc = toIntOrNull(body.optdiagoinc)
    if ('optime' in body) data.optime = strOrNull(body.optime)
    if ('Nameemp' in body) data.Nameemp = strOrNull(body.Nameemp)
    if ('Weight' in body) data.Weight = strOrNull(body.Weight)
    if ('oprationdate' in body) data.oprationdate = toDateOrNull(body.oprationdate)
    if ('packagestart' in body) data.packagestart = toDateOrNull(body.packagestart)
    if ('packagevalid' in body) data.packagevalid = toDateOrNull(body.packagevalid)
    if ('packagestart2' in body) data.packagestart2 = toDateOrNull(body.packagestart2)
    if ('packagevalid2' in body) data.packagevalid2 = toDateOrNull(body.packagevalid2)
    if ('packagestart3' in body) data.packagestart3 = toDateOrNull(body.packagestart3)
    if ('packagevalid3' in body) data.packagevalid3 = toDateOrNull(body.packagevalid3)
    if ('packagestart4' in body) data.packagestart4 = toDateOrNull(body.packagestart4)
    if ('packagevalid4' in body) data.packagevalid4 = toDateOrNull(body.packagevalid4)

    const isoDate = 'AdmitionDate' in body ? toISODate(body.AdmitionDate) : null
    if (isoDate) data.AdmitionDate = new Date(`${isoDate}T00:00:00`)

    const newBedId = 'BedId' in body ? toIntOrNull(body.BedId) : existing.BedId
    const bedChanged = newBedId !== null && newBedId > 0 && newBedId !== existing.BedId

    await prisma.$transaction(async (tx) => {
      await tx.admition.updateMany({
        where: { AdmitionId: admitionId, hospital_id: tenant.hospitalId },
        data: data as never,
      })

      // The opening row mirrors the admission's own date/time.
      if (isoDate || 'AdmitionTime' in body) {
        await tx.$executeRawUnsafe(
          `UPDATE "admitionbed" SET
              "AdmitionDate" = COALESCE($3::date, "AdmitionDate"),
              "AdmitionTime" = COALESCE($4, "AdmitionTime")
            WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer
              AND "SlNo" = (
                SELECT MIN("SlNo") FROM "admitionbed"
                 WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer
              )`,
          admitionId,
          tenant.hospitalId,
          isoDate ? new Date(`${isoDate}T00:00:00`) : null,
          'AdmitionTime' in body ? strOrNull(body.AdmitionTime) : null
        )
      }

      if ('BedRate' in body) {
        await tx.$executeRawUnsafe(
          `UPDATE "admitionbed"
              SET "ToDayRate" = $3::double precision, "Rate" = $3::double precision
            WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer AND "Release" = 'N'`,
          admitionId,
          tenant.hospitalId,
          toFloatOrNull(body.BedRate)
        )
      }

      if (bedChanged) {
        if (existing.BedId !== null && existing.BedId > 0) {
          await tx.$executeRawUnsafe(
            `UPDATE "bedmaster" SET "Vacant" = 'Y'
              WHERE "BedId" = $1::integer AND "hospital_id" = $2::integer`,
            existing.BedId,
            tenant.hospitalId
          )
        }
        await tx.$executeRawUnsafe(
          `UPDATE "bedmaster" SET "Vacant" = 'N'
            WHERE "BedId" = $1::integer AND "hospital_id" = $2::integer`,
          newBedId,
          tenant.hospitalId
        )
        await tx.$executeRawUnsafe(
          `UPDATE "admitionbed" SET "BedId" = $3::integer
            WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer AND "Release" = 'N'`,
          admitionId,
          tenant.hospitalId,
          newBedId
        )
      }
    })

    return NextResponse.json({
      success: true,
      message: 'Admission updated successfully',
      data: { AdmitionId: admitionId },
    })
  } catch (e) {
    console.error('admission update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * `DELETE /api/admissions/:id` - remove one admission and its bed/charge rows.
 *
 * Ported from the legacy `DELETE /admissions/:id(*)`, which deleted
 * `admitionotherscharg`, `admitionbed` then `admition` in a transaction. The
 * admission must belong to the caller's hospital; the legacy handler did not
 * check, so a crafted id could delete another tenant's row.
 */
export async function DELETE(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const segments = Array.isArray(id) ? id : [id]
  const admitionId = decodeURIComponent(segments.join('/')).trim()
  if (!admitionId) {
    return NextResponse.json({ success: false, message: 'Admission id is required' }, { status: 400 })
  }

  try {
    const owned = await prisma.admition.findFirst({
      where: { AdmitionId: admitionId, hospital_id: tenant.hospitalId },
      select: { AdmitionId: true },
    })
    if (!owned) {
      return NextResponse.json({ success: false, message: 'Admission not found' }, { status: 404 })
    }

    await prisma.$transaction(async (tx) => {
      // `admitionbed` is @@ignore'd in the Prisma schema (no primary key), so the
      // detail tables are cleared with raw SQL, like the legacy handler.
      await tx.$executeRawUnsafe(
        `DELETE FROM "admitionotherscharg" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`,
        admitionId,
        tenant.hospitalId
      )
      // Free every bed still held by an open row before the history is removed.
      await tx.$executeRawUnsafe(
        `UPDATE "bedmaster" b SET "Vacant" = 'Y'
          WHERE b."hospital_id" = $2::integer
            AND b."BedId" IN (
              SELECT DISTINCT ab."BedId" FROM "admitionbed" ab
               WHERE ab."AdmitionId" = $1 AND ab."hospital_id" = $2::integer
                 AND ab."Release" = 'N' AND COALESCE(ab."BedId", 0) <> 0
            )`,
        admitionId,
        tenant.hospitalId
      )
      await tx.$executeRawUnsafe(
        `DELETE FROM "admitionbed" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`,
        admitionId,
        tenant.hospitalId
      )
      await tx.admition.deleteMany({
        where: { AdmitionId: admitionId, hospital_id: tenant.hospitalId },
      })
    })

    return NextResponse.json({ success: true, message: 'Admission deleted successfully' })
  } catch (e) {
    console.error('admission delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}