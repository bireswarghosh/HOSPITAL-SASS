/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { DEFAULT_DATABASE_URL, saveFirebaseCredentials } from '@/lib/firebase-settings'

/**
 * `POST /api/firebase-settings/config` - validate and save the hospital's
 * Firebase Admin service-account JSON (`configJson` or `serviceAccount`) and
 * optional Realtime Database URL.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const rawData = body.configJson || body.serviceAccount
    const databaseURL = body.databaseURL || DEFAULT_DATABASE_URL

    if (!rawData) {
      return NextResponse.json(
        { success: false, message: 'Firebase Service Account JSON configuration is required.' },
        { status: 400 }
      )
    }

    const data = await saveFirebaseCredentials(session.hospitalId, rawData, databaseURL)

    return NextResponse.json({
      success: true,
      message: 'Firebase service account credentials verified and saved successfully! 🔥',
      data,
    })
  } catch (error: any) {
    console.error('Firebase save config error:', error?.message)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to save Firebase credentials.' },
      { status: 400 }
    )
  }
}
