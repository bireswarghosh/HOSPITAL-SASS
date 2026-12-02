import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

const MAX_RESULTS = 25
const MAX_TERM = 100

/**
 * Typeahead for the Test Calculation estimate builder.
 *
 * The legacy page paged through /tests/search/advanced and then fired a second
 * request per row at /tests/{id} just to read the Rate, so a 10-row estimate
 * cost 11 requests. This returns the id, name and Rate in one lean call.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const sp = request.nextUrl.searchParams
  const term = (sp.get('test') ?? sp.get('search') ?? '').toString().trim()
  if (!term) {
    return NextResponse.json({ success: true, data: [], total: 0 })
  }
  if (term.length > MAX_TERM) {
    return NextResponse.json(
      { success: false, message: `Search term is too long (maximum ${MAX_TERM} characters)` },
      { status: 400 }
    )
  }

  try {
    const rows = await prisma.test.findMany({
      where: {
        Active: 1,
        hospital_id: tenant.hospitalId,
        OR: [
          { Test: { contains: term, mode: 'insensitive' } },
          { ReportingName: { contains: term, mode: 'insensitive' } },
          { TestCode: { contains: term, mode: 'insensitive' } },
        ],
      },
      // Only the columns the estimate needs: FormulaText, Interpretation and
      // the rest of the row are large and unused here.
      select: { TestId: true, Test: true, Rate: true, SubDepartmentId: true },
      orderBy: [{ RSlNo: 'asc' }, { TestId: 'asc' }],
      take: MAX_RESULTS,
    })

    return NextResponse.json({
      success: true,
      total: rows.length,
      data: rows.map((r) => ({
        TestId: r.TestId,
        Test: r.Test ?? '',
        Rate: r.Rate ?? null,
        SubDepartmentId: r.SubDepartmentId,
      })),
    })
  } catch (e) {
    console.error('test-calculation search error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
