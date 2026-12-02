import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { readPhoto, contentTypeFor, isSafePhotoName } from '@/lib/ivf-photo-storage'

/**
 * Serves an IVF photo to a signed-in user of the owning tenant.
 *
 * The photos are identity documents, so they are kept outside `public/` and
 * never become static assets. Two checks stand between a request and the bytes:
 * the caller must be authenticated and resolved to a tenant, and the filename
 * must actually be referenced by one of that tenant's rows - otherwise any
 * logged-in user could read any photo by guessing a name.
 */

type Context = { params: Promise<{ name: string }> }

export async function GET(_request: NextRequest, context: Context) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { name } = await context.params
  const file = decodeURIComponent(name)

  if (!isSafePhotoName(file)) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }

  const owner = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT COUNT(*)::int AS n
       FROM "ivfbiodata"
      WHERE "hospital_id" = $1::integer
        AND ("HusbandPhoto" = $2 OR "WifePhoto" = $2)`,
    tenant.hospitalId,
    file
  )
  if (Number(owner[0]?.n ?? 0) === 0) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }

  const buffer = await readPhoto(file)
  if (!buffer) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': contentTypeFor(file),
      'Content-Length': String(buffer.byteLength),
      // Private: these must not be cached by a shared proxy or written to disk
      // by the browser cache.
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
