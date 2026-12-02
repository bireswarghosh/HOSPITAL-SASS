import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type ReceivedImage = {
  imageNumber: string
  receivedAt: string
  apiKeyTail: string
  patientName: string | null
  patientId: string | null
  modality: string | null
  studyDescription: string | null
  bodyPartExamined: string | null
}

const received: ReceivedImage[] = []

/**
 * POST /api/imaging/dicom/stow
 *
 * Device-facing DICOM gateway test endpoint. A connected modality or middleware
 * sends `X-Device-API-Key` plus image metadata. This deployment stores metadata
 * in memory for connection testing; binary DICOM object storage still needs a
 * configured DICOM gateway.
 *
 * GET returns the most recent metadata received by this server process.
 */
export async function POST(request: NextRequest) {
  const apiKey = request.headers.get('x-device-api-key')?.trim() ?? ''
  if (!apiKey || !apiKey.startsWith('img_') || apiKey.length < 20) {
    return NextResponse.json(
      { success: false, message: 'A valid X-Device-API-Key header is required.' },
      { status: 401 }
    )
  }

  let body: Record<string, unknown> = {}
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json(
      { success: false, message: 'Send image metadata as a JSON body for this test endpoint.' },
      { status: 400 }
    )
  }

  const imageNumber = `IMG-${Date.now().toString().slice(-6)}`
  const receivedAt = new Date().toISOString()
  const text = (key: string) => (typeof body[key] === 'string' ? (body[key] as string) : null)

  received.push({
    imageNumber,
    receivedAt,
    apiKeyTail: apiKey.slice(-4),
    patientName: text('patientName'),
    patientId: text('patientId'),
    modality: text('modality'),
    studyDescription: text('studyDescription'),
    bodyPartExamined: text('bodyPartExamined'),
  })
  if (received.length > 200) received.shift()

  return NextResponse.json(
    {
      success: true,
      message: 'Device API connection accepted the image metadata.',
      imageNumber,
      receivedAt,
      note: 'Binary DICOM object storage is not enabled in this deployment; metadata ingestion works for connection testing.',
    },
    { status: 202 }
  )
}

export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  return NextResponse.json({
    success: true,
    count: received.length,
    images: received.slice(-20),
  })
}
