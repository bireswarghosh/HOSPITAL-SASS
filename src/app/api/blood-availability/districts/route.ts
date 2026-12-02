import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

const ERAKT_BASE = 'https://eraktkosh.mohfw.gov.in/BLDAHIMS/bloodbank/nearbyBB.cnt'

/**
 * GET /api/blood-availability/districts?stateCode=19
 *
 * District list for the eRaktKosh stock-availability form. Proxied so the
 * browser never talks to the government portal directly and the session stays
 * inside the app.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const stateCode = (request.nextUrl.searchParams.get('stateCode') ?? '').trim()
  if (!/^-?\d+$/.test(stateCode)) {
    return NextResponse.json({ success: false, message: 'Invalid state code' }, { status: 400 })
  }

  try {
    const params = new URLSearchParams({
      hmode: 'GETDISTRICTLIST',
      selectedStateCode: stateCode,
    })
    const response = await fetch(`${ERAKT_BASE}?${params.toString()}`, {
      headers: {
        Accept: 'application/json, text/javascript, */*; q=0.01',
        Referer: 'https://eraktkosh.mohfw.gov.in/BLDAHIMS/bloodbank/stockAvailability.cnt',
        'User-Agent': 'Mozilla/5.0 (compatible; LordsHealthCare/1.0)',
        'X-Requested-With': 'XMLHttpRequest',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) {
      return NextResponse.json(
        { success: false, message: `eRaktKosh returned ${response.status}` },
        { status: 502 }
      )
    }
    const payload = (await response.json()) as {
      records?: { id?: unknown; value?: unknown }[]
    }
    const data = (payload.records ?? [])
      .map((row) => ({
        id: String(row.value ?? ''),
        name: String(row.id ?? '').trim(),
      }))
      .filter((row) => row.id && row.name)
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to load districts',
      },
      { status: 502 }
    )
  }
}
