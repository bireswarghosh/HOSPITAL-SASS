import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(()=>null)
  const nid = Number(id)
  await prisma.$executeRaw`UPDATE departmentindoor SET "Department"=${body.Department ?? ''}, "DepGroupId"=${body.DepGroupId ? Number(body.DepGroupId) : null}, "MinAdv"=${Number(body.MinAdv)||0}, "MaxBalance"=${Number(body.MaxBalance)||0}, "Referal"=${Number(body.Referal)||0}, "PSL"=${Number(body.PSL)||0}, "RateType"=${Number(body.RateType)||0} WHERE "DepartmentId"=${nid} AND "hospital_id" = ${session.hospitalId}::integer`
  const row = await prisma.$queryRaw`SELECT * FROM departmentindoor WHERE "DepartmentId"=${nid} AND "hospital_id" = ${session.hospitalId}::integer` as unknown as Array<Record<string,unknown>>
  return NextResponse.json({ success: true, data: row[0] })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const nid = Number(id)
  await prisma.$executeRaw`DELETE FROM departmentindoor WHERE "DepartmentId"=${nid} AND "hospital_id" = ${session.hospitalId}::integer`
  return NextResponse.json({ success: true })
}
