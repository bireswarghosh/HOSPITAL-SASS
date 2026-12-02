import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getUserAdminAccess } from '@/lib/user-admin-access'
import { sanitizeTask, teamMember } from '@/lib/task-fields'

type Ctx = { params: Promise<{ id: string }> }

function requestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? ''
}

async function loadTask(id: number, hospitalId: number) {
  return prisma.hospital_task.findFirst({
    where: { id, hospital_id: hospitalId },
  })
}

/**
 * `PATCH /api/tasks/[id]` - update a task.
 *
 * Allowed for hospital admins, the task's creator, or its assignee. Only
 * admins and the creator may move the task to a different teammate; the
 * assignee may update everything else (status, priority, dates, notes).
 */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const taskId = Number(id)
  if (!Number.isInteger(taskId)) {
    return NextResponse.json({ success: false, error: 'Invalid task id' }, { status: 400 })
  }

  const task = await loadTask(taskId, session.hospitalId)
  if (!task) {
    return NextResponse.json({ success: false, error: 'Task not found' }, { status: 404 })
  }

  const access = await getUserAdminAccess()
  const isAdmin = Boolean(access?.isAdmin)
  const isCreator = task.created_by === session.userId
  const isAssignee = task.assigned_to === session.userId
  if (!isAdmin && !isCreator && !isAssignee) {
    return NextResponse.json(
      { success: false, error: 'Only the assignee, the creator or an administrator can update this task' },
      { status: 403 }
    )
  }

  const body = await request.json().catch(() => null)
  const parsed = sanitizeTask(body, true)
  if (!parsed.ok) {
    return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  }

  const b = (body ?? {}) as Record<string, unknown>
  const wantsReassign =
    Object.prototype.hasOwnProperty.call(b, 'assignedTo') &&
    (b.assignedTo === null || Number(b.assignedTo) !== task.assigned_to)

  if (wantsReassign && !isAdmin && !isCreator) {
    return NextResponse.json(
      { success: false, error: 'Only administrators and the creator can reassign this task' },
      { status: 403 }
    )
  }

  try {
    let assignedTo = task.assigned_to
    let assignedName = task.assigned_name
    if (wantsReassign) {
      if (b.assignedTo === null) {
        assignedTo = null
        assignedName = null
      } else {
        const nextId = Number(b.assignedTo)
        if (!Number.isInteger(nextId) || nextId <= 0) {
          return NextResponse.json({ success: false, error: 'Invalid assignee' }, { status: 400 })
        }
        const member = await teamMember(nextId, session.hospitalId)
        if (!member) {
          return NextResponse.json(
            { success: false, error: 'Assignee is not an active member of this hospital' },
            { status: 400 }
          )
        }
        assignedTo = member.id
        assignedName = member.name
      }
    }

    const f = parsed.fields
    const updated = await prisma.hospital_task.update({
      where: { id: taskId },
      data: {
        ...(f.title !== undefined ? { title: f.title } : {}),
        ...(f.description !== undefined ? { description: f.description } : {}),
        ...(f.status !== undefined ? { status: f.status } : {}),
        ...(f.priority !== undefined ? { priority: f.priority } : {}),
        ...(f.startDate !== undefined
          ? { start_date: f.startDate ? new Date(`${f.startDate}T00:00:00Z`) : null }
          : {}),
        ...(f.dueDate !== undefined
          ? { due_date: f.dueDate ? new Date(`${f.dueDate}T00:00:00Z`) : null }
          : {}),
        ...(wantsReassign ? { assigned_to: assignedTo, assigned_name: assignedName } : {}),
        updated_at: new Date(),
      },
    })

    try {
      await prisma.activity_log.create({
        data: {
          hospital_id: session.hospitalId,
          userId: session.userId,
          username: session.userName ?? '',
          action: 'update_task',
          page: '/task',
          details: `Updated task "${task.title}"${f.status ? ` (status: ${f.status})` : ''}`,
          ipAddress: requestIp(request),
          userAgent: request.headers.get('user-agent') ?? '',
        },
      })
    } catch {
      /* audit failure must not undo the update */
    }

    return NextResponse.json({ success: true, data: updated })
  } catch (e) {
    console.error('task update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * `DELETE /api/tasks/[id]` - hospital admins and the creator may delete.
 */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const taskId = Number(id)
  if (!Number.isInteger(taskId)) {
    return NextResponse.json({ success: false, error: 'Invalid task id' }, { status: 400 })
  }

  const task = await loadTask(taskId, session.hospitalId)
  if (!task) {
    return NextResponse.json({ success: false, error: 'Task not found' }, { status: 404 })
  }

  const access = await getUserAdminAccess()
  const isAdmin = Boolean(access?.isAdmin)
  if (!isAdmin && task.created_by !== session.userId) {
    return NextResponse.json(
      { success: false, error: 'Only an administrator or the creator can delete this task' },
      { status: 403 }
    )
  }

  try {
    await prisma.hospital_task.delete({ where: { id: taskId } })
    try {
      await prisma.activity_log.create({
        data: {
          hospital_id: session.hospitalId,
          userId: session.userId,
          username: session.userName ?? '',
          action: 'delete_task',
          page: '/task',
          details: `Deleted task "${task.title}"`,
          ipAddress: requestIp(request),
          userAgent: request.headers.get('user-agent') ?? '',
        },
      })
    } catch {
      /* ignore */
    }
    return NextResponse.json({ success: true, message: 'Task deleted successfully' })
  } catch (e) {
    console.error('task delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
