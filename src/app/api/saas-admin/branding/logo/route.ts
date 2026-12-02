import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 2 * 1024 * 1024
const ALLOWED: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

const ROOT = path.join(process.cwd(), 'public', 'uploads', 'branding')

/** POST /api/saas-admin/branding/logo — multipart field `logo`. */
export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const form = await request.formData().catch(() => null)
  const file = form?.get('logo')
  if (!(file instanceof File) || file.size <= 0) {
    return NextResponse.json({ success: false, message: 'Choose a logo file' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ success: false, message: 'Logo must be 2 MB or smaller' }, { status: 400 })
  }
  const extension = ALLOWED[file.type]
  if (!extension) {
    return NextResponse.json({ success: false, message: 'Logo must be PNG, JPG or WebP' }, { status: 400 })
  }

  const filename = `logo-${Date.now()}-${crypto.randomUUID()}.${extension}`
  await mkdir(ROOT, { recursive: true })
  await writeFile(path.join(ROOT, filename), Buffer.from(await file.arrayBuffer()))
  const logoPath = `/uploads/branding/${filename}`

  const previous = await prisma.saas_branding.findUnique({ where: { id: 1 }, select: { logo_path: true } })
  await prisma.saas_branding.upsert({
    where: { id: 1 },
    update: { logo_path: logoPath, updated_at: new Date() },
    create: { id: 1, app_name: 'Appstromed', primary_color: '#ef4444', logo_path: logoPath },
  })

  if (previous?.logo_path?.startsWith('/uploads/branding/')) {
    await unlink(path.join(process.cwd(), 'public', previous.logo_path.replace(/^\//, ''))).catch(() => undefined)
  }

  await logSaasAction({
    admin: access.admin,
    action: 'branding.logo',
    page: '/saas-admin/settings',
    details: `Uploaded platform logo ${filename}`,
    request,
  })

  return NextResponse.json({ success: true, data: { logoPath }, message: 'Logo uploaded' })
}
