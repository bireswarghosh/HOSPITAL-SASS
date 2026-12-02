import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

/** `PATCH /api/generic-medicines/[id]/status` — activate/deactivate. */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isInteger(id)) {
    return NextResponse.json({ success: false, message: 'Invalid medicine id' }, { status: 400 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (body?.is_active === undefined) {
      return NextResponse.json({ success: false, message: 'is_active is required' }, { status: 400 })
    }
    const existing = await prisma.generic_medicines.findUnique({ where: { id }, select: { id: true } })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Medicine not found' }, { status: 404 })
    }
    const updated = await prisma.generic_medicines.update({
      where: { id },
      data: { is_active: Boolean(body.is_active) },
    })
    return NextResponse.json({
      success: true,
      message: `Medicine marked ${updated.is_active ? 'Active' : 'Inactive'}`,
      data: updated,
    })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Medicine status update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to change status' }, { status: 500 })
  }
}
