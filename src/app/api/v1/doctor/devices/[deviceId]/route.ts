import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import { deactivateUserDeviceToken } from '@/lib/push-notifications'

export const dynamic = 'force-dynamic'

/** `DELETE /api/v1/doctor/devices/[deviceId]` - deactivate doctor FCM device token on logout. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ deviceId: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const { deviceId } = await params
  await deactivateUserDeviceToken({ userId: auth.doctorId, userRole: 'doctor', deviceId })
  return NextResponse.json({ success: true, message: 'Doctor device unregistered', device_id: deviceId })
}
