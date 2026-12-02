import type { Metadata } from 'next'
import { Building2, Eye, Images, Lock, PencilLine, Printer, Sparkles } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getHospitalSettingsAccess } from '@/lib/user-admin-access'
import {
  FIRST_SETTINGS_ORDER,
  listLogoAssets,
  toHospitalSettings,
} from '@/lib/hospital-settings'
import HospitalSettingsClient from '@/components/hospital-settings-client'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Hospital Settings',
  description: 'Print header, contact details, and branding assets',
}

const SELECT = {
  id: true,
  hospitalName: true,
  address: true,
  phone: true,
  email: true,
  website: true,
  logoTimestamp: true,
  updatedAt: true,
} as const

/**
 * Hospital Settings.
 *
 * Served as a real page so it takes precedence over the `(dashboard)/[...slug]`
 * "module coming soon" placeholder. The permission check happens here and in the
 * two endpoints from the same helper, so the screen can never appear to a user
 * the API would refuse.
 */
export default async function HospitalSettingsPage() {
  const session = await getSession()
  if (!session) return null

  const access = await getHospitalSettingsAccess()
  if (!access?.canRead) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-12 text-center">
        <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-8 text-white">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
              <Lock className="h-6 w-6 text-amber-300" />
            </span>
            <h1 className="mt-4 text-lg font-black tracking-tight">Hospital Settings</h1>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-slate-300">
              You do not have permission to view the hospital settings. Ask an
              administrator for the User Management permission.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const row = await prisma.hospital_settings.findFirst({
    orderBy: FIRST_SETTINGS_ORDER,
    select: SELECT,
  })

  const logos = listLogoAssets()

  return (
    <div className="space-y-5">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-teal-500/30" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-cyan-400/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow-lg shadow-emerald-500/40">
                <Building2 className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 ring-4 ring-[#070a16]">
                <Sparkles className="h-2.5 w-2.5 text-emerald-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-emerald-300">
                <Printer className="h-3.5 w-3.5" /> Brand and print identity
              </p>
              <h1 className="mt-1.5 truncate text-2xl font-black tracking-tight sm:text-[28px]">
                {row?.hospitalName || (
                  <>
                    Hospital{' '}
                    <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                      Settings
                    </span>
                  </>
                )}
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                Configure print headings, contact details, and refresh dashboard
                and print branding assets — live preview included.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur">
              <Printer className="h-4 w-4 text-emerald-300" />
              <div className="leading-none">
                <p className="text-sm font-black tabular-nums">5</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  header fields
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur">
              <Images className="h-4 w-4 text-cyan-300" />
              <div className="leading-none">
                <p className="text-sm font-black tabular-nums">{logos.length}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  brand assets
                </p>
              </div>
            </div>
            {access.canEdit ? (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-3.5 py-2.5 backdrop-blur">
                <PencilLine className="h-4 w-4 text-emerald-300" />
                <p className="text-xs font-black uppercase tracking-wider text-emerald-200">
                  Can edit
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-2xl border border-sky-400/20 bg-sky-400/10 px-3.5 py-2.5 backdrop-blur">
                <Eye className="h-4 w-4 text-sky-300" />
                <p className="text-xs font-black uppercase tracking-wider text-sky-200">
                  View only
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <HospitalSettingsClient
        initialSettings={row ? toHospitalSettings(row) : null}
        logos={logos}
        canEdit={access.canEdit}
        authError={null}
      />
    </div>
  )
}
