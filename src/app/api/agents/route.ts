import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { COMMISSION_CODES } from '@/lib/agent-fields'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(1000, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  // The legacy screen sent `Agent=`; keep both so existing callers keep working.
  const q = (searchParams.get('search') ?? searchParams.get('Agent') ?? '').trim()
  const status = (searchParams.get('status') ?? 'active').toLowerCase()

  const where: Record<string, unknown> = {}
  if (status === 'active') where.Active = 1
  else if (status === 'inactive') where.Active = 0
  if (q) {
    where.OR = [
      { Agent: { contains: q, mode: 'insensitive' } },
      { ShortName: { contains: q, mode: 'insensitive' } },
      { Phone: { contains: q } },
      { EmailId: { contains: q, mode: 'insensitive' } },
    ]
  }

  const skip = (page - 1) * limit
  try {
    const [data, total] = await Promise.all([
      prisma.agent.findMany({ where, orderBy: { Agent: 'asc' }, skip, take: limit }),
      prisma.agent.count({ where }),
    ])
    return NextResponse.json({
      success: true,
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    })
  } catch (e) {
    console.error('agents list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const Agent = (body?.Agent ?? '').toString().trim()
  if (!Agent) {
    return NextResponse.json({ success: false, message: 'Agent name is required' }, { status: 400 })
  }

  const duplicate = await prisma.agent.findFirst({ where: { hospital_id: session.hospitalId, Agent: { equals: Agent, mode: 'insensitive' } },
    select: { AgentId: true },
  })
  if (duplicate) {
    return NextResponse.json(
      { success: false, message: `Agent "${Agent}" already exists` },
      { status: 409 }
    )
  }

  const Commission = (body?.Commission ?? '').toString().trim().toUpperCase()
  if (Commission && !COMMISSION_CODES.includes(Commission as (typeof COMMISSION_CODES)[number])) {
    return NextResponse.json(
      { success: false, message: `Commission must be a single code (${COMMISSION_CODES.join(' or ')})` },
      { status: 400 }
    )
  }

  try {
    // AgentId is a real primary key with no default, so allocate max+1.
    const last = await prisma.agent.aggregate({ _max: { AgentId: true } })
    const agent = await prisma.agent.create({ data: { hospital_id: session.hospitalId, AgentId: (last._max.AgentId ?? 0) + 1,
        Agent,
        ShortName: str(body?.ShortName),
        Add1: str(body?.Add1),
        Add2: str(body?.Add2),
        Add3: str(body?.Add3),
        Phone: str(body?.Phone),
        EmailId: str(body?.EmailId),
        Commission: Commission || null,
        // The legacy form only ever exposed the fields above, so the remaining
        // columns are seeded to the same neutral defaults the table already uses.
        CompanyId: null,
        CompanyYN: null,
        OPBal: 0,
        IsDiscountable: 0,
        CrLimit: 0,
        MExecutiveId: 0,
        Active: 1,
      },
    })
    return NextResponse.json(
      { success: true, message: 'Agent created successfully', data: agent },
      { status: 201 }
    )
  } catch (e) {
    console.error('agents create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

function str(v: unknown): string | null {
  const s = (v ?? '').toString().trim()
  return s || null
}
