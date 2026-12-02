import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `PATCH /api/v1/notifications/mark-all-read` - mark every unread notification as read.
 *
 * Staff session required.
 */
export async function PATCH(req: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    await (prisma as any).notifications.updateMany({ where: { is_read: 0, ...(session.hospitalId ? { hospital_id: session.hospitalId } : {}) }, data: { is_read: 1 } })
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
