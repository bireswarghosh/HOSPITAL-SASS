import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { toLogView, type WhatsAppLogPagination } from '@/lib/whatsapp-settings'
import { whatsappLogWhere } from '@/lib/whatsapp-tenant'

export const dynamic = 'force-dynamic'

/** Legacy defaulted to 20 and the page requested 15; cap it so a stray `limit` cannot pull the table. */
const MAX_LIMIT = 100
const DEFAULT_LIMIT = 20

/**
 * GET /api/whatsapp-settings/logs
 *
 * Port of legacy `GET /api/v1/whatsapp-new/logs`: `page`, `limit`, `search`
 * across the number, name, template, body and WAMID, plus `role` and `status`,
 * newest first, with a `{ currentPage, totalPages, totalRecords, limit }`
 * envelope.
 *
 * The two queries are `findMany` + `count` rather than raw SQL with `LIKE`, and
 * the search is case-insensitive via Postgres, matching MySQL's default
 * collation on the `utf8` columns this table was migrated with.
 *
 * Tenant-scoped: patient numbers live in these rows, so the read carries the
 * caller's hospital (plus pre-tenancy NULL rows for the default hospital).
 */
export async function GET(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number.parseInt(searchParams.get('limit') ?? String(DEFAULT_LIMIT), 10) || DEFAULT_LIMIT)
  )
  const search = (searchParams.get('search') ?? '').trim()
  const role = (searchParams.get('role') ?? '').trim()
  const status = (searchParams.get('status') ?? '').trim()

  // Tenant-scoped like every other WhatsApp reader: the log rows hold patient
  // numbers, so an unfiltered read would hand one hospital's log to another.
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const where = {
    ...(await whatsappLogWhere(tenant.hospitalId)),
    ...(search
      ? {
          OR: [
            { recipient_number: { contains: search, mode: 'insensitive' as const } },
            { recipient_name: { contains: search, mode: 'insensitive' as const } },
            { template_key: { contains: search, mode: 'insensitive' as const } },
            { message_text: { contains: search, mode: 'insensitive' as const } },
            { wa_message_id: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {}),
    ...(role && role !== 'all' ? { recipient_role: role } : {}),
    ...(status && status !== 'all' ? { status } : {}),
  }

  const [rows, totalRecords] = await Promise.all([
    prisma.whatsapp_logs.findMany({
      where,
      orderBy: { id: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.whatsapp_logs.count({ where }),
  ])

  const pagination: WhatsAppLogPagination = {
    currentPage: page,
    totalPages: Math.max(1, Math.ceil(totalRecords / limit)),
    totalRecords,
    limit,
  }

  return NextResponse.json({ success: true, data: rows.map(toLogView), pagination })
}
