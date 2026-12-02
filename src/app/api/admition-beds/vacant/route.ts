import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { toIntOrNull, VACANT_FREE } from '@/lib/bed-transfer'

export const dynamic = 'force-dynamic'

/**
 * Bed picker source for the transfer form and the "available beds" popup.
 *
 * Three modes, all off the same `Vacant = 'Y'` grid flag so the popup can never
 * offer a bed the form then rejects:
 *
 * - no parameter: every indoor department with a count of its free beds, so the
 *   dropdown can say "ICU (10)" and the nurse can see before picking that a ward
 *   has none;
 * - `?departmentId=N`: the free beds in that one department (the form's picker);
 * - `?scope=all`: every free bed with its department, for the popup on the list.
 *
 * Only `Vacant = 'Y'` is offered, matching the legacy `GET /bedMaster/Vacant`.
 * That is a small set in the live data - 55 of 923 beds - because most rows carry
 * a `Vacant` of `'V'`, which is neither free nor occupied. Those are left alone
 * rather than guessed at: `Vacant` is owned by the Bed Master screen, and this
 * screen must not reclassify beds the user has to maintain there.
 *
 * Deliberately not `/api/available-beds`: that endpoint means "not assigned to a
 * nurse station" (`BedId NOT IN nursestationdtl`), which is a different set from
 * the `Vacant` flag the transfer form writes to. Reusing it here would let a user
 * pick a bed in the popup that the form then refuses as occupied.
 *
 * `OpenHolds` counts the open (`Release = 'N'`) transfer rows pointing at a bed
 * that the grid still calls free. The two sources disagree on 196 rows in the
 * live table, so a handful of the 55 beds offered here are recorded as occupied
 * elsewhere. That is reported rather than hidden or silently corrected: the fix
 * belongs in Bed Master, and quietly re-flagging 196 beds from a read screen
 * would be a worse surprise than a badge.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const scope = String(searchParams.get('scope') ?? '').trim().toLowerCase()
  const departmentId = toIntOrNull(searchParams.get('departmentId'))

  try {
    const departments = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT d."DepartmentId", d."Department",
              (SELECT COUNT(*)::integer
                 FROM bedmaster b
                WHERE b."DepartmentId" = d."DepartmentId"
                  AND b."hospital_id" = d."hospital_id"
                  AND b."Vacant" = $2) AS "VacantCount"
         FROM departmentindoor d
        WHERE d."hospital_id" = $1::integer
        ORDER BY d."Department" ASC`,
      session.hospitalId,
      VACANT_FREE
    )

    if (scope === 'all') {
      const beds = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT b."BedId", b."Bed", b."ShortName", b."BedCh", b."AtttndantCh", b."RMOCh", b."TotalCh",
                b."DepartmentId", COALESCE(d."Department", 'Unassigned') AS "DepartmentName",
                (SELECT COUNT(*)::integer FROM admitionbed t
                  WHERE t."BedId" = b."BedId" AND t."hospital_id" = b."hospital_id"
                    AND t."Release" = 'N') AS "OpenHolds"
           FROM bedmaster b
           LEFT JOIN departmentindoor d
             ON d."DepartmentId" = b."DepartmentId" AND d."hospital_id" = b."hospital_id"
          WHERE b."hospital_id" = $1::integer AND b."Vacant" = $2
          ORDER BY d."Department" ASC, b."Bed" ASC`,
        session.hospitalId,
        VACANT_FREE
      )
      return NextResponse.json({ success: true, departments, beds })
    }

    if (departmentId === null) {
      return NextResponse.json({ success: true, departments, beds: [] })
    }

    const beds = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT b."BedId", b."Bed", b."ShortName", b."BedCh", b."AtttndantCh", b."RMOCh", b."TotalCh",
              (SELECT COUNT(*)::integer FROM admitionbed t
                WHERE t."BedId" = b."BedId" AND t."hospital_id" = b."hospital_id"
                  AND t."Release" = 'N') AS "OpenHolds"
         FROM bedmaster b
        WHERE b."DepartmentId" = $1 AND b."hospital_id" = $2::integer AND b."Vacant" = $3
        ORDER BY b."Bed" ASC`,
      departmentId,
      session.hospitalId,
      VACANT_FREE
    )

    return NextResponse.json({ success: true, departments, beds })
  } catch (e) {
    console.error('admition-beds vacant error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
