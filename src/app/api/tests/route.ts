import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import {
  findDuplicateTest,
  findDuplicateTestCode,
  nextSerialNumber,
  sanitizeTestMaster,
} from '@/lib/test-master-fields'
import { DEFAULT_LIMIT, MAX_LIMIT } from '@/lib/test-master-types'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(searchParams.get('limit') ?? String(DEFAULT_LIMIT), 10) || DEFAULT_LIMIT))
  const test = searchParams.get('test')
  const reportingName = searchParams.get('reportingName')
  const subDepartmentId = searchParams.get('subDepartmentId')
  const isProfile = searchParams.get('isProfile')
  const status = (searchParams.get('status') ?? 'active').toLowerCase()

  const where: Record<string, unknown> = {
    hospital_id: tenant.hospitalId,
  }
  if (status === 'inactive') where.Active = 0
  else if (status !== 'all') where.Active = 1

  if (test) {
    where.OR = [
      { Test: { contains: test, mode: 'insensitive' } },
      { file_name: { contains: test, mode: 'insensitive' } },
      { TestCode: { contains: test, mode: 'insensitive' } },
    ]
  }
  if (reportingName) where.ReportingName = { contains: reportingName, mode: 'insensitive' }
  if (subDepartmentId) where.SubDepartmentId = parseInt(subDepartmentId, 10)
  if (isProfile !== null && isProfile !== '') where.IsProfile = parseInt(isProfile, 10)

  const skip = (page - 1) * limit
  const [rows, total, byStatus] = await Promise.all([
    prisma.test.findMany({
      where,
      orderBy: [{ RSlNo: 'asc' }, { TestId: 'asc' }],
      skip,
      take: limit,
    }),
    prisma.test.count({ where }),
    prisma.test.groupBy({
      by: ['Active'],
      where: { hospital_id: tenant.hospitalId },
      _count: { _all: true },
    }),
  ])

  const counts = { active: 0, inactive: 0, all: 0 }
  for (const group of byStatus) {
    const n = group._count._all
    counts.all += n
    if (group.Active === 1) counts.active += n
    else if (group.Active === 0) counts.inactive += n
  }

  return NextResponse.json({
    success: true,
    data: rows,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    counts,
  })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = await request.json().catch(() => null)
  const parsed = sanitizeTestMaster(body)
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  const { fields } = parsed

  try {
    const [nameClash, codeClash] = await Promise.all([
      findDuplicateTest(fields.Test, tenant.hospitalId),
      findDuplicateTestCode(fields.TestCode, tenant.hospitalId),
    ])
    if (nameClash) {
      return NextResponse.json(
        { success: false, error: `Test "${fields.Test}" already exists` },
        { status: 409 }
      )
    }
    if (codeClash) {
      return NextResponse.json(
        { success: false, error: `Test code "${fields.TestCode}" is already used by another test` },
        { status: 409 }
      )
    }

    const created = await prisma.$transaction(async (tx) => {
      const RSlNo = fields.RSlNo ?? (await nextSerialNumber(tenant.hospitalId, tx))
        return tx.test.create({
          data: {
            ...fields,
            Active: fields.Active ?? 1,
            IsDisc: fields.IsDisc ?? 1,
            RSlNo,
            hospital_id: tenant.hospitalId,
          },
        })
    })

    return NextResponse.json(
      { success: true, data: created, message: 'Test created successfully' },
      { status: 201 }
    )
  } catch (e) {
    console.error('test create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
