import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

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

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtherChargesId = parseInt(id, 10)
  const existing = await prisma.othercharges.findUnique({ where: { hospital_id: session.hospitalId, OtherChargesId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Other charge not found' }, { status: 404 })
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
  }
  const updated = await prisma.othercharges.update({ where: { hospital_id: session.hospitalId, OtherChargesId }, data })
  return NextResponse.json({ success: true, message: 'Other charge updated successfully', data: updated })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtherChargesId = parseInt(id, 10)
  const existing = await prisma.othercharges.findUnique({ where: { hospital_id: session.hospitalId, OtherChargesId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Other charge not found' }, { status: 404 })
  await prisma.othercharges.update({ where: { hospital_id: session.hospitalId, OtherChargesId }, data: { Active: 0 } })
  return NextResponse.json({ success: true, message: 'Other charge deleted successfully' })
}