/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { testPushNotification } from '@/lib/firebase-settings'

/**
 * `POST /api/firebase-settings/test` - send a test FCM push to a device token.
 *
 * Body: `token` (also accepts `fcm_token` / `fcmToken`) and `dryRun`. A dry run
 * verifies the credentials and payload with Google without delivering.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const targetToken = body.token || body.fcm_token || body.fcmToken
    if (!targetToken) {
      return NextResponse.json(
        { success: false, message: 'FCM device token is required for test alert.' },
        { status: 400 }
      )
    }

    const isDryRun = body.dryRun === true || body.dryRun === 'true'
    const result = await testPushNotification(session.hospitalId, String(targetToken), isDryRun)

    return NextResponse.json({
      success: true,
      message: isDryRun
        ? 'Firebase credentials and payload verified successfully by Google (Dry Run)! ✅'
        : 'Test FCM push alert dispatched successfully to device! 🚀',
      result,
    })
  } catch (error: any) {
    const message = error?.message || 'Push test failed'
    console.error('Test FCM push error:', message)

    const isNotRegistered =
      error?.code === 'messaging/registration-token-not-registered' ||
      message.includes('NotRegistered')
    const isInvalidToken =
      error?.code === 'messaging/invalid-registration-token' ||
      message.includes('InvalidRegistration')

    if (isNotRegistered) {
      return NextResponse.json({
        success: false,
        isTokenError: true,
        fcmConnected: true,
        code: 'TOKEN_EXPIRED_OR_UNINSTALLED',
        message:
          'Firebase credentials & Google Cloud connection are 100% verified and active! However, Google reported that this specific device token is no longer registered (the app was uninstalled, cache was cleared, or a new build generated a fresh token). Please open the Flutter app to get the current fresh token.',
        rawError: message,
      })
    }

    if (isInvalidToken) {
      return NextResponse.json({
        success: false,
        isTokenError: true,
        fcmConnected: true,
        code: 'INVALID_TOKEN_FORMAT',
        message:
          'Firebase connection is active! However, the token format is invalid. Please copy the complete FCM token from the device.',
        rawError: message,
      })
    }

    return NextResponse.json({ success: false, message }, { status: 500 })
  }
}
