import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { agentReferenceCounts, describeAgentReferences, COMMISSION_CODES } from '@/lib/agent-fields'

type Ctx = { params: Promise<{ id: string }> }

export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const AgentId = Number(id)
  if (!Number.isInteger(AgentId)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const existing = await prisma.agent.findUnique({ where: { hospital_id: session.hospitalId, AgentId } })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }

  const data: Record<string, unknown> = {}

  if (body?.Agent !== undefined) {
    const Agent = (body.Agent ?? '').toString().trim()
    if (!Agent) {
      return NextResponse.json({ success: false, message: 'Agent name is required' }, { status: 400 })
    }
    const duplicate = await prisma.agent.findFirst({ where: { hospital_id: session.hospitalId, AgentId: { not: AgentId }, Agent: { equals: Agent, mode: 'insensitive' } },
      select: { AgentId: true },
    })
    if (duplicate) {
      return NextResponse.json(
        { success: false, message: `Agent "${Agent}" already exists` },
        { status: 409 }
      )
    }
    data.Agent = Agent
  }

  for (const k of ['ShortName', 'Add1', 'Add2', 'Add3', 'Phone', 'EmailId'] as const) {
    if (body?.[k] !== undefined) {
      const s = (body[k] ?? '').toString().trim()
      data[k] = s || null
    }
  }

  if (body?.Commission !== undefined) {
    const Commission = (body.Commission ?? '').toString().trim().toUpperCase()
    if (Commission && !COMMISSION_CODES.includes(Commission as (typeof COMMISSION_CODES)[number])) {
      return NextResponse.json(
        { success: false, message: `Commission must be a single code (${COMMISSION_CODES.join(' or ')})` },
        { status: 400 }
      )
    }
    data.Commission = Commission || null
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ success: false, message: 'No fields to update' }, { status: 400 })
  }

  try {
    // Only the supplied keys are written, so the untouched master columns
    // (CompanyId, OPBal, CrLimit, ...) survive a rename.
    const agent = await prisma.agent.update({ where: { hospital_id: session.hospitalId, AgentId }, data })
    return NextResponse.json({ success: true, message: 'Agent updated successfully', data: agent })
  } catch (e) {
    console.error('agents update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const AgentId = Number(id)
  if (!Number.isInteger(AgentId)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  const existing = await prisma.agent.findUnique({ where: { hospital_id: session.hospitalId, AgentId }, select: { Agent: true } })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }

  const references = await agentReferenceCounts(AgentId, session.hospitalId)
  if (Object.keys(references).length > 0) {
    return NextResponse.json(
      {
        success: false,
        message: `"${existing.Agent}" is linked to ${describeAgentReferences(references)}. Deactivate it instead of deleting.`,
        references,
      },
      { status: 409 }
    )
  }

  try {
    await prisma.agent.delete({ where: { hospital_id: session.hospitalId, AgentId } })
    return NextResponse.json({ success: true, message: 'Agent deleted successfully' })
  } catch (e) {
    console.error('agents delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
