import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * Past-history master list for the EMR editor dropdown.
 * Ported from legacy `GET /past-histories`. The master table carries
 * `hospital_id`, so the list is filtered to the caller's tenant.
 */

export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const data = await prisma.$queryRawUnsafe<{ pasthistory: string | null }[]>(
      `SELECT "pasthistory" FROM "pasthistory" WHERE "hospital_id" = $1::integer AND "pasthistory" IS NOT NULL AND BTRIM("pasthistory") <> '' ORDER BY "pasthistory" ASC`,
      session.hospitalId
    )
    return NextResponse.json({ success: true, data })
  } catch (e) {
    console.error('[past-histories] failed', e)
    return NextResponse.json({ success: false, message: 'Could not load past histories' }, { status: 500 })
  }
}
