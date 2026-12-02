import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

async function actionNo(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

/**
 * `PUT /api/patient-actions/[id]` — partial update keyed by
 * `admin_action_no`; only keys present in the body are written.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await actionNo(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid record id' }, { status: 400 })
  }
  try {
    const existing = await prisma.patient_actions.findFirst({
      where: { admin_action_no: id, hospital_id: session.hospitalId },
      select: { admin_action_no: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 })
    }
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const has = (k: string) => body !== null && Object.prototype.hasOwnProperty.call(body, k)
    const str = (v: unknown, max: number): string => {
      const s = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : ''
      return s.slice(0, max)
    }
    const data: Record<string, unknown> = {}
    if (has('patient_name')) {
      const v = str(body?.patient_name, 255)
      if (!v) {
        return NextResponse.json({ success: false, message: 'Patient name is required' }, { status: 400 })
      }
      data.patient_name = v
    }
    if (has('age')) {
      const raw = body?.age === '' || body?.age === null || body?.age === undefined ? null : Number(body?.age)
      if (raw === null || !Number.isInteger(raw) || raw < 0 || raw > 150) {
        return NextResponse.json({ success: false, message: 'Age must be a whole number 0-150' }, { status: 400 })
      }
      data.age = raw
    }
    if (has('phone')) {
      const v = str(body?.phone, 50)
      if (!v) {
        return NextResponse.json({ success: false, message: 'Phone is required' }, { status: 400 })
      }
      data.phone = v
    }
    if (has('address')) {
      const v = str(body?.address, 1000)
      if (!v) {
        return NextResponse.json({ success: false, message: 'Address is required' }, { status: 400 })
      }
      data.address = v
    }
    if (has('case_details')) {
      const v = str(body?.case_details, 2000)
      if (!v) {
        return NextResponse.json({ success: false, message: 'Case details are required' }, { status: 400 })
      }
      data.case_details = v
    }
    if (has('bed_number')) data.bed_number = str(body?.bed_number, 50) || null
    if (has('remarks')) data.remarks = str(body?.remarks, 2000) || null

    const updated = await prisma.patient_actions.update({
      where: { admin_action_no: id },
      data: data as never,
    })
    return NextResponse.json({ success: true, message: 'Record updated successfully', data: updated })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Patient action update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update record' }, { status: 500 })
  }
}

/** `DELETE /api/patient-actions/[id]` — removes the record (tenant-scoped). */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await actionNo(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid record id' }, { status: 400 })
  }
  try {
    const existing = await prisma.patient_actions.findFirst({
      where: { admin_action_no: id, hospital_id: session.hospitalId },
      select: { admin_action_no: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 })
    }
    await prisma.patient_actions.delete({ where: { admin_action_no: id } })
    return NextResponse.json({ success: true, message: 'Record deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Patient action delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete record' }, { status: 500 })
  }
}
