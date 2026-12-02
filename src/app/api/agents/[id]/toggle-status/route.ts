import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

type Ctx = { params: Promise<{ id: string }> }

/** Flip Active between 1 and 0. */
export async function PATCH(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const AgentId = Number(id)
  if (!Number.isInteger(AgentId)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  const existing = await prisma.agent.findUnique({ where: { hospital_id: session.hospitalId, AgentId } })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }

  const next = existing.Active === 1 ? 0 : 1
  const agent = await prisma.agent.update({ where: { hospital_id: session.hospitalId, AgentId }, data: { Active: next } })
  return NextResponse.json({
    success: true,
    message: next === 1 ? 'Agent activated' : 'Agent deactivated',
    data: agent,
  })
}
