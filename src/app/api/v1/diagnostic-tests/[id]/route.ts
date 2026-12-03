import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `PUT /api/v1/diagnostic-tests/{id}` — update a diagnostic test & rate,
 * scoped to `hospital_id`.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  try {
    const existing = await prisma.test.findFirst({
      where: { TestId: id, hospital_id: hospitalId },
      select: { TestId: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Diagnostic test not found' }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const name = body.Test !== undefined ? String(body.Test ?? '').trim().slice(0, 50) : undefined
    if (name !== undefined && !name) {
      return NextResponse.json({ success: false, message: 'Test name is required' }, { status: 400 })
    }

    const updated = await prisma.test.update({
      where: { TestId: id },
      data: {
        ...(name !== undefined ? { Test: name, ReportingName: name } : {}),
        ...(body.TestCode !== undefined
          ? { TestCode: body.TestCode ? String(body.TestCode).trim().slice(0, 10) : null }
          : {}),
        ...(body.Rate !== undefined && Number.isFinite(Number(body.Rate))
          ? { Rate: Math.max(0, Number(body.Rate)) }
          : {}),
        ...(body.Method !== undefined
          ? { Method: body.Method ? String(body.Method).trim().slice(0, 50) : null }
          : {}),
        ...(body.DeliveryAfter !== undefined && Number.isFinite(Number(body.DeliveryAfter))
          ? { DeliveryAfter: Math.max(0, Math.min(365, Math.round(Number(body.DeliveryAfter)))) }
          : {}),
        ...(body.Introduction !== undefined
          ? { Introduction: body.Introduction ? String(body.Introduction).trim() : null }
          : {}),
        ...(body.Active !== undefined ? { Active: body.Active === 0 || body.Active === false ? 0 : 1 } : {}),
      },
    })
    return NextResponse.json({ success: true, test: updated })
  } catch (err) {
    console.error('Update diagnostic test error:', err)
    return NextResponse.json({ success: false, message: 'Failed to update diagnostic test' }, { status: 500 })
  }
}

/**
 * `DELETE /api/v1/diagnostic-tests/{id}` — delete a diagnostic test scoped to
 * `hospital_id`.
 */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  try {
    const existing = await prisma.test.findFirst({
      where: { TestId: id, hospital_id: hospitalId },
      select: { TestId: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Diagnostic test not found' }, { status: 404 })
    }
    await prisma.test.delete({ where: { TestId: id } })
    return NextResponse.json({ success: true, message: 'Diagnostic test deleted' })
  } catch (err) {
    console.error('Delete diagnostic test error:', err)
    return NextResponse.json({ success: false, message: 'Failed to delete diagnostic test' }, { status: 500 })
  }
}
