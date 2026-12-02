import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const status = new URL(request.url).searchParams.get('status') ?? 'active'
  const [depGroups, heads, rows] = await Promise.all([
    prisma.depgroup.findMany({ where: { hospital_id: session.hospitalId }, select: { DepGroupId: true, DepGroup: true } }),
    prisma.billprinthead.findMany({ where: { hospital_id: session.hospitalId }, select: { BillPrintHeadId: true, BillPrintHead: true } }),
    prisma.othercharges.findMany({
      // Scoped to the tenant: the legacy `GET /otherCharges` had no
      // `hospital_id` predicate, so a platform/hospital session could read every
      // hospital's charge master. On this deployment every row already belongs
      // to one hospital, so the result set is unchanged.
      where: { hospital_id: session.hospitalId, ...(status === 'inactive' ? { Active: 0 } : { Active: 1 }) },
      orderBy: { OtherCharges: 'asc' },
    }),
  ])
  const depMap = new Map(depGroups.map((d) => [d.DepGroupId, d.DepGroup]))
  const headMap = new Map(heads.map((h) => [h.BillPrintHeadId, h.BillPrintHead]))
  const data = rows.map((r) => ({
    ...r,
    departmentGroupName: r.DepGroupId != null ? (depMap.get(r.DepGroupId) ?? null) : null,
    billPrintHeadName: r.BillPrintHeadId != null ? (headMap.get(r.BillPrintHeadId) ?? null) : null,
  }))
  return NextResponse.json({ success: true, data })
}

const num = (v: unknown) => {
  const n = Number(v)
  return !v || Number.isNaN(n) ? 0 : n
}
const int = (v: unknown) => {
  if (v === undefined || v === null || v === '') return null
  const n = parseInt(String(v), 10)
  return Number.isNaN(n) ? null : n
}
const yn = (v: unknown, d = 'N') => (v === undefined || v === null || v === '' ? d : String(v).toUpperCase().slice(0, 1))

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const b = await request.json().catch(() => null) ?? {}
  if (!b.OtherCharges?.toString().trim()) return NextResponse.json({ success: false, error: 'Other Charges Name is required' }, { status: 400 })
  const data = {
    OtherCharges: b.OtherCharges.toString().trim(),
    DepGroupId: int(b.DepGroupId),
    Rate: num(b.Rate),
    Unit: b.Unit || null,
    ServiceCh: yn(b.ServiceCh),
    ShowInFinal: yn(b.ShowInFinal, 'Y'),
    BillPrintHeadId: int(b.BillPrintHeadId),
    ConcYN: yn(b.ConcYN),
    QtyReq: yn(b.QtyReq),
    Code: b.Code || null,
    CSTP: num(b.CSTP),
    SGST: num(b.SGST),
    vatp: num(b.vatp),
    ICU: num(b.ICU),
    CAB: num(b.CAB),
    SUIT: num(b.SUIT),
    IPYN: yn(b.IPYN, 'Y'),
    corporateyn: yn(b.corporateyn),
    Active: 1,
    // Stamped on create; the legacy POST left it null, which is why a new
    // charge could be invisible to the tenant-scoped GET above.
    hospital_id: session.hospitalId,
  }
  const created = await prisma.othercharges.create({ data })
  return NextResponse.json({ success: true, message: 'Other charge created successfully', data: created }, { status: 201 })
}