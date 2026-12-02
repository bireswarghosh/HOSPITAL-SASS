import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { storeMrdFile, deleteMrdFile } from '@/lib/mrd/storage'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ token: string }> }

/** GET /api/mrd/request/[token] — public document request portal. */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const { token } = await params
  const data = await prisma.mrd_document_request.findUnique({
    where: { token },
    include: { uploads: { select: { id: true, item: true, original_name: true, mime_type: true, size_bytes: true, status: true, reason: true, created_at: true }, orderBy: { id: 'desc' } } },
  })
  if (!data) return NextResponse.json({ success: false, message: 'This request link was not found.' }, { status: 404 })
  return NextResponse.json({
    success: true,
    data: {
      id: data.id,
      patient_name: data.patient_name,
      patient_id: data.patient_id,
      items: data.items,
      due_date: data.due_date,
      status: data.status,
      uploads: data.uploads,
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/request/[token] — multipart upload into a request. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const { token } = await params
  const row = await prisma.mrd_document_request.findUnique({ where: { token } })
  if (!row) return NextResponse.json({ success: false, message: 'This request link was not found.' }, { status: 404 })
  if (row.status === 'cancelled') return NextResponse.json({ success: false, message: 'This request has been cancelled.' }, { status: 410 })
  if (row.status === 'completed') return NextResponse.json({ success: false, message: 'This request is already complete.' }, { status: 410 })

  const form = await request.formData().catch(() => null)
  if (!form) return NextResponse.json({ success: false, message: 'Invalid upload' }, { status: 400 })
  const files = form.getAll('files').filter((value): value is File => value instanceof File && value.size > 0)
  if (!files.length) return NextResponse.json({ success: false, message: 'Choose at least one file' }, { status: 400 })
  const item = typeof form.get('item') === 'string' ? String(form.get('item')).trim().slice(0, 160) : null

  const stored: Awaited<ReturnType<typeof storeMrdFile>>[] = []
  try {
    for (const file of files) stored.push(await storeMrdFile(row.hospital_id, file))
    await prisma.$transaction(async (tx) => {
      await tx.mrd_request_upload.createMany({
        data: stored.map((file) => ({
          hospital_id: row.hospital_id,
          request_id: row.id,
          item,
          storage_key: file.storageKey,
          storage_provider: file.storageProvider,
          original_name: file.originalName,
          mime_type: file.mimeType,
          size_bytes: file.sizeBytes,
          sha256: file.sha256,
        })),
      })
      if (row.status === 'pending') await tx.mrd_document_request.update({ where: { id: row.id }, data: { status: 'partial' } })
    })
    return NextResponse.json({ success: true, message: 'Files uploaded', count: stored.length }, { status: 201 })
  } catch (error) {
    for (const file of stored) await deleteMrdFile(file.storageKey)
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : 'Upload failed' }, { status: 500 })
  }
}
