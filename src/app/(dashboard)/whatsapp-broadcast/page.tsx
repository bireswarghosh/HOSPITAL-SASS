import type { Metadata } from 'next'
import { Lock, Radio } from 'lucide-react'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import WhatsAppBroadcast from '@/components/whatsapp-broadcast/whatsapp-broadcast'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'WhatsApp Broadcast',
  description: 'Festival scheduler, campaign wizard, and patient audience broadcast',
}

/**
 * WhatsApp Broadcast (patients).
 *
 * Gated on the same `userManagement` key as WhatsApp Settings, and every
 * endpoint it calls re-checks that access server-side, so the screen can never
 * appear to a user whose API calls would be refused.
 */
export default async function WhatsAppBroadcastPage() {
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
            <h1 className="mt-4 text-lg font-black tracking-tight">WhatsApp Broadcast</h1>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-slate-300">
              You do not have permission to send broadcasts. Ask an administrator for the User
              Management permission.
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

  return (
    <>
      <WhatsAppBroadcast
        user={{ name: session.userName }}
        hospital={{ id: tenant.hospitalId, name: tenant.name }}
      />
      <p className="mt-4 flex items-center justify-center gap-2 text-[12px] text-slate-400">
        <Radio className="h-3.5 w-3.5" />
        Broadcasts reach real handsets and are disabled until WHATSAPP_SEND_ENABLED=true.
      </p>
    </>
  )
}
