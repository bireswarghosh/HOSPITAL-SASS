import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getHospitalSettingsAccess } from '@/lib/user-admin-access'
import {
  FIRST_SETTINGS_ORDER,
  toHospitalSettings,
  validateSettingsFields,
} from '@/lib/hospital-settings'

/**
 * Print header and contact details.
 *
 * The legacy `GET /hospital-settings` was public, because the legacy
 * `AuthContext` fetched it once for every signed-in user and the print
 * templates read it. Authentication is still required here - the hospital name,
 * address, phone and email are not public information - but it is *any*
 * session, not the `userManagement` permission, so the app-wide consumers are
 * not broken. Writes are gated on `canEdit` below; the legacy `PUT` was
 * completely unauthenticated and is not carried over.
 *
 * The row is tenant-owned (`hospital_settings.hospital_id`), so reads and
 * writes are scoped to the tenant of the acting session.
 */

const SELECT = {
  id: true,
  hospitalName: true,
  address: true,
  phone: true,
  email: true,
  website: true,
  logoTimestamp: true,
  updatedAt: true,
} as const

/** Shared by both verbs so the 404 wording matches the legacy one. */
async function readSettingsRow(hospitalId: number) {
  return prisma.hospital_settings.findFirst({
    where: { hospital_id: hospitalId },
    orderBy: FIRST_SETTINGS_ORDER,
    select: SELECT,
  })
}

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const row = await readSettingsRow(session.hospitalId)
  if (!row) {
    return NextResponse.json(
      { success: false, message: 'Hospital settings not found' },
      { status: 404 }
    )
  }

  return NextResponse.json({ success: true, data: toHospitalSettings(row) })
}

export async function PUT(request: NextRequest) {
  const access = await getHospitalSettingsAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canEdit) {
    return NextResponse.json(
      { success: false, message: 'Not authorized to change hospital settings' },
      { status: 403 }
    )
  }

  const existing = await readSettingsRow(access.hospitalId)
  if (!existing) {
    return NextResponse.json(
      { success: false, message: 'Hospital settings not found' },
      { status: 404 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { success: false, message: 'Request body must be valid JSON' },
      { status: 400 }
    )
  }

  const validation = validateSettingsFields(body, toHospitalSettings(existing))
  if (!validation.ok) {
    return NextResponse.json(
      { success: false, message: validation.message },
      { status: 400 }
    )
  }

  // `updatedAt` has only a `@default(now())`, not `@updatedAt`, so Prisma will
  // not refresh it on its own - it has to be written explicitly or the screen
  // would always report the creation time. `logoTimestamp` is deliberately left
  // alone: only an upload changes the logos.
  const updated = await prisma.hospital_settings.update({
    where: { id: existing.id, hospital_id: access.hospitalId },
    data: { ...validation.data, updatedAt: new Date() },
    select: SELECT,
  })

  return NextResponse.json({
    success: true,
    message: 'Hospital details updated successfully',
    data: toHospitalSettings(updated),
  })
}
