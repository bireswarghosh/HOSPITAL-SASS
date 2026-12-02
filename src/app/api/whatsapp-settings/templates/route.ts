import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { toTemplateView } from '@/lib/whatsapp-settings'
import { whatsappTemplateWhere } from '@/lib/whatsapp-tenant'

export const dynamic = 'force-dynamic'

/**
 * GET /api/whatsapp-settings/templates
 *
 * Port of legacy `GET /api/v1/whatsapp-new/templates`, minus two side effects
 * the legacy handler performed on every call:
 *
 *  1. `ensureTemplatesTable()` ran a `CREATE TABLE IF NOT EXISTS` plus two
 *     `SHOW COLUMUMNS` checks on the request path. The table and its `status` /
 *     `language` columns already exist here, and schema changes belong in a
 *     migration, not in a GET.
 *  2. `seedDefaultTemplates()` ran 40+ `INSERT IGNORE` statements per request.
 *     All 40 defaults are present, so the seeding is dropped; nothing is lost
 *     unless someone deleted a row, and the sync endpoint re-adds what Meta
 *     returns.
 *
 * The split by connection type stays in the client, driven by the stored
 * `connection_type` rather than the legacy hard-coded `meta_waba`.
 */
export async function GET() {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  // Tenant-scoped: template bodies are per-hospital since migration 0055, and
  // the library screen must never show one hospital another's edits.
  const rows = await prisma.whatsapp_templates.findMany({
    where: await whatsappTemplateWhere(tenant.hospitalId),
    orderBy: [{ template_category: 'asc' }, { template_name: 'asc' }],
  })

  return NextResponse.json({
    success: true,
    count: rows.length,
    data: rows.map(toTemplateView),
  })
}
