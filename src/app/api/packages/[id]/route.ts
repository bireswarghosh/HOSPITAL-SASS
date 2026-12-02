import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

const fl = (v: unknown) => {
  if (v === undefined || v === null || v === '') return null
  const n = Number(v)
  return Number.isNaN(n) ? null : n
}
const inum = (v: unknown) => {
  if (v === undefined || v === null || v === '') return null
  const n = parseInt(String(v), 10)
  return Number.isNaN(n) ? null : n
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const PackageId = parseInt(id, 10)
  if (!PackageId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const existing = await prisma.renamedpackage.findUnique({ where: { PackageId, hospital_id: session.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Package not found' }, { status: 404 })
  const b = await request.json().catch(() => null) ?? {}
  const pkgName = (b.Package ?? '').toString().trim()
  if (!pkgName) return NextResponse.json({ success: false, error: 'Package Name is required' }, { status: 400 })
  if (b.DescId !== undefined && b.DescId !== '' && b.DescId !== null && !inum(b.DescId)) return NextResponse.json({ success: false, error: 'Invalid Account Ledger' }, { status: 400 })
  const updated = await prisma.renamedpackage.update({
    where: { PackageId, hospital_id: session.hospitalId },
    data: { Package: pkgName, DescId: inum(b.DescId), Rate: fl(b.Rate), GSTAmt: fl(b.GSTAmt) },
  })
  return NextResponse.json({ success: true, message: 'Package updated successfully', data: updated })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const PackageId = parseInt(id, 10)
  const existing = await prisma.renamedpackage.findUnique({ where: { PackageId, hospital_id: session.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Package not found' }, { status: 404 })
  await prisma.renamedpackage.delete({ where: { PackageId, hospital_id: session.hospitalId } })
  await prisma.$queryRaw`DELETE FROM packinclude WHERE "PackageId" = ${PackageId} AND "hospital_id" = ${session.hospitalId}::integer`
  return NextResponse.json({ success: true, message: 'Package deleted successfully' })
}