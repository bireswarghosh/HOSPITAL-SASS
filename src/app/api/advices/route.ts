import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const data = await prisma.advice.findMany({
    where: { hospital_id: session.hospitalId },
    orderBy: { AdviceId: 'asc' },
  })
  return NextResponse.json({ success: true, data })
}

export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  if (!body?.Advice) return NextResponse.json({ success: false, message: 'Advice required' }, { status: 400 })
  const created = await prisma.advice.create({
    data: { hospital_id: session.hospitalId, Advice: body.Advice } as never,
  })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}
