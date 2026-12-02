import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { buildTestEstimatePdf } from '@/lib/test-report-pdf'
import {
  maskPhone,
  parseEstimateBody,
  requireRecipient,
  resolveEstimateLines,
  safeFileName,
  stamp,
  sumRates,
} from '@/lib/test-estimate-server'

export const dynamic = 'force-dynamic'

/**
 * Sends the estimate PDF to a patient on WhatsApp.
 *
 * DELIBERATELY DISABLED unless WHATSAPP_SEND_ENABLED=true. A send is an
 * irreversible real-world side effect: it messages a real phone number through
 * the hospital's live WhatsApp gateway, so it must be switched on deliberately
 * rather than by a stray environment file.
 *
 * Delegates to the Node backend, which owns the gateway credentials and
 * handles the public-URL upload the gateway needs:
 *   POST {WHATSAPP_API_BASE}/api/v1/whatsapp-new/send   (multipart)
 *     contact_no, message, messageType=document, file
 */
const SEND_ENABLED = process.env.WHATSAPP_SEND_ENABLED === 'true'
const API_BASE = (process.env.WHATSAPP_API_BASE ?? 'http://localhost:5000').replace(/\/+$/, '')
const UPSTREAM_TIMEOUT_MS = 60_000

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  if (!SEND_ENABLED) {
    return NextResponse.json(
      {
        success: false,
        code: 'WHATSAPP_DISABLED',
        message:
          'WhatsApp sending is turned off. Set WHATSAPP_SEND_ENABLED=true to enable it, then try again.',
      },
      { status: 503 }
    )
  }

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
  const recipient = requireRecipient(parsed.value)
  if (!recipient.ok) {
    return NextResponse.json({ success: false, message: recipient.message }, { status: 400 })
  }

  const { patientName, patientPhone } = parsed.value

  try {
    const lines = await resolveEstimateLines(parsed.value.testIds, tenant.hospitalId)
    if (lines.length === 0) {
      return NextResponse.json(
        { success: false, message: 'None of the selected tests are available for this hospital' },
        { status: 400 }
      )
    }
    const total = sumRates(lines)

    const pdf = await buildTestEstimatePdf({
      patientName,
      patientPhone: patientPhone,
      lines,
      total,
      generatedOn: stamp(new Date()),
    })

    // The message body is built here, never taken from the client, so this
    // endpoint cannot be used to send arbitrary WhatsApp messages.
    const message =
      `Dear ${patientName}, your Lords Health Care test estimate is attached. ` +
      `${lines.length} test${lines.length === 1 ? '' : 's'}, estimated total Rs. ${total.toFixed(2)}. ` +
      `This is an estimate, not a bill. Please contact us if you have any questions.`

    const filename = `test-estimate-${safeFileName(patientName)}.pdf`
    const form = new FormData()
    form.append('contact_no', patientPhone)
    form.append('messageType', 'document')
    form.append('message', message)
    form.append(
      'file',
      new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }),
      filename
    )

    const upstream = await fetch(`${API_BASE}/api/v1/whatsapp-new/send`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      cache: 'no-store',
    })

    const raw = await upstream.text()
    let payload: unknown = raw
    try {
      payload = JSON.parse(raw)
    } catch {
      // Upstream returned non-JSON; surface it as text below.
    }

    if (!upstream.ok) {
      console.error(
        `test-calculation whatsapp upstream ${upstream.status} for ${maskPhone(patientPhone)}:`,
        raw.slice(0, 500)
      )
      return NextResponse.json(
        { success: false, message: 'WhatsApp gateway rejected the message', detail: payload },
        { status: 502 }
      )
    }

    console.log(
      `test-calculation whatsapp sent to ${maskPhone(patientPhone)} ` +
        `(${lines.length} tests, Rs. ${total.toFixed(2)}) for hospital ${tenant.hospitalId}`
    )
    return NextResponse.json({ success: true, data: payload })
  } catch (e) {
    const err = e as Error
    console.error('test-calculation whatsapp error:', err)
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError'
    return NextResponse.json(
      {
        success: false,
        message: timedOut
          ? 'The WhatsApp gateway did not respond in time. Please try again.'
          : err.message ?? 'Server error',
      },
      { status: timedOut ? 504 : 500 }
    )
  }
}
