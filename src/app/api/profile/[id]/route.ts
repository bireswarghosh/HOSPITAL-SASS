import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { linkedTestCount, sanitizeProfile } from '@/lib/profile-fields'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const ProfileId = Number(id)
  if (!Number.isInteger(ProfileId)) {
    return NextResponse.json({ success: false, error: 'Invalid profile id' }, { status: 400 })
  }
  const profile = await prisma.profile.findUnique({ where: { ProfileId, hospital_id: session.hospitalId } })
  if (!profile) {
    return NextResponse.json({ success: false, error: 'Profile not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, data: { ...profile, LinkedTests: await linkedTestCount(ProfileId, session.hospitalId) } })
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const ProfileId = Number(id)
  if (!Number.isInteger(ProfileId)) {
    return NextResponse.json({ success: false, error: 'Invalid profile id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const fields = sanitizeProfile(body)
  if (!fields.Profile) {
    return NextResponse.json({ success: false, error: 'Profile name is required' }, { status: 400 })
  }

  try {
    const exists = await prisma.profile.findUnique({ where: { ProfileId, hospital_id: session.hospitalId }, select: { Profile: true } })
    if (!exists) return NextResponse.json({ success: false, error: 'Profile not found' }, { status: 404 })

    const duplicate = await prisma.profile.findFirst({
      where: { hospital_id: session.hospitalId, Profile: { equals: fields.Profile, mode: 'insensitive' }, ProfileId: { not: ProfileId } },
      select: { ProfileId: true },
    })
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Profile "${fields.Profile}" already exists` },
        { status: 409 }
      )
    }

    // Undefined fields are omitted by Prisma, so unedited columns survive.
    const profile = await prisma.profile.update({ where: { ProfileId, hospital_id: session.hospitalId }, data: fields })
    return NextResponse.json({ success: true, data: profile })
  } catch (e) {
    console.error('profile update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const ProfileId = Number(id)
  if (!Number.isInteger(ProfileId)) {
    return NextResponse.json({ success: false, error: 'Invalid profile id' }, { status: 400 })
  }

  try {
    const exists = await prisma.profile.findUnique({ where: { ProfileId, hospital_id: session.hospitalId }, select: { ProfileId: true } })
    if (!exists) return NextResponse.json({ success: false, error: 'Profile not found' }, { status: 404 })

    // profiletest rows have no FK, so an unguarded delete would orphan them and
    // silently corrupt the panel's test list. Require an explicit force.
    // Both tables are scoped to this tenant, so one profile can never reach
    // another hospital's rows.
    const linked = await linkedTestCount(ProfileId, session.hospitalId)
    const force = new URL(request.url).searchParams.get('force') === 'true'
    if (linked > 0 && !force) {
      return NextResponse.json(
        {
          success: false,
          error: `This profile is linked to ${linked} test${linked === 1 ? '' : 's'}. Deleting it will also remove them.`,
          linkedTests: linked,
          needsForce: true,
        },
        { status: 409 }
      )
    }

    await prisma.$transaction(async (tx) => {
      if (linked > 0) {
        await tx.$executeRawUnsafe(
          `DELETE FROM "profiletest" WHERE "ProfileId" = $1::integer AND "hospital_id" = $2::integer`,
          ProfileId,
          session.hospitalId
        )
      }
      await tx.profile.delete({ where: { ProfileId, hospital_id: session.hospitalId } })
    })

    return NextResponse.json({ success: true, message: 'Profile deleted successfully', linkedTestsRemoved: linked })
  } catch (e) {
    console.error('profile delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
