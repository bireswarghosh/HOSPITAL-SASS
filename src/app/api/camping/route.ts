import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

export const dynamic = 'force-dynamic'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 200
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function parseDay(value: unknown): { date: Date | null; error?: string } {
  if (value === null || value === undefined || String(value).trim() === '') return { date: null }
  const s = String(value).trim().slice(0, 10)
  if (!DATE_RE.test(s)) return { date: null, error: 'Dates must be YYYY-MM-DD' }
  const d = new Date(`${s}T00:00:00`)
  if (Number.isNaN(d.getTime())) return { date: null, error: 'Invalid date' }
  return { date: d }
}

/**
 * `GET /api/camping?page=&search=` — camping events for this hospital,
 * newest first. (Legacy: `GET /camping?page=&search=`.)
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

    const where = {
      hospital_id: session.hospitalId,
      ...(search
        ? {
            OR: [
              { camping_name: { contains: search, mode: 'insensitive' as const } },
              { location: { contains: search, mode: 'insensitive' as const } },
              { organizer_name: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    }

    const [total, rows] = await Promise.all([
      prisma.camping.count({ where }),
      prisma.camping.findMany({
        where,
        include: {
          _count: { select: { camping_doctors: true, camping_leads: true } },
        },
        orderBy: { camping_id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ])
    return NextResponse.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/camping',
      status: 500,
      message: e instanceof Error ? e.message : 'Camping list failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to fetch camping records' }, { status: 500 })
  }
}

/**
 * `POST /api/camping` — JSON body mirroring the legacy create endpoint.
 * Doctors are attached afterwards through `/api/camping-doctors`, exactly
 * like the legacy screen (which POSTed them one by one after the camping).
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const str = (v: unknown, max: number): string => {
      const s = typeof v === 'string' ? v.trim() : ''
      return s.slice(0, max)
    }
    const camping_name = str(body?.camping_name, 255)
    const location = str(body?.location, 255)
    const organizer_name = str(body?.organizer_name, 255)
    const contact_details = str(body?.contact_details, 255)
    const start_date = parseDay(body?.start_date)
    const end_date = parseDay(body?.end_date)
    const rawCount = body?.participants_count

    if (!camping_name) {
      return NextResponse.json({ success: false, message: 'Camping name is required' }, { status: 400 })
    }
    if (!location) {
      return NextResponse.json({ success: false, message: 'Location is required' }, { status: 400 })
    }
    if (!start_date.date) {
      return NextResponse.json(
        { success: false, message: start_date.error ?? 'Start date is required' },
        { status: 400 }
      )
    }
    if (!end_date.date) {
      return NextResponse.json(
        { success: false, message: end_date.error ?? 'End date is required' },
        { status: 400 }
      )
    }
    if (end_date.date < start_date.date) {
      return NextResponse.json({ success: false, message: 'End date cannot be before start date' }, { status: 400 })
    }
    if (!organizer_name) {
      return NextResponse.json({ success: false, message: 'Organizer name is required' }, { status: 400 })
    }
    if (!contact_details) {
      return NextResponse.json({ success: false, message: 'Contact details are required' }, { status: 400 })
    }
    const participants_count =
      rawCount === '' || rawCount === null || rawCount === undefined ? 0 : Number(rawCount)
    if (!Number.isInteger(participants_count) || participants_count < 0) {
      return NextResponse.json(
        { success: false, message: 'Participants count must be a whole number 0 or more' },
        { status: 400 }
      )
    }

    const created = await prisma.camping.create({
      data: {
        hospital_id: session.hospitalId,
        camping_name,
        location,
        start_date: start_date.date,
        end_date: end_date.date,
        organizer_name,
        contact_details,
        participants_count,
        remarks: str(body?.remarks, 2000) || null,
      },
    })
    return NextResponse.json(
      { success: true, message: 'Camping created successfully', data: created },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Camping create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to save camping' }, { status: 500 })
  }
}
