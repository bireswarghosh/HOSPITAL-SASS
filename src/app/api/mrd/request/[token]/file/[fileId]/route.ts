import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { readMrdFile } from '@/lib/mrd/storage'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ token: string; fileId: string }> }

/** GET /api/mrd/request/[token]/file/[fileId] — public uploaded file download. */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const { token, fileId } = await params
  const request = await prisma.mrd_document_request.findUnique({ where: { token } })
  if (!request) return NextResponse.json({ success: false, message: 'Request not found' }, { status: 404 })
  const upload = await prisma.mrd_request_upload.findFirst({ where: { id: Number(fileId), request_id: request.id, hospital_id: request.hospital_id } })
  if (!upload) return NextResponse.json({ success: false, message: 'File not found' }, { status: 404 })
  try {
    const buffer = await readMrdFile(upload.storage_key)
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': upload.mime_type || 'application/octet-stream',
        'Content-Length': String(buffer.length),
        'Content-Disposition': `attachment; filename="${upload.original_name.replace(/["\r\n]/g, '_')}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    })
  } catch {
    return NextResponse.json({ success: false, message: 'File is missing from storage' }, { status: 404 })
  }
}
