import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getUserAdminAccess } from '@/lib/user-admin-access'
import { sanitizeTask, teamMember } from '@/lib/task-fields'

export const dynamic = 'force-dynamic'

function requestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? ''
}

function escapeLike(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

type TaskRow = {
  id: number
  title: string
  description: string | null
  status: string
  priority: string
  assigned_to: number | null
  assigned_name: string | null
  created_by: number | null
  created_by_name: string | null
  start_date: string | null
  due_date: string | null
  created_at: string
  updated_at: string
  assignee_live: string | null
  creator_live: string | null
  creator_admin: number | null
}

const SELECT_SQL = `t.id, t.title, t.description, t.status, t.priority,
    t.assigned_to, t.assigned_name, t.created_by, t.created_by_name,
    t.start_date::text AS start_date, t.due_date::text AS due_date,
    t.created_at::text AS created_at, t.updated_at::text AS updated_at,
    COALESCE(NULLIF(TRIM(a1."display_name"), ''), a1."UserName") AS assignee_live,
    COALESCE(NULLIF(TRIM(a2."display_name"), ''), a2."UserName") AS creator_live,
    a2."Admin" AS creator_admin`

/**
 * `GET /api/tasks` - every task in this hospital (assignment is visible to
 * the whole team, like the legacy board), with live assignee/creator names.
 *
 * Filters: `scope` = all | mine (assigned to me) | pending (open work) |
 * created (created by me); `status` exact match; `q` searches title,
 * description and the stored people names.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const sp = request.nextUrl.searchParams
  const scope = (sp.get('scope') ?? 'all').toString()
  const status = (sp.get('status') ?? '').toString().trim()
  const q = (sp.get('q') ?? '').toString().trim()

  const conds = [`t.hospital_id = $1::integer`]
  const params: unknown[] = [session.hospitalId]
  if (scope === 'mine') {
    params.push(session.userId)
    conds.push(`t.assigned_to = $${params.length}::integer`)
  } else if (scope === 'created') {
    params.push(session.userId)
    conds.push(`t.created_by = $${params.length}::integer`)
  } else if (scope === 'pending') {
    conds.push(`t.status <> 'completed'`)
  }
  if (status) {
    params.push(status)
    conds.push(`t.status = $${params.length}`)
  }
  if (q) {
    params.push(`%${escapeLike(q)}%`)
    const p = `$${params.length}`
    conds.push(
      `(t.title ILIKE ${p} ESCAPE '\\' OR COALESCE(t.description, '') ILIKE ${p} ESCAPE '\\' ` +
        `OR COALESCE(t.assigned_name, '') ILIKE ${p} ESCAPE '\\' OR COALESCE(t.created_by_name, '') ILIKE ${p} ESCAPE '\\')`
    )
  }

  const sql = `SELECT ${SELECT_SQL}
       FROM hospital_task t
       LEFT JOIN authentication a1 ON a1."UserId" = t.assigned_to
       LEFT JOIN authentication a2 ON a2."UserId" = t.created_by
      WHERE ${conds.join(' AND ')}
      ORDER BY t.created_at DESC`

  try {
    const rows = await prisma.$queryRawUnsafe<TaskRow[]>(sql, ...params)
    const data = rows.map((r) => {
      const creator = r.creator_live || r.created_by_name || (r.created_by ? `User ${r.created_by}` : '—')
      const assignedByAdmin = r.creator_admin === 1 || r.creator_admin === 2
      return {
        ...r,
        assignee: r.assignee_live || r.assigned_name || (r.assigned_to ? `User ${r.assigned_to}` : 'Unassigned'),
        creator,
        // Who handed this work out: "assigned by admin X" vs "created by self".
        // A row counts as admin-assigned when someone else created it - the
        // admin flag only decides the crown badge.
        assignedByOther: r.created_by !== null && r.created_by !== r.assigned_to,
        assignedByAdmin,
      }
    })
    const open = rows.filter((r) => r.status !== 'completed').length
    const overdue = rows.filter(
      (r) => r.status !== 'completed' && r.due_date && r.due_date < new Date().toISOString().slice(0, 10)
    ).length
    return NextResponse.json({
      success: true,
      data,
      summary: { total: rows.length, open, completed: rows.length - open, overdue },
    })
  } catch (e) {
    console.error('task list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * `POST /api/tasks` - create a task. Admins may assign to any active team
 * member; everyone else creates tasks assigned to themselves (an assignee
 * pointing at someone else is refused, not silently rewritten).
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const access = await getUserAdminAccess()
  const isAdmin = Boolean(access?.isAdmin)

  const body = await request.json().catch(() => null)
  const parsed = sanitizeTask(body)
  if (!parsed.ok) {
    return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  }

  const b = (body ?? {}) as Record<string, unknown>
  const rawAssignee = b.assignedTo === null || b.assignedTo === undefined || b.assignedTo === ''
    ? null
    : Number(b.assignedTo)
  if (rawAssignee !== null && (!Number.isInteger(rawAssignee) || rawAssignee <= 0)) {
    return NextResponse.json({ success: false, error: 'Invalid assignee' }, { status: 400 })
  }

  // Non-admins work their own list: they may leave the task unassigned or
  // take it themselves, but cannot put work on a teammate's plate.
  const assigneeId = rawAssignee ?? session.userId
  if (!isAdmin && assigneeId !== session.userId) {
    return NextResponse.json(
      { success: false, error: 'Only administrators can assign tasks to teammates' },
      { status: 403 }
    )
  }

  try {
    const member = await teamMember(assigneeId, session.hospitalId)
    if (!member) {
      return NextResponse.json(
        { success: false, error: 'Assignee is not an active member of this hospital' },
        { status: 400 }
      )
    }
    const creator = await teamMember(session.userId, session.hospitalId)

    const created = await prisma.hospital_task.create({
      data: {
        hospital_id: session.hospitalId,
        title: parsed.fields.title as string,
        description: parsed.fields.description ?? null,
        status: parsed.fields.status ?? 'pending',
        priority: parsed.fields.priority ?? 'medium',
        assigned_to: member.id,
        assigned_name: member.name,
        created_by: session.userId,
        created_by_name: creator?.name ?? session.userName ?? null,
        start_date: parsed.fields.startDate ? new Date(`${parsed.fields.startDate}T00:00:00Z`) : null,
        due_date: parsed.fields.dueDate ? new Date(`${parsed.fields.dueDate}T00:00:00Z`) : null,
      },
      select: { id: true },
    })

    try {
      await prisma.activity_log.create({
        data: {
          hospital_id: session.hospitalId,
          userId: session.userId,
          username: session.userName ?? '',
          action: 'create_task',
          page: '/task',
          details: `Created task "${parsed.fields.title}" assigned to ${member.name}`,
          ipAddress: requestIp(request),
          userAgent: request.headers.get('user-agent') ?? '',
        },
      })
    } catch {
      /* audit failure must not undo the create */
    }

    return NextResponse.json(
      { success: true, data: { id: created.id }, message: 'Task created successfully' },
      { status: 201 }
    )
  } catch (e) {
    console.error('task create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
