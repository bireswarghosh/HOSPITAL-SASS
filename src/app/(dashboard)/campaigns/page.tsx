import type { Metadata } from 'next'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import WhatsAppBroadcast from '@/components/whatsapp-broadcast/whatsapp-broadcast'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'WhatsApp Broadcast',
  description: 'Patient broadcast across camping leads, OPD, indoor and lab-case audiences',
}

/**
 * Patient WhatsApp broadcast.
 *
 * Legacy exposes this screen at **two** routes - `/whatsapp-broadcast` and
 * `/campaigns` (`App.jsx` mounts the same component twice) - and the marketing
 * sidebar links to the second one. This is the `/campaigns` alias so old links
 * and bookmarks keep working.
 */
export default async function CampaignsPage() {
  const session = await getSession()
  if (!session) return null

  const access = await getWhatsAppSettingsAccess()
  const tenant = await getTenant()

  if (!access?.canRead || !tenant) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-12 text-center">
        <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
          <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 px-6 py-8 text-white">
            <h1 className="text-lg font-black tracking-tight">WhatsApp Broadcast</h1>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-slate-300">
              {tenant
                ? 'You do not have permission to send broadcasts. Ask an administrator for the User Management permission.'
                : 'No hospital is bound to this session.'}
            </p>
          </div>
        </div>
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
        Broadcasts reach real handsets and are disabled until WHATSAPP_SEND_ENABLED=true.
      </p>
    </>
  )
}
