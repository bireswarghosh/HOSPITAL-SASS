import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * GET /api/patient-complete-data/[...registrationId]
 *
 * Ported from the legacy Express route `routes/patient-complete-data.router.js`
 * (`/patient-complete-data/:registrationId(*)`), which matched either the
 * RegistrationId or the RegistrationNo.
 *
 * Two deliberate differences from legacy:
 *
 * 1. **Tenant scoped.** The legacy query was `WHERE RegistrationId = ? OR
 *    RegistrationNo = ?` with no hospital filter, so any authenticated user
 *    could pull any other hospital's patient history. Here the registration must
 *    belong to the caller's hospital, and the 6 EMR detail tables are keyed off
 *    that already-validated RegistrationId.
 * 2. **Catch-all route segment.** RegistrationId is a varchar that contains a
 *    slash (`002188/25-26`), so a single `[registrationId]` segment cannot match
 *    it. `[...registrationId]` collects the segments and they are rejoined with
 *    `/`. Callers must send the value with a PLAIN slash, never `%2F` (the Next
 *    router decodes `%2F` to `/` and would 404).
 */
function extractRegistrationId(params: { registrationId?: string[] }): string | null {
  if (!params.registrationId || params.registrationId.length === 0) return null
  const joined = params.registrationId.map((s) => decodeURIComponent(s)).join('/').trim()
  return joined || null
}

type EmrRow = { VisitId: number | null; SlNo: number | null }

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ registrationId: string[] }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { registrationId: segs } = await params
  const registrationId = extractRegistrationId({ registrationId: segs })
  if (!registrationId) {
    return NextResponse.json(
      { success: false, message: 'Registration ID is required' },
      { status: 400 }
    )
  }

  // Tenant-scoped lookup, matching legacy's `RegistrationId = ? OR RegistrationNo = ?`.
  const registration = await prisma.patientregistration.findFirst({
    where: {
      hospital_id: tenant.hospitalId,
      OR: [{ RegistrationId: registrationId }, { RegistrationNo: registrationId }],
    },
  })
  if (!registration) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }

  const regId = registration.RegistrationId

  // All visits for the registration, newest first (legacy ORDER BY PVisitDate DESC).
  const visits = await prisma.$queryRawUnsafe<
    Array<{
      PVisitId: number
      VNo: string | null
      PVisitDate: string
      vTime: string | null
      DoctorId: number | null
      SpecialityId: number | null
      VisitTypeId: number | null
      BpMax: number | null
      BpMin: number | null
      Weight: number | null
      Remarks: string | null
      DoctorName: string | null
      SpecialityName: string | null
      VisitTypeName: string | null
    }>
  >(
    `SELECT pv."PVisitId", pv."RegistrationId", pv."VNo", pv."PVisitDate", pv."vTime",
            pv."DoctorId", pv."SpecialityId", pv."VisitTypeId",
            pv."BpMax", pv."BpMin", pv."Weight", pv."Remarks",
            dm."Doctor" AS "DoctorName",
            sp."Speciality" AS "SpecialityName",
            vt."VisitType" AS "VisitTypeName"
     FROM patientvisit pv
     LEFT JOIN doctormaster dm ON pv."DoctorId" = dm."DoctorId"
     LEFT JOIN speciality sp ON pv."SpecialityId" = sp."SpecialityId"
     LEFT JOIN visittype vt ON pv."VisitTypeId" = vt."VisitTypeId"
     WHERE pv."RegistrationId" = $1
     ORDER BY pv."PVisitDate" DESC NULLS LAST, pv."PVisitId" DESC`,
    regId
  )

  // 6 EMR detail tables. The misspelled "diagonisis" column is the real schema.
  const [complaints, diagnosis, medicine, investigations, adviceMedicine, pastHistory] =
    await Promise.all([
      prisma.$queryRawUnsafe<Array<EmrRow & { chief: string | null }>>(
        `SELECT "VisitId", "SlNo", "chief" FROM chiefdtl
         WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`, regId),
      prisma.$queryRawUnsafe<Array<EmrRow & { diagonisis: string | null }>>(
        `SELECT "VisitId", "SlNo", "diagonisis" FROM diadtl
         WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`, regId),
      prisma.$queryRawUnsafe<Array<EmrRow & { Medicine: string | null }>>(
        `SELECT "VisitId", "SlNo", "Medicine" FROM opdmed
         WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`, regId),
      prisma.$queryRawUnsafe<Array<EmrRow & { Invest: string | null }>>(
        `SELECT "VisitId", "SlNo", "Invest" FROM invstdtl
         WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`, regId),
      prisma.$queryRawUnsafe<
        Array<EmrRow & { advmed: string | null; dose: string | null; dunit: string | null; nodays: string | null }>
      >(
        `SELECT "VisitId", "SlNo", "advmed", "dose", "dunit", "nodays" FROM advmeddtl
         WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`, regId),
      prisma.$queryRawUnsafe<Array<EmrRow & { pasthistory: string | null }>>(
        `SELECT "VisitId", "SlNo", "pasthistory" FROM pasthistorydtl
         WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`, regId),
    ])

  const [religion, doctor] = await Promise.all([
    registration.ReligionId
      ? prisma.religion.findFirst({ where: { ReligionId: registration.ReligionId } })
      : Promise.resolve(null),
    registration.DoctorId
      ? prisma.doctormaster.findFirst({ where: { DoctorId: registration.DoctorId } })
      : Promise.resolve(null),
  ])

  // doctormaster has no Prisma relation to speciality, so it is resolved by id.
  const doctorSpeciality =
    doctor?.SpecialityId != null
      ? await prisma.speciality.findFirst({ where: { SpecialityId: doctor.SpecialityId } })
      : null

  return NextResponse.json({
    success: true,
    data: {
      registration,
      doctor: doctor ? { ...doctor, SpecialityName: doctorSpeciality?.Speciality ?? null } : null,
      religion,
      visits,
      emr: { pastHistory, diagnosis, medicine, complaints, investigations, adviceMedicine },
    },
  })
}
