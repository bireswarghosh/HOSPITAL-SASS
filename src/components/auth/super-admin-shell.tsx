'use client'

import type { ReactNode } from 'react'
import {
  ChartColumn,
  Crown,
  Database,
  Settings,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react'
import { AuthThemeToggle, useAuthTheme } from '@/components/auth/auth-theme'
import { useSaasBranding } from '@/hooks/use-saas-branding'
import appstroLogo from '@/assets/appstromed-full.png'

/** Form controls for the warm platform-console theme. */
export const adminFieldClass =
  'h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-10 pe-4 text-sm text-slate-900 ' +
  'shadow-sm placeholder:text-slate-400 transition-all ' +
  'hover:border-slate-300 focus:border-[var(--saas-primary,#ef4444)] focus:bg-white focus:ring-4 focus:ring-[color-mix(in_srgb,var(--saas-primary,#ef4444)_14%,transparent)] focus:outline-none ' +
  'auth-dark:border-white/10 auth-dark:bg-white/[0.06] auth-dark:text-slate-100 ' +
  'auth-dark:placeholder:text-slate-500 auth-dark:shadow-none ' +
  'auth-dark:hover:border-white/20 auth-dark:focus:border-[var(--saas-primary,#ef4444)] ' +
  'auth-dark:focus:bg-white/10'

export const adminLabelClass =
  'text-sm font-medium text-slate-700 auth-dark:text-slate-300'

export const adminButtonClass =
  'group relative h-12 w-full overflow-hidden rounded-xl bg-[var(--saas-primary,#ef4444)] ' +
  'text-base font-semibold text-white shadow-lg shadow-black/20 ' +
  'transition-all duration-300 hover:-translate-y-0.5 hover:brightness-110 ' +
  'active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'

const FEATURES = [
  {
    Icon: ShieldCheck,
    from: 'from-rose-500',
    to: 'to-rose-600',
    title: 'Full Access',
    subtitle: 'System-wide control',
  },
  {
    Icon: Settings,
    from: 'from-orange-500',
    to: 'to-orange-600',
    title: 'Configuration',
    subtitle: 'Global settings',
  },
  {
    Icon: Users,
    from: 'from-rose-500',
    to: 'to-rose-600',
    title: 'User Management',
    subtitle: 'All users & roles',
  },
  {
    Icon: ChartColumn,
    from: 'from-red-500',
    to: 'to-red-600',
    title: 'Analytics',
    subtitle: 'System insights',
  },
]

/**
 * Super-admin shell modelled on the Societify platform console: warm
 * rose/orange hero, "Master Control" headline, privileged-access notice and a
 * glass sign-in card.
 */
export default function SuperAdminShell({
  children,
  footer,
}: {
  children: ReactNode
  footer?: ReactNode
}) {
  const { mode, isDark, setMode } = useAuthTheme()
  const branding = useSaasBranding()

  return (
    <div
      className={`relative flex min-h-screen overflow-hidden bg-[#f5f9ff] auth-dark:bg-slate-950 ${
        isDark ? 'auth-dark' : ''
      }`}
    >
      <Backdrop />

      <AuthThemeToggle mode={mode} isDark={isDark} onChange={setMode} />

      {/* Hero */}
      <div className="relative hidden lg:flex lg:w-[62%]">
        <FloatingIcons />
        <div className="relative z-10 flex w-full flex-col justify-center px-12 py-12 xl:px-20">
          <div className="max-w-2xl">
            <div className="animate-auth-fade-up mb-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-red-500 via-rose-500 to-orange-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-red-500/30">
              <Crown className="h-4 w-4" aria-hidden />
              Super Admin Access
            </div>

            <div
              className="animate-auth-fade-up mb-7 flex items-center"
              style={{ animationDelay: '0.1s' }}
            >
              <div className="relative">
                <div className="absolute -inset-3 rounded-3xl bg-gradient-to-br from-rose-400/35 via-orange-300/25 to-rose-400/35 blur-xl auth-dark:from-rose-500/25 auth-dark:via-orange-500/15 auth-dark:to-rose-500/25" />
                <div className="relative rounded-2xl auth-dark:bg-white/95 auth-dark:px-5 auth-dark:py-3 auth-dark:shadow-xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={branding.logoPath ?? appstroLogo.src}
                    alt={branding.appName}
                    className="h-16 w-auto max-w-[340px] object-contain sm:h-20"
                  />
                </div>
              </div>
            </div>

            <div
              className="animate-auth-fade-up"
              style={{ animationDelay: '0.2s' }}
            >
              <h1 className="mb-6 text-5xl leading-[1.05] font-bold tracking-tight text-slate-900 auth-dark:text-white xl:text-[3.6rem]">
                Master Control
                <br />
                <span className="auth-shimmer bg-gradient-to-r from-red-500 via-rose-500 to-orange-500 bg-[length:200%_auto] bg-clip-text text-transparent auth-dark:from-rose-400 auth-dark:via-orange-400 auth-dark:to-rose-400">
                  Dashboard
                </span>
              </h1>
            </div>

            <p
              className="animate-auth-fade-up mb-9 max-w-lg text-lg leading-relaxed text-slate-600 auth-dark:text-slate-300"
              style={{ animationDelay: '0.35s' }}
            >
              Administrator portal for complete system control. Manage hospitals,
              users, permissions and global settings with full authority.
            </p>

            <div
              className="animate-auth-fade-up grid grid-cols-2 gap-4"
              style={{ animationDelay: '0.55s' }}
            >
              {FEATURES.map((feature) => (
                <FeatureCard key={feature.title} {...feature} />
              ))}
            </div>

            <div
              className="animate-auth-fade-up mt-6 flex items-start gap-2.5 rounded-xl border border-red-200 bg-white/50 px-4 py-3.5 text-sm text-slate-700 backdrop-blur-sm auth-dark:border-red-500/20 auth-dark:bg-white/5 auth-dark:text-slate-300"
              style={{ animationDelay: '0.8s' }}
            >
              <Zap className="mt-0.5 h-4 w-4 shrink-0 text-red-700 auth-dark:text-red-400" aria-hidden />
              <span>
                <span className="font-semibold">Privileged Access:</span> This
                portal is for authorized system administrators only.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Form column */}
      <div className="relative flex min-w-0 flex-1 items-center justify-center overflow-y-auto px-6 pb-8 pt-20 lg:w-[38%] lg:p-10">
        <div className="relative w-full min-w-0 max-w-[420px]">
          <div className="mb-7 flex items-center justify-center lg:hidden">
            <div className="inline-flex items-center justify-center rounded-2xl auth-dark:bg-white/95 auth-dark:px-4 auth-dark:py-2.5 auth-dark:shadow-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.logoPath ?? appstroLogo.src}
                alt={branding.appName}
                className="h-12 w-auto max-w-[260px] object-contain sm:h-14"
              />
            </div>
          </div>

          <div className="auth-card-glow relative rounded-[28px] p-px">
            <div className="auth-glass relative overflow-hidden rounded-[27px] border border-white/70 bg-white/85 p-7 shadow-[0_30px_80px_-24px_rgba(239,68,68,0.35)] backdrop-blur-2xl auth-dark:border-white/10 auth-dark:bg-slate-900/55 auth-dark:shadow-[0_30px_90px_-24px_rgba(0,0,0,0.8)] sm:p-8">
              <div
                aria-hidden
                className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-orange-400/80 to-transparent"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -end-16 -top-16 h-40 w-40 rounded-full bg-orange-300/20 blur-3xl auth-dark:bg-orange-400/10"
              />
              <span aria-hidden className="auth-sheen" />
              <div className="relative">{children}</div>

              <div className="relative mt-8 border-t border-slate-200/70 pt-5 text-center text-[11px] text-slate-400 auth-dark:border-white/10 auth-dark:text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-red-500 auth-dark:text-red-400" aria-hidden />
                  Enterprise-grade security · Administrator access only
                </span>
              </div>
            </div>
          </div>

          {footer ? (
            <div className="mt-6 text-center text-sm text-slate-500 auth-dark:text-slate-400">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function Backdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-rose-50 via-orange-50 to-rose-50 auth-dark:from-slate-950 auth-dark:via-rose-950 auth-dark:to-orange-950" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_12%,rgba(249,115,22,0.16),transparent_38%),radial-gradient(circle_at_78%_82%,rgba(239,68,68,0.16),transparent_40%),radial-gradient(circle_at_58%_28%,rgba(244,63,94,0.14),transparent_36%)] auth-dark:bg-[radial-gradient(circle_at_18%_12%,rgba(249,115,22,0.22),transparent_40%),radial-gradient(circle_at_78%_82%,rgba(239,68,68,0.2),transparent_42%),radial-gradient(circle_at_58%_28%,rgba(244,63,94,0.16),transparent_38%)]" />
      <div className="auth-grid absolute inset-0 opacity-60 auth-dark:opacity-30" />

      <div className="animate-auth-pulse absolute start-[-8%] top-[-10%] h-[34rem] w-[34rem] rounded-full bg-orange-300/35 blur-3xl auth-dark:bg-orange-500/20" />
      <div
        className="animate-auth-pulse absolute start-[42%] top-[18%] h-96 w-96 rounded-full bg-orange-300/30 blur-3xl auth-dark:bg-orange-500/20"
        style={{ animationDelay: '1s' }}
      />
      <div
        className="animate-auth-pulse absolute start-[22%] bottom-[8%] h-80 w-80 rounded-full bg-rose-300/30 blur-3xl auth-dark:bg-rose-500/20"
        style={{ animationDelay: '2s' }}
      />
      <div
        className="animate-auth-pulse absolute end-[-6%] bottom-[-12%] h-[30rem] w-[30rem] rounded-full bg-orange-300/30 blur-3xl auth-dark:bg-orange-500/20"
        style={{ animationDelay: '3s' }}
      />
      <div className="absolute inset-0 bg-white/10 auth-dark:bg-black/10" />
    </div>
  )
}

function FloatingIcons() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div
        className="animate-auth-float absolute start-6 top-10"
        style={{ animationDelay: '0s' }}
      >
        <div className="flex h-16 w-16 rotate-12 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(239,68,68,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <ShieldCheck className="h-8 w-8 text-rose-600 auth-dark:text-red-400" />
        </div>
      </div>
      <div
        className="animate-auth-float absolute end-20 top-40"
        style={{ animationDelay: '1s' }}
      >
        <div className="flex h-20 w-20 -rotate-12 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(244,63,94,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <Settings className="h-10 w-10 text-red-700 auth-dark:text-red-400" />
        </div>
      </div>
      <div
        className="animate-auth-float absolute start-4 top-[66%]"
        style={{ animationDelay: '2s' }}
      >
        <div className="flex h-14 w-14 rotate-6 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(251,113,133,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <Database className="h-7 w-7 text-rose-600 auth-dark:text-rose-400" />
        </div>
      </div>
      <div
        className="animate-auth-float absolute end-6 top-[62%]"
        style={{ animationDelay: '3s' }}
      >
        <div className="flex h-[4.5rem] w-[4.5rem] -rotate-6 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(239,68,68,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <ChartColumn className="h-9 w-9 text-red-700 auth-dark:text-red-400" />
        </div>
      </div>
      <div
        className="animate-auth-float absolute end-8 top-[54%]"
        style={{ animationDelay: '1.5s' }}
      >
        <div className="flex h-12 w-12 rotate-45 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(239,68,68,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <Crown className="h-6 w-6 text-rose-600 auth-dark:text-red-400" />
        </div>
      </div>
      <div
        className="animate-auth-float absolute end-1/3 top-1/3"
        style={{ animationDelay: '2.5s' }}
      >
        <div className="flex h-16 w-16 -rotate-12 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(244,63,94,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <Users className="h-8 w-8 text-red-700 auth-dark:text-red-400" />
        </div>
      </div>
    </div>
  )
}

function FeatureCard({
  Icon,
  from,
  to,
  title,
  subtitle,
}: {
  Icon: typeof ShieldCheck
  from: string
  to: string
  title: string
  subtitle: string
}) {
  return (
    <div className="group transform rounded-2xl border border-white/70 bg-white/55 px-5 py-4 shadow-[0_12px_32px_-18px_rgba(15,23,42,0.35)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-white hover:bg-white/85 hover:shadow-[0_20px_44px_-18px_rgba(15,23,42,0.4)] auth-dark:border-white/10 auth-dark:bg-white/[0.06] auth-dark:hover:border-white/20 auth-dark:hover:bg-white/10">
      <div className="flex items-center gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${from} ${to} shadow-md transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110`}
        >
          <Icon className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-800 auth-dark:text-slate-100">
            {title}
          </h3>
          <p className="truncate text-xs text-slate-600 auth-dark:text-slate-400">
            {subtitle}
          </p>
        </div>
      </div>
    </div>
  )
}
