import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const [rows, leds] = await Promise.all([
    prisma.renamedpackage.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { PackageId: 'asc' } }),
    prisma.acgenled.findMany({ where: { hospital_id: session.hospitalId }, select: { DescId: true, Desc: true } }),
  ])
  const ledMap = new Map(leds.map((l) => [l.DescId, l.Desc]))
  const data = rows.map((r) => ({ ...r, AcGenLedDesc: r.DescId != null ? (ledMap.get(r.DescId) ?? null) : null }))
  return NextResponse.json({ success: true, data })
}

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

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const b = await request.json().catch(() => null) ?? {}
  const pkgName = (b.Package ?? '').toString().trim()
  if (!pkgName) return NextResponse.json({ success: false, error: 'Package Name is required' }, { status: 400 })
  if (b.DescId !== undefined && b.DescId !== '' && b.DescId !== null && !inum(b.DescId)) return NextResponse.json({ success: false, error: 'Invalid Account Ledger' }, { status: 400 })
  const max = await prisma.renamedpackage.aggregate({ where: { hospital_id: session.hospitalId }, _max: { PackageId: true } })
  const nextId = (max._max.PackageId ?? 0) + 1
  const created = await prisma.renamedpackage.create({
    data: {
      PackageId: nextId,
      Package: pkgName,
      DescId: inum(b.DescId),
      Rate: fl(b.Rate),
      GSTAmt: fl(b.GSTAmt),
      hospital_id: session.hospitalId,
    },
  })
  return NextResponse.json({ success: true, message: 'Package created successfully', data: created }, { status: 201 })
}