import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSettingsAccess } from '@/lib/user-admin-access'
import {
  FIRST_SETTINGS_ORDER,
  HospitalSettingsError,
  toHospitalSettings,
  writeLogo,
} from '@/lib/hospital-settings'

/**
 * Replaces one of the seven branding files in place.
 *
 * The file name is fixed by the logo table in `@/lib/hospital-settings`, so the
 * sidebar, login screen and print templates keep resolving the same URLs; the
 * new `logoTimestamp` is what makes browsers refetch a replaced image.
 *
 * Ordering matters: the bytes are written first, then the timestamp. If the
 * write fails nothing in the database has changed and the previous file is
 * still in place. If the timestamp update were first, a failed write would
 * leave the database advertising a new image that was never stored.
 *
 * Requires the `userManagement` permission - the legacy multer route accepted
 * an unauthenticated multipart POST and overwrote the app's branding.
 */

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const access = await getHospitalSettingsAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canEdit) {
    return NextResponse.json(
      { success: false, message: 'Not authorized to change hospital logos' },
      { status: 403 }
    )
  }

  const existing = await prisma.hospital_settings.findFirst({
    where: { hospital_id: access.hospitalId },
    orderBy: FIRST_SETTINGS_ORDER,
    select: { id: true },
  })
  if (!existing) {
    return NextResponse.json(
      { success: false, message: 'Hospital settings not found' },
      { status: 404 }
    )
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json(
      { success: false, message: 'Expected a multipart/form-data upload' },
      { status: 400 }
    )
  }

  const logoType = form.get('logoType')
  // The legacy form posted the file as `logoFile`; keep that name.
  const file = form.get('logoFile')

  if (typeof logoType !== 'string' || logoType.length === 0) {
    return NextResponse.json(
      { success: false, message: 'logoType is required' },
      { status: 400 }
    )
  }

  let logoTimestamp: number
  try {
    logoTimestamp = await writeLogo(logoType, file)
  } catch (error) {
    if (error instanceof HospitalSettingsError) {
      return NextResponse.json({ success: false, message: error.message }, { status: 400 })
    }
    console.error('Error uploading hospital logo:', error)
    return NextResponse.json(
      { success: false, message: 'Failed to upload logo' },
      { status: 500 }
    )
  }

  const updated = await prisma.hospital_settings.update({
    where: { id: existing.id, hospital_id: access.hospitalId },
    data: { logoTimestamp: BigInt(logoTimestamp), updatedAt: new Date() },
    select: {
      id: true,
      hospitalName: true,
      address: true,
      phone: true,
      email: true,
      website: true,
      logoTimestamp: true,
      updatedAt: true,
    },
  })

  return NextResponse.json({
    success: true,
    message: `Logo [${logoType}] uploaded and replaced successfully`,
    logoType,
    logoTimestamp,
    data: toHospitalSettings(updated),
  })
}
