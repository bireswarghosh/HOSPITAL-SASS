'use client'

import type { ReactNode } from 'react'
import {
  Activity,
  Bell,
  Building2,
  HeartPulse,
  Microscope,
  Pill,
  ShieldCheck,
  Stethoscope,
  Syringe,
  TrendingUp,
  Users,
} from 'lucide-react'
import { AuthThemeToggle, useAuthTheme } from '@/components/auth/auth-theme'
import { useSaasBranding } from '@/hooks/use-saas-branding'
import appstroLogo from '@/assets/appstromed-full.png'

export type AuthView = 'signin' | 'register' | 'forgot'

/** Input styling for the platform console (`/saas-admin/login`), which keeps
 *  its dark glass look. The hospital sign-in screen uses `authFieldClass`. */
export const fieldClass =
  'w-full rounded-lg border border-white/15 bg-white/10 px-4 py-3.5 text-sm text-white ' +
  'placeholder:text-slate-300/70 transition-all ' +
  'focus:border-accent/60 focus:bg-white/[0.14] focus:ring-1 focus:ring-accent/50 focus:outline-none'

export const primaryButtonClass =
  'w-full rounded-lg bg-accent py-3.5 text-sm font-semibold text-slate-950 ' +
  'shadow-[0_4px_16px_rgba(220,38,38,0.32)] transition-colors hover:bg-accent-strong ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

/** Light/dark form controls used by the hospital sign-in screen. */
export const authFieldClass =
  'h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-10 pe-4 text-sm text-slate-900 ' +
  'shadow-sm placeholder:text-slate-400 transition-all ' +
  'hover:border-slate-300 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 focus:outline-none ' +
  'auth-dark:border-white/10 auth-dark:bg-white/[0.06] auth-dark:text-slate-100 ' +
  'auth-dark:placeholder:text-slate-500 auth-dark:shadow-none ' +
  'auth-dark:hover:border-white/20 auth-dark:focus:border-emerald-400/70 ' +
  'auth-dark:focus:bg-white/10 auth-dark:focus:ring-emerald-400/10'

export const authLabelClass =
  'text-sm font-medium text-slate-700 auth-dark:text-slate-300'

export const authButtonClass =
  'group relative h-12 w-full overflow-hidden rounded-xl bg-gradient-to-r from-emerald-500 via-emerald-500 to-teal-500 ' +
  'text-base font-semibold text-white shadow-[0_12px_30px_-8px_rgba(16,185,129,0.75)] ' +
  'transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-10px_rgba(16,185,129,0.85)] ' +
  'active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'

const FEATURES = [
  {
    Icon: Users,
    from: 'from-cyan-500',
    to: 'to-cyan-600',
    title: 'Multi-Hospital',
    subtitle: 'Manage every facility',
  },
  {
    Icon: ShieldCheck,
    from: 'from-sky-500',
    to: 'to-sky-600',
    title: 'Secure & Safe',
    subtitle: 'Enterprise-grade security',
  },
  {
    Icon: Bell,
    from: 'from-teal-500',
    to: 'to-teal-600',
    title: 'Smart Alerts',
    subtitle: 'Real-time notifications',
  },
  {
    Icon: TrendingUp,
    from: 'from-emerald-500',
    to: 'to-emerald-600',
    title: 'Analytics',
    subtitle: 'Comprehensive reports',
  },
]

const STATS = [
  { value: '500+', label: 'Hospitals' },
  { value: '1M+', label: 'Patients served' },
  { value: '99.9%', label: 'Uptime' },
]

/**
 * The split sign-in shell: an animated sky/cyan/teal hero on the left and the
 * form card on the right, with a Light/Dark/Auto switcher and medical-themed
 * floating glass tiles.
 */
export default function AuthShell({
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
      className={`relative flex min-h-screen overflow-hidden bg-[#f4fbfb] auth-dark:bg-slate-950 ${
        isDark ? 'auth-dark' : ''
      }`}
    >
      <Backdrop />

      <AuthThemeToggle mode={mode} isDark={isDark} onChange={setMode} />

      {/* Hero */}
      <div className="relative hidden lg:flex lg:w-[62%]">
        <FloatingIcons />
        <EcgLine />
        <div className="relative z-10 flex w-full flex-col justify-center px-12 py-12 xl:px-20">
          <div className="max-w-2xl">
            <div className="animate-auth-fade-up mb-7 inline-flex items-center gap-2.5 rounded-full border border-emerald-200/80 bg-white/60 px-4 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-emerald-700 uppercase shadow-sm backdrop-blur-md auth-dark:border-emerald-400/25 auth-dark:bg-emerald-400/10 auth-dark:text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500 auth-dark:bg-emerald-400" />
              </span>
              Trusted by 500+ hospitals
            </div>

            <div
              className="animate-auth-fade-up relative mb-8 inline-flex items-center justify-start"
              style={{ animationDelay: '0.1s' }}
            >
              <div className="absolute -inset-3 rounded-3xl bg-gradient-to-br from-sky-400/35 via-cyan-300/25 to-emerald-400/35 blur-xl auth-dark:from-sky-500/25 auth-dark:via-cyan-500/15 auth-dark:to-emerald-500/25" />
              <div className="relative rounded-2xl auth-dark:bg-white/95 auth-dark:px-5 auth-dark:py-3 auth-dark:shadow-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={branding.logoPath ?? appstroLogo.src}
                  alt={branding.appName}
                  className="h-16 w-auto max-w-[360px] object-contain sm:h-20"
                />
              </div>
            </div>

            <div
              className="animate-auth-fade-up"
              style={{ animationDelay: '0.2s' }}
            >
              <h1 className="mb-6 text-5xl leading-[1.05] font-bold tracking-tight text-slate-900 auth-dark:text-white xl:text-[3.6rem]">
                Transform Your
                <br />
                <span className="auth-shimmer bg-gradient-to-r from-sky-600 via-cyan-500 to-emerald-500 bg-[length:200%_auto] bg-clip-text text-transparent auth-dark:from-sky-400 auth-dark:via-cyan-400 auth-dark:to-emerald-400">
                  Patient Care
                </span>
              </h1>
            </div>

            <p
              className="animate-auth-fade-up mb-8 max-w-lg text-lg leading-relaxed text-slate-600 auth-dark:text-slate-300"
              style={{ animationDelay: '0.35s' }}
            >
              One platform for registrations, billing, patient records and
              hospital operations — built for modern healthcare teams.
            </p>

            <div
              className="animate-auth-fade-up mb-10 grid grid-cols-3 divide-x divide-slate-300/60 auth-dark:divide-white/10"
              style={{ animationDelay: '0.45s' }}
            >
              {STATS.map((stat) => (
                <div key={stat.label} className="px-5 first:ps-0 last:pe-0">
                  <p className="bg-gradient-to-br from-slate-800 to-slate-500 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent auth-dark:from-white auth-dark:to-slate-400">
                    {stat.value}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-500 auth-dark:text-slate-400">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>

            <div
              className="animate-auth-fade-up grid grid-cols-2 gap-4"
              style={{ animationDelay: '0.55s' }}
            >
              {FEATURES.map((feature) => (
                <FeatureCard key={feature.title} {...feature} />
              ))}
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
            <div className="auth-glass relative overflow-hidden rounded-[27px] border border-white/70 bg-white/85 p-7 shadow-[0_30px_80px_-24px_rgba(2,132,199,0.45)] backdrop-blur-2xl auth-dark:border-white/10 auth-dark:bg-slate-900/55 auth-dark:shadow-[0_30px_90px_-24px_rgba(0,0,0,0.8)] sm:p-8">
              <div
                aria-hidden
                className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/80 to-transparent"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -end-16 -top-16 h-40 w-40 rounded-full bg-emerald-300/20 blur-3xl auth-dark:bg-emerald-400/10"
              />
              <span aria-hidden className="auth-sheen" />
              <div className="relative">{children}</div>
            </div>
          </div>

          {footer ? (
            <div className="mt-6 text-center text-sm text-slate-500 auth-dark:text-slate-400">
              {footer}
            </div>
          ) : null}

          <div className="mt-6 border-t border-slate-200/70 pt-6 text-center text-xs text-slate-400 auth-dark:border-white/10 auth-dark:text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 auth-dark:text-emerald-400" aria-hidden />
              Protected by enterprise-grade security
            </span>
          </div>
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
      <div className="absolute inset-0 bg-gradient-to-br from-sky-50 via-cyan-50 to-teal-50 auth-dark:from-slate-950 auth-dark:via-sky-950 auth-dark:to-cyan-950" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_12%,rgba(14,165,233,0.18),transparent_38%),radial-gradient(circle_at_78%_82%,rgba(16,185,129,0.16),transparent_40%),radial-gradient(circle_at_58%_28%,rgba(6,182,212,0.12),transparent_36%)] auth-dark:bg-[radial-gradient(circle_at_18%_12%,rgba(14,165,233,0.22),transparent_40%),radial-gradient(circle_at_78%_82%,rgba(16,185,129,0.18),transparent_42%),radial-gradient(circle_at_58%_28%,rgba(6,182,212,0.16),transparent_38%)]" />
      <div className="auth-grid absolute inset-0 opacity-60 auth-dark:opacity-30" />

      <div className="animate-auth-pulse absolute start-[-8%] top-[-10%] h-[34rem] w-[34rem] rounded-full bg-cyan-300/35 blur-3xl auth-dark:bg-cyan-500/20" />
      <div
        className="animate-auth-pulse absolute start-[42%] top-[18%] h-96 w-96 rounded-full bg-sky-300/30 blur-3xl auth-dark:bg-sky-500/20"
        style={{ animationDelay: '1s' }}
      />
      <div
        className="animate-auth-pulse absolute start-[22%] bottom-[8%] h-80 w-80 rounded-full bg-teal-300/30 blur-3xl auth-dark:bg-teal-500/20"
        style={{ animationDelay: '2s' }}
      />
      <div
        className="animate-auth-pulse absolute end-[-6%] bottom-[-12%] h-[30rem] w-[30rem] rounded-full bg-emerald-300/30 blur-3xl auth-dark:bg-emerald-500/20"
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
        <div className="flex h-16 w-16 rotate-12 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(8,145,178,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <Stethoscope className="h-8 w-8 text-cyan-600 auth-dark:text-cyan-400" />
        </div>
      </div>
      <div
        className="animate-auth-float absolute end-20 top-40"
        style={{ animationDelay: '1s' }}
      >
        <div className="flex h-20 w-20 -rotate-12 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(2,132,199,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <HeartPulse className="h-10 w-10 text-sky-600 auth-dark:text-sky-400" />
        </div>
      </div>
      <div
        className="animate-auth-float absolute start-4 top-[66%]"
        style={{ animationDelay: '2s' }}
      >
        <div className="flex h-14 w-14 rotate-6 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(13,148,136,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <Pill className="h-7 w-7 text-teal-600 auth-dark:text-teal-400" />
        </div>
      </div>
      <div
        className="animate-auth-float absolute end-6 top-[62%]"
        style={{ animationDelay: '3s' }}
      >
        <div className="flex h-[4.5rem] w-[4.5rem] -rotate-6 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(5,150,105,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <Syringe className="h-9 w-9 text-emerald-600 auth-dark:text-emerald-400" />
        </div>
      </div>
      <div
        className="animate-auth-float absolute end-8 top-[54%]"
        style={{ animationDelay: '1.5s' }}
      >
        <div className="flex h-12 w-12 rotate-45 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(202,138,4,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <Microscope className="h-6 w-6 text-yellow-600 auth-dark:text-yellow-400" />
        </div>
      </div>
      <div
        className="animate-auth-float absolute end-1/3 top-1/3"
        style={{ animationDelay: '2.5s' }}
      >
        <div className="flex h-16 w-16 -rotate-12 items-center justify-center rounded-2xl border border-white/60 bg-white/55 shadow-[0_18px_40px_-16px_rgba(234,88,12,0.5)] backdrop-blur-md auth-dark:border-white/10 auth-dark:bg-white/[0.08]">
          <Activity className="h-8 w-8 text-orange-600 auth-dark:text-orange-400" />
        </div>
      </div>
    </div>
  )
}

function EcgLine() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1200 160"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-[4%] h-24 w-full opacity-60 auth-dark:opacity-50"
      fill="none"
    >
      <defs>
        <linearGradient id="auth-ecg-gradient" x1="0" y1="0" x2="1200" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0ea5e9" stopOpacity="0" />
          <stop offset="0.2" stopColor="#06b6d4" stopOpacity="0.55" />
          <stop offset="0.55" stopColor="#14b8a6" stopOpacity="0.7" />
          <stop offset="0.85" stopColor="#10b981" stopOpacity="0.55" />
          <stop offset="1" stopColor="#10b981" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        className="auth-ecg"
        d="M0 96 H210 l18 -26 16 62 18 -46 14 16 12 4 H470 l20 -62 22 118 18 -78 14 26 10 4 H790 l18 -40 18 76 16 -50 12 18 10 4 H1200"
        stroke="url(#auth-ecg-gradient)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function FeatureCard({
  Icon,
  from,
  to,
  title,
  subtitle,
}: {
  Icon: typeof Building2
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
