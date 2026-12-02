import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

const STATUSES = ['new', 'contacted', 'demo_given', 'converted', 'rejected'] as const

function leadId(params: { id: string }) {
  const id = Number(params.id)
  return Number.isInteger(id) && id > 0 ? id : null
}

/**
 * GET /api/saas-admin/leads/[id] — one lead with its demo hospital (if issued).
 */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ request: _request })
  if (access instanceof NextResponse) return access

  const id = leadId(await params)
  if (!id) return NextResponse.json({ success: false, message: 'Invalid lead id' }, { status: 400 })
  const lead = await prisma.hospital_lead.findUnique({ where: { id } })
  if (!lead) return NextResponse.json({ success: false, message: 'Lead not found' }, { status: 404 })
  return NextResponse.json({ success: true, data: lead })
}

/**
 * PATCH /api/saas-admin/leads/[id] — move a lead through the pipeline
 * (`status` only). Converting to a hospital is a separate manual onboarding;
 * pass `converted_hospital_id` alongside `status: 'converted'` to link it.
 */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const id = leadId(await params)
  if (!id) return NextResponse.json({ success: false, message: 'Invalid lead id' }, { status: 400 })

  let body: { status?: unknown; converted_hospital_id?: unknown; notes?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const data: Record<string, unknown> = { updated_at: new Date() }
  if (body.status !== undefined) {
    const status = String(body.status)
    if (!(STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ success: false, message: `status must be one of: ${STATUSES.join(', ')}` }, { status: 400 })
    }
    data.status = status
  }
  if (body.converted_hospital_id !== undefined && body.converted_hospital_id !== null) {
    const hid = Number(body.converted_hospital_id)
    if (!Number.isInteger(hid) || hid <= 0) {
      return NextResponse.json({ success: false, message: 'converted_hospital_id must be a hospital id' }, { status: 400 })
    }
    const hospital = await prisma.hospital.findUnique({ where: { hospital_id: hid }, select: { hospital_id: true } })
    if (!hospital) return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })
    data.converted_hospital_id = hid
  }

  try {
    const lead = await prisma.hospital_lead.update({ where: { id }, data })
    await logSaasAction({
      admin: access.admin,
      action: 'lead.update',
      page: '/saas-admin/leads',
      details: `Updated lead #${id} (${Object.keys(data).join(', ')})`,
      request,
    })
    return NextResponse.json({ success: true, data: lead })
  } catch {
    return NextResponse.json({ success: false, message: 'Lead not found' }, { status: 404 })
  }
}

/**
 * DELETE /api/saas-admin/leads/[id] — drop a junk/duplicate lead. Leads hold
 * no tenant data, so this is always safe (unlike hospital deletion).
 */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const id = leadId(await params)
  if (!id) return NextResponse.json({ success: false, message: 'Invalid lead id' }, { status: 400 })
  try {
    await prisma.hospital_lead.delete({ where: { id } })
    await logSaasAction({
      admin: access.admin,
      action: 'lead.delete',
      page: '/saas-admin/leads',
      details: `Deleted lead #${id}`,
      request,
    })
    return NextResponse.json({ success: true, message: 'Lead deleted' })
  } catch {
    return NextResponse.json({ success: false, message: 'Lead not found' }, { status: 404 })
  }
}
