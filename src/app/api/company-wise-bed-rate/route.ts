import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const cashlessId = new URL(request.url).searchParams.get('cashlessId')
  const [rows, cashless, departments, beds] = await Promise.all([
    prisma.companywisebedrate.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { Id: 'desc' } }),
    prisma.cashless.findMany({ where: { hospital_id: session.hospitalId }, select: { CashlessId: true, Cashless: true } }),
    prisma.departmentindoor.findMany({ where: { hospital_id: session.hospitalId }, select: { DepartmentId: true, Department: true } }),
    prisma.bedmaster.findMany({ where: { hospital_id: session.hospitalId }, select: { BedId: true, Bed: true, TotalCh: true } }),
  ])
  const cashMap = new Map(cashless.map((c) => [c.CashlessId, c.Cashless]))
  const depMap = new Map(departments.map((d) => [d.DepartmentId, d.Department]))
  const bedMap = new Map(beds.map((b) => [b.BedId, { Bed: b.Bed, TotalCh: b.TotalCh }]))
  const filtered = cashlessId ? rows.filter((r) => r.CashlessId === parseInt(String(cashlessId), 10)) : rows
  const data = filtered.map((r) => ({
    id: r.Id,
    CashlessId: r.CashlessId,
    department_id: r.DepartmentId,
    bed_id: r.BedId,
    rate: r.Rate,
    CreatedAt: r.CreatedAt,
    company_name: r.CashlessId != null ? (cashMap.get(r.CashlessId) ?? null) : null,
    Department: r.DepartmentId != null ? (depMap.get(r.DepartmentId) ?? null) : null,
    Bed: r.BedId != null ? (bedMap.get(r.BedId)?.Bed ?? null) : null,
    bed_default_rate: r.BedId != null ? (bedMap.get(r.BedId)?.TotalCh ?? null) : null,
  }))
  return NextResponse.json({ success: true, data })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const b = await request.json().catch(() => null) ?? {}
  const CashlessId = parseInt(String(b.cashlessId), 10)
  const DepartmentId = parseInt(String(b.departmentId), 10)
  const BedId = parseInt(String(b.bedId), 10)
  const Rate = Number(b.rate)
  if (!CashlessId || !DepartmentId || !BedId || Number.isNaN(Rate)) {
    return NextResponse.json({ success: false, error: 'cashlessId, departmentId, bedId, rate are required' }, { status: 400 })
  }
  const existing = await prisma.companywisebedrate.findFirst({ where: { CashlessId, DepartmentId, BedId, hospital_id: session.hospitalId } })
  if (existing) {
    await prisma.companywisebedrate.update({ where: { Id: existing.Id, hospital_id: session.hospitalId }, data: { Rate } })
    return NextResponse.json({ success: true, message: 'Updated successfully', id: existing.Id })
  }
  const created = await prisma.companywisebedrate.create({ data: { CashlessId, DepartmentId, BedId, Rate, hospital_id: session.hospitalId } })
  return NextResponse.json({ success: true, message: 'Created successfully', id: created.Id }, { status: 201 })
}