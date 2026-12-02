import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.cashless.findMany({
    where: { hospital_id: session.hospitalId },
    orderBy: { CashlessId: 'asc' },
  })
  const leds = await prisma.acgenled.findMany({
    where: { hospital_id: session.hospitalId },
    select: { DescId: true, Desc: true },
  })
  const map = new Map(leds.map((l) => [l.DescId, l.Desc]))
  const data = rows.map((r: any) => ({ ...r, AcGenLedDesc: r.AcGenLedCompany ? map.get(r.AcGenLedCompany) ?? null : null }))
  return NextResponse.json({ success: true, data })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const Cashless = (body?.Cashless ?? '').toString().trim()
  if (!Cashless) return NextResponse.json({ success: false, error: 'Cashless name is required' }, { status: 400 })
  const CompanyRaw = String(body?.Company ?? '')
  const Company = CompanyRaw && !Number.isNaN(Number(CompanyRaw)) && CompanyRaw.trim() !== '' ? Number(CompanyRaw) : 1
  const AcGenLedCompany = body?.AcGenLedCompany ? Number(body.AcGenLedCompany) : null
  const max = await prisma.cashless.aggregate({ _max: { CashlessId: true } })
  const nextId = (max._max.CashlessId ?? 0) + 1
  const created = await prisma.cashless.create({
    data: {
      hospital_id: session.hospitalId,
      CashlessId: nextId,
      Cashless,
      Add1: (body?.Add1 ?? '').toString(),
      Add2: (body?.Add2 ?? '').toString(),
      Phone: (body?.Phone ?? '').toString(),
      Company,
      Add3: (body?.Add3 ?? '').toString(),
      emailid: (body?.emailid ?? '').toString(),
      contactperson: (body?.contactperson ?? '').toString(),
      cPhone: (body?.cPhone ?? '').toString(),
      servicecharge: body?.servicecharge === 'Y' ? 'Y' : 'N',
      AcGenLedCompany,
    },
  })
  return NextResponse.json({ success: true, message: 'Cashless created successfully', data: created }, { status: 201 })
}