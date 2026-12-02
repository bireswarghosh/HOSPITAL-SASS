import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * GET /api/v1/whatsapp/settings — Get WABA settings for current hospital
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    const tenant = await getTenant()
    if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

    const settings = await (prisma as any).whatsapp_settings.findFirst({
      where: { hospital_id: tenant.hospitalId },
    })

    if (!settings) {
      return NextResponse.json({ success: true, data: null })
    }

    return NextResponse.json({
      success: true,
      data: {
        phone_id: settings.phone_id,
        waba_phone_number_id: settings.waba_phone_number_id,
        waba_whatsapp_business_id: settings.waba_whatsapp_business_id,
        connection_type: settings.connection_type,
        waba_id: settings.waba_whatsapp_business_id,
      },
    })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}