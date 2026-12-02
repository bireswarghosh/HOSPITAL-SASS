import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ packageId: string; includeId: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { packageId, includeId } = await params
  const PackageId = parseInt(packageId, 10)
  const IncludeId = parseInt(includeId, 10)
  if (!PackageId || !IncludeId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const b = await request.json().catch(() => null) ?? {}
  const IncHead = (b.IncHead ?? '').toString().trim()
  if (!IncHead) return NextResponse.json({ success: false, error: 'Inclusion Head is required' }, { status: 400 })
  const IncHeadRate = b.IncHeadRate !== undefined && b.IncHeadRate !== null && b.IncHeadRate !== '' ? Number(b.IncHeadRate) : null
  const exists = await prisma.$queryRaw`SELECT "IncludeId" FROM packinclude WHERE "IncludeId" = ${IncludeId} AND "PackageId" = ${PackageId} AND "hospital_id" = ${session.hospitalId}::integer` as Array<{ IncludeId: number }>
  if (exists.length === 0) return NextResponse.json({ success: false, error: 'Include not found' }, { status: 404 })
  await prisma.$queryRaw`UPDATE packinclude SET "IncHead" = ${IncHead}, "IncHeadRate" = ${IncHeadRate} WHERE "IncludeId" = ${IncludeId} AND "PackageId" = ${PackageId} AND "hospital_id" = ${session.hospitalId}::integer`
  return NextResponse.json({ success: true, message: 'Inclusion updated successfully', data: { IncludeId, PackageId, IncHead, IncHeadRate } })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ packageId: string; includeId: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { packageId, includeId } = await params
  const PackageId = parseInt(packageId, 10)
  const IncludeId = parseInt(includeId, 10)
  if (!PackageId || !IncludeId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const exists = await prisma.$queryRaw`SELECT "IncludeId" FROM packinclude WHERE "IncludeId" = ${IncludeId} AND "PackageId" = ${PackageId} AND "hospital_id" = ${session.hospitalId}::integer` as Array<{ IncludeId: number }>
  if (exists.length === 0) return NextResponse.json({ success: false, error: 'Include not found' }, { status: 404 })
  await prisma.$queryRaw`DELETE FROM packinclude WHERE "IncludeId" = ${IncludeId} AND "PackageId" = ${PackageId} AND "hospital_id" = ${session.hospitalId}::integer`
  return NextResponse.json({ success: true, message: 'Inclusion deleted successfully' })
}