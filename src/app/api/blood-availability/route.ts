import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

const ERAKT_BASE = 'https://eraktkosh.mohfw.gov.in/BLDAHIMS/bloodbank/nearbyBB.cnt'
const CACHE_MS = 60_000

type BloodBank = {
  id: string
  name: string
  address: string
  phone: string | null
  email: string | null
  type: string
  available: boolean
  availabilityText: string
  counts: Record<string, number>
  updatedAt: string | null
  category: string | null
}

const cache = new Map<string, { at: number; data: BloodBank[] }>()

const BLOOD_GROUPS = new Set(['all', '11', '12', '13', '14', '15', '16', '17', '18', '22', '23'])
const COMPONENTS = new Set(['11', '12', '13', '14', '16', '17', '18', '19', '20', '21', '23', '28', '29', '30'])

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
}

function stripHtml(value: string): string {
  return decodeEntities(
    value
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

function parseBank(row: unknown[]): BloodBank | null {
  if (!Array.isArray(row) || row.length < 2) return null
  const id = String(row[0] ?? '')
  const bankHtml = String(row[1] ?? '')
  const rawType = row[2] == null ? '' : String(row[2])
  const availabilityHtml = String(row[3] ?? '')
  const updatedAt = row[4] == null ? null : String(row[4])
  const category = row[5] == null ? null : String(row[5])

  const lines = stripHtml(bankHtml)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const nameLine = lines[0] && lines[0] !== '-' ? lines[0] : 'Blood Bank'
  const contactLine = lines.find((line) => /Phone:|Email:/i.test(line)) ?? ''
  const address = lines
    .filter((line) => line !== nameLine && line !== contactLine && line !== '-')
    .join(', ')

  const phone = contactLine.match(/Phone:\s*([^,]+)/i)?.[1]?.trim() || null
  const email = contactLine.match(/Email:\s*([^\s,]+)/i)?.[1]?.trim() || null

  const availabilityText = stripHtml(availabilityHtml).replace(/\n+/g, ' ').trim()
  const available = /available/i.test(availabilityText) && !/not available/i.test(availabilityText)
  const counts: Record<string, number> = {}
  for (const match of availabilityText.matchAll(/(AB|A|B|O|Oh)\s*([+-])\s*Ve\s*:\s*(\d+)/gi)) {
    const group = `${match[1].toUpperCase()}${match[2]}Ve`
    counts[group] = Number(match[3])
  }

  return {
    id,
    name: nameLine,
    address,
    phone,
    email,
    type: rawType && rawType !== 'null' ? rawType : 'Unknown',
    available,
    availabilityText: availabilityText || 'No stock information',
    counts,
    updatedAt,
    category,
  }
}

/**
 * GET /api/blood-availability?stateCode=&districtCode=&bloodGroup=&bloodComponent=
 *
 * Live blood-stock search proxied from the Government of India eRaktKosh
 * portal (`nearbyBB.cnt?hmode=GETNEARBYSTOCKDETAILS`). Returns one row per
 * blood bank with parsed availability, counts, address and contact details.
 * Results are cached for 60 seconds; the portal itself is updated by each
 * blood bank and should be treated as indicative.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const sp = request.nextUrl.searchParams
  const stateCode = (sp.get('stateCode') ?? '19').trim()
  const districtCode = (sp.get('districtCode') ?? '-1').trim()
  const bloodGroup = (sp.get('bloodGroup') ?? 'all').trim()
  const bloodComponent = (sp.get('bloodComponent') ?? '11').trim()

  if (!/^-?\d+$/.test(stateCode) || !/^-?\d+$/.test(districtCode)) {
    return NextResponse.json({ success: false, message: 'Invalid state or district' }, { status: 400 })
  }
  if (!BLOOD_GROUPS.has(bloodGroup)) {
    return NextResponse.json({ success: false, message: 'Invalid blood group' }, { status: 400 })
  }
  if (!COMPONENTS.has(bloodComponent)) {
    return NextResponse.json({ success: false, message: 'Invalid blood component' }, { status: 400 })
  }

  const cacheKey = `${stateCode}|${districtCode}|${bloodGroup}|${bloodComponent}`
  const cached = cache.get(cacheKey)
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return NextResponse.json(
      {
        success: true,
        data: cached.data,
        meta: {
          stateCode,
          districtCode,
          bloodGroup,
          bloodComponent,
          count: cached.data.length,
          fetchedAt: new Date(cached.at).toISOString(),
          cached: true,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  }

  try {
    const params = new URLSearchParams({
      hmode: 'GETNEARBYSTOCKDETAILS',
      stateCode,
      districtCode,
      bloodGroup,
      bloodComponent,
      lang: 'en',
    })
    const response = await fetch(`${ERAKT_BASE}?${params.toString()}`, {
      headers: {
        Accept: 'application/json, text/javascript, */*; q=0.01',
        Referer: 'https://eraktkosh.mohfw.gov.in/BLDAHIMS/bloodbank/stockAvailability.cnt',
        'User-Agent': 'Mozilla/5.0 (compatible; LordsHealthCare/1.0)',
        'X-Requested-With': 'XMLHttpRequest',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) {
      return NextResponse.json(
        { success: false, message: `eRaktKosh returned ${response.status}` },
        { status: 502 }
      )
    }
    const payload = (await response.json()) as { data?: unknown[] }
    const data = (payload.data ?? [])
      .map((row) => parseBank(row as unknown[]))
      .filter((row): row is BloodBank => row !== null)

    if (cache.size > 200) cache.clear()
    cache.set(cacheKey, { at: Date.now(), data })

    return NextResponse.json(
      {
        success: true,
        data,
        meta: {
          stateCode,
          districtCode,
          bloodGroup,
          bloodComponent,
          count: data.length,
          fetchedAt: new Date().toISOString(),
          cached: false,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to reach eRaktKosh',
      },
      { status: 502 }
    )
  }
}
