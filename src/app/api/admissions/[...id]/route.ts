import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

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
      `SELECT a."AdmitionId", a."AdmitionNo", a."AdmitionDate", a."AdmitionTime", a."PatientName",
              a."PhoneNo", a."Age", a."AgeType", a."Sex", a."Add1", a."Status",
              a."MStatus", a."Remarks", a."GurdianName", a."BedRate", a."DayCareYN",
              a."Company", a."CompanyId", a."CashLess", a."CashLessId",
              a."AreaId",
              ar."Area" AS "AreaName",
              a."Package", a."BedId", a."DepartmentId",
              di."Department" AS "DepartmentName",
              doc."Doctor" AS "DoctorName",
              a."optotinc", a."optotherchargeinc", a."optmediinc", a."PackagesList",
              a."packagestart", a."packagevalid",
              a."PackageId", a."PackageAmount",
              a."PackageId2", a."PackageAmount2", a."packagestart2", a."packagevalid2",
              a."PackageId3", a."PackageAmount3", a."packagestart3", a."packagevalid3",
              a."PackageId4", a."PackageAmount4", a."packagestart4", a."packagevalid4",
              b."Bed" AS "Bed",
              cl."Cashless" AS "CashLessName"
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

    return NextResponse.json({ success: true, data: { admission: rows[0] } })
  } catch (e) {
    console.error('admission detail error:', e)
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