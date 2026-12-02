import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function PUT(request: Request, { params }: { params: Promise<{ stationId: string; bedId: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { stationId, bedId } = await params
  const { NurseStationId, BedId } = await request.json().catch(()=>({}))
  const newStationId = Number(NurseStationId)
  const newBedId = Number(BedId)
  if (!newStationId || !newBedId) return NextResponse.json({ success: false, error: 'NurseStationId and BedId are required' }, { status: 400 })
  const exists = await prisma.$queryRaw`SELECT "NurseStationId", "BedId" FROM nursestationdtl WHERE "NurseStationId" = ${Number(stationId)} AND "BedId" = ${Number(bedId)} AND "hospital_id" = ${session.hospitalId}::integer` as Array<Record<string, unknown>>
  if (!exists?.length) return NextResponse.json({ success: false, message: 'Nurse station detail not found' }, { status: 404 })
  await prisma.$queryRaw`UPDATE nursestationdtl SET "NurseStationId" = ${newStationId}, "BedId" = ${newBedId} WHERE "NurseStationId" = ${Number(stationId)} AND "BedId" = ${Number(bedId)} AND "hospital_id" = ${session.hospitalId}::integer`
  return NextResponse.json({ success: true, message: 'Nurse station detail updated successfully', data: { NurseStationId: newStationId, BedId: newBedId } })
}

export async function DELETE(request: Request, { params }: { params: Promise<{ stationId: string; bedId: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { stationId, bedId } = await params
  const exists = await prisma.$queryRaw`SELECT "NurseStationId", "BedId" FROM nursestationdtl WHERE "NurseStationId" = ${Number(stationId)} AND "BedId" = ${Number(bedId)} AND "hospital_id" = ${session.hospitalId}::integer` as Array<Record<string, unknown>>
  if (!exists?.length) return NextResponse.json({ success: false, message: 'Nurse station detail not found' }, { status: 404 })
  await prisma.$queryRaw`DELETE FROM nursestationdtl WHERE "NurseStationId" = ${Number(stationId)} AND "BedId" = ${Number(bedId)} AND "hospital_id" = ${session.hospitalId}::integer`
  return NextResponse.json({ success: true, message: 'Nurse station detail deleted successfully' })
}