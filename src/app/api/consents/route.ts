import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.consent.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { ConsentId: 'asc' } })
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const Consent = (body?.Consent ?? '').toString().trim()
  if (!Consent) return NextResponse.json({ success: false, error: 'Consent is required' }, { status: 400 })
  const Description = (body?.Description ?? '').toString()
  const max = await prisma.consent.aggregate({ _max: { ConsentId: true } })
  const nextId = (max._max.ConsentId ?? 0) + 1
  const created = await prisma.consent.create({ data: { hospital_id: session.hospitalId, ConsentId: nextId, Consent, Description } })
  return NextResponse.json({ success: true, message: 'Consent created successfully', data: created }, { status: 201 })
}