import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `GET /api/pathologist/[id]/signature` — the pathologist's signature image
 * as a base64 data URL (used by LaboratoryQuery's report print footer).
 * The `Signature` column is a binary image blob.
 */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const pathologistId = Number(id)
  if (!Number.isInteger(pathologistId) || pathologistId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid pathologist id' }, { status: 400 })
  }
  try {
    const rows = await prisma.$queryRawUnsafe<{ Signature: Buffer | null }[]>(
      `SELECT "Signature" FROM "pathologist" WHERE "PathologistId" = $1::integer AND "hospital_id" = $2::integer`,
      pathologistId,
      session.hospitalId
    )
    const sig = rows[0]?.Signature
    if (!sig || sig.length === 0) {
      return NextResponse.json({ success: false, message: 'No signature on file' }, { status: 404 })
    }
    const b64 = sig.toString('base64')
    // PNG magic + IHDR ; otherwise treat as JPEG
    const isPng = b64.startsWith('iVBOR')
    const mime = isPng ? 'image/png' : 'image/jpeg'
    return NextResponse.json({ success: true, data: `data:${mime};base64,${b64}` })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/pathologist/[id]/signature',
      status: 500,
      message: e instanceof Error ? e.message : 'pathologist signature read failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load signature' }, { status: 500 })
  }
}