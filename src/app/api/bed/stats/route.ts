import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

type BedFilter = { OR: Array<{ Bed: { contains: string } } | { ShortName: { contains: string } } | { DepartmentId: number }> }

export async function GET(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const search = (searchParams.get('search')||'').trim()
  const departmentId = searchParams.get('departmentId')
  const excludeZeroCh = searchParams.get('excludeZeroCh')==='1'
  // Tenant first, so every groupBy below counts only this hospital's beds.
  const filters: Array<Record<string, unknown>> = [{ hospital_id: session.hospitalId }]
  if (departmentId && departmentId !== '' && departmentId !== 'all') filters.push({ DepartmentId: Number(departmentId) })
  if (excludeZeroCh) filters.push({ BedCh: { gt: 0 } })
  if (search) {
    const or: BedFilter['OR'] = [{ Bed: { contains: search } }, { ShortName: { contains: search } }]
    if (/^\d+$/.test(search)) or.push({ DepartmentId: Number(search) })
    filters.push({ OR: or })
  }
  const where = { AND: filters }
  const vacantWhere = { AND: [...filters, { OR: [{ Vacant: 'Y' }, { Vacant: 'V' }] }] } as never

  const [totalBeds, vacantBeds, byDept, deptCountPromise] = await Promise.all([
    prisma.bedmaster.groupBy({ by: ['Bed'], where: where as never }),
    prisma.bedmaster.groupBy({ by: ['Bed'], where: vacantWhere }),
    prisma.bedmaster.groupBy({ by: ['DepartmentId', 'Bed'], where: where as never }),
    prisma.departmentindoor.count({ where: { hospital_id: session.hospitalId } }),
  ])

  const deptMap = new Map<number|null, Set<string|null>>()
  for (const d of (byDept as Array<{ DepartmentId: number|null; Bed: string|null }>)) {
    if (!deptMap.has(d.DepartmentId)) deptMap.set(d.DepartmentId, new Set())
    deptMap.get(d.DepartmentId)!.add(d.Bed)
  }
  const byDepartment = Array.from(deptMap.entries()).map(([DepartmentId, s]) => ({ DepartmentId, count: s.size }))

  return NextResponse.json({
    success: true,
    data: {
      total: totalBeds.length,
      vacant: vacantBeds.length,
      occupied: totalBeds.length - vacantBeds.length,
      departments: byDepartment.length,
      totalDepartments: deptCountPromise,
      byDepartment,
    },
  })
}