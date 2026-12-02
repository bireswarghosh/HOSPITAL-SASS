import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

async function campingId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

async function owned(id: number, hospitalId: number) {
  return prisma.camping.findFirst({
    where: { camping_id: id, hospital_id: hospitalId },
    select: { camping_id: true },
  })
}

/** `GET /api/camping/[id]` — single camping with its doctors and leads. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await campingId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid camping id' }, { status: 400 })
  }
  try {
    const row = await prisma.camping.findFirst({
      where: { camping_id: id, hospital_id: session.hospitalId },
      include: {
        camping_doctors: { orderBy: { id: 'asc' } },
        _count: { select: { camping_leads: true } },
      },
    })
    if (!row) {
      return NextResponse.json({ success: false, message: 'Camping not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data: row })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Camping read failed',
    })
    return NextResponse.json({ success: false, message: 'Camping read failed' }, { status: 500 })
  }
}

/**
 * `PUT /api/camping/[id]` — partial update; only keys present are written.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await campingId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid camping id' }, { status: 400 })
  }
  try {
    if (!(await owned(id, session.hospitalId))) {
      return NextResponse.json({ success: false, message: 'Camping not found' }, { status: 404 })
    }
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const has = (k: string) => body !== null && Object.prototype.hasOwnProperty.call(body, k)
    const str = (v: unknown, max: number): string => {
      const s = typeof v === 'string' ? v.trim() : ''
      return s.slice(0, max)
    }
    const data: Record<string, unknown> = {}
    for (const [key, max] of [
      ['camping_name', 255],
      ['location', 255],
      ['organizer_name', 255],
      ['contact_details', 255],
    ] as const) {
      if (has(key)) {
        const v = str(body?.[key], max)
        if (!v) {
          return NextResponse.json({ success: false, message: `${key.replace(/_/g, ' ')} is required` }, { status: 400 })
        }
        data[key] = v
      }
    }
    for (const key of ['start_date', 'end_date'] as const) {
      if (has(key)) {
        const raw = body?.[key]
        const s = typeof raw === 'string' ? raw.trim().slice(0, 10) : ''
        if (!DATE_RE.test(s)) {
          return NextResponse.json({ success: false, message: 'Dates must be YYYY-MM-DD' }, { status: 400 })
        }
        data[key] = new Date(`${s}T00:00:00`)
      }
    }
    if (has('participants_count')) {
      const raw = body?.participants_count
      const n = raw === '' || raw === null || raw === undefined ? 0 : Number(raw)
      if (!Number.isInteger(n) || n < 0) {
        return NextResponse.json(
          { success: false, message: 'Participants count must be a whole number 0 or more' },
          { status: 400 }
        )
      }
      data.participants_count = n
    }
    if (has('remarks')) data.remarks = str(body?.remarks, 2000) || null

    const updated = await prisma.camping.update({
      where: { camping_id: id },
      data: data as never,
    })
    return NextResponse.json({ success: true, message: 'Camping updated successfully', data: updated })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Camping update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update camping' }, { status: 500 })
  }
}

/**
 * `DELETE /api/camping/[id]` — removes the camping; doctors and leads fall
 * away through their FK cascades.
 */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await campingId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid camping id' }, { status: 400 })
  }
  try {
    if (!(await owned(id, session.hospitalId))) {
      return NextResponse.json({ success: false, message: 'Camping not found' }, { status: 404 })
    }
    await prisma.camping.delete({ where: { camping_id: id } })
    return NextResponse.json({ success: true, message: 'Camping deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Camping delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete camping' }, { status: 500 })
  }
}
