import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { resolveDoctorPhoto } from '@/lib/doctor-photo'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/**
 * GET /api/telemedicine/doctors/:id/photo
 *
 * Serves the doctor photo for the staff screens. Prefers
 * `telemedicine_doctors.photo_url` (the `public/uploads/doctors/...` files) and
 * falls back to the legacy MySQL BLOB, so images work whether the row was
 * synced from MySQL or linked to an upload.
 */
export async function GET(_request: NextRequest, { params }: Params) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const photo = await resolveDoctorPhoto(id)
  if (!photo) return new NextResponse(null, { status: 404 })
  if (photo.kind === 'redirect') return NextResponse.redirect(photo.url)

  return new NextResponse(new Blob([photo.body as unknown as BlobPart], { type: photo.contentType }), {
    status: 200,
    headers: { 'Cache-Control': 'private, max-age=300' },
  })
}
