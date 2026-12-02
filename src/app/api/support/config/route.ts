import { NextResponse } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getSupportConfig } from '@/lib/support'
import { logApiError } from '@/lib/api-log'

/** `GET /api/support/config` — platform contact details for the /Help page. */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const data = await getSupportConfig()
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/support/config',
      status: 500,
      message: e instanceof Error ? e.message : 'Support config read failed',
    })
    return NextResponse.json(
      { success: false, message: 'Support config read failed' },
      { status: 500 }
    )
  }
}
