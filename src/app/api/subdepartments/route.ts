import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.$queryRaw`SELECT "DepartmentId", "Department", "DepGroupId", "MinAdv", "MaxBalance", "Referal", "PSL", "RateType" FROM departmentindoor WHERE "hospital_id" = ${session.hospitalId}::integer ORDER BY "DepartmentId" ASC` as unknown as Array<Record<string,unknown>>
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  if (!body?.Department) return NextResponse.json({ success: false, message: 'Department required' }, { status: 400 })
  const nid = await prisma.$queryRaw`SELECT COALESCE(MAX("DepartmentId"),0)+1 as nid FROM departmentindoor WHERE "hospital_id" = ${session.hospitalId}::integer` as unknown as Array<{ nid: number }>
  const id = Number(nid[0]?.nid || 1)
  await prisma.$executeRaw`INSERT INTO departmentindoor ("DepartmentId", "Department", "DepGroupId", "MinAdv", "MaxBalance", "Referal", "PSL", "RateType", "hospital_id") VALUES (${id}, ${body.Department}, ${body.DepGroupId ? Number(body.DepGroupId) : null}, ${Number(body.MinAdv)||0}, ${Number(body.MaxBalance)||0}, ${Number(body.Referal)||0}, ${Number(body.PSL)||0}, ${Number(body.RateType)||0}, ${session.hospitalId}::integer)`
  const row = await prisma.$queryRaw`SELECT * FROM departmentindoor WHERE "DepartmentId"=${id} AND "hospital_id" = ${session.hospitalId}::integer` as unknown as Array<Record<string,unknown>>
  return NextResponse.json({ success: true, data: row[0] }, { status: 201 })
}
