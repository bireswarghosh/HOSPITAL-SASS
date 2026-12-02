import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `DELETE /api/v1/notifications/clear-all` - delete every notification.
 *
 * Staff session required. Destructive: the admin inbox is emptied for all users.
 */
export async function DELETE(req: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    await (prisma as any).notifications.deleteMany({})
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
