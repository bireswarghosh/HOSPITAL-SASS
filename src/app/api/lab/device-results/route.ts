import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type ReceivedResult = {
  resultNumber: string
  sampleId: string | null
  receivedAt: string
  apiKeyTail: string
  patientName: string | null
  patientId: string | null
  testName: string | null
  parameters: number
  hasCriticalValues: boolean
}

const received: ReceivedResult[] = []

function hasCritical(result: unknown): boolean {
  if (!Array.isArray(result)) return false
  return result.some((item) => {
    if (!item || typeof item !== 'object') return false
    const flag = (item as { flag?: unknown }).flag
    return typeof flag === 'string' && flag.toLowerCase().startsWith('critical')
  })
}

/**
 * POST /api/lab/device-results
 *
 * Device/LIS-facing result endpoint. A connected analyzer sends
 * `X-Device-API-Key` and a JSON result payload. This deployment stores received
 * metadata in memory for connection testing; approved results must still be
 * applied to the laboratory information system.
 *
 * GET returns the most recent metadata received by this server process.
 */
export async function POST(request: NextRequest) {
  const apiKey = request.headers.get('x-device-api-key')?.trim() ?? ''
  if (!apiKey || !apiKey.startsWith('lab_') || apiKey.length < 24) {
    return NextResponse.json(
      { success: false, message: 'A valid X-Device-API-Key header is required.' },
      { status: 401 }
    )
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json(
      { success: false, message: 'Send the result as a JSON body for this endpoint.' },
      { status: 400 }
    )
  }

  const resultNumber = typeof body.resultNumber === 'string' ? body.resultNumber : `LAB-${Date.now().toString().slice(-6)}`
  const receivedAt = new Date().toISOString()
  const parameters = Array.isArray(body.results) ? body.results.length : 0
  const text = (key: string) => (typeof body[key] === 'string' ? (body[key] as string) : null)

  received.push({
    resultNumber,
    sampleId: text('sampleId'),
    receivedAt,
    apiKeyTail: apiKey.slice(-4),
    patientName: text('patientName'),
    patientId: text('patientId'),
    testName: text('testName'),
    parameters,
    hasCriticalValues: hasCritical(body.results),
  })
  if (received.length > 200) received.shift()

  return NextResponse.json(
    {
      success: true,
      message: 'Device API connection accepted the laboratory result.',
      resultNumber,
      receivedAt,
      parameters,
      hasCriticalValues: received[received.length - 1]?.hasCriticalValues ?? false,
      note: 'Metadata ingestion works for connection testing. Apply approved results to the LIS before clinical use.',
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
    results: received.slice(-20),
  })
}
