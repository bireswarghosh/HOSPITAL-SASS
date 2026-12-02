import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `DELETE /api/v1/notifications/[id]` - delete one notification.
 *
 * Staff session required.
 */
export async function DELETE(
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
    await (prisma as any).notifications.delete({ where: { id: nid } })
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
