import { promises as fs } from 'node:fs'
import path from 'node:path'
import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { logApiError } from '@/lib/api-log'
import { REVIEW_SOCIAL_KEY, getReviewSocialForHospital } from '@/lib/review-social'

export const runtime = 'nodejs'

const MAX_BYTES = 2 * 1024 * 1024
const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

function dir() {
  return path.join(process.cwd(), 'public', 'uploads', 'review-social')
}

async function writeProfileLogo(hospitalId: number, logoUrl: string) {
  const data = await getReviewSocialForHospital(hospitalId)
  if (!data) throw new Error('Hospital not found')
  const next = { ...data.profile, logoUrl, updatedAt: new Date().toISOString() }
  await prisma.tenant_setting.upsert({
    where: { hospital_id_key: { hospital_id: hospitalId, key: REVIEW_SOCIAL_KEY } },
    create: { hospital_id: hospitalId, key: REVIEW_SOCIAL_KEY, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  })
  return next
}

/**
 * POST /api/review-social/logo — multipart `logo` file upload.
 *
 * Stores the file as `public/uploads/review-social/review-<hospitalId>.<ext>`
 * (served publicly so the no-login /v/ card can show it) and records the
 * cache-busted URL on the hospital's review-social profile.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'No hospital bound to session' }, { status: 400 })
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ success: false, message: 'Expected a multipart/form-data upload' }, { status: 400 })
  }
  const file = form.get('logo')
  if (typeof file !== 'object' || file === null || typeof (file as File).arrayBuffer !== 'function') {
    return NextResponse.json({ success: false, message: 'No logo file uploaded' }, { status: 400 })
  }
  const f = file as File
  if (f.size === 0) {
    return NextResponse.json({ success: false, message: 'The selected file is empty' }, { status: 400 })
  }
  if (f.size > MAX_BYTES) {
    return NextResponse.json({ success: false, message: 'Logo must be under 2 MB' }, { status: 400 })
  }
  const ext = MIME_EXT[(f.type || '').toLowerCase()]
  if (!ext) {
    return NextResponse.json({ success: false, message: 'Only PNG, JPEG, WebP or GIF logos are allowed' }, { status: 400 })
  }

  try {
    const folder = dir()
    await fs.mkdir(folder, { recursive: true })
    // Remove a previous logo with a different extension so only one file lives per hospital.
    const existing = await fs.readdir(folder).catch(() => [] as string[])
    await Promise.all(
      existing
        .filter((n) => n === `review-${tenant.hospitalId}.png` || n === `review-${tenant.hospitalId}.jpg` || n === `review-${tenant.hospitalId}.webp` || n === `review-${tenant.hospitalId}.gif`)
        .map((n) => fs.unlink(path.join(folder, n)).catch(() => undefined)),
    )
    const buffer = Buffer.from(await f.arrayBuffer())
    await fs.writeFile(path.join(folder, `review-${tenant.hospitalId}.${ext}`), buffer)

    const stamp = Date.now()
    const logoUrl = `/uploads/review-social/review-${tenant.hospitalId}.${ext}?v=${stamp}`
    await writeProfileLogo(tenant.hospitalId, logoUrl)
    return NextResponse.json({ success: true, message: 'Logo uploaded', data: { logoUrl } })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Review social logo upload failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to upload logo' }, { status: 500 })
  }
}

/** DELETE /api/review-social/logo — remove the logo file + clear it from the profile. */
export async function DELETE(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'No hospital bound to session' }, { status: 400 })
  }
  try {
    const folder = dir()
    const existing = await fs.readdir(folder).catch(() => [] as string[])
    await Promise.all(
      existing
        .filter((n) => n.startsWith(`review-${tenant.hospitalId}.`))
        .map((n) => fs.unlink(path.join(folder, n)).catch(() => undefined)),
    )
    await writeProfileLogo(tenant.hospitalId, '')
    return NextResponse.json({ success: true, message: 'Logo removed' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Review social logo delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to remove logo' }, { status: 500 })
  }
}
