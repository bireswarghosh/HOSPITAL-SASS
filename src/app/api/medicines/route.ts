import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page')||'1',10)||1)
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit')||'20',10)||20))
  const search = searchParams.get('search')||''
  const where: Record<string,unknown> = { hospital_id: session.hospitalId }
  if (search) where.MedicineName = { contains: search, mode: 'insensitive' }
  const [data, total] = await Promise.all([
    prisma.medicinemst.findMany({ where, skip: (page-1)*limit, take: limit, orderBy: { MedicineId: 'asc' } }),
    prisma.medicinemst.count({ where }),
  ])
  return NextResponse.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total/limit) } })
}

export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  if (!body?.MedicineName) return NextResponse.json({ success: false, message: 'MedicineName required' }, { status: 400 })
  const created = await prisma.medicinemst.create({ data: { hospital_id: session.hospitalId, MedicineName: body.MedicineName, Type: body.Type || null } as never })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}
