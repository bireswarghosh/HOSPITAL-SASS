import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Gauge,
  Microscope,
  ReceiptText,
  Server,
  TrendingUp,
  Trophy,
  UserCog,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { Card, EmptyState, StatCard } from '@/components/saas-admin/ui'
import PlatformHub from '@/components/saas-admin/platform-hub'

/**
 * `/saas-admin` - portal overview.
 *
 * The only place in the app that legitimately counts across every tenant, so
 * every query here is deliberately unfiltered by `hospital_id` and gated by
 * platform scope instead. This is the intended counterpart to `getTenant()`
 * returning null everywhere else in the product.
 *
 * Counts only, no record data. Each card links to the management screen that
 * owns the number.
 */
export default async function SaasAdminOverviewPage() {
  // Redundant with the layout's own guard, deliberately - a page is reachable
  // directly by URL and this component could be moved out of the guarded layout.
  if (!(await getSuperAdminAccount())) {
    redirect('/saas-admin/signed-out')
  }

  const now = new Date()
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1)
  const thirtyDaysAhead = new Date(now.getTime() + 30 * 86400000)

  const [
    hospitals,
    activeHospitals,
    pendingHospitals,
    plans,
    activeSubscriptions,
    operators,
    revenueRaw,
    payments,
    pendingHospitalsList,
    largestHospitals,
    recentHospitals,
    expiringSubscriptions,
    openIncidents,
    latestHealth,
  ] = await Promise.all([
    prisma.hospital.count(),
    prisma.hospital.count({ where: { status: 'active' } }),
    prisma.hospital.count({ where: { status: 'pending' } }),
    prisma.plan.count({ where: { is_active: true } }),
    prisma.subscription.count({ where: { status: 'active' } }),
    prisma.saas_superadmin.count({ where: { status: 'active' } }),
    prisma.subscription_payment.aggregate({
      where: { status: 'paid' },
      _sum: { amount: true },
    }),
    prisma.subscription_payment.findMany({
      where: {
        status: 'paid',
        OR: [{ paid_at: { gte: sixMonthsAgo } }, { paid_at: null, created_at: { gte: sixMonthsAgo } }],
      },
      select: { amount: true, paid_at: true, created_at: true },
    }),
    prisma.hospital.findMany({
      where: { status: 'pending' },
      orderBy: { created_at: 'desc' },
      take: 5,
      select: { hospital_id: true, hospital_name: true, city: true, state: true, created_at: true },
    }),
    prisma.hospital.findMany({
      orderBy: { hospital_user: { _count: 'desc' } },
      take: 5,
      select: {
        hospital_id: true,
        hospital_name: true,
        status: true,
        _count: { select: { hospital_user: { where: { is_active: true } } } },
      },
    }),
    prisma.hospital.findMany({
      orderBy: { created_at: 'desc' },
      take: 5,
      select: { hospital_id: true, hospital_name: true, city: true, state: true, status: true, created_at: true },
    }),
    prisma.subscription.findMany({
      where: {
        status: 'active',
        current_period_end: { gte: now, lte: thirtyDaysAhead },
      },
      orderBy: { current_period_end: 'asc' },
      take: 5,
      include: {
        hospital: { select: { hospital_id: true, hospital_name: true } },
        plan: { select: { name: true } },
      },
    }),
    prisma.monitoring_incident.count({ where: { status: { not: 'resolved' } } }),
    prisma.monitoring_health_snapshot.findFirst({
      where: { scope: 'database' },
      orderBy: { collected_at: 'desc' },
      select: { db_status: true, app_status: true, api_status: true, error_count: true, collected_at: true },
    }),
  ])

  const revenue = revenueRaw._sum.amount ?? 0
  const revenueTxt = `₹${Number(revenue).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

  const monthlyRevenue = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1)
    const key = `${date.getFullYear()}-${date.getMonth()}`
    return {
      label: date.toLocaleString('en-IN', { month: 'short' }),
      key,
      amount: 0,
    }
  })
  for (const payment of payments) {
    const date = payment.paid_at ?? payment.created_at
    const key = `${date.getFullYear()}-${date.getMonth()}`
    const bucket = monthlyRevenue.find((item) => item.key === key)
    if (bucket) bucket.amount += Number(payment.amount ?? 0)
  }
  const maxMonthlyRevenue = Math.max(1, ...monthlyRevenue.map((item) => item.amount))
  const inactiveHospitals = Math.max(0, hospitals - activeHospitals)
  const activePct = hospitals ? Math.round((activeHospitals / hospitals) * 100) : 0

  return (
    <div className="flex flex-col gap-3">
      {/* ------------------------------------------------ hero banner */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-indigo-600/50" />
          <div className="orb bottom-[-8rem] left-[28%] h-64 w-64 bg-cyan-500/35" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-fuchsia-500/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 shadow-lg shadow-indigo-500/40">
                <Gauge className="h-7 w-7 text-white" />
              </div>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.28em] text-cyan-300 uppercase">
                Platform · Live
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Platform{' '}
                <span className="bg-gradient-to-r from-cyan-300 via-indigo-300 to-fuchsia-300 bg-clip-text text-transparent">
                  Command Center
                </span>
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold text-slate-300">
                <span className="truncate">Across every tenant</span>
                <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 font-black tabular-nums">
                  {hospitals} hospitals
                </span>
                <span className="flex shrink-0 items-center gap-1 tabular-nums">
                  <Activity className="h-3.5 w-3.5 text-emerald-300" />
                  {activeSubscriptions} live subscriptions
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="relative mt-3 flex items-center justify-between gap-2 text-[11px] font-bold">
          <span className="truncate text-slate-400 tabular-nums">
            Cross-tenant state only · no hospital record data is shown here
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 whitespace-nowrap text-slate-300 tabular-nums backdrop-blur">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            LIVE
          </span>
        </div>
      </div>

      {/* ------------------------------------------------ KPI row */}
      <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Hospitals"
          value={hospitals}
          hint={`${activeHospitals} active · ${pendingHospitals} pending`}
          href="/saas-admin/hospitals"
          icon={<Building2 className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#7c3aed,#4c1d95)"
        />
        <StatCard
          label="Active subscriptions"
          value={activeSubscriptions}
          hint="renewing or in trial"
          href="/saas-admin/subscriptions"
          icon={<CreditCard className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#3b82f6,#1d4ed8)"
        />
        <StatCard
          label="Live plans"
          value={plans}
          hint="available to sell"
          href="/saas-admin/plans"
          icon={<ReceiptText className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#10b981,#047857)"
        />
        <StatCard
          label="Platform operators"
          value={operators}
          hint="can sign in here"
          href="/saas-admin/operators"
          icon={<UserCog className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#f59e0b,#b45309)"
        />
        <StatCard
          label="Lifetime revenue"
          value={revenueTxt}
          hint="all paid subscription payments"
          href="/saas-admin/reports"
          icon={<Users className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#0ea5e9,#0369a1)"
        />
        <StatCard
          label="Pending onboarding"
          value={pendingHospitals}
          hint="awaiting approval"
          href="/saas-admin/hospitals"
          icon={<ClipboardList className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#ec4899,#be185d)"
        />
      </div>

      <PlatformHub />

      {/* --------------------------------------------- revenue + subscription profile */}
      <div className="grid shrink-0 gap-3 lg:grid-cols-[1.5fr_1fr]">
        <Card title="Revenue overview" icon={<BarChart3 className="h-4 w-4" />} badge="Last 6 months">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.16em] text-slate-400">Lifetime revenue</p>
              <p className="text-2xl font-black text-slate-900">{revenueTxt}</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-black text-emerald-700 ring-1 ring-emerald-100">
              <TrendingUp className="h-3 w-3" /> {monthlyRevenue.reduce((sum, item) => sum + item.amount, 0) > 0 ? 'Paid subscriptions' : 'No payments yet'}
            </span>
          </div>
          <div className="mt-4 flex h-36 items-end gap-2 sm:gap-3">
            {monthlyRevenue.map((item) => {
              const height = Math.max(6, Math.round((item.amount / maxMonthlyRevenue) * 100))
              return (
                <div key={item.key} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5">
                  <span className="text-[9px] font-bold text-slate-400 opacity-0 transition group-hover:opacity-100">₹{Math.round(item.amount).toLocaleString('en-IN')}</span>
                  <div className="flex h-28 w-full items-end">
                    <div
                      className="w-full rounded-t-lg bg-gradient-to-t from-indigo-600 via-violet-500 to-cyan-400 shadow-sm transition group-hover:from-indigo-500 group-hover:to-cyan-300"
                      style={{ height: `${height}%` }}
                      title={`${item.label}: ₹${Math.round(item.amount).toLocaleString('en-IN')}`}
                    />
                  </div>
                  <span className="text-[10px] font-black text-slate-500">{item.label}</span>
                </div>
              )
            })}
          </div>
          <p className="mt-3 border-t border-slate-100 pt-2 text-[10px] font-semibold text-slate-400">Paid subscription payments only · bars show monthly collections.</p>
        </Card>

        <Card title="Subscription profile" icon={<Wallet className="h-4 w-4" />} badge={`${hospitals} hospitals`}>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-3">
              <p className="text-[9px] font-black uppercase tracking-wide text-emerald-600">Active</p>
              <p className="mt-1 text-2xl font-black text-emerald-800">{activeHospitals}</p>
              <p className="text-[9px] font-semibold text-emerald-600">{activePct}% of hospitals</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-3">
              <p className="text-[9px] font-black uppercase tracking-wide text-slate-500">Inactive</p>
              <p className="mt-1 text-2xl font-black text-slate-700">{inactiveHospitals}</p>
              <p className="text-[9px] font-semibold text-slate-400">pending / suspended</p>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            <div>
              <div className="mb-1 flex justify-between text-[10px] font-bold text-slate-500"><span>Active hospitals</span><span>{activePct}%</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" style={{ width: `${activePct}%` }} /></div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 text-[10px] font-semibold">
              <div className="rounded-lg bg-indigo-50 px-2.5 py-2 text-indigo-700">Active subscriptions <span className="float-right font-black">{activeSubscriptions}</span></div>
              <div className="rounded-lg bg-amber-50 px-2.5 py-2 text-amber-700">Pending hospitals <span className="float-right font-black">{pendingHospitals}</span></div>
            </div>
          </div>
        </Card>
      </div>

      {/* --------------------------------------------- quick actions */}
      <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Link
          href="/saas-admin/hospitals"
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-violet-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md">
            <Building2 className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-black text-slate-800">Onboard a hospital</span>
            <span className="block truncate text-[10px] font-semibold text-slate-400">
              Register, verify, and designate a hospital-only super admin
            </span>
          </span>
        </Link>
        <Link
          href="/saas-admin/reports"
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md">
            <TrendingUp className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-black text-slate-800">Revenue and usage</span>
            <span className="block truncate text-[10px] font-semibold text-slate-400">
              Monthly revenue series and per-hospital feature usage
            </span>
          </span>
        </Link>
        <Link
          href="/saas-admin/reports"
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-emerald-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md">
            <Microscope className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-black text-slate-800">Feature usage</span>
            <span className="block truncate text-[10px] font-semibold text-slate-400">
              Patients, visits, bills and estimates per tenant
            </span>
          </span>
        </Link>
        <Link
          href="/saas-admin/subscriptions"
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-pink-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-600 text-white shadow-md">
            <CreditCard className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-black text-slate-800">Billing</span>
            <span className="block truncate text-[10px] font-semibold text-slate-400">
              Assign plans, manage lifecycles and record payments
            </span>
          </span>
        </Link>
      </div>

      {/* --------------------------------------------- operations cards */}
      <div className="grid shrink-0 gap-3 lg:grid-cols-3">
        <Card title="Awaiting verification" icon={<ClipboardList className="h-4 w-4" />} badge={`${pendingHospitals}`}>
          {pendingHospitalsList.length === 0 ? (
            <EmptyState message="No hospitals waiting for verification." />
          ) : (
            <ul className="space-y-2">
              {pendingHospitalsList.map((hospital) => (
                <li key={hospital.hospital_id} className="flex items-center gap-2.5 rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-[10px] font-black text-amber-700"><Building2 className="h-3.5 w-3.5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-black text-slate-800">{hospital.hospital_name}</p>
                    <p className="text-[9px] font-semibold text-slate-500">{hospital.city || '—'}{hospital.state ? `, ${hospital.state}` : ''} · {hospital.created_at.toLocaleDateString('en-IN')}</p>
                  </div>
                  <Link href={`/saas-admin/hospitals/${hospital.hospital_id}`} className="rounded-full bg-amber-500 px-2.5 py-1 text-[9px] font-black text-white hover:bg-amber-600">Review</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Largest hospitals" icon={<Trophy className="h-4 w-4" />} badge="By users">
          <ul className="space-y-2">
            {largestHospitals.map((hospital, index) => (
              <li key={hospital.hospital_id} className="flex items-center gap-2.5">
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-black text-white ${['bg-amber-500', 'bg-slate-400', 'bg-orange-400', 'bg-indigo-400', 'bg-cyan-500'][index] ?? 'bg-slate-400'}`}>{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-black text-slate-800">{hospital.hospital_name}</p>
                  <p className="text-[9px] font-semibold text-slate-400">{hospital.status}</p>
                </div>
                <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-[10px] font-black text-indigo-700 ring-1 ring-indigo-100">{hospital._count.hospital_user} users</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="New registrations" icon={<UserPlus className="h-4 w-4" />} badge="Latest">
          <ul className="space-y-2">
            {recentHospitals.map((hospital) => (
              <li key={hospital.hospital_id} className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-[9px] font-black text-white">{hospital.hospital_name.slice(0, 2).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-black text-slate-800">{hospital.hospital_name}</p>
                  <p className="text-[9px] font-semibold text-slate-400">{hospital.created_at.toLocaleDateString('en-IN')} · {hospital.status}</p>
                </div>
                <Link href={`/saas-admin/hospitals/${hospital.hospital_id}`} className="text-[10px] font-black text-indigo-600 hover:underline">Open</Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* --------------------------------------------- renewals + system health */}
      <div className="grid shrink-0 gap-3 lg:grid-cols-2">
        <Card title="Expiring soon" icon={<CalendarClock className="h-4 w-4" />} badge="Next 30 days">
          {expiringSubscriptions.length === 0 ? (
            <EmptyState message="No renewals due in the next 30 days." />
          ) : (
            <ul className="space-y-2">
              {expiringSubscriptions.map((subscription) => (
                <li key={subscription.subscription_id} className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 ring-1 ring-rose-100"><CalendarClock className="h-3.5 w-3.5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-black text-slate-800">{subscription.hospital.hospital_name}</p>
                    <p className="text-[9px] font-semibold text-slate-500">{subscription.plan.name} · renews {subscription.current_period_end ? subscription.current_period_end.toLocaleDateString('en-IN') : '—'}</p>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[9px] font-black text-rose-600 ring-1 ring-rose-100">
                    {subscription.current_period_end ? Math.max(0, Math.ceil((subscription.current_period_end.getTime() - now.getTime()) / 86400000)) : 0}d
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="System health" icon={<Server className="h-4 w-4" />} badge={openIncidents > 0 ? `${openIncidents} open` : 'Healthy'}>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Database', value: latestHealth?.db_status ?? 'unknown', tone: 'from-emerald-500 to-teal-500' },
              { label: 'Application', value: latestHealth?.app_status ?? 'unknown', tone: 'from-blue-500 to-indigo-500' },
              { label: 'API', value: latestHealth?.api_status ?? 'unknown', tone: 'from-violet-500 to-fuchsia-500' },
            ].map((item) => (
              <div key={item.label} className={`rounded-xl bg-gradient-to-br ${item.tone} p-3 text-white shadow-sm`}>
                <p className="text-[8px] font-black uppercase tracking-wide text-white/75">{item.label}</p>
                <p className="mt-1 text-sm font-black capitalize">{item.value}</p>
                <span className="mt-1 inline-flex items-center gap-1 text-[8px] font-bold text-white/80"><CheckCircle2 className="h-2.5 w-2.5" /> {item.value === 'healthy' || item.value === 'up' ? 'Online' : 'Check'}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-[10px] font-semibold text-slate-600">
            <AlertTriangle className={`h-3.5 w-3.5 ${openIncidents > 0 ? 'text-amber-500' : 'text-emerald-500'}`} />
            {openIncidents > 0 ? `${openIncidents} open monitoring incident${openIncidents === 1 ? '' : 's'}` : 'No open monitoring incidents'}
            <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[9px] font-black text-slate-500 ring-1 ring-slate-200">
              {latestHealth?.error_count ?? 0} errors in latest cycle
            </span>
          </div>
          <Link href="/saas-admin/monitoring" className="mt-2 inline-flex items-center gap-1 text-[10px] font-black text-indigo-600 hover:underline">
            <Activity className="h-3 w-3" /> Open monitoring dashboard
          </Link>
        </Card>
      </div>
    </div>
  )
}