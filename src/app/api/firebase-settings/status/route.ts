/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getFirebaseStatus } from '@/lib/firebase-settings'

/**
 * `GET /api/firebase-settings/status` - Firebase FCM configuration status for
 * the signed-in hospital, including the number of patient/doctor devices with
 * an active push token.
 */
export async function GET() {
  try {
    const session = await getHospitalSession()
    if (!session) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }

    const data = await getFirebaseStatus(session.hospitalId)
    return NextResponse.json({ success: true, data })
  } catch (error: any) {
    console.error('Error fetching Firebase status:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to fetch Firebase status' },
      { status: 500 }
    )
  }
}
