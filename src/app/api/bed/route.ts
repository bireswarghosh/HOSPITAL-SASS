import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page')||'1',10)||1)
  const limit = Math.max(1, Math.min(1000, parseInt(searchParams.get('limit')||'10',10)||10))
  const search = (searchParams.get('search')||'').trim()
  const departmentId = searchParams.get('departmentId')
  const vacant = searchParams.get('vacant')
  const excludeZeroCh = searchParams.get('excludeZeroCh')==='1'
  const sortByRaw = searchParams.get('sortBy')||'BedId'
  const sortDir = searchParams.get('sortDir')==='desc' ? 'desc' : 'asc'
  const sortMap: Record<string, unknown> = { Department:'DepartmentId', Bed:'Bed', BedCh:'BedCh', Nursing:'AtttndantCh', RMO:'RMOCh', Total:'TotalCh', Status:'Vacant', BedId:'BedId' }
  const sortField = (sortMap[sortByRaw] as string) || 'BedId'
  const filters: Array<Record<string, unknown>> = [{ hospital_id: session.hospitalId }]
  if (departmentId && departmentId !== '' && departmentId !== 'all') filters.push({ DepartmentId: Number(departmentId) })
  if (vacant === 'Y' || vacant === 'N') filters.push({ Vacant: vacant })
  if (excludeZeroCh) filters.push({ BedCh: { gt: 0 } })
  if (search) filters.push({ OR: [{ Bed: { contains: search } }, { ShortName: { contains: search } }, { DepartmentId: Number(search)||undefined }].filter(Boolean) as Array<Record<string, unknown>> })
  const where = { AND: filters }
  const total = await prisma.bedmaster.count({ where: where as never })
  const data = await prisma.bedmaster.findMany({
    where: where as never,
    orderBy: { [sortField]: sortDir } as never,
    take: limit,
    skip: (page-1)*limit,
  })
  return NextResponse.json({
    success: true,
    data,
    pagination: { currentPage: page, totalPages: Math.ceil(total/limit), totalItems: total, itemsPerPage: limit },
  })
}

export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  if (!body?.Bed) return NextResponse.json({ success: false, message: 'Bed required' }, { status: 400 })
  const created = await prisma.bedmaster.create({ data: { hospital_id: session.hospitalId, Bed: String(body.Bed),
      ShortName: body.ShortName ? String(body.ShortName) : null,
      DepartmentId: body.DepartmentId != null && body.DepartmentId !== '' ? Number(body.DepartmentId) : null,
      BedCh: Number(body.BedCh)||0,
      AtttndantCh: Number(body.AtttndantCh)||0,
      RMOCh: Number(body.RMOCh)||0,
      TotalCh: (Number(body.BedCh)||0) + (Number(body.AtttndantCh)||0) + (Number(body.RMOCh)||0),
      ServiceCh: body.ServiceCh || 'Y',
      ShowInFinal: body.ShowInFinal || 'Y',
      BP: Number(body.BP)||0,
      Vacant: body.Vacant || 'Y',
    },
  })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}