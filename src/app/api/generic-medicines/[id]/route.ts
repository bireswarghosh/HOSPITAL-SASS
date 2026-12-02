import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

async function medicineId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

function parsePrice(value: unknown): number | null | { error: string } {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const n = Number(String(value).trim())
  if (!Number.isFinite(n) || n < 0) return { error: 'Price must be a non-negative number' }
  return Math.round(n * 100) / 100
}

/** `GET /api/generic-medicines/[id]` — single medicine. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await medicineId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid medicine id' }, { status: 400 })
  }
  try {
    const row = await prisma.generic_medicines.findUnique({ where: { id } })
    if (!row) {
      return NextResponse.json({ success: false, message: 'Medicine not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data: row })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Medicine read failed',
    })
    return NextResponse.json({ success: false, message: 'Medicine read failed' }, { status: 500 })
  }
}

/**
 * `PUT /api/generic-medicines/[id]` — partial JSON update; only keys
 * present in the body are written.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await medicineId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid medicine id' }, { status: 400 })
  }
  try {
    const existing = await prisma.generic_medicines.findUnique({ where: { id }, select: { id: true } })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Medicine not found' }, { status: 404 })
    }
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const has = (k: string) => body !== null && Object.prototype.hasOwnProperty.call(body, k)
    const str = (v: unknown, max: number): string | null => {
      const s = typeof v === 'string' ? v.trim() : ''
      return s === '' ? null : s.slice(0, max)
    }
    const data: Record<string, unknown> = {}
    if (has('name')) {
      const name = typeof body?.name === 'string' ? body.name.trim() : ''
      if (!name) {
        return NextResponse.json({ success: false, message: 'Medicine name is required' }, { status: 400 })
      }
      data.name = name.slice(0, 255)
    }
    if (has('genericName')) {
      const genericName = typeof body?.genericName === 'string' ? body.genericName.trim() : ''
      if (!genericName) {
        return NextResponse.json({ success: false, message: 'Generic name is required' }, { status: 400 })
      }
      data.generic_name = genericName.slice(0, 255)
    }
    if (has('manufacturer')) data.manufacturer = str(body?.manufacturer, 255)
    if (has('strength')) data.strength = str(body?.strength, 100)
    if (has('dosageForm')) data.dosage_form = str(body?.dosageForm, 100)
    if (has('description')) data.description = str(body?.description, 2000)
    if (has('is_active')) data.is_active = Boolean(body?.is_active)
    if (has('price')) {
      const price = parsePrice(body?.price)
      if (price !== null && typeof price === 'object') {
        return NextResponse.json({ success: false, message: price.error }, { status: 400 })
      }
      data.price = price ?? 0
    }

    const updated = await prisma.generic_medicines.update({
      where: { id },
      data: data as never,
    })
    return NextResponse.json({ success: true, message: 'Medicine updated successfully', data: updated })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Medicine update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update medicine' }, { status: 500 })
  }
}

/** `DELETE /api/generic-medicines/[id]` — removes the medicine row. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await medicineId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid medicine id' }, { status: 400 })
  }
  try {
    const existing = await prisma.generic_medicines.findUnique({ where: { id }, select: { id: true } })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Medicine not found' }, { status: 404 })
    }
    await prisma.generic_medicines.delete({ where: { id } })
    return NextResponse.json({ success: true, message: 'Medicine deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Medicine delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete medicine' }, { status: 500 })
  }
}
