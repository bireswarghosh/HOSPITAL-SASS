import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const b = await request.json().catch(() => null) ?? {}
  const PackageId = parseInt(String(b.PackageId), 10)
  const IncHead = (b.IncHead ?? '').toString().trim()
  if (!PackageId) return NextResponse.json({ success: false, error: 'Invalid PackageId' }, { status: 400 })
  if (!IncHead) return NextResponse.json({ success: false, error: 'Inclusion Head is required' }, { status: 400 })
  const pkg = await prisma.renamedpackage.findUnique({ where: { PackageId, hospital_id: session.hospitalId } })
  if (!pkg) return NextResponse.json({ success: false, error: 'Package not found' }, { status: 404 })
  const IncHeadRate = b.IncHeadRate !== undefined && b.IncHeadRate !== null && b.IncHeadRate !== '' ? Number(b.IncHeadRate) : null
  const max = await prisma.$queryRaw`SELECT COALESCE(MAX("IncludeId"), 0)::int as nid FROM packinclude WHERE "PackageId" = ${PackageId} AND "hospital_id" = ${session.hospitalId}::integer` as Array<{ nid: number }>
  const nextIncludeId = (max[0]?.nid ?? 0) + 1
  await prisma.$queryRaw`INSERT INTO packinclude ("IncludeId", "PackageId", "IncHead", "IncHeadRate", "hospital_id") VALUES (${nextIncludeId}, ${PackageId}, ${IncHead}, ${IncHeadRate}, ${session.hospitalId}::integer)`
  return NextResponse.json({ success: true, message: 'Inclusion added successfully', data: { IncludeId: nextIncludeId, PackageId, IncHead, IncHeadRate } }, { status: 201 })
}