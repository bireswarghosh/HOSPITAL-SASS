import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { validateTemplateBody } from '@/lib/whatsapp-settings'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ key: string }> }

/**
 * PUT /api/whatsapp-settings/templates/[key]
 *
 * Port of legacy `PUT /api/v1/whatsapp-new/templates/:key`.
 *
 * Legacy accepted `message_text`, `template_name`, `template_category` and
 * `is_active` but applied the last three with `COALESCE(?, column)`, so passing
 * `null` for any of them was a silent no-op - including `is_active`, which could
 * never actually be turned off. The screen only ever edited the body, so only
 * the body is writable here and a template's key, category and Meta status
 * cannot be rewritten from the browser. Deactivating a template stays a data
 * fix, which is a change the legacy API never really supported either.
 */
export async function PUT(request: NextRequest, context: Ctx) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const { key } = await context.params
  const templateKey = decodeURIComponent(key)

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const parsed = validateTemplateBody(body)
  if (!parsed.ok) {
    return NextResponse.json({ success: false, message: parsed.message }, { status: 400 })
  }

  const existing = await prisma.whatsapp_templates.findFirst({
    where: { template_key: templateKey, hospital_id: tenant.hospitalId },
    select: { id: true },
  })
  if (!existing) {
    return NextResponse.json(
      { success: false, message: `Template '${templateKey}' not found` },
      { status: 404 }
    )
  }

  await prisma.whatsapp_templates.update({
    where: { id: existing.id },
    data: { message_text: parsed.messageText, updated_at: new Date() },
  })

  return NextResponse.json({
    success: true,
    message: `Template '${templateKey}' updated successfully`,
  })
}
