import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `PATCH /api/v1/notifications/[id]/read` - mark one notification as read.
 *
 * Staff session required. Used by the app notification inbox.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { id } = await params
    const nid = Number(id)
    if (isNaN(nid)) return NextResponse.json({ success: false }, { status: 400 })
    await (prisma as any).notifications.update({ where: { id: nid }, data: { is_read: 1 } })
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
