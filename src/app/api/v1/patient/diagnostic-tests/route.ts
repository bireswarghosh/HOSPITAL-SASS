import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/diagnostic-tests` - active diagnostic tests available
 * to the signed-in patient's hospital (plus platform-shared rows).
 */
export async function GET(request: Request) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const url = new URL(request.url)
  const requested = Number(url.searchParams.get('hospital_id'))
  const subDeptParam = Number(url.searchParams.get('subDepartmentId') ?? url.searchParams.get('sub_department_id'))
  const subDepartmentId = Number.isInteger(subDeptParam) && subDeptParam > 0 ? subDeptParam : null
  const search = (url.searchParams.get('search') ?? '').trim()
  const limitParam = Number(url.searchParams.get('limit'))
  const pageParam = Number(url.searchParams.get('page'))
  const take = Number.isInteger(limitParam) && limitParam > 0 ? Math.min(limitParam, 500) : 500
  const skip = Number.isInteger(pageParam) && pageParam > 1 ? (pageParam - 1) * take : 0

  const hospitalId = await resolveCatalogHospital(
    session,
    Number.isInteger(requested) && requested > 0 ? requested : null
  )

  const includeLegacy = await legacyCatalogBelongsTo(hospitalId)

  try {
    const tests = await prisma.test.findMany({
      where: {
        AND: [
          { OR: [{ Active: 1 }, { Active: null }] },
          ...(hospitalId === null
            ? []
            : [includeLegacy ? { OR: [{ hospital_id: hospitalId }, { hospital_id: null }] } : { hospital_id: hospitalId }]),
          ...(subDepartmentId !== null ? [{ SubDepartmentId: subDepartmentId }] : []),
          ...(search ? [{ Test: { contains: search, mode: 'insensitive' as const } }] : []),
        ],
      },
      select: {
        TestId: true,
        Test: true,
        TestCode: true,
        Rate: true,
        DeliveryAfter: true,
        Delivery: true,
        SubDepartmentId: true,
      },
      orderBy: { Test: 'asc' },
      skip,
      take,
    })
    return NextResponse.json({
      success: true,
      tests: tests.map((t) => ({
        id: t.TestId,
        name: t.Test ?? 'Test',
        code: t.TestCode ?? '',
        rate: t.Rate ?? 0,
        delivery: t.Delivery ?? '',
        deliveryAfter: t.DeliveryAfter ?? null,
        subDepartmentId: t.SubDepartmentId ?? null,
      })),
    })
  } catch (e) {
    console.error('patient diagnostic tests error:', e)
    return NextResponse.json({ success: false, message: 'Could not load tests' }, { status: 500 })
  }
}
