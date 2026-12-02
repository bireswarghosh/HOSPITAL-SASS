import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

function extractId(params: { id?: string[] }): string | null {
  if (!params.id || params.id.length === 0) return null
  // Join segments with / to handle RegistrationId containing slash
  // e.g. /api/patientregistration/002209/25-26 -> ['002209','25-26'] -> '002209/25-26'
  // or encoded %2F -> ['002209/25-26']
  return params.id.map((s) => decodeURIComponent(s)).join('/')
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string[] }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id: idArr } = await params
  const id = extractId({ id: idArr })
  if (!id) return NextResponse.json({ success: false, message: 'Registration ID is required' }, { status: 400 })

  const data = await prisma.patientregistration.findFirst({
    where: { RegistrationId: id, hospital_id: tenant.hospitalId },
  })
  if (!data) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  return NextResponse.json({ success: true, data })
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string[] }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id: idArr } = await params
  const id = extractId({ id: idArr })
  if (!id) return NextResponse.json({ success: false, message: 'Registration ID is required' }, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  // Never allow overwriting identity / tenant
  delete body.RegistrationId
  delete body.RegistrationNo
  delete body.hospital_id
  delete body.hospitalId
  delete body.RegistrationDate
  delete body.RegistrationTime

  if (typeof body.PhoneNo === 'string') body.PhoneNo = (body.PhoneNo as string).trim()

  const existing = await prisma.patientregistration.findFirst({
    where: { RegistrationId: id, hospital_id: tenant.hospitalId },
  })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })

  const updated = await prisma.patientregistration.update({
    where: { RegistrationId: id },
    data: body as never,
  })
  return NextResponse.json({ success: true, data: updated })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string[] }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id: idArr } = await params
  const id = extractId({ id: idArr })
  if (!id) return NextResponse.json({ success: false, message: 'Registration ID is required' }, { status: 400 })

  const existing = await prisma.patientregistration.findFirst({
    where: { RegistrationId: id, hospital_id: tenant.hospitalId },
  })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })

  await prisma.patientregistration.delete({ where: { RegistrationId: id } })
  return NextResponse.json({ success: true, message: 'Deleted successfully' })
}
