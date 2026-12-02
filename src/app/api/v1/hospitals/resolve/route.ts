import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { parseHospitalCode } from '@/lib/patient-auth'
import { hospitalLogoUrl } from '@/lib/hospital-logo'

export const dynamic = 'force-dynamic'

/**
 * GET /api/v1/hospitals/resolve?code=LORDS — identify the hospital a patient
 * is registering with.
 *
 * The Booking App never publishes the full hospital directory (the client
 * list stays private), so the app sends the typed Hospital ID / alias and
 * this endpoint confirms it: exact match, active hospitals only, returning
 * the id, code, name and city for the signup confirmation screen ("Registering
 * with Lords Health Care, Kolkata — correct?").
 *
 * Unknown or suspended codes are 404 with a uniform message. Rate-limited so
 * aliases cannot be probed at scale. Public route, no session.
 */
export async function GET(request: NextRequest) {
  const ipAddress = clientIp(request)
  const limit = rateLimit('hospital-resolve:' + ipAddress, 30, 15 * 60_000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  const code = parseHospitalCode({ hospital_code: request.nextUrl.searchParams.get('code') })
  if (!code) {
    return NextResponse.json(
      { success: false, message: 'Hospital ID is required.' },
      { status: 400 }
    )
  }

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_code: code },
    select: { hospital_id: true, hospital_code: true, hospital_name: true, hospital_logo: true, city: true, status: true },
  })
  if (!hospital || hospital.status !== 'active') {
    return NextResponse.json(
      { success: false, message: 'Hospital ID not recognised. Check the ID printed on your bill and try again.' },
      { status: 404 }
    )
  }

  const logo = await hospitalLogoUrl(hospital)
  return NextResponse.json({
    success: true,
    data: {
      id: hospital.hospital_id,
      code: hospital.hospital_code,
      name: hospital.hospital_name,
      logo,
      image: logo,
      logoUrl: logo,
      city: hospital.city,
    },
  })
}
