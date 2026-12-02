import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * PATCH /api/generic-medicines/master/[id]
 *
 * Updates the verified MRP for one reference row. The source workbook does not
 * contain prices, so MRP must come from a verified price sheet or a deliberate
 * editor action — never be inferred from another product.
 *
 * Body: `{ "mrp": 125.50 }` or `{ "mrp": null }` to clear it.
 */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const medicineId = Number(id)
  if (!Number.isInteger(medicineId) || medicineId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid medicine id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => ({}))) as { mrp?: unknown }
  let mrp: number | null = null
  if (body.mrp !== null && body.mrp !== undefined && body.mrp !== '') {
    const value = Number(body.mrp)
    if (!Number.isFinite(value) || value < 0 || value > 9_999_999) {
      return NextResponse.json({ success: false, message: 'Enter a valid MRP between 0 and 9999999' }, { status: 400 })
    }
    mrp = Math.round(value * 100) / 100
  }

  try {
    const row = await prisma.generic_medicine_master.update({
      where: { medicine_id: medicineId },
      data: { mrp },
      select: { medicine_id: true, generic_name: true, mrp: true },
    })
    return NextResponse.json({ success: true, message: 'MRP updated', data: row })
  } catch {
    return NextResponse.json({ success: false, message: 'Medicine not found' }, { status: 404 })
  }
}
