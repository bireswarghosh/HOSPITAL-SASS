import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { toSettingsView } from '@/lib/whatsapp-settings'

export const dynamic = 'force-dynamic'

/**
 * POST /api/whatsapp-settings/disconnect
 *
 * Disconnects the tenant's Meta WABA by wiping the stored access token and
 * phone id. Sends fail closed afterwards ("not configured") and the hospital
 * can reconnect via Embedded Signup or the manual form. The remaining ids are
 * kept for audit; nothing is deleted. Requires the hospital `userManagement`
 * edit grant.
 */
export async function POST(_request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const current = await prisma.whatsapp_settings.findFirst({
    where: { hospital_id: tenant.hospitalId },
    orderBy: { id: 'asc' },
  })
  if (!current) {
    return NextResponse.json(
      { success: false, message: 'WhatsApp is not connected.' },
      { status: 400 }
    )
  }

  await prisma.whatsapp_settings.update({
    where: { id: current.id },
    data: {
      waba_access_token: null,
      waba_phone_number_id: null,
      updated_at: new Date(),
    },
  })

  const saved = await prisma.whatsapp_settings.findFirst({
    where: { hospital_id: tenant.hospitalId },
    orderBy: { id: 'asc' },
  })
  return NextResponse.json({
    success: true,
    message: 'WhatsApp disconnected. Reconnect to resume sending.',
    data: toSettingsView(saved),
  })
}
