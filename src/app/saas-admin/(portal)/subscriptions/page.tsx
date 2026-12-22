import Link from 'next/link'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import {
  Ban,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Plus,
  ReceiptText,
  Repeat,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { StatusBadge, EmptyState, Card, StatCard, headerButtonClass } from '@/components/saas-admin/ui'
import AssignSubscription from './assign-subscription'

export const metadata = { title: 'Subscriptions · Platform Administration' }

const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

export default async function SubscriptionsPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')

  const [subscriptions, hospitals, plans] = await Promise.all([
    prisma.subscription.findMany({
      orderBy: { updated_at: 'desc' },
      include: {
        hospital: { select: { hospital_id: true, hospital_name: true, status: true } },
        plan: { select: { plan_id: true, name: true, price_monthly: true, currency: true } },
      },
    }),
    prisma.hospital.findMany({
      select: { hospital_id: true, hospital_name: true, status: true },
      orderBy: { hospital_name: 'asc' },
    }),
    prisma.plan.findMany({
      where: { is_active: true },
      select: { plan_id: true, name: true, price_monthly: true, currency: true },
      orderBy: { name: 'asc' },
    }),
  ])

  const active = subscriptions.filter((s) => s.status === 'active').length
  const trial = subscriptions.filter((s) => s.status === 'trial').length
  const ended = subscriptions.filter((s) => ['completed', 'canceled', 'expired'].includes(s.status)).length
  const autoRenew = subscriptions.filter((s) => s.auto_renew).length
  const mrr = subscriptions
    .filter((s) => ['active', 'trial'].includes(s.status))
    .reduce((n, s) => n + Number(s.plan.price_monthly), 0)

  return (
    <div className="flex flex-col gap-3">
      {/* ------------------------------------------------ hero banner */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-blue-600/50" />
          <div className="orb bottom-[-8rem] left-[28%] h-64 w-64 bg-cyan-500/35" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-indigo-500/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/60 to-transparent" />
        </div>

        <div className="relative flex min-w-0 items-start gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg shadow-blue-500/40"
            style={{ background: 'linear-gradient(135deg,#3b82f6,#1d4ed8)' }}
          >
            <CreditCard className="h-7 w-7 text-white" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.28em] text-blue-300 uppercase">
              Billing · Live
            </p>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
              Subscription{' '}
              <span className="bg-gradient-to-r from-blue-300 via-cyan-300 to-indigo-300 bg-clip-text text-transparent">
                Ledger
              </span>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold text-slate-300">
              <span className="truncate">Plans sold to hospitals, their status and renewal behaviour</span>
              <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 font-black tabular-nums">
                {subscriptions.length} subscription rows
              </span>
              <span className="flex shrink-0 items-center gap-1 tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                {active + trial} live
              </span>
            </p>
          </div>
        </div>

        <div className="relative mt-3 flex items-center justify-between gap-2 text-[11px] font-bold">
          <span className="truncate text-slate-400 tabular-nums">
            Assign plans, step lifecycles and record payments per subscription
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 whitespace-nowrap text-slate-300 tabular-nums backdrop-blur">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            {active + trial} LIVE
          </span>
        </div>
      </div>

      {/* ------------------------------------------------ KPI row */}
      <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Subscriptions"
          value={subscriptions.length}
          hint="all rows"
          icon={<ReceiptText className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#3b82f6,#1d4ed8)"
        />
        <StatCard
          label="Active"
          value={active}
          hint="renewing now"
          icon={<CheckCircle2 className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#10b981,#047857)"
        />
        <StatCard
          label="In trial"
          value={trial}
          hint="evaluating"
          icon={<ClipboardList className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#f59e0b,#b45309)"
        />
        <StatCard
          label="Ended"
          value={ended}
          hint="completed or canceled"
          icon={<Ban className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#ef4444,#b91c1c)"
        />
        <StatCard
          label="Auto-renew"
          value={autoRenew}
          hint="scheduled renewals"
          icon={<Repeat className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#0ea5e9,#0369a1)"
        />
        <StatCard
          label="Monthly value"
          value={inr(mrr)}
          hint="live subscriptions · ₹"
          icon={<Wallet className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#ec4899,#be185d)"
        />
      </div>

      {/* --------------------------------------------- quick actions */}
      <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
        <AssignSubscription
          hospitals={hospitals.map((h) => ({
            id: h.hospital_id,
            name: h.status && h.status !== 'active' ? `${h.hospital_name} (${h.status})` : h.hospital_name,
          }))}
          plans={plans.map((p) => ({ id: p.plan_id, name: p.name }))}
          trigger={
            <button
              type="button"
              className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-500/30"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md">
                <Plus className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-black text-slate-800">Assign a plan</span>
                <span className="block truncate text-[10px] font-semibold text-slate-400">
                  Sell a plan to any hospital (active or pending)
                </span>
              </span>
            </button>
          }
        />
        <Link
          href="/saas-admin/reports"
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-emerald-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md">
            <TrendingUp className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-black text-slate-800">Revenue and usage</span>
            <span className="block truncate text-[10px] font-semibold text-slate-400">
              Payments collected and per-tenant feature usage
            </span>
          </span>
        </Link>
        <Link
          href="/saas-admin/hospitals"
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-violet-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md">
            <Building2 className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-black text-slate-800">Hospitals</span>
            <span className="block truncate text-[10px] font-semibold text-slate-400">
              Tenants, statuses and hospital-only super admins
            </span>
          </span>
        </Link>
        <Link
          href="/saas-admin"
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-pink-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-600 text-white shadow-md">
            <ClipboardList className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-black text-slate-800">Platform overview</span>
            <span className="block truncate text-[10px] font-semibold text-slate-400">
              Back to the command center across every tenant
            </span>
          </span>
        </Link>
      </div>

      {/* --------------------------------------------- ledger table */}
      <Card
        title="Subscription ledger"
        icon={<CreditCard className="h-4 w-4" />}
        badge={`${subscriptions.length} rows`}
        actions={
          <AssignSubscription
            hospitals={hospitals.map((h) => ({
              id: h.hospital_id,
              name: h.status && h.status !== 'active' ? `${h.hospital_name} (${h.status})` : h.hospital_name,
            }))}
            plans={plans.map((p) => ({ id: p.plan_id, name: p.name }))}
            trigger={
              <button type="button" className={headerButtonClass}>
                <Plus size={14} aria-hidden />
                Assign plan
              </button>
            }
          />
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 font-medium">Hospital</th>
                <th className="px-4 py-3 font-medium">Plan</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Period ends</th>
                <th className="px-4 py-3 font-medium">Auto-renew</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subscriptions.map((s) => (
                <tr key={s.subscription_id} className="transition-colors hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/saas-admin/subscriptions/${s.subscription_id}`} className="font-medium text-slate-900 hover:text-indigo-600">
                      {s.hospital.hospital_name}
                    </Link>
                    <p className="mt-0.5 text-slate-500">hospital {s.hospital.status}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{s.plan.name}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {s.current_period_end ? s.current_period_end.toLocaleDateString('en-IN') : '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{s.auto_renew ? 'on' : 'off'}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/saas-admin/subscriptions/${s.subscription_id}`} className="rounded-full bg-slate-100 px-2.5 py-1 font-black text-slate-600 transition-colors hover:bg-indigo-100 hover:text-indigo-700">
                      Open →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
            {subscriptions.length === 0 ? <EmptyState message="No subscriptions yet." /> : null}
          </table>
        </div>
      </Card>
    </div>
  )
}