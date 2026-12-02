import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

export const dynamic = 'force-dynamic'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 200
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function toDayStart(v: string | null): Date | null {
  if (!v || !DATE_RE.test(v)) return null
  return new Date(`${v}T00:00:00`)
}

function toDayEnd(v: string | null): Date | null {
  if (!v || !DATE_RE.test(v)) return null
  return new Date(`${v}T23:59:59.999`)
}

/**
 * `GET /api/patient-actions?page=&search=&fromDate=&toDate=` — Daily Manager
 * Activity rows for this hospital, newest first. Search spans patient name,
 * case details, bed number and phone.
 * (Legacy: `GET /patient-actions?page=&search=`.)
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
    const from = toDayStart(sp.get('fromDate'))
    const to = toDayEnd(sp.get('toDate'))

    const where = {
      hospital_id: session.hospitalId,
      ...(search
        ? {
            OR: [
              { patient_name: { contains: search, mode: 'insensitive' as const } },
              { case_details: { contains: search, mode: 'insensitive' as const } },
              { bed_number: { contains: search, mode: 'insensitive' as const } },
              { phone: { contains: search } },
            ],
          }
        : {}),
      ...(from || to ? { created_at: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    }

    const [total, rows] = await Promise.all([
      prisma.patient_actions.count({ where }),
      prisma.patient_actions.findMany({
        where,
        orderBy: { admin_action_no: 'desc' },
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
      path: '/api/patient-actions',
      status: 500,
      message: e instanceof Error ? e.message : 'Patient actions list failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to fetch patient records' }, { status: 500 })
  }
}

/**
 * `POST /api/patient-actions` — JSON body mirroring the legacy create
 * endpoint: `patient_name`, `age`, `phone`, `address`, `case_details`
 * required; `bed_number`, `remarks` optional.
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
    const patient_name = str(body?.patient_name, 255)
    const phone = str(body?.phone, 50)
    const address = str(body?.address, 1000)
    const case_details = str(body?.case_details, 2000)
    const ageRaw = body?.age === '' || body?.age === null || body?.age === undefined ? null : Number(body?.age)

    if (!patient_name) {
      return NextResponse.json({ success: false, message: 'Patient name is required' }, { status: 400 })
    }
    if (ageRaw === null || !Number.isInteger(ageRaw) || ageRaw < 0 || ageRaw > 150) {
      return NextResponse.json({ success: false, message: 'Age must be a whole number 0-150' }, { status: 400 })
    }
    if (!phone) {
      return NextResponse.json({ success: false, message: 'Phone is required' }, { status: 400 })
    }
    if (!address) {
      return NextResponse.json({ success: false, message: 'Address is required' }, { status: 400 })
    }
    if (!case_details) {
      return NextResponse.json({ success: false, message: 'Case details are required' }, { status: 400 })
    }

    const created = await prisma.patient_actions.create({
      data: {
        hospital_id: session.hospitalId,
        patient_name,
        age: ageRaw,
        phone,
        address,
        case_details,
        bed_number: str(body?.bed_number, 50) || null,
        remarks: str(body?.remarks, 2000) || null,
      },
    })
    return NextResponse.json(
      { success: true, message: 'Patient record added successfully', data: created },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Patient action create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to save patient record' }, { status: 500 })
  }
}
