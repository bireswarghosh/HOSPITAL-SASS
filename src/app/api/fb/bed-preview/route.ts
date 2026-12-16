import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { isPackageBedDate, splitBedHistoryDateWise } from '@/lib/bed-windows'

export const dynamic = 'force-dynamic'

/**
 * Bed-charge preview for a discharge datetime, ported from the legacy
 * `fetchBedsById` + `splitBedHistoryDateWise` flow in
 * `FinalBillingAddCopy.jsx`.
 *
 * Both final-bill screens call this when Bill Date / Discharge Time moves:
 * bed-day windows (12:00 PM boundaries, last transfer wins) are rebuilt
 * through the requested datetime — including future dates, so an admin can
 * project what the bill would be — with package-covered days zeroed exactly
 * like legacy `isBedPackageActive`.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const admissionId = (searchParams.get('admissionId') ?? '').trim()
  const billDate = (searchParams.get('billDate') ?? '').trim()
  const releaseTime = (searchParams.get('releaseTime') ?? '').trim()
  if (!admissionId) {
    return NextResponse.json({ success: false, message: 'admissionId is required' }, { status: 400 })
  }
  if (!billDate || !releaseTime) {
    return NextResponse.json(
      { success: false, message: 'billDate and releaseTime are required' },
      { status: 400 }
    )
  }

  try {
    const history = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT t."SlNo", t."AdmitionId", t."BedId", t."AdmitionDate", t."ReleaseDate",
              t."Release", t."AdmitionTime", t."ReleaseTime", t."ToDayRate", t."Rate",
              t."RMOCh", t."AtttndantCh",
              b."Bed", b."ShortName" AS "BedShortName", b."BedCh", b."TotalCh",
              b."RMOCh" AS "BedRMOCh", b."AtttndantCh" AS "BedAtttndantCh",
              b."ServiceCh" AS "BedServiceCh"
         FROM admitionbed t
         LEFT JOIN bedmaster b
           ON b."BedId" = t."BedId" AND b."hospital_id" = t."hospital_id"
        WHERE t."AdmitionId" = $1 AND t."hospital_id" = $2::integer
        ORDER BY t."SlNo" ASC`,
      admissionId,
      tenant.hospitalId
    )
    if (history.length === 0) {
      return NextResponse.json({ success: false, message: 'No bed history found for this admission.' }, { status: 404 })
    }

    const admissions = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT "optmediinc", "PackagesList",
              "PackageId", "PackageAmount", "packagestart", "packagevalid",
              "PackageId2", "PackageAmount2", "packagestart2", "packagevalid2",
              "PackageId3", "PackageAmount3", "packagestart3", "packagevalid3",
              "PackageId4", "PackageAmount4", "packagestart4", "packagevalid4"
         FROM "admition"
        WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer
        LIMIT 1`,
      admissionId,
      tenant.hospitalId
    )
    const adm: Record<string, unknown> = admissions[0] ?? {}
    const optMediInc = Number(adm.optmediinc) === 1

    let packages: Array<Record<string, unknown>> = []
    try {
      if (adm.PackagesList) {
        const parsed = JSON.parse(String(adm.PackagesList))
        if (Array.isArray(parsed)) packages = parsed
      }
    } catch {
      packages = []
    }
    if (packages.length === 0) {
      const slots = ['PackageId', 'PackageAmount', 'packagestart', 'packagevalid'] as const
      const slots2 = ['PackageId2', 'PackageAmount2', 'packagestart2', 'packagevalid2'] as const
      const slots3 = ['PackageId3', 'PackageAmount3', 'packagestart3', 'packagevalid3'] as const
      const slots4 = ['PackageId4', 'PackageAmount4', 'packagestart4', 'packagevalid4'] as const
      for (const [idKey, , startKey, endKey] of [slots, slots2, slots3, slots4]) {
        if (adm[idKey] != null && Number(adm[idKey]) !== 0) {
          packages.push({ PackageId: adm[idKey], packagestart: adm[startKey], packagevalid: adm[endKey] })
        }
      }
    }

    const num = (v: unknown) => {
      const n = Number(v)
      return Number.isFinite(n) ? n : 0
    }
    let dagP = 0
    try {
      const paramRows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT "DagP" FROM "paramiterindoor" WHERE "hospital_id" = $1::integer LIMIT 1`,
        tenant.hospitalId
      )
      if (paramRows[0] && paramRows[0].DagP != null) {
        dagP = num(paramRows[0].DagP)
      }
    } catch {
      dagP = 0
    }

    const bedServiceMap = new Map<number, boolean>()
    for (const h of history) {
      const bid = num(h.BedId)
      if (bid > 0) bedServiceMap.set(bid, String(h.BedServiceCh ?? '') === 'Y')
    }

    const windows = splitBedHistoryDateWise(history, billDate, releaseTime).map((w) => {
      const covered = isPackageBedDate(packages, optMediInc, w.MyDate)
      const serviceCh = w.BedId != null ? Boolean(bedServiceMap.get(num(w.BedId))) : false
      const rate = covered ? 0 : w.BedRate
      return {
        from: w.MyDate,
        to: w.MyDateTo,
        bedId: w.BedId,
        bed: w.Bed,
        rate,
        attendant: covered ? 0 : w.Attendant,
        rmo: covered ? 0 : w.Rmo,
        covered,
        serviceCh,
      }
    })
    const total = windows.reduce((s, w) => s + num(w.rate), 0)
    const bedServiceCharge = Number(
      windows
        .reduce((s, w) => s + (w.serviceCh ? num(w.rate) * (dagP / 100) : 0), 0)
        .toFixed(2)
    )

    return NextResponse.json({
      success: true,
      windows,
      total,
      days: windows.length,
      dagP,
      bedServiceCharge,
    })
  } catch (e) {
    console.error('bed-preview error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Could not preview bed charges.' },
      { status: 500 }
    )
  }
}
