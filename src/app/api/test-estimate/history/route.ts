import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, listEstimates } from '@/lib/test-estimate-history'

export const dynamic = 'force-dynamic'

const int = (raw: string | null, fallback: number) => {
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : fallback
}

/** Newest-first list of this tenant's saved estimates, with optional
 *  name / number / estimate-no search. */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const sp = request.nextUrl.searchParams
  const limit = Math.min(int(sp.get('limit'), DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE)

  try {
    const { rows, total } = await listEstimates({
      hospitalId: tenant.hospitalId,
      q: sp.get('q') ?? undefined,
      limit,
      offset: int(sp.get('offset'), 0),
    })
    return NextResponse.json(
      { success: true, data: rows, meta: { total, limit, offset: int(sp.get('offset'), 0) } },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (e) {
    console.error('test-estimate history error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
