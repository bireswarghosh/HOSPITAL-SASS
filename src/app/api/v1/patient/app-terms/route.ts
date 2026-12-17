import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/app-terms` - About Us, Privacy Policy, Terms &
 * Conditions, and Contact Us for the signed-in patient's hospital (or via
 * `?hospital_id=` / `?hospital_code=`).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const rawHospitalId = searchParams.get('hospital_id') ?? searchParams.get('hospitalId')
  const rawHospitalCode = (searchParams.get('hospital_code') ?? searchParams.get('hospitalCode') ?? '').trim()

  const session = await getPatientSession()
  if (!session && !rawHospitalId && !rawHospitalCode) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  try {
    let hospitalId: number | null = null
    if (rawHospitalId && Number.isInteger(Number(rawHospitalId)) && Number(rawHospitalId) > 0) {
      hospitalId = Number(rawHospitalId)
    } else if (rawHospitalCode) {
      const codeRows = await prisma.$queryRawUnsafe<Array<{ hospital_id: number }>>(
        `SELECT "hospital_id" FROM "hospital" WHERE UPPER("hospital_code") = UPPER($1) OR LOWER("slug") = LOWER($1) LIMIT 1`,
        rawHospitalCode
      )
      hospitalId = codeRows[0]?.hospital_id ?? null
    } else if (session) {
      hospitalId = await resolvePatientHospital(session)
    }

    const [hospRows, settingsRows] = hospitalId
      ? await Promise.all([
          prisma.$queryRawUnsafe<
            Array<{
              hospital_id: number
              hospital_name: string | null
              hospital_code: string | null
              hospital_email: string | null
              phone: string | null
              address: string | null
              hospital_logo: string | null
              slug: string | null
            }>
          >(
            `SELECT "hospital_id", "hospital_name", "hospital_code", "hospital_email",
                    "phone", "address", "hospital_logo", "slug"
               FROM "hospital"
              WHERE "hospital_id" = $1::integer
              LIMIT 1`,
            hospitalId
          ).catch(() => []),
          prisma.$queryRawUnsafe<
            Array<{
              hospitalName: string | null
              address: string | null
              phone: string | null
              email: string | null
              website: string | null
            }>
          >(
            `SELECT "hospitalName", "address", "phone", "email", "website"
               FROM "hospital_settings"
              WHERE "hospital_id" = $1::integer
              ORDER BY "id" ASC
              LIMIT 1`,
            hospitalId
          ).catch(() => []),
        ])
      : [[], []]

    const h = hospRows[0] ?? null
    const s = settingsRows[0] ?? null

    const hospitalName = s?.hospitalName || h?.hospital_name || 'Hospital Healthcare'
    const phone = s?.phone || h?.phone || ''
    const email = s?.email || h?.hospital_email || ''
    const address = s?.address || h?.address || ''
    const website = s?.website || ''

    const hospital = h
      ? {
          id: h.hospital_id,
          hospital_id: h.hospital_id,
          name: hospitalName,
          code: h.hospital_code,
          slug: h.slug,
          logo: h.hospital_logo,
          phone,
          email,
          address,
          website,
        }
      : null

    return NextResponse.json({
      success: true,
      hospital_id: hospitalId,
      hospital,
      about_us: `${hospitalName} provides 24x7 emergency ambulance, home nursing care, diagnostic lab & home collection, pharmacy delivery, and telemedicine doctor consultations.`,
      privacy_policy: `${hospitalName} protects your medical records, diagnostic reports, prescriptions, and payment details under strict tenant-isolated security.`,
      terms_and_conditions: `All online bookings (Ambulance, Nursing, Diagnostic, Health Packages, Doctor Appointments) remain pending until online payment is verified. Refunds/cancellations follow hospital policy.`,
      contact_us: {
        hospital_name: hospitalName,
        phone,
        email,
        address,
        website,
      },
    })
  } catch (e) {
    console.error('patient app-terms error:', e)
    return NextResponse.json({ success: false, message: 'Could not load app terms' }, { status: 500 })
  }
}
