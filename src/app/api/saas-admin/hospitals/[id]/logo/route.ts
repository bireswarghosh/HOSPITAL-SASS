import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 3 * 1024 * 1024
const ALLOWED: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

/** POST /api/saas-admin/hospitals/[id]/logo — per-hospital branding logo. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const hospitalId = Number(id)
  if (!Number.isInteger(hospitalId)) {
    return NextResponse.json({ success: false, message: 'Invalid hospital id' }, { status: 400 })
  }

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { hospital_id: true, hospital_name: true, hospital_logo: true },
  })
  if (!hospital) {
    return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })
  }

  const form = await request.formData().catch(() => null)
  const file = form?.get('logo')
  if (!(file instanceof File) || file.size <= 0) {
    return NextResponse.json({ success: false, message: 'Choose a logo file' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ success: false, message: 'Logo must be 3 MB or smaller' }, { status: 400 })
  }
  const extension = ALLOWED[file.type]
  if (!extension) {
    return NextResponse.json({ success: false, message: 'Logo must be PNG, JPG or WebP' }, { status: 400 })
  }

  const filename = `logo-${Date.now()}-${crypto.randomUUID()}.${extension}`
  const directory = path.join(process.cwd(), 'public', 'uploads', 'hospitals', String(hospitalId))
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, filename), Buffer.from(await file.arrayBuffer()))
  const logoPath = `/uploads/hospitals/${hospitalId}/${filename}`

  await prisma.hospital.update({
    where: { hospital_id: hospitalId },
    data: { hospital_logo: logoPath, updated_at: new Date() },
    select: { hospital_id: true },
  })

  if (hospital.hospital_logo?.startsWith(`/uploads/hospitals/${hospitalId}/`)) {
    await unlink(path.join(process.cwd(), 'public', hospital.hospital_logo.replace(/^\//, ''))).catch(() => undefined)
  }

  await logSaasAction({
    admin: access.admin,
    action: 'hospital.logo',
    page: `/saas-admin/hospitals/${hospitalId}`,
    details: `Uploaded logo for ${hospital.hospital_name}`,
    request,
  })

  return NextResponse.json({ success: true, data: { logoPath }, message: 'Hospital logo updated' })
}
