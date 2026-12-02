import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, getCurrentUser } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { parsePermissions } from '@/lib/permissions'
import {
  buildFullMessageText,
  connectionTypeOf,
  dispatchWhatsAppMessage,
  loadActiveSettings,
  recordMessageLog,
  sendEnabled,
  WhatsAppGatewayError,
} from '@/lib/whatsapp-gateway'
import { normalisePhone } from '@/lib/whatsapp-settings'

export const dynamic = 'force-dynamic'

/**
 * POST /api/fb/[id]/whatsapp
 *
 * Sends the `bill_generated` template to the patient of a final bill, ported
 * from `sendFinalBillWhatsApp` in the legacy `FinalBillingList2.jsx`.
 *
 * The legacy page posted straight from the browser with the gateway API key in
 * client JS; here the credentials stay server-side and the browser only names
 * the bill. The template parameters (patient name, receipt amount, bill number,
 * due date) are rebuilt from the stored row rather than taken from the client.
 *
 * Access is the same rule the sidebar and the legacy screen applied: blocked
 * only when `indoor_finalBillQuery_whatsapp` is explicitly `false`. Sending is
 * additionally gated on `WHATSAPP_SEND_ENABLED=true`, like every other send
 * path in this app.
 */
type Ctx = { params: Promise<{ id: string }> }

type BillWithPatient = {
  FinalBillId: string
  BillNo: string | null
  BillDate: Date | null
  ReciptAmt: number | null
  PatientName: string | null
  PhoneNo: string | null
}

export async function POST(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const user = await getCurrentUser()
  const permissions = parsePermissions(user?.Permissions)
  // Mirror `canAccessItem`: refused only when the key is explicitly `false`.
  if (permissions.indoor_finalBillQuery_whatsapp === false) {
    return NextResponse.json({ success: false, message: 'You do not have permission to send WhatsApp.' }, { status: 403 })
  }

  if (!sendEnabled()) {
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
  const finalBillId = decodeURIComponent(id)

  const rows = await prisma.$queryRawUnsafe<BillWithPatient[]>(
    `SELECT fb."FinalBillId", fb."BillNo", fb."BillDate", fb."ReciptAmt",
            a."PatientName", a."PhoneNo"
     FROM "fb" fb
     LEFT JOIN "admition" a
       ON a."AdmitionId" = fb."ReffId"
      AND a."hospital_id" = fb."hospital_id"
     WHERE fb."FinalBillId" = $1 AND fb."hospital_id" = $2::integer
     LIMIT 1`,
    finalBillId,
    tenant.hospitalId
  )
  const bill = rows[0]
  if (!bill) {
    return NextResponse.json({ success: false, message: 'Final bill not found' }, { status: 404 })
  }

  const phone = normalisePhone(bill.PhoneNo)
  if (phone.length < 8) {
    return NextResponse.json({ success: false, message: 'No phone number for this patient.' }, { status: 400 })
  }

  const settings = await loadActiveSettings()
  if (!settings) {
    return NextResponse.json(
      { success: false, message: 'WhatsApp is not configured yet. Save credentials first.' },
      { status: 400 }
    )
  }

  const patientName = bill.PatientName || 'Patient'
  const amount = String(bill.ReciptAmt ?? '0')
  const billNo = bill.BillNo || 'N/A'
  const dueDate = bill.BillDate
    ? new Date(bill.BillDate).toLocaleDateString('en-IN')
    : new Date().toLocaleDateString('en-IN')

  const templateName = 'bill_generated'
  const templateComponents = [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: patientName },
        { type: 'text', text: amount },
        { type: 'text', text: billNo },
        { type: 'text', text: dueDate },
      ],
    },
  ]
  const logText = await buildFullMessageText({ templateName, templateComponents, hospitalId: settings.hospital_id })

  try {
    const result = await dispatchWhatsAppMessage(settings, {
      contactNo: phone,
      messageType: 'template',
      templateName,
      languageCode: 'en',
      templateComponents,
    })

    await recordMessageLog({
      hospitalId: settings.hospital_id,
      recipientNumber: phone,
      recipientName: patientName,
      recipientRole: 'patient',
      templateKey: templateName,
      messageType: 'template',
      messageText: logText,
      status: 'SUCCESS',
      provider: result.provider,
      waMessageId: result.waMessageId,
    })

    return NextResponse.json({ success: true, message: `WhatsApp sent to ${patientName}!` })
  } catch (error) {
    const status = error instanceof WhatsAppGatewayError ? error.status : 500
    const message =
      error instanceof WhatsAppGatewayError ? error.message : 'Failed to send the WhatsApp message.'

    if (!(error instanceof WhatsAppGatewayError)) {
      console.error('[fb] whatsapp send failed:', (error as Error).message)
    }

    await recordMessageLog({
      hospitalId: settings.hospital_id,
      recipientNumber: phone,
      recipientName: patientName,
      recipientRole: 'patient',
      templateKey: templateName,
      messageType: 'template',
      messageText: logText,
      status: 'FAILED',
      provider: connectionTypeOf(settings),
      waMessageId: null,
    })

    return NextResponse.json({ success: false, message }, { status })
  }
}