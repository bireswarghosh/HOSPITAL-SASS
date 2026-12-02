import Link from 'next/link'
import {
  Activity,
  ArrowRight,
  BedDouble,
  ClipboardList,
  CreditCard,
  HeartPulse,
  Microscope,
  NotepadText,
  Stethoscope,
  UserRound,
  Waypoints,
  Zap,
} from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { verifySession } from '@/lib/dal'
import AdminTheme from './theme-toolbar'

const stats = [
  {
    label: 'Patient Registrations',
    icon: UserRound,
    ring: 'from-sky-400 to-blue-600',
    bars: [46, 70, 55, 88, 62, 95, 74, 58, 82, 66],
    caption: 'Total registered patients',
  },
  {
    label: 'Diagnostic Cases',
    icon: Microscope,
    ring: 'from-violet-500 to-fuchsia-500',
    bars: [60, 42, 78, 54, 90, 66, 48, 86, 70, 58],
    caption: 'Lab case entries created',
  },
  {
    label: 'Money Receipts',
    icon: CreditCard,
    ring: 'from-emerald-400 to-teal-500',
    bars: [52, 84, 60, 46, 88, 72, 56, 94, 68, 50],
    caption: 'Receipts on the ledger',
  },
  {
    label: 'Active Doctors',
    icon: Stethoscope,
    ring: 'from-amber-400 to-orange-500',
    bars: [38, 58, 44, 70, 50, 82, 64, 48, 76, 60],
    caption: 'Physicians on duty roster',
  },
]

const modules = [
  {
    title: 'OPD Dashboard',
    href: '/OpdDashboard',
    icon: Stethoscope,
    gradient: 'from-sky-400 to-blue-600',
    glow: 'rgba(56,189,248,0.25)',
    description: 'Outdoor visits, registrations and billing workflows.',
  },
  {
    title: 'IPD Dashboard',
    href: '/IpdDashboard',
    icon: BedDouble,
    gradient: 'from-violet-500 to-indigo-600',
    glow: 'rgba(129,140,248,0.25)',
    description: 'Indoor admissions, bed status and discharge flow.',
  },
  {
    title: 'Diagnostic Dashboard',
    href: '/DiagnosticDashboard',
    icon: Microscope,
    gradient: 'from-fuchsia-500 to-pink-600',
    glow: 'rgba(232,121,249,0.25)',
    description: 'Lab cases, test management and money receipts.',
  },
]

const quickActions = [
  { label: 'Visit Entry', href: '/visit_entry', icon: NotepadText },
  { label: 'Case Entry', href: '/CaseEntry', icon: ClipboardList },
  { label: 'Money Receipt', href: '/MoneyReceipt', icon: CreditCard },
  { label: 'Patient Registration', href: '/visit_entry', icon: UserRound },
]

const moduleMap = [
  { label: 'OPD Visits', href: '/table-data' },
  { label: 'Patient Registration', href: '/PatientRegistrationList' },
  { label: 'Case List', href: '/CaseList' },
  { label: 'Money Receipts', href: '/MoneyReceipt' },
  { label: 'User Management', href: '/user-management' },
  { label: 'Access Control', href: '/access-control' },
  { label: 'Activity Log', href: '/activity-log' },
  { label: 'Hospital Settings', href: '/hospital-settings' },
]

function greet() {
  const h = new Date().getHours()
  if (h < 5) return 'burning the midnight oil'
  if (h < 12) return 'morning'
  if (h < 17) return 'afternoon'
  if (h < 21) return 'evening'
  return 'night'
}

export default async function AdminHomePage() {
  const session = await verifySession()
  if (!session) return null

  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  let counts: number[] = [0, 0, 0, 0]
  try {
    const [registrations, cases, receipts, doctors] = await Promise.all([
      prisma.patientregistration.count({ where: { hospital_id: hospitalId } }),
      prisma.case01.count({ where: { hospital_id: hospitalId } }),
      prisma.moneyreceipt01.count({ where: { hospital_id: hospitalId } }),
      prisma.doctormaster.count({
        where: { hospital_id: hospitalId, Status: { not: 'off' } },
      }),
    ])
    counts = [registrations, cases, receipts, doctors]
  } catch {
    // keep zeros if a model changed
  }

  const statPanels = stats.map((s, i) => {
    const Icon = s.icon
    const value = counts[i]
    return (
      <div
        key={s.label}
        className="glass shine hover-rise rise-in group rounded-3xl p-5"
        style={{ animationDelay: `${i * 70}ms` }}
      >
        <div className="flex items-center justify-between">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${s.ring} text-white shadow-lg`}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="flex h-7 items-end gap-[3px]">
            {s.bars.map((h, j) => (
              <span
                key={j}
                className={`bar-rise w-[4px] rounded-full bg-gradient-to-t ${s.ring} opacity-70`}
                style={{
                  height: `${Math.round(h * 0.8)}px`,
                  animationDelay: `${200 + i * 90 + j * 45}ms`,
                }}
              />
            ))}
          </div>
        </div>
        <p className="dc-mut mt-4 text-[11px] font-semibold uppercase tracking-[0.18em]">
          {s.label}
        </p>
        <p className="dc-fg mt-1 text-3xl font-bold tabular-nums tracking-tight">
          {value.toLocaleString()}
        </p>
        <p className="dc-dim mt-1 text-xs">{s.caption}</p>
      </div>
    )
  })

  return (
    <AdminTheme className="relative -m-4 min-h-[calc(100vh-4rem)] overflow-hidden dc-bg dc-fg lg:-m-6">
      {/* Ambient backdrop */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="grid-bg absolute inset-0" />
        <div className="orb right-[-6%] top-[-12%] h-[26rem] w-[26rem] bg-cyan-500/40" />
        <div className="orb bottom-[-18%] left-[-8%] h-[30rem] w-[30rem] bg-indigo-600/40" style={{ animationDelay: '-3s' }} />
        <div className="orb left-[42%] top-[26%] h-[20rem] w-[20rem] bg-fuchsia-500/25" style={{ animationDelay: '-6s' }} />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent" />
      </div>

      <div className="relative mx-auto max-w-7xl px-5 py-8 lg:px-8 lg:py-10">
        {/* Hero header */}
        <div className="rise-in flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="dc-accent flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.32em]">
              <Waypoints className="h-4 w-4" /> Command Center
            </p>
            <h1 className="mt-3 text-3xl font-semibold leading-tight lg:text-4xl">
              <span className="dc-fg-soft">Good {greet()},</span>{' '}
              <span className="text-gradient font-extrabold">{session.userName}</span>
            </h1>
            <p className="dc-mut mt-2 max-w-xl text-sm">
              {tenant?.name ?? 'Hospital'} · Multi-tenant Hospital Management Platform
              <span className="dc-faint mx-2">•</span>
              <span className="dc-accent">tenant /{tenant?.slug ?? '—'}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="glass dc-ok flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-medium">
              <span className="relative flex h-2 w-2">
                <span className="pulse-ring dc-ok-bg dc-ok absolute inline-flex h-2 w-2 rounded-full" />
                <span className="relative inline-flex h-2 w-2 rounded-full dc-ok-bg" />
              </span>
              All systems operational
            </div>
          </div>
        </div>

        {/* KPI grid */}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statPanels}
        </div>

        {/* Flagship modules */}
        <section className="mt-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="dc-mut text-sm font-bold uppercase tracking-[0.24em]">
              Flagship Modules
            </h2>
            <Zap className="dc-accent h-4 w-4" />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {modules.map((m, i) => {
              const Icon = m.icon
              return (
                <Link
                  key={m.title}
                  href={m.href}
                  className="glass shine hover-rise rise-in group relative rounded-3xl p-6"
                  style={{ animationDelay: `${150 + i * 90}ms` }}
                >
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full blur-3xl"
                    style={{ background: m.glow }}
                  />
                  <div className="relative flex items-start justify-between">
                    <div
                      className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${m.gradient} text-white shadow-xl`}
                    >
                      <Icon className="h-7 w-7" />
                    </div>
                    <ArrowRight className="dc-faint g-hover-accent h-5 w-5 transition-all duration-300 group-hover:translate-x-1" />
                  </div>
                  <h3 className="dc-fg relative mt-5 text-lg font-semibold">
                    {m.title}
                  </h3>
                  <p className="dc-mut relative mt-1 text-sm leading-relaxed">
                    {m.description}
                  </p>
                  <p className="dc-accent relative mt-5 text-xs font-semibold uppercase tracking-[0.2em]">
                    Open dashboard →
                  </p>
                </Link>
              )
            })}
          </div>
        </section>

        {/* Quick actions */}
        <section className="mt-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="dc-mut text-sm font-bold uppercase tracking-[0.24em]">
              Quick Actions
            </h2>
            <Activity className="dc-accent h-4 w-4" />
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {quickActions.map((q, i) => {
              const Icon = q.icon
              return (
                <Link
                  key={q.label}
                  href={q.href}
                  className="glass hover-rise rise-in group flex items-center gap-3 rounded-2xl px-4 py-4"
                  style={{ animationDelay: `${300 + i * 70}ms` }}
                >
                  <div className="dc-chip flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors group-hover:bg-gradient-to-br group-hover:from-cyan-400 group-hover:to-blue-600 group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="dc-fg-soft text-sm font-medium">{q.label}</span>
                </Link>
              )
            })}
          </div>
        </section>

        {/* Operate + map */}
        <section className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-5">
          {/* Ops monitor */}
          <div
            className="glass rise-in rounded-3xl p-6 lg:col-span-2"
            style={{ animationDelay: '480ms' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="dc-mut text-sm font-bold uppercase tracking-[0.24em]">
                Operations Monitor
              </h2>
              <HeartPulse className="dc-accent h-4 w-4" />
            </div>
            <div className="mt-5 flex h-24 items-end gap-1.5">
              {[42, 68, 50, 82, 58, 92, 70, 46, 78, 62, 88, 54].map((h, j) => (
                <span
                  key={j}
                  className="bar-rise w-full max-w-[14px] flex-1 rounded-t-md bg-gradient-to-t from-indigo-600/70 via-cyan-500/80 to-cyan-300"
                  style={{ height: `${h}%`, animationDelay: `${120 + j * 40}ms` }}
                />
              ))}
            </div>
            <ul className="mt-5 space-y-2.5">
              {[
                { name: 'PostgreSQL · 18', state: 'Connected', ok: true },
                { name: 'Session service', state: 'Healthy', ok: true },
                { name: 'Tenant sync', state: 'Idle', ok: true },
                { name: 'Backup window', state: 'Scheduled', ok: false },
              ].map((row) => (
                <li
                  key={row.name}
                  className="dc-chip flex items-center justify-between rounded-xl px-4 py-2.5 text-sm"
                >
                  <span className="dc-fg-soft font-mono text-xs">{row.name}</span>
                  <span
                    className={`flex items-center gap-1.5 text-xs ${
                      row.ok ? 'dc-ok' : 'dc-warn'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${row.ok ? 'dc-ok-bg' : 'dc-warn-bg'}`} />
                    {row.state}
                  </span>
                </li>
              ))}
            </ul>
            <p className="dc-faint mt-4 text-[11px]">Ambient preview · data reflects the active tenant.</p>
          </div>

          {/* Module map */}
          <div
            className="glass rise-in rounded-3xl p-6 lg:col-span-3"
            style={{ animationDelay: '560ms' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="dc-mut text-sm font-bold uppercase tracking-[0.24em]">
                Module Map
              </h2>
              <Waypoints className="dc-accent h-4 w-4" />
            </div>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {moduleMap.map((m) => (
                <Link
                  key={m.label}
                  href={m.href}
                  className="dc-chip-hover group flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm"
                >
                  <ArrowRight className="dc-faint g-hover-accent h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  {m.label}
                </Link>
              ))}
            </div>
<p className="dc-dim mt-6 text-xs leading-relaxed">
                Every module above is permission-gated by the tenant role map. Super admins see all
                sections in the sidebar; standard users see exactly what their role grants.
              </p>
          </div>
        </section>
      </div>
    </AdminTheme>
  )
}