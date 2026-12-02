import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const NurseStationId = Number(id)
  const body = await request.json().catch(()=>null)
  const NurseStation = (body?.NurseStation ?? '').toString().trim()
  if (!NurseStation) return NextResponse.json({ success: false, error: 'Station name is required' }, { status: 400 })
  const exists = await prisma.$queryRaw`SELECT "NurseStationId" FROM nursestation WHERE "NurseStationId" = ${NurseStationId} AND "hospital_id" = ${session.hospitalId}::integer` as Array<{ NurseStationId: number }>
  if (!exists?.length) return NextResponse.json({ success: false, message: 'Nurse station not found' }, { status: 404 })
  await prisma.$queryRaw`UPDATE nursestation SET "NurseStation" = ${NurseStation} WHERE "NurseStationId" = ${NurseStationId} AND "hospital_id" = ${session.hospitalId}::integer`
  return NextResponse.json({ success: true, message: 'Nurse station updated successfully', data: { NurseStationId, NurseStation } })
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const NurseStationId = Number(id)
  const exists = await prisma.$queryRaw`SELECT "NurseStationId" FROM nursestation WHERE "NurseStationId" = ${NurseStationId} AND "hospital_id" = ${session.hospitalId}::integer` as Array<{ NurseStationId: number }>
  if (!exists?.length) return NextResponse.json({ success: false, message: 'Nurse station not found' }, { status: 404 })
  await prisma.$queryRaw`DELETE FROM nursestation WHERE "NurseStationId" = ${NurseStationId} AND "hospital_id" = ${session.hospitalId}::integer`
  return NextResponse.json({ success: true, message: 'Nurse station deleted successfully' })
}