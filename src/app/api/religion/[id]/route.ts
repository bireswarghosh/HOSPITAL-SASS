import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const ReligionId = Number(id)
  const body = await request.json().catch(()=>null)
  const Religion = (body?.Religion ?? '').toString().trim()
  if (!Religion) return NextResponse.json({ success: false, error: 'Religion name is required' }, { status: 400 })
  const exists = await prisma.religion.findUnique({ where: { ReligionId } })
  if (!exists) return NextResponse.json({ success: false, error: 'Religion not found' }, { status: 404 })
  const religion = await prisma.religion.update({ where: { ReligionId }, data: { Religion } })
  return NextResponse.json({ success: true, data: religion })
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const ReligionId = Number(id)
  const exists = await prisma.religion.findUnique({ where: { ReligionId } })
  if (!exists) return NextResponse.json({ success: false, error: 'Religion not found' }, { status: 404 })
  await prisma.religion.delete({ where: { ReligionId } })
  return NextResponse.json({ success: true, message: 'Religion deleted successfully' })
}