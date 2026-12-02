import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { readMrdFile } from '@/lib/mrd/storage'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ token: string }> }

/** GET /api/mrd/share/[token]/download?fileId=...&password=... */
export async function GET(request: NextRequest, { params }: Ctx) {
  const { token } = await params
  const link = await prisma.mrd_share_link.findUnique({ where: { token } })
  if (!link) return NextResponse.json({ success: false, message: 'Share link not found' }, { status: 404 })
  if (link.revoked_at || (link.expires_at && link.expires_at.getTime() < Date.now())) {
    return NextResponse.json({ success: false, message: 'This share link is no longer active' }, { status: 410 })
  }
  if (!link.allow_download) return NextResponse.json({ success: false, message: 'Downloads are disabled for this link' }, { status: 403 })
  if (link.max_views !== null && link.view_count > link.max_views) {
    return NextResponse.json({ success: false, message: 'This share link has reached its view limit' }, { status: 410 })
  }
  const password = request.nextUrl.searchParams.get('password') ?? ''
  if (link.password_hash && !(await bcrypt.compare(password, link.password_hash))) {
    return NextResponse.json({ success: false, message: 'Incorrect password' }, { status: 401 })
  }

  const fileId = Number(request.nextUrl.searchParams.get('fileId'))
  if (!Number.isInteger(fileId)) return NextResponse.json({ success: false, message: 'Invalid file' }, { status: 400 })
  const file = await prisma.mrd_document_file.findFirst({ where: { id: fileId, document_id: link.document_id, hospital_id: link.hospital_id } })
  if (!file) return NextResponse.json({ success: false, message: 'File not found' }, { status: 404 })

  try {
    const buffer = await readMrdFile(file.storage_key)
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': file.mime_type || 'application/octet-stream',
        'Content-Length': String(buffer.length),
        'Content-Disposition': `attachment; filename="${file.original_name.replace(/["\r\n]/g, '_')}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    })
  } catch {
    return NextResponse.json({ success: false, message: 'File is missing from storage' }, { status: 404 })
  }
}
