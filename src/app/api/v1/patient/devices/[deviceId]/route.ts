import { NextResponse, type NextRequest } from 'next/server'
import { getPatientSession } from '@/lib/patient-session'
import { deactivateUserDeviceToken } from '@/lib/push-notifications'

export const dynamic = 'force-dynamic'

/** `DELETE /api/v1/patient/devices/[deviceId]` - deactivate patient FCM device token on logout. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ deviceId: string }> }) {
  const session = await getPatientSession()
  if (!session) return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  const { deviceId } = await params
  await deactivateUserDeviceToken({ userId: session.patientId, userRole: 'patient', deviceId })
  return NextResponse.json({ success: true, message: 'Patient device unregistered', device_id: deviceId })
}
