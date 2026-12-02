import type { Metadata } from 'next'
import Link from 'next/link'
import { Lock, MessageCircle } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import WhatsAppMarketingClient from '@/components/whatsapp-marketing-client'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'WhatsApp',
  description: 'Hospital WhatsApp inbox and Meta template library',
}

/**
 * Marketing → WhatsApp.
 *
 * Two tabs, both reading the tenant's own rows only:
 * - Inbox: outbound sends plus webhook-received patient messages
 *   (`whatsapp_logs` with `direction`), with reply via the existing
 *   server-side send endpoint.
 * - Templates: the tenant's Meta template library with Sync from Meta.
 *
 * Gated on the same `userManagement` grant as WhatsApp Settings, so the
 * screen can never appear to a user whose API calls would be refused. The
 * connection itself still lives in WhatsApp Settings — this page links there
 * when the tenant has no working credentials.
 */
export default async function WhatsAppMarketingPage() {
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
            <h1 className="mt-4 text-lg font-black tracking-tight">WhatsApp</h1>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-slate-300">
              You do not have permission to view WhatsApp. Ask an administrator for the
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

  const settings = await prisma.whatsapp_settings.findFirst({
    where: { hospital_id: tenant.hospitalId },
    orderBy: { id: 'asc' },
  })
  const isMeta = settings?.connection_type === 'meta_waba'
  const connected = isMeta
    ? Boolean(settings?.waba_phone_number_id && settings?.waba_access_token)
    : Boolean(settings?.phone_id && settings?.api_key)

  return (
    <div className="space-y-5">
      <WhatsAppMarketingClient
        canEdit={access.canEdit}
        connected={connected}
        connectionLabel={isMeta ? 'Meta WABA' : 'QR Gateway'}
      />

      {!connected ? (
        <p className="flex items-center justify-center gap-2 text-[12px] text-slate-400">
          <MessageCircle className="h-3.5 w-3.5" />
          WhatsApp is not connected yet —
          <Link href="/whatsapp-settings" className="font-bold text-emerald-600 hover:underline">
            connect it in WhatsApp Settings
          </Link>
        </p>
      ) : null}
    </div>
  )
}
