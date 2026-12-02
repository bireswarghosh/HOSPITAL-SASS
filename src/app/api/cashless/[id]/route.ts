import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const CashlessId = parseInt(id, 10)
  if (!CashlessId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const Cashless = (body?.Cashless ?? '').toString().trim()
  if (!Cashless) return NextResponse.json({ success: false, error: 'Cashless name is required' }, { status: 400 })
  const CompanyRaw = String(body?.Company ?? '')
  const Company = CompanyRaw && !Number.isNaN(Number(CompanyRaw)) && CompanyRaw.trim() !== '' ? Number(CompanyRaw) : 1
  const AcGenLedCompany = body?.AcGenLedCompany ? Number(body.AcGenLedCompany) : null
  const existing = await prisma.cashless.findUnique({ where: { CashlessId, hospital_id: session.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Cashless not found' }, { status: 404 })
  const updated = await prisma.cashless.update({
    where: { CashlessId, hospital_id: session.hospitalId },
    data: {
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
  return NextResponse.json({ success: true, message: 'Cashless updated successfully', data: updated })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const CashlessId = parseInt(id, 10)
  if (!CashlessId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  try {
    await prisma.cashless.delete({ where: { CashlessId, hospital_id: session.hospitalId } })
  } catch {
    return NextResponse.json({ success: false, error: 'Cashless not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, message: 'Cashless deleted successfully' })
}