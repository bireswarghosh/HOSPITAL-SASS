import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { avatarContentTypeFor, deleteAvatar, readAvatar, saveAvatar } from '@/lib/profile-avatar'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/auth/profile/avatar` - serves the signed-in admin's own profile
 * picture (an <img> request carries the session cookie, so no id is needed
 * and one user can never fetch another's photo through this route).
 *
 * 404 with no body means "no picture set" - the client falls back to the
 * initials avatar, same as every other screen in the app.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const row = await prisma.authentication.findUnique({
    where: { UserId: session.userId },
    select: { avatar_path: true },
  })
  if (!row?.avatar_path) {
    return new NextResponse(null, { status: 404 })
  }

  const bytes = await readAvatar(row.avatar_path)
  if (!bytes) {
    return new NextResponse(null, { status: 404 })
  }

  // `as unknown as BodyInit` - Next's type for NextResponse does not list
  // Buffer, but Node's Response accepts it.
  return new NextResponse(bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      'Content-Type': avatarContentTypeFor(row.avatar_path),
      'Cache-Control': 'private, max-age=60',
    },
  })
}

/**
 * `POST /api/auth/profile/avatar` - self-service picture upload (multipart
 * field `avatar`). The old file is deleted after the row points at the new
 * one, so a crash between the two never orphans the visible picture.
 */
export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  let file: File | null = null
  try {
    const form = await request.formData()
    const value = form.get('avatar')
    file = typeof value === 'string' || value === null ? null : (value as File)
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid upload' }, { status: 400 })
  }
  if (!file || file.size === 0) {
    return NextResponse.json({ success: false, message: 'Choose an image to upload' }, { status: 400 })
  }

  let name: string | null
  try {
    name = await saveAvatar(file, session.userId)
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Invalid image' },
      { status: 400 }
    )
  }
  if (!name) {
    return NextResponse.json({ success: false, message: 'Choose an image to upload' }, { status: 400 })
  }

  const previous = await prisma.authentication.findUnique({
    where: { UserId: session.userId },
    select: { avatar_path: true },
  })

  await prisma.authentication.update({
    where: { UserId: session.userId },
    data: { avatar_path: name },
  })
  await deleteAvatar(previous?.avatar_path)

  try {
    await prisma.activity_log.create({
      data: {
        hospital_id: session.hospitalId,
        userId: session.userId,
        username: session.userName ?? '',
        action: 'update_profile_picture',
        page: '/profile',
        details: 'Updated profile picture',
        ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '',
        userAgent: request.headers.get('user-agent') ?? '',
      },
    })
  } catch {
    /* audit failure must not undo the upload */
  }

  return NextResponse.json({ success: true, message: 'Profile picture updated' })
}

/**
 * `DELETE /api/auth/profile/avatar` - removes the picture; the UI falls back
 * to the initials avatar.
 */
export async function DELETE() {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const previous = await prisma.authentication.findUnique({
    where: { UserId: session.userId },
    select: { avatar_path: true },
  })
  if (!previous?.avatar_path) {
    return NextResponse.json({ success: true, message: 'No profile picture to remove' })
  }

  await prisma.authentication.update({
    where: { UserId: session.userId },
    data: { avatar_path: null },
  })
  await deleteAvatar(previous.avatar_path)

  return NextResponse.json({ success: true, message: 'Profile picture removed' })
}
