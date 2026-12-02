import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import {
  findDuplicateDpackage,
  lineCounts,
  lineLookupIds,
  nextDpackageId,
  replaceLines,
  sanitizeDpackage,
  sanitizeLines,
} from '@/lib/dpackage-fields'
import { DEFAULT_LIMIT, MAX_LIMIT } from '@/lib/dpackage-types'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const sp = request.nextUrl.searchParams
  const page = Math.max(1, Number(sp.get('page')) || 1)
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(sp.get('limit')) || DEFAULT_LIMIT))
  // The legacy page searched package names through /remarks/search, which is a
  // different master entirely and returned unrelated rows.
  const search = (sp.get('search') ?? sp.get('Dpackage') ?? '').toString().trim()
  const subDepartmentId = sp.get('subDepartmentId')

  try {
    const where = {
      hospital_id: tenant.hospitalId,
      ...(search ? { Dpackage: { contains: search, mode: 'insensitive' as const } } : {}),
      ...(subDepartmentId ? { SubDepartmentId: Number(subDepartmentId) } : {}),
    }

    const [total, rows, counts, subdepts] = await Promise.all([
      prisma.dpackage.count({ where }),
      prisma.dpackage.findMany({
        where,
        orderBy: { DpackageId: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      lineCounts(tenant.hospitalId),
      prisma.subdepartment.findMany({ where: { hospital_id: tenant.hospitalId }, select: { SubDepartmentId: true, SubDepartment: true } }),
    ])
    const subMap = new Map(subdepts.map((s) => [s.SubDepartmentId, s.SubDepartment]))

    const data = rows.map((r) => ({
      ...r,
      SubDepartment: r.SubDepartmentId != null ? (subMap.get(r.SubDepartmentId) ?? null) : null,
      ItemCount: counts[r.DpackageId] ?? 0,
    }))

    return NextResponse.json({
      success: true,
      data,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    })
  } catch (e) {
    console.error('dpackage list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = await request.json().catch(() => null)
  const parsed = await sanitizeDpackage(body, tenant.hospitalId)
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  const { fields } = parsed

  try {
    const { validTestIds, validProfileIds } = await lineLookupIds(tenant.hospitalId)
    const linesResult = sanitizeLines((body as Record<string, unknown>)?.items, validTestIds, validProfileIds)
    if (!linesResult.ok) {
      return NextResponse.json({ success: false, error: linesResult.error }, { status: 400 })
    }

    const duplicate = await findDuplicateDpackage(fields.Dpackage, tenant.hospitalId)
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Package "${fields.Dpackage}" already exists` },
        { status: 409 }
      )
    }

    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.dpackage.create({
        data: {
          DpackageId: await nextDpackageId(tenant.hospitalId, tx),
          Dpackage: fields.Dpackage,
          Rate: fields.Rate ?? null,
          SubDepartmentId: fields.SubDepartmentId ?? null,
          hospital_id: tenant.hospitalId,
        },
      })
      await replaceLines(row.DpackageId, tenant.hospitalId, linesResult.lines, tx)
      return row
    })

    return NextResponse.json(
      { success: true, data: created, message: 'Package created successfully' },
      { status: 201 }
    )
  } catch (e) {
    console.error('dpackage create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
