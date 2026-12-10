import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import { handleRoleVideoHistory } from '@/lib/video-handlers'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/doctor/video-history` - video call session history & duration for the signed-in doctor. */
export async function GET(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const limit = Number(request.nextUrl.searchParams.get('limit') ?? 50)
  return handleRoleVideoHistory({ hospitalId: auth.hospitalId, userId: auth.doctorId, role: 'doctor', limit })
}
