import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * Port of legacy `PUT /doctormaster/:id/status` — the Active/Inactive button
 * on the `/doctor` table.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy wrote the `status` value straight through, so any string could
 *   land in the column. Only `'on'` and `'off'` are accepted here, because
 *   every reader in the app compares against those two.
 * 2. Legacy ran a `ALTER TABLE ... ADD COLUMN Status` on every call, wrapped
 *   in a try/catch. The column is in the schema; that statement is dropped.
 * 3. Legacy was not tenant-scoped (single-tenant install); this one is.
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { id } = await params
  const doctorId = parseInt(id, 10)
  if (Number.isNaN(doctorId)) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as { status?: unknown } | null
  const status = body?.status === 'on' ? 'on' : body?.status === 'off' ? 'off' : null
  if (!status) {
    return NextResponse.json(
      { success: false, message: "Status must be 'on' or 'off'" },
      { status: 400 }
    )
  }

  const existing = await prisma.doctormaster.findFirst({
    where: { DoctorId: doctorId, hospital_id: tenant.hospitalId },
    select: { DoctorId: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
  }

  await prisma.doctormaster.update({ where: { DoctorId: doctorId }, data: { Status: status } })

  return NextResponse.json({
    success: true,
    message: `Doctor status updated to ${status}`,
    data: { doctorId, status },
  })
}
