import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.billprinthead.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { Slno: 'asc' } })
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const BillPrintHead = (body?.BillPrintHead ?? '').toString().trim()
  if (!BillPrintHead) return NextResponse.json({ success: false, error: 'Bill Print Head is required' }, { status: 400 })
  const Slno = body?.Slno !== undefined && body?.Slno !== null && body?.Slno !== '' ? Number(body.Slno) : 0
  const max = await prisma.billprinthead.aggregate({ _max: { BillPrintHeadId: true } })
  const nextId = (max._max.BillPrintHeadId ?? 0) + 1
  const created = await prisma.billprinthead.create({ data: { hospital_id: session.hospitalId, BillPrintHeadId: nextId, BillPrintHead, Slno } })
  return NextResponse.json({ success: true, message: 'Bill print head created successfully', data: created }, { status: 201 })
}