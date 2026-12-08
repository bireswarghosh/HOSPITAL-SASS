import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/subdepartments` - diagnostic sub-departments scoped to
 * the signed-in patient's hospital.
 */
export async function GET(request: Request) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const requested = Number(new URL(request.url).searchParams.get('hospital_id'))
  const hospitalId = await resolveCatalogHospital(
    session,
    Number.isInteger(requested) && requested > 0 ? requested : null
  )
  const includeLegacy = await legacyCatalogBelongsTo(hospitalId)

  try {
    const rows = await prisma.subdepartment.findMany({
      where:
        hospitalId === null
          ? undefined
          : includeLegacy
            ? { OR: [{ hospital_id: hospitalId }, { hospital_id: null }] }
            : { hospital_id: hospitalId },
      select: {
        SubDepartmentId: true,
        SubDepartment: true,
        DepartmentId: true,
        hospital_id: true,
      },
      orderBy: { SubDepartment: 'asc' },
    })
    return NextResponse.json({
      success: true,
      count: rows.length,
      subdepartments: rows.map((s) => ({
        id: s.SubDepartmentId,
        name: s.SubDepartment,
        department_id: s.DepartmentId,
        hospital_id: s.hospital_id,
      })),
    })
  } catch (e) {
    console.error('patient subdepartments error:', e)
    return NextResponse.json({ success: false, message: 'Could not load sub-departments' }, { status: 500 })
  }
}
