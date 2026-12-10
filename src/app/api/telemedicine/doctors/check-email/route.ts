import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/telemedicine/doctors/check-email?email=...&excludeId=...`
 * Verifies globally that a telemedicine doctor's login email is unique across
 * both `telemedicine_doctors` and `doctormaster`.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const email = (request.nextUrl.searchParams.get('email') ?? '').trim().toLowerCase()
  const excludeRaw = request.nextUrl.searchParams.get('excludeId')
  const excludeId = excludeRaw ? parseInt(excludeRaw, 10) : null

  if (!email) {
    return NextResponse.json({ success: true, available: false, message: 'Email is required (must be unique)' })
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ success: true, available: false, message: 'Enter a valid email address' })
  }

  let linkedLegacyId: number | null = null
  if (excludeId && Number.isInteger(excludeId)) {
    const selfRows = await prisma.$queryRawUnsafe<Array<{ legacy_doctor_id: number | null }>>(
      `SELECT legacy_doctor_id FROM telemedicine_doctors WHERE id = $1 LIMIT 1`,
      excludeId
    )
    linkedLegacyId = selfRows[0]?.legacy_doctor_id ?? null
  }

  const teleDup =
    excludeId && Number.isInteger(excludeId)
      ? await prisma.$queryRawUnsafe<Array<{ id: number }>>(
          `SELECT id FROM telemedicine_doctors WHERE lower(email) = $1 AND id <> $2 LIMIT 1`,
          email,
          excludeId
        )
      : await prisma.$queryRawUnsafe<Array<{ id: number }>>(
          `SELECT id FROM telemedicine_doctors WHERE lower(email) = $1 LIMIT 1`,
          email
        )

  if (teleDup.length > 0) {
    return NextResponse.json({
      success: true,
      available: false,
      message: 'This email is already assigned to another telemedicine doctor. Email must be unique.',
    })
  }

  const dmDup = await prisma.$queryRawUnsafe<Array<{ DoctorId: number }>>(
    `SELECT "DoctorId" FROM doctormaster
      WHERE lower("Email") = $1
        ${linkedLegacyId ? 'AND "DoctorId" <> $2' : ''}
      LIMIT 1`,
    ...(linkedLegacyId ? [email, linkedLegacyId] : [email])
  )

  if (dmDup.length > 0) {
    return NextResponse.json({
      success: true,
      available: false,
      message: 'This email is already used by another doctor. Email must be unique.',
    })
  }

  return NextResponse.json({
    success: true,
    available: true,
    message: 'Email is unique and available.',
  })
}
