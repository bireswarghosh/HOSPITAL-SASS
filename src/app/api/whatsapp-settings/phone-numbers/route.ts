import { NextResponse } from 'next/server'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { loadActiveSettings, connectionTypeOf, fetchPhoneNumbers, WhatsAppGatewayError } from '@/lib/whatsapp-gateway'

export const dynamic = 'force-dynamic'

/**
 * GET /api/whatsapp-settings/phone-numbers
 *
 * Port of legacy `GET /api/v1/whatsapp-new/phone-numbers`, moved server-side.
 *
 * The credentials used to reach the provider are read from the stored row here
 * rather than accepted from the browser, so this endpoint has no secret in its
 * request or its response - only the number list Meta or the gateway returns.
 */
export async function GET() {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const settings = await loadActiveSettings()
  if (!settings) {
    return NextResponse.json(
      { success: false, message: 'WhatsApp is not configured yet.' },
      { status: 400 }
    )
  }

  try {
    const numbers = await fetchPhoneNumbers(settings)
    return NextResponse.json({
      success: true,
      connectionType: connectionTypeOf(settings),
      data: numbers.map((n) => ({
        id: String(n.id ?? ''),
        displayPhoneNumber: n.display_phone_number ?? '',
        verifiedName: n.verified_name ?? '',
        qualityRating: n.quality_rating ?? 'UNKNOWN',
      })),
    })
  } catch (error) {
    if (error instanceof WhatsAppGatewayError) {
      return NextResponse.json({ success: false, message: error.message }, { status: error.status })
    }
    console.error('[whatsapp-settings] phone numbers failed:', (error as Error).message)
    return NextResponse.json(
      { success: false, message: 'Could not fetch phone numbers.' },
      { status: 500 }
    )
  }
}
