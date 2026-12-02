import { NextResponse, type NextRequest } from 'next/server'
import { decryptPatientSession } from '@/lib/patient-session'
import { resolveDoctorPhoto } from '@/lib/doctor-photo'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/**
 * `GET /api/v1/patient/doctors/:id/photo?token=<access token>`
 *
 * Doctor photo for the Booking App. Flutter's `Image.network` cannot attach an
 * Authorization header, so the access token is accepted as a query parameter as
 * well as via the bearer header.
 *
 * The image itself comes from `telemedicine_doctors.photo_url`
 * (`/uploads/doctors/...`), with the legacy MySQL BLOB as a fallback — see
 * `resolveDoctorPhoto`.
 */
export async function GET(request: NextRequest, { params }: Params) {
  const auth = request.headers.get('authorization') ?? ''
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : ''
  const token = bearer || request.nextUrl.searchParams.get('token') || ''
  const session = await decryptPatientSession(token)
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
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
