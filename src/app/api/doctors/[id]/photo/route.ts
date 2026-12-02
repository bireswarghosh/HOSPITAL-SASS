import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { looksLikeImage } from '@/lib/doctor-photo'

/**
 * Port of legacy `GET /doctormaster/:id/photo` — the modal's photo preview.
 *
 * Legacy sent the blob with a hardcoded `Content-Type: image/jpeg` regardless
 * of what was actually stored, and answered 404 (plain text) for "no doctor"
 * and "no photo" alike. Here the type is sniffed from the bytes, and the two
 * cases are told apart in the body.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy was not tenant-scoped (single-tenant install); this one is.
 * 2. `Cache-Control: no-store` is kept, since the blob is replaced in place by
 *   an edit with no URL change.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { id } = await params
  const doctorId = parseInt(id, 10)
  if (Number.isNaN(doctorId)) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const row = await prisma.doctormaster.findFirst({
    where: { DoctorId: doctorId, hospital_id: tenant.hospitalId },
    select: { Photo: true },
  })

  if (!row) {
    return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
  }
  if (!row.Photo || row.Photo.length === 0) {
    return NextResponse.json({ success: false, message: 'Photo not found' }, { status: 404 })
  }

  const bytes = Buffer.from(row.Photo)
  const contentType = looksLikeImage(bytes) ? sniffMime(bytes) : 'application/octet-stream'

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(bytes.length),
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    },
  })
}

function sniffMime(bytes: Buffer): string {
  if (bytes.slice(0, 3).toString('latin1') === 'GIF') return 'image/gif'
  if (bytes[0] === 0x89 && bytes.slice(1, 4).toString('latin1') === 'PNG') return 'image/png'
  if (bytes.slice(0, 4).toString('latin1') === 'RIFF' && bytes.slice(8, 12).toString('latin1') === 'WEBP') {
    return 'image/webp'
  }
  return 'image/jpeg'
}
