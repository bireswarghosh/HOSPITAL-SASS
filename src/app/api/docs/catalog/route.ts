import { NextResponse } from 'next/server'
import { buildApiCatalog } from '@/lib/api-catalog.server'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * GET /api/docs/catalog
 *
 * JSON form of the live API inventory used by /api-docs and the Postman export.
 * Signed-in hospital users only: the route list is internal reconnaissance if
 * exposed anonymously.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const catalog = buildApiCatalog()
  return NextResponse.json(
    { success: true, ...catalog },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
