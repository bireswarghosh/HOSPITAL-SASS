import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const testId = parseInt(id, 10)
  if (Number.isNaN(testId)) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const requested = Number(body?.Active)
  if (requested !== 0 && requested !== 1) {
    return NextResponse.json({ success: false, error: 'Active must be 0 or 1' }, { status: 400 })
  }

  const existing = await prisma.test.findFirst({
    where: { TestId: testId, hospital_id: tenant.hospitalId },
    select: { TestId: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Test not found' }, { status: 404 })
  }

  const updated = await prisma.test.update({
    where: { TestId: testId },
    data: { Active: requested },
    select: { TestId: true, Test: true, Active: true },
  })

  return NextResponse.json({
    success: true,
    data: updated,
    message: requested === 1 ? 'Test activated' : 'Test deactivated',
  })
}
