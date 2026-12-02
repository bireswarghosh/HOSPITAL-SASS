import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'

export const dynamic = 'force-dynamic'

/**
 * Doctor profile photo. The Flutter app can pass the bearer token normally or
 * `?token=` on the image URL so Image.network can render it without custom
 * headers.
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token')
  const authRequest = token
    ? new Request(request.url, { headers: { authorization: `Bearer ${token}` } })
    : request
  const auth = await requireDoctor(authRequest as NextRequest)
  if (auth instanceof NextResponse) return auth

  const doctor = await prisma.doctormaster.findUnique({
    where: { DoctorId: auth.doctorId },
    select: { Photo: true, hospital_id: true },
  })
  if (!doctor?.Photo || doctor.hospital_id !== auth.hospitalId) {
    return new NextResponse(null, { status: 404 })
  }
  const bytes = Buffer.from(doctor.Photo)
  return new NextResponse(bytes, {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, max-age=300',
    },
  })
}
