import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { loadActiveSettings, connectionTypeOf } from '@/lib/whatsapp-gateway'
import { isMetaCategory } from '@/lib/whatsapp-settings'

export const dynamic = 'force-dynamic'

const GRAPH_VERSION = 'v20.0'
const SYNC_TIMEOUT_MS = 45_000

type MetaTemplate = {
  id?: string
  name: string
  status?: string
  language?: string
  category?: string
  components?: Array<{ type: string; text?: string }>
}

/**
 * POST /api/whatsapp-settings/templates/sync
 *
 * Port of legacy `POST /api/v1/whatsapp-new/sync-templates`.
 *
 * Two behaviours are worth keeping verbatim because they protect work that is
 * easy to lose:
 *
 *  - A local body containing `{...}` but not `{{...}}` is treated as customised
 *    and its text is preserved. Only the name, category, status and language
 *    are refreshed. This is what stops a sync from wiping the placeholder
 *    mapping someone rewrote by hand.
 *  - Templates that Meta no longer returns are marked `NOT_REGISTERED` rather
 *    than deleted, so the screen can show "NOT FOUND ON META" and the sender can
 *    still resolve the key.
 *
 * Meta's own status is authoritative here: a template rejected upstream is
 * recorded as rejected, which is the whole point of syncing.
 */
export async function POST() {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const settings = await loadActiveSettings()
  if (!settings) {
    return NextResponse.json(
      { success: false, message: 'WhatsApp is not configured yet. Save credentials first.' },
      { status: 400 }
    )
  }
  if (connectionTypeOf(settings) !== 'meta_waba') {
    return NextResponse.json(
      { success: false, message: 'Template synchronization is only supported for the Meta WABA connection.' },
      { status: 400 }
    )
  }

  const token = settings?.waba_access_token?.trim()
  const wabaId = settings?.waba_whatsapp_business_id?.trim()
  if (!token || !wabaId) {
    return NextResponse.json(
      { success: false, message: 'Meta WABA Business ID and access token are not configured.' },
      { status: 400 }
    )
  }

  let remote: MetaTemplate[]
  try {
    const response = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${wabaId}/message_templates?limit=1000`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
        cache: 'no-store',
      }
    )
    const raw = await response.text()
    let parsed: { data?: MetaTemplate[] } | null = null
    try {
      parsed = JSON.parse(raw)
    } catch {
      parsed = null
    }
    if (!response.ok) {
      console.error('[whatsapp-templates] Meta sync refused:', response.status, raw.slice(0, 300))
      return NextResponse.json(
        { success: false, message: `Meta rejected the template sync (HTTP ${response.status}).` },
        { status: response.status }
      )
    }
    remote = Array.isArray(parsed?.data) ? parsed!.data! : []
  } catch (error) {
    const err = error as Error
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError'
    return NextResponse.json(
      {
        success: false,
        message: timedOut
          ? 'Meta did not respond to the template sync in time.'
          : `Could not reach Meta: ${err.message}`,
      },
      { status: timedOut ? 504 : 502 }
    )
  }

  const syncedKeys: string[] = []

  for (const template of remote) {
    if (!template?.name) continue
    const bodyComponent = (template.components ?? []).find((c) => c.type === 'BODY')
    const messageText = bodyComponent?.text ?? ''
    if (!messageText) continue

    const templateName = template.name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    const category = template.category || 'UTILITY'
    const status = template.status || 'APPROVED'
    const language = template.language || 'en'

    const existing = await prisma.whatsapp_templates.findFirst({
      where: { template_key: template.name, hospital_id: settings.hospital_id },
      select: { id: true, message_text: true },
    })

    if (!existing) {
      await prisma.whatsapp_templates.create({
        data: {
          hospital_id: settings.hospital_id,
          template_key: template.name,
          template_name: templateName,
          template_category: category,
          message_text: messageText,
          status,
          language,
          is_active: 1,
        },
      })
    } else {
      // A hand-rewritten local body (single braces, no Meta `{{n}}`) is left
      // alone; only its metadata is refreshed from Meta.
      const isCustomised = existing.message_text.includes('{') && !existing.message_text.includes('{{')
      await prisma.whatsapp_templates.update({
        where: { id: existing.id },
        data: {
          template_name: templateName,
          template_category: category,
          ...(isCustomised ? {} : { message_text: messageText }),
          status,
          language,
        },
      })
    }
    syncedKeys.push(template.name)
  }

  // Everything in a Meta category that Meta did not return is now stale —
  // scoped to this tenant so one hospital's sync never flags another's rows.
  const localMetaTemplates = await prisma.whatsapp_templates.findMany({
    where: { hospital_id: settings.hospital_id, template_category: { in: ['UTILITY', 'MARKETING', 'AUTHENTICATION'] } },
    select: { template_key: true, template_category: true },
  })
  const unregistered = localMetaTemplates
    .filter((t) => isMetaCategory(t.template_category) && !syncedKeys.includes(t.template_key))
    .map((t) => t.template_key)

  if (unregistered.length > 0) {
    await prisma.whatsapp_templates.updateMany({
      where: { hospital_id: settings.hospital_id, template_key: { in: unregistered } },
      data: { status: 'NOT_REGISTERED' },
    })
  }

  return NextResponse.json({
    success: true,
    message: `Successfully synced ${syncedKeys.length} templates from Meta WABA!`,
    data: { synced: syncedKeys.length, markedNotRegistered: unregistered.length },
  })
}
