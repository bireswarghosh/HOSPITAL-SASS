import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Dropdown sources for the package editor.
 *
 * The legacy page loaded only the first 30 of the 1,722 tests
 * (`/tests?page=1&limit=30`), so most tests could never be added to a package,
 * and /api/subdepartments actually returns indoor departments rather than the
 * subdepartment table. Both are served correctly here in one request.
 */
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  try {
    const [subdepartments, tests, profiles] = await Promise.all([
      prisma.subdepartment.findMany({
        where: { hospital_id: tenant.hospitalId },
        select: { SubDepartmentId: true, SubDepartment: true },
        orderBy: { SubDepartmentId: 'asc' },
      }),
      prisma.test.findMany({
        where: { hospital_id: tenant.hospitalId },
        select: { TestId: true, Test: true, SubDepartmentId: true },
        orderBy: { Test: 'asc' },
      }),
      prisma.profile.findMany({
        where: { hospital_id: tenant.hospitalId },
        select: { ProfileId: true, Profile: true, SubDepartmentId: true },
        orderBy: { Profile: 'asc' },
      }),
    ])

    return NextResponse.json({
      success: true,
      data: {
        subdepartments: subdepartments.map((s) => ({ id: s.SubDepartmentId, name: s.SubDepartment ?? '' })),
        tests: tests.map((t) => ({ id: t.TestId, name: t.Test ?? '', subDepartmentId: t.SubDepartmentId })),
        profiles: profiles.map((p) => ({ id: p.ProfileId, name: p.Profile ?? '', subDepartmentId: p.SubDepartmentId })),
      },
    })
  } catch (e) {
    console.error('dpackage lookups error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
