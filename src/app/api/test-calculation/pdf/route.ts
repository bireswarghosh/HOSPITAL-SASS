import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { buildTestEstimatePdf } from '@/lib/test-report-pdf'
import {
  parseEstimateBody,
  resolveEstimateLines,
  safeFileName,
  stamp,
  sumRates,
} from '@/lib/test-estimate-server'

export const dynamic = 'force-dynamic'

/**
 * Renders the current estimate to a downloadable PDF. The browser sends only
 * { patientName, patientPhone, testIds }; names and rates are re-read here for
 * the tenant so the printed totals cannot be tampered with.
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const parsed = parseEstimateBody(body)
  if (!parsed.ok) {
    return NextResponse.json({ success: false, message: parsed.message }, { status: 400 })
  }

  try {
    const lines = await resolveEstimateLines(parsed.value.testIds, tenant.hospitalId)
    if (lines.length === 0) {
      return NextResponse.json(
        { success: false, message: 'None of the selected tests are available for this hospital' },
        { status: 400 }
      )
    }

    const pdf = await buildTestEstimatePdf({
      patientName: parsed.value.patientName,
      patientPhone: parsed.value.patientPhone,
      lines,
      total: sumRates(lines),
      generatedOn: stamp(new Date()),
    })

    const filename = `test-estimate-${safeFileName(parsed.value.patientName)}-${Date.now()}.pdf`
    // pdf-lib returns Uint8Array<ArrayBufferLike>, which is not a valid
    // BodyInit; copying into a fresh ArrayBuffer-backed view fixes the type.
    const bytes = new Uint8Array(pdf)
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    console.error('test-calculation pdf error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
