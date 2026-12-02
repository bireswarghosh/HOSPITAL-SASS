import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type AnyRow = Record<string, unknown>
type Fact = { label: string; value: string }
type Entry = { id: string; category: string; title: string; sub: string; facts: Fact[] }

const money = (value: unknown): string => {
  const n = Number(value ?? NaN)
  return Number.isFinite(n) ? `₹${n.toLocaleString('en-IN')}` : '—'
}

const str = (value: unknown): string => (value === null || value === undefined ? '' : String(value))

/**
 * `GET /api/ai/knowledge?q=&category=` - the hospital's own knowledge base
 * for `/ai/knowledge`: live master rows (lab tests with rates, doctors with
 * specialities and tele rates, diagnoses, visit types, health and nursing
 * packages) plus practice patterns derived from the last 90 days (most
 * ordered tests, most common admission diagnoses). Every clinical source is
 * scoped to the session hospital. Public fields only - no phone numbers,
 * emails, passwords or tokens are ever selected.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const hospitalId = session.hospitalId
  const q = (request.nextUrl.searchParams.get('q') ?? '').trim()
  const category = (request.nextUrl.searchParams.get('category') ?? 'all').toLowerCase()
  const like = `%${q}%`
  const want = (key: string) => category === 'all' || category === key
  const CAP = 50

  try {
    const [testRows, testCount, doctorRows, doctorCount, diseaseRows, diseaseCount, visitRows, visitCount, healthPkgs, hpCount, nursingPkgs, npCount, topTests, topDiagnoses] =
      await Promise.all([
        // Lab tests (active) with sub-department names.
        want('tests')
          ? prisma.$queryRawUnsafe<AnyRow[]>(
              `SELECT t."TestId" AS id, t."Test" AS name, t."ReportingName" AS reporting,
                      t."Rate" AS rate, t."TestCode" AS code, t."NABLTag" AS nabl,
                      s."SubDepartment" AS department
                 FROM "test" t
                 LEFT JOIN "subdepartment" s ON s."SubDepartmentId" = t."SubDepartmentId"
                WHERE t."hospital_id" = $1::integer AND COALESCE(t."Active", 1) = 1
                  AND ($2::text = '' OR t."Test" ILIKE $3 OR t."ReportingName" ILIKE $3 OR COALESCE(t."TestCode", '') ILIKE $3)
                ORDER BY t."Test" ASC LIMIT ${CAP}`,
              hospitalId,
              q,
              like
            )
          : Promise.resolve([] as AnyRow[]),
        prisma.$queryRawUnsafe<{ n: number }[]>(
          `SELECT COUNT(*)::int AS n FROM "test" t
            WHERE t."hospital_id" = $1::integer AND COALESCE(t."Active", 1) = 1
              AND ($2::text = '' OR t."Test" ILIKE $3 OR t."ReportingName" ILIKE $3 OR COALESCE(t."TestCode", '') ILIKE $3)`,
          hospitalId,
          q,
          like
        ).then((rows) => Number(rows[0]?.n ?? 0)),
        // Doctors with speciality + tele rates.
        want('doctors')
          ? prisma.$queryRawUnsafe<AnyRow[]>(
              `SELECT d."DoctorId" AS id, d."Doctor" AS name, d."Qualification" AS qualification,
                      sp."Speciality" AS speciality, d."OnlineTeleRate" AS online_rate,
                      d."OfflineTeleRate" AS offline_rate, d."TelemedicineYN" AS telemedicine
                 FROM "doctormaster" d
                 LEFT JOIN "speciality" sp ON sp."SpecialityId" = d."SpecialityId"
                WHERE d."hospital_id" = $1::integer
                  AND ($2::text = '' OR d."Doctor" ILIKE $3 OR COALESCE(sp."Speciality", '') ILIKE $3 OR COALESCE(d."Qualification", '') ILIKE $3)
                ORDER BY d."Doctor" ASC LIMIT ${CAP}`,
              hospitalId,
              q,
              like
            )
          : Promise.resolve([] as AnyRow[]),
        prisma.$queryRawUnsafe<{ n: number }[]>(
          `SELECT COUNT(*)::int AS n FROM "doctormaster" d
            LEFT JOIN "speciality" sp ON sp."SpecialityId" = d."SpecialityId"
            WHERE d."hospital_id" = $1::integer
              AND ($2::text = '' OR d."Doctor" ILIKE $3 OR COALESCE(sp."Speciality", '') ILIKE $3 OR COALESCE(d."Qualification", '') ILIKE $3)`,
          hospitalId,
          q,
          like
        ).then((rows) => Number(rows[0]?.n ?? 0)),
        // Diagnoses.
        want('diagnoses')
          ? prisma.disease.findMany({
              where: {
                hospital_id: hospitalId,
                ...(q ? { OR: [{ Disease: { contains: q, mode: 'insensitive' } }, { Diseasecode: { contains: q, mode: 'insensitive' } }] } : {}),
              },
              select: { DiseaseId: true, Disease: true, Diseasecode: true },
              orderBy: { Disease: 'asc' },
              take: CAP,
            })
          : Promise.resolve([]),
        prisma.disease.count({
          where: {
            hospital_id: hospitalId,
            ...(q ? { OR: [{ Disease: { contains: q, mode: 'insensitive' } }, { Diseasecode: { contains: q, mode: 'insensitive' } }] } : {}),
          },
        }),
        // Visit types.
        want('visits')
          ? prisma.visittype.findMany({
              where: { hospital_id: hospitalId, ...(q ? { VisitType: { contains: q, mode: 'insensitive' } } : {}) },
              select: { VisitTypeId: true, VisitType: true },
              orderBy: { VisitType: 'asc' },
              take: CAP,
            })
          : Promise.resolve([]),
        prisma.visittype.count({
          where: { hospital_id: hospitalId, ...(q ? { VisitType: { contains: q, mode: 'insensitive' } } : {}) },
        }),
        // Health packages (booking-app global masters).
        want('packages')
          ? prisma.appointment_booking_app_health_packages.findMany({
              where: {
                OR: [{ isActive: 1 }, { isActive: null }],
                ...(q ? { packageName: { contains: q, mode: 'insensitive' } } : {}),
              },
              select: { id: true, packageName: true, packagePrice: true, packageDescription: true, packageType: true },
              orderBy: { packageName: 'asc' },
              take: CAP,
            })
          : Promise.resolve([]),
        prisma.appointment_booking_app_health_packages.count({
          where: {
            OR: [{ isActive: 1 }, { isActive: null }],
            ...(q ? { packageName: { contains: q, mode: 'insensitive' } } : {}),
          },
        }),
        // Nursing packages (booking-app global masters).
        want('nursing')
          ? prisma.appointment_booking_app_nursing_packages.findMany({
              where: q ? { package_name: { contains: q, mode: 'insensitive' } } : undefined,
              select: { id: true, package_name: true, duration: true, price: true, description: true },
              orderBy: { package_name: 'asc' },
              take: CAP,
            })
          : Promise.resolve([]),
        prisma.appointment_booking_app_nursing_packages.count({
          where: q ? { package_name: { contains: q, mode: 'insensitive' } } : undefined,
        }),
        // Practice patterns: most ordered tests, last 90 days.
        prisma.$queryRawUnsafe<{ name: string; n: number }[]>(
          `SELECT COALESCE(t."Test", cdt."TestId") AS name, COUNT(*)::int AS n
             FROM casedtl01 cdt
             JOIN case01 c ON c."CaseId" = cdt."CaseId"
             LEFT JOIN test t ON t."TestId"::text = cdt."TestId"
            WHERE c."hospital_id" = $1::integer
              AND c."CaseDate" >= CURRENT_DATE - INTERVAL '90 days'
              AND COALESCE(cdt."CancelTast", '') <> '1'
            GROUP BY 1 ORDER BY n DESC LIMIT 5`,
          hospitalId
        ),
        // Practice patterns: most common admission diagnoses, last 90 days.
        prisma.$queryRawUnsafe<{ name: string; n: number }[]>(
          `SELECT dis."Disease" AS name, COUNT(*)::int AS n
             FROM admition a
             JOIN disease dis ON dis."DiseaseId" = a."DiseaseId"
            WHERE a."hospital_id" = $1::integer
              AND a."AdmitionDate" >= CURRENT_DATE - INTERVAL '90 days'
            GROUP BY 1 ORDER BY n DESC LIMIT 5`,
          hospitalId
        ),
      ])

    const entries: Entry[] = [
      ...testRows.map((t) => ({
        id: `test-${String(t.id)}`,
        category: 'tests',
        title: str(t.name) || 'Unnamed test',
        sub: str(t.reporting) || str(t.department) || '',
        facts: [
          { label: 'Rate', value: money(t.rate) },
          ...(t.code ? [{ label: 'Code', value: str(t.code) }] : []),
          ...(t.department ? [{ label: 'Department', value: str(t.department) }] : []),
          { label: 'NABL', value: Number(t.nabl ?? 0) === 1 ? 'Yes' : 'No' },
        ],
      })),
      ...doctorRows.map((d) => ({
        id: `doctor-${String(d.id)}`,
        category: 'doctors',
        title: str(d.name) || 'Unnamed doctor',
        sub: str(d.speciality) || str(d.qualification) || '',
        facts: [
          ...(d.qualification ? [{ label: 'Qualification', value: str(d.qualification) }] : []),
          { label: 'Video consult', value: money(d.online_rate) },
          { label: 'In-clinic', value: money(d.offline_rate) },
          { label: 'Telemedicine', value: String(d.telemedicine ?? 'N') === 'Y' ? 'Yes' : 'No' },
        ],
      })),
      ...(diseaseRows as { DiseaseId: number; Disease: string | null; Diseasecode: string | null }[]).map((d) => ({
        id: `disease-${d.DiseaseId}`,
        category: 'diagnoses',
        title: d.Disease || 'Unnamed diagnosis',
        sub: d.Diseasecode || '',
        facts: d.Diseasecode ? [{ label: 'Code', value: d.Diseasecode }] : [],
      })),
      ...(visitRows as { VisitTypeId: number; VisitType: string | null }[]).map((v) => ({
        id: `visit-${v.VisitTypeId}`,
        category: 'visits',
        title: v.VisitType || 'Unnamed visit type',
        sub: '',
        facts: [],
      })),
      ...(healthPkgs as { id: number; packageName: string; packagePrice: unknown; packageDescription: string | null; packageType: string | null }[]).map((p) => ({
        id: `hpkg-${p.id}`,
        category: 'packages',
        title: p.packageName,
        sub: p.packageType === 'diagnostic' ? 'Diagnostic bundle' : 'Health checkup',
        facts: [{ label: 'Price', value: money(p.packagePrice) }],
      })),
      ...(nursingPkgs as { id: number; package_name: string; duration: string | null; price: unknown; description: string | null }[]).map((p) => ({
        id: `npkg-${p.id}`,
        category: 'nursing',
        title: p.package_name,
        sub: p.duration || '',
        facts: [{ label: 'Price', value: money(p.price) }],
      })),
    ]

    const categories = [
      { key: 'tests', label: 'Lab Tests', count: testCount },
      { key: 'doctors', label: 'Doctors', count: doctorCount },
      { key: 'diagnoses', label: 'Diagnoses', count: diseaseCount },
      { key: 'visits', label: 'Visit Types', count: visitCount },
      { key: 'packages', label: 'Health Packages', count: hpCount },
      { key: 'nursing', label: 'Nursing Care', count: npCount },
    ]

    return NextResponse.json(
      {
        success: true,
        categories,
        entries,
        patterns: {
          topTests: topTests.map((t) => ({ name: t.name, count: Number(t.n) })),
          topDiagnoses: topDiagnoses.map((t) => ({ name: t.name, count: Number(t.n) })),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (e) {
    console.error('AI knowledge error:', e)
    return NextResponse.json({ success: false, message: 'Could not load knowledge base' }, { status: 500 })
  }
}
