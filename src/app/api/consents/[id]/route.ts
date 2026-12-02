import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const ConsentId = parseInt(id, 10)
  if (!ConsentId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const Consent = (body?.Consent ?? '').toString().trim()
  if (!Consent) return NextResponse.json({ success: false, error: 'Consent is required' }, { status: 400 })
  const Description = (body?.Description ?? '').toString()
  const existing = await prisma.consent.findUnique({ where: { hospital_id: session.hospitalId, ConsentId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Consent not found' }, { status: 404 })
  const updated = await prisma.consent.update({ where: { hospital_id: session.hospitalId, ConsentId }, data: { Consent, Description } })
  return NextResponse.json({ success: true, message: 'Consent updated successfully', data: updated })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const ConsentId = parseInt(id, 10)
  if (!ConsentId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  try {
    await prisma.consent.delete({ where: { hospital_id: session.hospitalId, ConsentId } })
  } catch {
    return NextResponse.json({ success: false, error: 'Consent not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, message: 'Consent deleted successfully' })
}