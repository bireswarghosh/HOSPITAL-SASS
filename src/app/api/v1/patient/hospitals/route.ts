import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { hospitalLogoUrl } from '@/lib/hospital-logo'

export const dynamic = 'force-dynamic'

/**
 * GET /api/v1/patient/hospitals?mobileNo=9999999999 — every hospital where
 * this phone number holds an active Booking App account, for the app's
 * hospital switcher ("you have logins at LORDS and NABAN — pick one").
 *
 * Accounts are per-hospital (login = HospitalCode + phone), so one number can
 * legitimately appear at several hospitals. Legacy accounts with no home
 * hospital are attributed to the default hospital. Only active hospitals are
 * listed; deactivated accounts are skipped.
 *
 * The response reveals phone → hospital links, so it is rate-limited (10 per
 * IP per 15 minutes). Public route, no session — the phone number itself is
 * the lookup key at the login screen.
 */
export async function GET(request: NextRequest) {
  const ipAddress = clientIp(request)
  const limit = rateLimit('patient-hospitals:' + ipAddress, 10, 15 * 60_000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  const raw = (request.nextUrl.searchParams.get('mobileNo') ?? '').trim().replace(/[+\s-]/g, '')
  if (raw.length < 6) {
    return NextResponse.json({ success: false, message: 'mobileNo is required' }, { status: 400 })
  }
  const tenDigit = raw.slice(-10)
  const variants = Array.from(new Set([raw, tenDigit, `91${tenDigit}`, `+91${tenDigit}`]))

  const patients = await prisma.appointment_booking_app_patient.findMany({
    where: { OR: [{ mobileNo: { in: variants } }, { email: raw }] },
    select: { id: true, hospital_id: true, status: true },
  })
  const active = patients.filter((p) => (p.status ?? 'ACTIVE').toUpperCase() === 'ACTIVE')
  if (active.length === 0) {
    return NextResponse.json({ success: true, data: { hospitals: [] } })
  }

  const withHome = active.filter((p) => p.hospital_id !== null)
  const legacyCount = active.length - withHome.length
  const hospitalIds = [...new Set(withHome.map((p) => p.hospital_id as number))]

  const hospitals = hospitalIds.length
    ? await prisma.hospital.findMany({
        where: { hospital_id: { in: hospitalIds }, status: 'active' },
        select: { hospital_id: true, hospital_code: true, hospital_name: true, hospital_logo: true, city: true },
      })
    : []
  const byId = new Map(hospitals.map((h) => [h.hospital_id, h]))

  // Legacy no-home accounts belong to the default hospital (same rule as the
  // inbox and template readers).
  if (legacyCount > 0) {
    const def = await prisma.hospital
      .findFirst({
        where: { slug: 'lords-health-care', status: 'active' },
        select: { hospital_id: true, hospital_code: true, hospital_name: true, hospital_logo: true, city: true },
      })
      .catch(() => null)
    if (def && !byId.has(def.hospital_id)) byId.set(def.hospital_id, def)
  }

  return NextResponse.json({
    success: true,
    data: {
      hospitals: await Promise.all(
        [...byId.values()].map(async (h) => {
          const logo = await hospitalLogoUrl(h)
          return {
            id: h.hospital_id,
            code: h.hospital_code,
            name: h.hospital_name,
            logo,
            image: logo,
            logoUrl: logo,
            city: h.city,
          }
        })
      ),
    },
  })
}
