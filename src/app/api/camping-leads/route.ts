import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

export const dynamic = 'force-dynamic'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 500
const INTEREST_LEVELS = ['High', 'Medium', 'Low'] as const
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * `GET /api/camping-leads?page=&search=&camping_id=&limit=` — leads for this
 * hospital with their camping name, newest first.
 * (Legacy: `GET /camping-leads?page=&search=&camping_id=`.)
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
    const rawCamping = sp.get('camping_id') ?? ''
    const campingId = rawCamping === '' ? null : Number(rawCamping)

    const where = {
      hospital_id: session.hospitalId,
      ...(campingId !== null && Number.isInteger(campingId) ? { camping_id: campingId } : {}),
      ...(search
        ? {
            OR: [
              { lead_name: { contains: search, mode: 'insensitive' as const } },
              { phone: { contains: search } },
              { email: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    }

    const [total, rows] = await Promise.all([
      prisma.camping_leads.count({ where }),
      prisma.camping_leads.findMany({
        where,
        include: { camping: { select: { camping_id: true, camping_name: true, location: true } } },
        orderBy: { lead_id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ])
    return NextResponse.json({
      success: true,
      data: rows.map((r) => ({ ...r, camping_name: r.camping?.camping_name ?? '—' })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/camping-leads',
      status: 500,
      message: e instanceof Error ? e.message : 'Camping leads list failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to fetch lead records' }, { status: 500 })
  }
}

/**
 * `POST /api/camping-leads` — JSON body mirroring the legacy create
 * endpoint. The camping must belong to this hospital.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const str = (v: unknown, max: number): string => {
      const s = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : ''
      return s.slice(0, max)
    }
    const camping_id = Number(body?.camping_id)
    const lead_name = str(body?.lead_name, 255)
    const phone = str(body?.phone, 50)
    const email = str(body?.email, 255)
    const rawAge = body?.age === '' || body?.age === null || body?.age === undefined ? null : Number(body?.age)
    const interest_level =
      typeof body?.interest_level === 'string' && (INTEREST_LEVELS as readonly string[]).includes(body.interest_level)
        ? body.interest_level
        : 'High'
    const source = str(body?.source, 100) || 'Website'

    if (!Number.isInteger(camping_id) || camping_id <= 0) {
      return NextResponse.json({ success: false, message: 'Camping is required' }, { status: 400 })
    }
    const camping = await prisma.camping.findFirst({
      where: { camping_id, hospital_id: session.hospitalId },
      select: { camping_id: true },
    })
    if (!camping) {
      return NextResponse.json({ success: false, message: 'Camping not found' }, { status: 404 })
    }
    if (!lead_name) {
      return NextResponse.json({ success: false, message: 'Patient name is required' }, { status: 400 })
    }
    if (!phone) {
      return NextResponse.json({ success: false, message: 'Phone is required' }, { status: 400 })
    }
    if (email && !EMAIL_RE.test(email)) {
      return NextResponse.json({ success: false, message: 'Enter a valid email address' }, { status: 400 })
    }
    if (rawAge !== null && (!Number.isInteger(rawAge) || rawAge < 0 || rawAge > 150)) {
      return NextResponse.json({ success: false, message: 'Age must be a whole number 0-150' }, { status: 400 })
    }

    const created = await prisma.camping_leads.create({
      data: {
        hospital_id: session.hospitalId,
        camping_id,
        lead_name,
        phone,
        email: email || null,
        age: rawAge,
        address: str(body?.address, 1000) || null,
        interest_level,
        source,
        remarks: str(body?.remarks, 2000) || null,
      },
    })
    return NextResponse.json(
      { success: true, message: 'Lead added successfully', data: created },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Camping lead create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to save lead' }, { status: 500 })
  }
}
