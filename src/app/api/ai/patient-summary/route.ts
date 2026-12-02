import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type AnyRow = Record<string, unknown>

type VisitRow = {
  PVisitId: number
  PVisitDate: Date | null
  vTime: string | null
  BpMax: number | null
  BpMin: number | null
  Weight: number | null
  Temperatare: number | null
  Remarks: string | null
  DoctorName: string | null
  SpecialityName: string | null
  VisitTypeName: string | null
}

export type AiPatientSummary = {
  source: 'IPD' | 'OPD' | 'APP'
  patient: {
    id: string
    mrn: string
    name: string
    age: number | null
    gender: string | null
    phone: string | null
    department: string | null
    bed: string | null
    doctor: string | null
    diagnosis: string | null
    admitted: Date | null
    status: string | null
    bloodGroup: string | null
  }
  visits: VisitRow[]
  medications: AnyRow[]
  tests: AnyRow[]
  emr: {
    diagnosis: string[]
    complaints: string[]
    pastHistory: string[]
    investigations: string[]
  }
  discharge: AnyRow | null
  appActivity?: {
    nursing: { id: number; package_name: string; status: string | null; start_date: Date | null; end_date: Date | null }[]
    ambulance: { id: number; ambulance_name: string; status: string | null; createdAt: Date | null }[]
    packages: { id: number; packageName: string; paymentStatus: string | null; purchaseDate: Date | null }[]
  }
}

async function opdSummary(id: string, hospitalId: number): Promise<AiPatientSummary | null> {
  const registration = await prisma.patientregistration.findFirst({
    where: {
      hospital_id: hospitalId,
      OR: [{ RegistrationId: id }, { RegistrationNo: id }],
    },
  })
  if (!registration) return null
  const registrationId = registration.RegistrationId

  const [visits, medications, tests, diagnosis, complaints, pastHistory, investigations, doctor, speciality] =
    await Promise.all([
      prisma.$queryRawUnsafe<VisitRow[]>(
        `SELECT pv."PVisitId", pv."PVisitDate", pv."vTime", pv."BpMax", pv."BpMin", pv."Weight",
                pv."Temperatare", pv."Remarks",
                dm."Doctor" AS "DoctorName", sp."Speciality" AS "SpecialityName",
                vt."VisitType" AS "VisitTypeName"
           FROM patientvisit pv
           LEFT JOIN doctormaster dm ON pv."DoctorId" = dm."DoctorId"
           LEFT JOIN speciality sp ON pv."SpecialityId" = sp."SpecialityId"
           LEFT JOIN visittype vt ON pv."VisitTypeId" = vt."VisitTypeId"
          WHERE pv."RegistrationId" = $1
          ORDER BY pv."PVisitDate" DESC NULLS LAST, pv."PVisitId" DESC
          LIMIT 25`,
        registrationId
      ),
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT "advmed" AS medicine, "dose", "dunit" AS unit, "nodays" AS days, "SlNo"
           FROM advmeddtl WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST LIMIT 50`,
        registrationId
      ),
      prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT c."CaseId", c."CaseNo", c."CaseDate", COALESCE(t."Test", cdt."TestId") AS test_name,
                cdt."CaseId" AS "RowCaseId", cdt."TestId" AS "RowTestId",
                cdt."CancelTast" AS cancelled, cdt."ReportDate", cdt."Approve"
           FROM case01 c
           JOIN casedtl01 cdt ON cdt."CaseId" = c."CaseId"
           LEFT JOIN test t ON t."TestId"::text = cdt."TestId"
          WHERE c."hospital_id" = $2::integer
            AND (c."PatientId" = $1 OR c."PatientName" = $3)
          ORDER BY c."CaseDate" DESC NULLS LAST
          LIMIT 30`,
        registrationId,
        hospitalId,
        registration.PatientName ?? ''
      ),
      prisma.$queryRawUnsafe<{ diagonisis: string | null }[]>(
        `SELECT "diagonisis" FROM diadtl WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`,
        registrationId
      ),
      prisma.$queryRawUnsafe<{ chief: string | null }[]>(
        `SELECT "chief" FROM chiefdtl WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`,
        registrationId
      ),
      prisma.$queryRawUnsafe<{ pasthistory: string | null }[]>(
        `SELECT "pasthistory" FROM pasthistorydtl WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`,
        registrationId
      ),
      prisma.$queryRawUnsafe<{ Invest: string | null }[]>(
        `SELECT "Invest" FROM invstdtl WHERE "RegistrationId" = $1 ORDER BY "SlNo" NULLS LAST`,
        registrationId
      ),
      registration.DoctorId
        ? prisma.doctormaster.findFirst({ where: { DoctorId: registration.DoctorId }, select: { Doctor: true } })
        : Promise.resolve(null),
      registration.SpecialityId
        ? prisma.speciality.findFirst({ where: { SpecialityId: registration.SpecialityId }, select: { Speciality: true } })
        : Promise.resolve(null),
    ])

  return {
    source: 'OPD',
    patient: {
      id: registrationId,
      mrn: registration.RegistrationNo ?? registrationId,
      name: registration.PatientName ?? 'Unnamed patient',
      age: registration.Age,
      gender: registration.Sex,
      phone: registration.PhoneNo,
      department: speciality?.Speciality ?? null,
      bed: null,
      doctor: doctor?.Doctor ?? null,
      diagnosis: diagnosis.map((row) => row.diagonisis).filter(Boolean).join(', ') || null,
      admitted: registration.RegistrationDate,
      status: 'OPD',
      bloodGroup: registration.BloodGroup,
    },
    visits,
    medications,
    tests,
    emr: {
      diagnosis: diagnosis.map((row) => row.diagonisis).filter((value): value is string => Boolean(value)),
      complaints: complaints.map((row) => row.chief).filter((value): value is string => Boolean(value)),
      pastHistory: pastHistory.map((row) => row.pasthistory).filter((value): value is string => Boolean(value)),
      investigations: investigations.map((row) => row.Invest).filter((value): value is string => Boolean(value)),
    },
    discharge: null,
  }
}

async function ipdSummary(id: string, hospitalId: number): Promise<AiPatientSummary | null> {
  const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
    `SELECT a."AdmitionId", a."AdmitionNo", a."PatientName", a."PhoneNo", a."Age", a."Sex",
            a."AdmitionDate", a."Status", a."Discharge", a."OPDId",
            d."Department", b."Bed", dm."Doctor", dis."Disease"
       FROM "admition" a
       LEFT JOIN "departmentindoor" d ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = $2::integer
       LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = $2::integer
       LEFT JOIN "doctormaster" dm ON dm."DoctorId" = a."UCDoctor1Id"
       LEFT JOIN "disease" dis ON dis."DiseaseId" = a."DiseaseId"
      WHERE a."hospital_id" = $2::integer AND a."AdmitionId" = $1
      LIMIT 1`,
    id,
    hospitalId
  )
  const admission = rows[0]
  if (!admission) return null

  const registrationId = admission.OPDId ? String(admission.OPDId) : null

  const [medications, emrRows, discharge, visits, tests] = await Promise.all([
    prisma.$queryRawUnsafe<AnyRow[]>(
      `SELECT "advmed" AS medicine, "dose", "dunit" AS unit, "nodays" AS days, "SlNo"
         FROM advmeddtl WHERE "admissionid" = $1 ORDER BY "SlNo" NULLS LAST LIMIT 50`,
      id
    ),
    prisma.$queryRawUnsafe<AnyRow[]>(
      `SELECT "PH", "CC", "OTN", "DN", "TD" FROM emr WHERE "AdmitionId" = $1 LIMIT 1`,
      id
    ),
    prisma.$queryRawUnsafe<AnyRow[]>(
      `SELECT "DisCerNo", "DisCerDate", "DiscType", "Remarks" FROM discert
        WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer
        ORDER BY "DisCerDate" DESC NULLS LAST LIMIT 1`,
      id,
      hospitalId
    ),
    registrationId
      ? prisma.$queryRawUnsafe<VisitRow[]>(
          `SELECT pv."PVisitId", pv."PVisitDate", pv."vTime", pv."BpMax", pv."BpMin", pv."Weight",
                  pv."Temperatare", pv."Remarks",
                  dm."Doctor" AS "DoctorName", sp."Speciality" AS "SpecialityName",
                  vt."VisitType" AS "VisitTypeName"
             FROM patientvisit pv
             LEFT JOIN doctormaster dm ON pv."DoctorId" = dm."DoctorId"
             LEFT JOIN speciality sp ON pv."SpecialityId" = sp."SpecialityId"
             LEFT JOIN visittype vt ON pv."VisitTypeId" = vt."VisitTypeId"
            WHERE pv."RegistrationId" = $1
            ORDER BY pv."PVisitDate" DESC NULLS LAST, pv."PVisitId" DESC
            LIMIT 20`,
          registrationId
        )
      : Promise.resolve([] as VisitRow[]),
    registrationId
      ? prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT c."CaseNo", c."CaseDate", COALESCE(t."Test", cdt."TestId") AS test_name,
                  cdt."CaseId" AS "RowCaseId", cdt."TestId" AS "RowTestId",
                  cdt."CancelTast" AS cancelled, cdt."ReportDate"
             FROM case01 c
             JOIN casedtl01 cdt ON cdt."CaseId" = c."CaseId"
             LEFT JOIN test t ON t."TestId"::text = cdt."TestId"
            WHERE c."hospital_id" = $2::integer
              AND (c."AdmitionId" = $1 OR c."PatientId" = $3)
            ORDER BY c."CaseDate" DESC NULLS LAST
            LIMIT 30`,
          id,
          hospitalId,
          registrationId
        )
      : prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT c."CaseNo", c."CaseDate", COALESCE(t."Test", cdt."TestId") AS test_name,
                  cdt."CaseId" AS "RowCaseId", cdt."TestId" AS "RowTestId",
                  cdt."CancelTast" AS cancelled, cdt."ReportDate"
             FROM case01 c
             JOIN casedtl01 cdt ON cdt."CaseId" = c."CaseId"
             LEFT JOIN test t ON t."TestId"::text = cdt."TestId"
            WHERE c."hospital_id" = $1::integer AND c."AdmitionId" = $2
            ORDER BY c."CaseDate" DESC NULLS LAST
            LIMIT 30`,
          hospitalId,
          id
        ),
  ])

  const emr = emrRows[0] ?? {}
  const diagnosis = [emr.DN, emr.TD, admission.Disease]
    .filter((value): value is string => Boolean(value))
    .map(String)

  return {
    source: 'IPD',
    patient: {
      id: String(admission.AdmitionId),
      mrn: String(admission.AdmitionNo ?? admission.AdmitionId),
      name: String(admission.PatientName ?? 'Unnamed patient'),
      age: admission.Age == null ? null : Number(admission.Age),
      gender: admission.Sex == null ? null : String(admission.Sex),
      phone: admission.PhoneNo == null ? null : String(admission.PhoneNo),
      department: admission.Department == null ? null : String(admission.Department),
      bed: admission.Bed == null ? null : String(admission.Bed),
      doctor: admission.Doctor == null ? null : String(admission.Doctor),
      diagnosis: diagnosis.join(', ') || null,
      admitted: admission.AdmitionDate as Date | null,
      status: admission.Discharge === 'Y' ? 'Discharged' : 'Admitted',
      bloodGroup: null,
    },
    visits,
    medications,
    tests,
    emr: {
      diagnosis,
      complaints: emr.CC ? [String(emr.CC)] : [],
      pastHistory: emr.PH ? [String(emr.PH)] : [],
      investigations: emr.TD ? [String(emr.TD)] : [],
    },
    discharge: discharge[0] ?? null,
  }
}

async function appSummary(patientId: number): Promise<AiPatientSummary | null> {
  const profile = await prisma.appointment_booking_app_patient.findUnique({
    where: { id: patientId },
    select: {
      id: true,
      fullName: true,
      mobileNo: true,
      gender: true,
      bloodGroup: true,
      age: true,
      status: true,
      createdAt: true,
    },
  })
  if (!profile) return null

  const [appointments, diagnostics, nursing, ambulance, packages] = await Promise.all([
    prisma.appointment_booking_app_appointments.findMany({
      where: { patient_id: patientId },
      include: { doctormaster: { select: { Doctor: true } } },
      orderBy: { id: 'desc' },
      take: 25,
    }),
    prisma.diagnostic_bookings.findMany({
      where: { patient_id: patientId },
      orderBy: { id: 'desc' },
      take: 30,
    }),
    prisma.appointment_booking_app_nursing_bookings.findMany({
      where: { patient_id: patientId },
      include: { appointment_booking_app_nursing_packages: { select: { package_name: true } } },
      orderBy: { id: 'desc' },
      take: 10,
    }),
    prisma.appointment_booking_app_ambulance_pickup.findMany({
      where: { patient_id: patientId },
      include: { appointment_booking_app_ambulance: { select: { name: true } } },
      orderBy: { id: 'desc' },
      take: 10,
    }),
    prisma.appointment_booking_app_package_purchases.findMany({
      where: { patientId },
      include: { appointment_booking_app_health_packages: { select: { packageName: true } } },
      orderBy: { id: 'desc' },
      take: 10,
    }),
  ])

  const withPrescription = appointments.filter((a) => a.prescription_by_doctor?.trim())
  const latestDoctor = appointments[0]?.doctormaster?.Doctor ?? null
  const latestDiagnosis = withPrescription[0]?.prescription_by_doctor?.trim() ?? null

  return {
    source: 'APP',
    patient: {
      id: String(profile.id),
      mrn: `#${profile.id}`,
      name: profile.fullName ?? 'Unnamed patient',
      age: profile.age,
      gender: profile.gender,
      phone: profile.mobileNo,
      department: 'Booking App',
      bed: null,
      doctor: latestDoctor,
      diagnosis: latestDiagnosis ? latestDiagnosis.slice(0, 160) : null,
      admitted: profile.createdAt,
      status: profile.status ?? 'ACTIVE',
      bloodGroup: profile.bloodGroup,
    },
    visits: appointments.map((a) => ({
      PVisitId: a.id,
      PVisitDate: a.date,
      vTime: a.time,
      BpMax: null,
      BpMin: null,
      Weight: null,
      Temperatare: null,
      Remarks: a.problem,
      DoctorName: a.doctormaster?.Doctor ?? null,
      SpecialityName: a.appointment_type,
      VisitTypeName: a.appointment_type,
    })),
    medications: withPrescription.map((a) => ({
      medicine: (a.prescription_by_doctor as string).slice(0, 200),
      dose: '',
      unit: '',
      days: '',
      SlNo: a.id,
    })),
    tests: diagnostics.map((d) => ({
      CaseNo: `#${d.id}`,
      CaseId: null,
      CaseDate: d.booking_date,
      test_name: `Test #${d.test_id}`,
      RowCaseId: null,
      RowTestId: d.test_id == null ? null : String(d.test_id),
      cancelled: String(d.status ?? '').toLowerCase() === 'cancelled' ? '1' : '0',
      ReportDate: d.appointment_date,
      Approve: null,
    })),
    emr: {
      diagnosis: withPrescription.map((a) => (a.prescription_by_doctor as string).slice(0, 200)),
      complaints: appointments.map((a) => a.problem).filter((v): v is string => Boolean(v?.trim())),
      pastHistory: [],
      investigations: diagnostics
        .map((d) => d.diagnostic_prescription)
        .filter((v): v is string => Boolean(v?.trim())),
    },
    discharge: null,
    appActivity: {
      nursing: nursing.map((b) => ({
        id: b.id,
        package_name: b.appointment_booking_app_nursing_packages?.package_name ?? 'Nursing',
        status: b.status,
        start_date: b.start_date,
        end_date: b.end_date,
      })),
      ambulance: ambulance.map((r) => ({
        id: r.id,
        ambulance_name: r.appointment_booking_app_ambulance?.name ?? 'Ambulance',
        status: r.status,
        createdAt: r.createdAt,
      })),
      packages: packages.map((p) => ({
        id: p.id,
        packageName: p.appointment_booking_app_health_packages?.packageName ?? 'Package',
        paymentStatus: p.paymentStatus,
        purchaseDate: p.purchaseDate,
      })),
    },
  }
}

/**
 * GET /api/ai/patient-summary?source=IPD|OPD|APP&id=...
 *
 * Real patient context for the AI Copilot: registration/admission, vitals from
 * patient visits, prescribed medicines, diagnostic tests, EMR lists and
 * discharge details where available. APP covers Booking App patients
 * (profile + appointments + prescriptions + diagnostic bookings, plus nursing,
 * ambulance and package activity for the timeline).
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const sp = request.nextUrl.searchParams
  const source = (sp.get('source') ?? '').toUpperCase()
  const id = (sp.get('id') ?? '').trim()
  if (!id || (source !== 'IPD' && source !== 'OPD' && source !== 'APP')) {
    return NextResponse.json({ success: false, message: 'source and id are required' }, { status: 400 })
  }

  try {
    const data =
      source === 'IPD'
        ? await ipdSummary(id, session.hospitalId)
        : source === 'OPD'
          ? await opdSummary(id, session.hospitalId)
          : await appSummary(Number(id))
    if (!data) return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('AI patient summary error:', error)
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Failed to load patient summary' },
      { status: 500 }
    )
  }
}
