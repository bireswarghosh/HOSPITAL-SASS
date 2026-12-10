import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import { handleRoleVideoSettings } from '@/lib/video-handlers'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/doctor/video-settings` - effective hospital video consultation settings for the Doctor App (no secrets). */
export async function GET(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  return handleRoleVideoSettings(auth.hospitalId)
}
