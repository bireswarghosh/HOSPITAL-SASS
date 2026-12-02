import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * All six EMR detail tables for one registration, tenant-scoped.
 *
 * Legacy split this across `GET /emr/registration/:id/:year` (and the
 * older `/emr/:id/:year` twin); the frontend only ever needed the six row
 * sets, so they are served here by query param instead of an encoded path.
 * The registration must belong to the caller's hospital - legacy filtered
 * the detail tables by `RegistrationId` alone.
 */

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const registrationId = (searchParams.get('registrationId') ?? '').trim()
  if (!registrationId) {
    return NextResponse.json({ success: false, message: 'registrationId is required' }, { status: 400 })
  }

  try {
    const owner = await prisma.patientregistration.findFirst({
      where: { hospital_id: tenant.hospitalId, RegistrationId: registrationId },
      select: { RegistrationId: true },
    })
    if (!owner) {
      return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
    }

    const [pastHistory, diagnosis, medicine, complaints, investigations, adviceMedicine] =
      await Promise.all([
        prisma.$queryRawUnsafe(
          `SELECT "VisitId", "SlNo", "pasthistory" FROM "pasthistorydtl" WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`,
          registrationId
        ),
        prisma.$queryRawUnsafe(
          `SELECT "VisitId", "SlNo", "diagonisis" FROM "diadtl" WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`,
          registrationId
        ),
        prisma.$queryRawUnsafe(
          `SELECT "VisitId", "SlNo", "Medicine" FROM "opdmed" WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`,
          registrationId
        ),
        prisma.$queryRawUnsafe(
          `SELECT "VisitId", "SlNo", "chief" FROM "chiefdtl" WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`,
          registrationId
        ),
        prisma.$queryRawUnsafe(
          `SELECT "VisitId", "SlNo", "Invest" FROM "invstdtl" WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`,
          registrationId
        ),
        prisma.$queryRawUnsafe(
          `SELECT "VisitId", "SlNo", "advmed", "dose", "dunit", "nodays" FROM "advmeddtl" WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`,
          registrationId
        ),
      ])

    return NextResponse.json({
      success: true,
      data: { pastHistory, diagnosis, medicine, complaints, investigations, adviceMedicine },
    })
  } catch (e) {
    console.error('[emr/detail] failed', e)
    return NextResponse.json({ success: false, message: 'Could not load EMR records' }, { status: 500 })
  }
}
