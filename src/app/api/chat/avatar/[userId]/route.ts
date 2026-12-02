import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { avatarContentTypeFor, readAvatar } from '@/lib/profile-avatar'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ userId: string }> }

/**
 * `GET /api/chat/avatar/[userId]` - a teammate's profile picture for the
 * chat threads and directory. Same-hospital only: the id must belong to an
 * active member of the caller's hospital, so one hospital can never load
 * another's staff photos through this route.
 *
 * 404 with no body means "no picture set" - the client falls back to the
 * initials avatar, same as every other screen in the app.
 */
export async function GET(_request: Request, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { userId } = await params
  const peerId = Number(userId)
  if (!Number.isInteger(peerId) || peerId <= 0) {
    return NextResponse.json({ success: false, error: 'Invalid user' }, { status: 400 })
  }

  const rows = await prisma.$queryRawUnsafe<{ avatar: string | null }[]>(
    `SELECT a."avatar_path" AS avatar
       FROM authentication a
       JOIN hospital_user hu ON hu.user_id = a."UserId"
      WHERE hu.hospital_id = $1::integer AND hu.is_active = true
        AND (a."Active" = 'Y' OR a."Active" IS NULL)
        AND a."UserId" = $2::integer
      LIMIT 1`,
    session.hospitalId,
    peerId
  )
  const name = rows[0]?.avatar
  if (!name) {
    return new NextResponse(null, { status: 404 })
  }
  const bytes = await readAvatar(name)
  if (!bytes) {
    return new NextResponse(null, { status: 404 })
  }

  // `as unknown as BodyInit` - Next's type for NextResponse does not list
  // Buffer, but Node's Response accepts it.
  return new NextResponse(bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      'Content-Type': avatarContentTypeFor(name),
      'Cache-Control': 'private, max-age=300',
    },
  })
}
