import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(()=>null)
  if (!body) return NextResponse.json({ success: false, message: 'Invalid body' }, { status: 400 })
  const existing = await prisma.bedmaster.findUnique({ where: { hospital_id: session.hospitalId, BedId: Number(id) } })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  const bedCh = body.BedCh != null ? Number(body.BedCh) : existing.BedCh
  const attCh = body.AtttndantCh != null ? Number(body.AtttndantCh) : existing.AtttndantCh
  const rmo = body.RMOCh != null ? Number(body.RMOCh) : existing.RMOCh
  const updated = await prisma.bedmaster.update({ where: { hospital_id: session.hospitalId, BedId: Number(id) },
    data: {
      Bed: body.Bed != null ? String(body.Bed) : existing.Bed,
      ShortName: body.ShortName != null ? String(body.ShortName) : existing.ShortName,
      DepartmentId: body.DepartmentId != null && body.DepartmentId !== '' ? Number(body.DepartmentId) : existing.DepartmentId,
      BedCh: bedCh,
      AtttndantCh: attCh,
      RMOCh: rmo,
      TotalCh: (Number(bedCh)||0) + (Number(attCh)||0) + (Number(rmo)||0),
      ServiceCh: body.ServiceCh != null ? String(body.ServiceCh) : existing.ServiceCh,
      ShowInFinal: body.ShowInFinal != null ? String(body.ShowInFinal) : existing.ShowInFinal,
      BP: body.BP != null ? Number(body.BP) : existing.BP,
      Vacant: body.Vacant != null ? String(body.Vacant) : existing.Vacant,
    },
  })
  return NextResponse.json({ success: true, data: updated })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const existing = await prisma.bedmaster.findUnique({ where: { hospital_id: session.hospitalId, BedId: Number(id) } })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  await prisma.bedmaster.delete({ where: { hospital_id: session.hospitalId, BedId: Number(id) } })
  return NextResponse.json({ success: true })
}