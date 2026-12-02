import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }
const INTEREST_LEVELS = ['High', 'Medium', 'Low'] as const
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function leadId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

async function owned(id: number, hospitalId: number) {
  return prisma.camping_leads.findFirst({
    where: { lead_id: id, hospital_id: hospitalId },
    select: { lead_id: true },
  })
}

/**
 * `PUT /api/camping-leads/[id]` — partial update; only keys present are
 * written. A moved `camping_id` must belong to this hospital.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await leadId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid lead id' }, { status: 400 })
  }
  try {
    if (!(await owned(id, session.hospitalId))) {
      return NextResponse.json({ success: false, message: 'Lead not found' }, { status: 404 })
    }
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const has = (k: string) => body !== null && Object.prototype.hasOwnProperty.call(body, k)
    const str = (v: unknown, max: number): string => {
      const s = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : ''
      return s.slice(0, max)
    }
    const data: Record<string, unknown> = {}
    if (has('camping_id')) {
      const camping_id = Number(body?.camping_id)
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
      data.camping_id = camping_id
    }
    if (has('lead_name')) {
      const v = str(body?.lead_name, 255)
      if (!v) {
        return NextResponse.json({ success: false, message: 'Patient name is required' }, { status: 400 })
      }
      data.lead_name = v
    }
    if (has('phone')) {
      const v = str(body?.phone, 50)
      if (!v) {
        return NextResponse.json({ success: false, message: 'Phone is required' }, { status: 400 })
      }
      data.phone = v
    }
    if (has('email')) {
      const v = str(body?.email, 255)
      if (v && !EMAIL_RE.test(v)) {
        return NextResponse.json({ success: false, message: 'Enter a valid email address' }, { status: 400 })
      }
      data.email = v || null
    }
    if (has('age')) {
      const raw = body?.age === '' || body?.age === null || body?.age === undefined ? null : Number(body?.age)
      if (raw !== null && (!Number.isInteger(raw) || raw < 0 || raw > 150)) {
        return NextResponse.json({ success: false, message: 'Age must be a whole number 0-150' }, { status: 400 })
      }
      data.age = raw
    }
    if (has('address')) data.address = str(body?.address, 1000) || null
    if (has('interest_level')) {
      const v = typeof body?.interest_level === 'string' ? body.interest_level : ''
      if (!(INTEREST_LEVELS as readonly string[]).includes(v)) {
        return NextResponse.json({ success: false, message: 'Invalid interest level' }, { status: 400 })
      }
      data.interest_level = v
    }
    if (has('source')) data.source = str(body?.source, 100) || 'Website'
    if (has('remarks')) data.remarks = str(body?.remarks, 2000) || null

    const updated = await prisma.camping_leads.update({
      where: { lead_id: id },
      data: data as never,
    })
    return NextResponse.json({ success: true, message: 'Lead updated successfully', data: updated })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Camping lead update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update lead' }, { status: 500 })
  }
}

/** `DELETE /api/camping-leads/[id]` — removes the lead (tenant-scoped). */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await leadId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid lead id' }, { status: 400 })
  }
  try {
    if (!(await owned(id, session.hospitalId))) {
      return NextResponse.json({ success: false, message: 'Lead not found' }, { status: 404 })
    }
    await prisma.camping_leads.delete({ where: { lead_id: id } })
    return NextResponse.json({ success: true, message: 'Lead deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Camping lead delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete lead' }, { status: 500 })
  }
}
