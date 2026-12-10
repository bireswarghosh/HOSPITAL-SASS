import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/doctors/check-email?email=...&excludeId=...`
 * Verifies globally across all hospitals that a doctor's login email is valid
 * and not already assigned to another doctor.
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
    return NextResponse.json({
      success: true,
      available: false,
      message: 'Doctor email is required',
    })
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({
      success: true,
      available: false,
      message: 'Enter a valid email address',
    })
  }

  const rows =
    excludeId && Number.isInteger(excludeId)
      ? await prisma.$queryRawUnsafe<Array<{ DoctorId: number }>>(
          `SELECT "DoctorId" FROM doctormaster WHERE lower("Email") = $1 AND "DoctorId" <> $2 LIMIT 1`,
          email,
          excludeId
        )
      : await prisma.$queryRawUnsafe<Array<{ DoctorId: number }>>(
          `SELECT "DoctorId" FROM doctormaster WHERE lower("Email") = $1 LIMIT 1`,
          email
        )

  if (rows.length > 0) {
    return NextResponse.json({
      success: true,
      available: false,
      message: 'This email is already used by another doctor. Email must be unique.',
    })
  }

  return NextResponse.json({
    success: true,
    available: true,
    message: 'Email is unique and available for Doctor Portal login.',
  })
}
