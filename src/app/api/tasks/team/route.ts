import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getUserAdminAccess } from '@/lib/user-admin-access'

/**
 * `GET /api/tasks/team` - active members of the caller's hospital for the
 * task assignee picker. Safe columns only (id + display name); no hashes,
 * no permissions, no IP data. Every hospital user may read it, because every
 * hospital user may be assigned work.
 *
 * Also returns the caller's own id and whether they are a hospital admin:
 * admins may assign to anyone, everyone else to themselves.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const rows = await prisma.$queryRawUnsafe<{ id: number; name: string | null; display: string | null }[]>(
      `SELECT a."UserId" AS id, a."UserName" AS name, a."display_name" AS display
         FROM authentication a
         JOIN hospital_user hu ON hu.user_id = a."UserId"
        WHERE hu.hospital_id = $1::integer AND hu.is_active = true
          AND (a."Active" = 'Y' OR a."Active" IS NULL)
        ORDER BY COALESCE(NULLIF(TRIM(a."display_name"), ''), a."UserName") ASC`,
      session.hospitalId
    )
    return NextResponse.json({
      success: true,
      data: rows.map((r) => ({ id: r.id, name: r.display?.trim() || r.name || `User ${r.id}` })),
      currentUserId: session.userId,
      isAdmin: Boolean((await getUserAdminAccess())?.isAdmin),
    })
  } catch (e) {
    console.error('task team error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
