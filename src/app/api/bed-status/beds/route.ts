import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { prepareFinalBill } from '@/lib/final-bill-prepare'

/**
 * Beds (and their current occupant) for the indoor department, or the whole hospital.
 *
 * `?DepartmentId=` is optional: with it you get one department, without it every
 * chargeable bed for the tenant, ordered by department then bed. Each bed reports
 * its latest open admission, so a bed with several never-closed `admitionbed` rows
 * still appears once.
 *
 * `?withBills=1` additionally runs the Final Bill engine for every occupied bed and
 * attaches the patient's live money position:
 *   `Paid`    - advance receipts collected so far
 *   `Pending` - charges accrued so far minus those advances (= net balance)
 * Bills run with bounded concurrency and a failure is reported per row as `null`
 * rather than failing the whole bed list.
 */
export async function GET(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const departmentId = searchParams.get('DepartmentId')
  const withBills = searchParams.get('withBills') === '1'
  const deptFilter = departmentId
    ? Prisma.sql`AND b."DepartmentId" = ${Number(departmentId)}`
    : Prisma.empty

  try {
  const rows = await prisma.$queryRaw`
    SELECT
      b."BedId", b."Bed", b."ShortName", b."Vacant", b."TotalCh", d."Department",
      b."DepartmentId" AS "DepartmentId",
      cur."AdmitionId" AS "CurrentAdmitionId",
      a."PatientName" AS "CurrentPatient",
      a."AdmitionNo" AS "CurrentAdmitionNo",
      a."AdmitionDate" AS "CurrentAdmitionDate",
      a."PhoneNo" AS "CurrentPhone",
      COALESCE(stats."BookingCount", 0) AS "BookingCount",
      COALESCE(stats."TotalFlow", 0) AS "TotalFlow"
    FROM bedmaster b
    JOIN departmentindoor d ON d."DepartmentId" = b."DepartmentId" AND d."hospital_id" = ${session.hospitalId}::integer
    LEFT JOIN LATERAL (
      -- A bed can keep several rows with Release = 'N' (stale, never closed).
      -- Only the most recent one is the bed's current occupant.
      SELECT ab."AdmitionId"
      FROM admitionbed ab
      WHERE ab."BedId" = b."BedId"
        AND ab."Release" = 'N'
        AND ab."hospital_id" = ${session.hospitalId}::integer
      ORDER BY ab."AdmitionDate" DESC NULLS LAST, ab."SlNo" DESC NULLS LAST
      LIMIT 1
    ) cur ON true
    LEFT JOIN admition a ON a."AdmitionId" = cur."AdmitionId" AND a."hospital_id" = ${session.hospitalId}::integer
    LEFT JOIN (
      SELECT "BedId", COUNT(*)::int AS "BookingCount", SUM("Rate")::float8 AS "TotalFlow"
      FROM admitionbed WHERE "hospital_id" = ${session.hospitalId}::integer GROUP BY "BedId"
    ) stats ON stats."BedId" = b."BedId"
    WHERE b."BedCh" > 0 AND b."hospital_id" = ${session.hospitalId}::integer ${deptFilter}
    ORDER BY d."Department" ASC, b."Bed" ASC
  ` as unknown as Array<Record<string, unknown> & { CurrentAdmitionId?: string | null }>

  if (!withBills) return NextResponse.json({ success: true, data: rows })

  // The Final Bill engine is query-heavy, so only a few run at a time. A single
  // patient's failure leaves Paid/Pending null instead of breaking the popup.
  const admitted = rows.filter((r) => !!r.CurrentAdmitionId)
  const bills = new Map<string, { Paid: number | null; Pending: number | null }>()
  const queue = [...admitted]
  const worker = async () => {
    for (let row = queue.shift(); row; row = queue.shift()) {
      const admissionId = String(row.CurrentAdmitionId)
      try {
        const bill = await prepareFinalBill(admissionId, session.hospitalId)
        bills.set(admissionId, bill
          ? { Paid: Number(bill.larAmt ?? 0), Pending: Math.max(0, Number(bill.netBal ?? 0)) }
          : { Paid: null, Pending: null })
      } catch {
        bills.set(admissionId, { Paid: null, Pending: null })
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, admitted.length) }, worker))

  const data = rows.map((r) => {
    const money = r.CurrentAdmitionId ? bills.get(String(r.CurrentAdmitionId)) : undefined
    return { ...r, Paid: money?.Paid ?? null, Pending: money?.Pending ?? null }
  })
  return NextResponse.json({ success: true, data })
  } catch (e: unknown) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 })
  }
}
