import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

export const dynamic = 'force-dynamic'

const DEFAULT_LIMIT = 10
const MAX_LIMIT = 100

function parsePrice(value: unknown): number | null | { error: string } {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const n = Number(String(value).trim())
  if (!Number.isFinite(n) || n < 0) return { error: 'Price must be a non-negative number' }
  return Math.round(n * 100) / 100
}

/**
 * `GET /api/generic-medicines?page=&limit=&search=` — paginated medicine
 * master, search spanning name, generic name, manufacturer, strength and
 * dosage form. (Legacy: `GET /generic-medicines`.)
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const sp = request.nextUrl.searchParams
    const page = Math.max(1, Number(sp.get('page')) || 1)
    const limit = Math.min(MAX_LIMIT, Math.max(1, Number(sp.get('limit')) || DEFAULT_LIMIT))
    const search = (sp.get('search') ?? sp.get('q') ?? '').toString().trim()
    const dosageForm = (sp.get('dosageForm') ?? '').toString().trim()
    const manufacturer = (sp.get('manufacturer') ?? '').toString().trim()
    const status = (sp.get('status') ?? 'all').toString().toLowerCase()

    const filters: Record<string, unknown>[] = []
    if (search) {
      filters.push({
        OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { generic_name: { contains: search, mode: 'insensitive' as const } },
          { manufacturer: { contains: search, mode: 'insensitive' as const } },
          { strength: { contains: search, mode: 'insensitive' as const } },
          { dosage_form: { contains: search, mode: 'insensitive' as const } },
        ],
      })
    }
    if (dosageForm && dosageForm !== 'all') filters.push({ dosage_form: dosageForm })
    if (manufacturer && manufacturer !== 'all') filters.push({ manufacturer })
    if (status === 'active') filters.push({ is_active: true })
    else if (status === 'inactive') filters.push({ is_active: false })
    const where = filters.length === 0 ? {} : filters.length === 1 ? filters[0] : { AND: filters }

    const allowedSort = new Set([
      'id',
      'name',
      'generic_name',
      'manufacturer',
      'strength',
      'dosage_form',
      'price',
      'is_active',
    ])
    const sortByRaw = (sp.get('sortBy') ?? 'id').toString()
    const sortBy = allowedSort.has(sortByRaw) ? sortByRaw : 'id'
    const sortOrder = (sp.get('sortOrder') ?? 'DESC').toString().toUpperCase() === 'ASC' ? 'asc' : 'desc'

    const [totalItems, rows] = await Promise.all([
      prisma.generic_medicines.count({ where }),
      prisma.generic_medicines.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ])
    return NextResponse.json({
      success: true,
      data: rows,
      pagination: {
        currentPage: page,
        itemsPerPage: limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/generic-medicines',
      status: 500,
      message: e instanceof Error ? e.message : 'Medicine list failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to fetch medicines' }, { status: 500 })
  }
}

/**
 * `POST /api/generic-medicines` — JSON body mirroring the legacy create
 * endpoint: `name` + `genericName` required; `manufacturer`, `strength`,
 * `dosageForm`, `price`, `description` optional.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const name = typeof body?.name === 'string' ? body.name.trim() : ''
    const genericName = typeof body?.genericName === 'string' ? body.genericName.trim() : ''
    if (!name) {
      return NextResponse.json({ success: false, message: 'Medicine name is required' }, { status: 400 })
    }
    if (!genericName) {
      return NextResponse.json({ success: false, message: 'Generic name is required' }, { status: 400 })
    }
    const price = parsePrice(body?.price)
    if (price !== null && typeof price === 'object') {
      return NextResponse.json({ success: false, message: price.error }, { status: 400 })
    }
    const str = (v: unknown, max: number): string | null => {
      const s = typeof v === 'string' ? v.trim() : ''
      return s === '' ? null : s.slice(0, max)
    }
    const created = await prisma.generic_medicines.create({
      data: {
        name: name.slice(0, 255),
        generic_name: genericName.slice(0, 255),
        manufacturer: str(body?.manufacturer, 255),
        strength: str(body?.strength, 100),
        dosage_form: str(body?.dosageForm, 100),
        price: price ?? 0,
        description: str(body?.description, 2000),
        is_active:
          body?.is_active === undefined ? true : Boolean(body.is_active),
      },
    })
    return NextResponse.json(
      { success: true, message: 'Medicine created successfully', data: created },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Medicine create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to create medicine' }, { status: 500 })
  }
}
