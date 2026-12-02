import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { writeLegacyMysql } from '@/lib/legacy-mysql'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

type Row = { status: string | null }

/**
 * PUT /api/telemedicine/doctors/:id/status — activate / deactivate a doctor.
 *
 * Mirrors the legacy toggle: the body may send `{ status: 'on' | 'off' }`;
 * when omitted the current status is flipped. Both the legacy MySQL row and
 * the PostgreSQL mirror are updated so the Vite and Next screens agree.
 */
export async function PUT(request: NextRequest, { params }: Params) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as { status?: unknown } | null

  let current: string | null = null
  try {
    const rows = await prisma.$queryRaw<Row[]>`
      SELECT status FROM telemedicine_doctors WHERE id = ${id} LIMIT 1
    `
    current = rows[0]?.status ?? null
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Doctor lookup failed' },
      { status: 500 }
    )
  }
  if (current === null) {
    return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
  }

  const requested = typeof body?.status === 'string' ? body.status : ''
  const next =
    requested === 'off' || requested === 'on'
      ? requested
      : current === 'on' || current === 'active'
        ? 'off'
        : 'on'

  const legacy = await writeLegacyMysql(
    `UPDATE telemedicine_doctors SET status = ? WHERE id = ?`,
    [next, id]
  )

  try {
    await prisma.$executeRaw`
      UPDATE telemedicine_doctors SET status = ${next} WHERE id = ${id}
    `
  } catch (e) {
    return NextResponse.json(
      {
        success: false,
        message: 'Legacy status updated, but the PostgreSQL mirror refresh failed.',
        error: e instanceof Error ? e.message : 'Mirror update failed',
      },
      { status: 500 }
    )
  }

  return NextResponse.json({
    success: true,
    status: next,
    message: `${next === 'on' ? 'Doctor activated' : 'Doctor deactivated'}`,
    warning: legacy.written ? null : legacy.message,
  })
}
