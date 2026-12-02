import type { Metadata } from 'next'
import { Lock, MessageCircle, Sparkles } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { toSettingsView } from '@/lib/whatsapp-settings'
import { getPublicWhatsAppConfig } from '@/lib/saas-whatsapp'
import WhatsAppSettingsClient from '@/components/whatsapp-settings-client'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'WhatsApp API Settings',
  description: 'Gateway credentials, message templates, and outbound message logs',
}

/**
 * WhatsApp API Settings.
 *
 * Ported from legacy `pages/WhatsAppSettings.jsx`, which sat behind
 * `AdminOnlyRoute` and rendered four tabs. This route takes precedence over the
 * `(dashboard)/[...slug]` placeholder for the same reason Hospital Settings
 * does: `/whatsapp-settings` already has a sidebar entry
 * (`permission: 'userManagement'`), so a catch-all placeholder would show
 * "coming soon" for a screen that now exists.
 *
 * The permission check runs here and in every endpoint through
 * `getWhatsAppSettingsAccess`, so the screen can never appear to a user whose
 * API calls would be refused. The credentials themselves are read for the
 * banner and the secret badges only, and are passed through
 * `toSettingsView`, which reduces `api_key` and `waba_access_token` to
 * booleans - the raw row is never serialised to the browser.
 */
export default async function WhatsAppSettingsPage() {
  const session = await getSession()
  if (!session) return null

  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-12 text-center">
        <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
          <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 px-6 py-8 text-white">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
              <Lock className="h-6 w-6 text-amber-300" />
            </span>
            <h1 className="mt-4 text-lg font-black tracking-tight">WhatsApp Settings</h1>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-slate-300">
              You do not have permission to view the WhatsApp settings. Ask an administrator for the
              User Management permission.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const tenant = await getTenant()
  if (!tenant) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-12 text-center">
        <p className="text-[13px] text-slate-500">No hospital is bound to this session.</p>
      </div>
    )
  }

  // Tenant-scoped since migration 0009: this row holds the gateway API key, so
  // an unfiltered read would show one hospital's credentials in another's
  // settings screen.
  const row = await prisma.whatsapp_settings.findFirst({
    where: { hospital_id: tenant.hospitalId },
    orderBy: { id: 'asc' },
  })

  // Shared platform config (Embedded Signup ids + allowed methods). Served
  // without secrets, so it is safe to serialise to the hospital browser.
  const platform = await getPublicWhatsAppConfig()

  return (
    <div className="space-y-5">
      <WhatsAppSettingsClient
        initialSettings={toSettingsView(row)}
        canEdit={access.canEdit}
        authError={null}
        platform={platform}
      />

      <p className="flex items-center justify-center gap-2 text-[12px] text-slate-400">
        <MessageCircle className="h-3.5 w-3.5" />
        Templates are shared by every WhatsApp message in the system.
        <Sparkles className="h-3 w-3" />
      </p>
    </div>
  )
}
