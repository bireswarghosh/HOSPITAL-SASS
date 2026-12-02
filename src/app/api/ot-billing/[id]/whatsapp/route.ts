import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { buildOtBillPdfBytes } from '@/lib/ot-bill-pdf'
import {
  loadOtBillForPdf,
  maskPhone,
  safeFileName,
  stamp,
} from '@/lib/ot-bill-server'

export const dynamic = 'force-dynamic'

/**
 * Sends the OT billing invoice PDF to the patient on WhatsApp, ported from the
 * legacy `sendOTBillWhatsApp` in `templates/OTBillingIpd.jsx`.
 *
 * DELIBERATELY DISABLED unless `WHATSAPP_SEND_ENABLED=true`, for the same reason
 * as the test-estimate and case routes: a send is an irreversible real-world side
 * effect through the hospital's live gateway.
 *
 * Delegates to the Node backend, which owns the gateway credentials and the
 * public-URL upload the gateway needs:
 *   POST {WHATSAPP_API_BASE}/api/v1/whatsapp-new/send   (multipart)
 *     contact_no, message, messageType=document, file
 */
const SEND_ENABLED = process.env.WHATSAPP_SEND_ENABLED === 'true'
const API_BASE = (process.env.WHATSAPP_API_BASE ?? 'http://localhost:5000').replace(/\/+$/, '')
const UPSTREAM_TIMEOUT_MS = 60_000

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, context: Ctx) {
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

  const { id } = await context.params
  const otBillId = decodeURIComponent(id)

  try {
    const bundle = await loadOtBillForPdf(otBillId, tenant.hospitalId)
    if (!bundle) {
      return NextResponse.json({ success: false, message: 'OT bill not found' }, { status: 404 })
    }
    if (!bundle.phone) {
      return NextResponse.json(
        { success: false, message: 'No phone number is available for this patient.' },
        { status: 400 }
      )
    }

    const hospitalName = tenant.name
    const pdf = await buildOtBillPdfBytes(bundle.data, bundle.items, bundle.lookups, hospitalName)

    // Built here, never taken from the client, so this endpoint cannot be used
    // to message arbitrary text.
    const message =
      `Dear ${bundle.patientName},\n\n` +
      `Please find attached the OT Billing invoice for Admission ID: ${bundle.data.AdmitionId ?? '-'} from ${hospitalName}.\n\n` +
      `Invoice Details:\n` +
      `  OT Bill No   : ${bundle.data.OtBillNo ?? otBillId}\n` +
      `  Total Amount : Rs. ${Number(bundle.data.TotalAmt ?? 0).toFixed(2)}\n\n` +
      `Thank you for choosing ${hospitalName}.`

    const filename = `OTBill_${safeFileName(bundle.data.OtBillNo ?? otBillId)}.pdf`
    // Copied into a plain ArrayBuffer: pdf-lib hands back a Uint8Array over an
    // ArrayBufferLike, which is not directly assignable to BlobPart.
    const buffer = new ArrayBuffer(pdf.byteLength)
    new Uint8Array(buffer).set(pdf)
    const form = new FormData()
    form.append('contact_no', bundle.phone)
    form.append('messageType', 'document')
    form.append('message', message)
    form.append('file', new Blob([buffer], { type: 'application/pdf' }), filename)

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
        `ot-billing whatsapp upstream ${upstream.status} for ${maskPhone(bundle.phone)}:`,
        raw.slice(0, 500)
      )
      return NextResponse.json(
        { success: false, message: 'WhatsApp gateway rejected the message', detail: payload },
        { status: 502 }
      )
    }

    console.log(
      `ot-billing whatsapp sent to ${maskPhone(bundle.phone)} ` +
        `(bill ${otBillId}, Rs. ${Number(bundle.data.TotalAmt ?? 0).toFixed(2)}) ` +
        `for hospital ${tenant.hospitalId} at ${stamp()}`
    )
    return NextResponse.json({ success: true, data: payload })
  } catch (e) {
    const err = e as Error
    console.error('ot-billing whatsapp error:', err)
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
