import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { prepareFinalBill } from '@/lib/final-bill-prepare'

type DeptMoney = {
  DepartmentId: number
  Department: string | null
  Paid: number
  Pending: number
  Patients: number
}

const MONEY_CACHE_MS = 60_000
const moneyCache = new Map<number, { at: number; data: DeptMoney[] }>()

/**
 * Collected and outstanding money per indoor department.
 *
 * For every chargeable bed that currently has an occupant it runs the Final
 * Bill engine and sums the result per department:
 *   `Paid`    - advance receipts collected so far
 *   `Pending` - live charges accrued so far minus those advances
 *
 * Only occupied beds contribute, so a department with free beds still reports
 * the money position of the patients actually admitted under it. The engine is
 * query-heavy, so bills run with bounded concurrency; a patient whose bill
 * cannot be computed is skipped rather than failing the whole response.
 *
 * This is deliberately a separate endpoint from `/api/bed-status/summary` so
 * the fast bed counts can render before these totals finish.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  // Each call runs the Final Bill engine for every occupied bed, so a short
  // per-process cache keeps dashboard reloads from re-billing the whole hospital.
  const cached = moneyCache.get(session.hospitalId)
  if (cached && Date.now() - cached.at < MONEY_CACHE_MS) {
    return NextResponse.json({ success: true, data: cached.data, cached: true })
  }

  try {
    const beds = await prisma.$queryRaw`
      SELECT d."DepartmentId", d."Department", cur."AdmitionId"
      FROM bedmaster b
      JOIN departmentindoor d ON d."DepartmentId" = b."DepartmentId" AND d."hospital_id" = ${session.hospitalId}::integer
      JOIN LATERAL (
        -- Same rule as /api/bed-status/beds: only the most recent open
        -- admission on a bed is its current occupant.
        SELECT ab."AdmitionId"
        FROM admitionbed ab
        WHERE ab."BedId" = b."BedId"
          AND ab."Release" = 'N'
          AND ab."hospital_id" = ${session.hospitalId}::integer
        ORDER BY ab."AdmitionDate" DESC NULLS LAST, ab."SlNo" DESC NULLS LAST
        LIMIT 1
      ) cur ON true
      WHERE b."BedCh" > 0 AND b."hospital_id" = ${session.hospitalId}::integer
    ` as unknown as Array<{ DepartmentId: number; Department: string | null; AdmitionId: string }>

    const totals = new Map<number, DeptMoney>()
    for (const bed of beds) {
      if (!totals.has(bed.DepartmentId)) {
        totals.set(bed.DepartmentId, {
          DepartmentId: bed.DepartmentId,
          Department: bed.Department,
          Paid: 0,
          Pending: 0,
          Patients: 0,
        })
      }
    }

    const queue = [...beds]
    const worker = async () => {
      for (let bed = queue.shift(); bed; bed = queue.shift()) {
        const bucket = totals.get(bed.DepartmentId)
        if (!bucket) continue
        try {
          const bill = await prepareFinalBill(String(bed.AdmitionId), session.hospitalId)
          if (!bill) continue
          bucket.Paid += Number(bill.larAmt ?? 0)
          bucket.Pending += Math.max(0, Number(bill.netBal ?? 0))
          bucket.Patients += 1
        } catch {
          // One unreadable admission must not blank the department totals.
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(6, beds.length) }, worker))

    const data = [...totals.values()]
    moneyCache.set(session.hospitalId, { at: Date.now(), data })
    return NextResponse.json({ success: true, data })
  } catch (e: unknown) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    )
  }
}
