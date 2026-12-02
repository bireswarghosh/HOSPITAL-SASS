'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  BarChart3,
  Building2,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  ReceiptText,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { EmptyState, Card, StatCard, headerButtonClass } from '@/components/saas-admin/ui'

type RevenueData = {
  series: { month: string; amount: number; payments: number }[]
  byPlan: { plan: string; count: number; amount: number }[]
  byHospital: { hospital_id: number; hospital: string; count: number; amount: number }[]
  totals: { amount: number; payments: number; payingHospitals: number }
}

type UsageData = {
  byHospital: { hospital_id: number; hospital: string; patients: number; visits: number; bills: number; estimates: number }[]
  series?: { month: string; patients: number; visits: number; bills: number; estimates: number }[]
  hospitalId?: number
}

const today = () => new Date().toISOString().slice(0, 10)
const monthsAgo = (n: number) => {
  const d = new Date()
  d.setMonth(d.getMonth() - n)
  return d.toISOString().slice(0, 10)
}

const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

async function fetchReports(from: string, to: string) {
  const [revRes, useRes] = await Promise.all([
    fetch(`/api/saas-admin/reports/revenue?from=${from}&to=${to}`),
    fetch(`/api/saas-admin/reports/usage?from=${from}&to=${to}`),
  ])
  const [rev, use] = await Promise.all([revRes.json(), useRes.json()])
  if (!rev.success) throw new Error(rev.message ?? 'Revenue report failed')
  if (!use.success) throw new Error(use.message ?? 'Usage report failed')
  return { revenue: rev.data as RevenueData, usage: use.data as UsageData }
}

const RANGES = [
  { label: '3M', months: 2 },
  { label: '6M', months: 5 },
  { label: '12M', months: 11 },
] as const

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-600 to-slate-400 text-[10px] font-black text-white">
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  )
}

export default function Reports() {
  const [from, setFrom] = useState(monthsAgo(2))
  const [to, setTo] = useState(today())
  const [revenue, setRevenue] = useState<RevenueData | null>(null)
  const [usage, setUsage] = useState<UsageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchReports(from, to)
      .then((data) => {
        if (cancelled) return
        setRevenue(data.revenue)
        setUsage(data.usage)
        setError(null)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : 'Reports failed')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [from, to])

  function refresh() {
    setLoading(true)
    setError(null)
    void fetchReports(from, to)
      .then((data) => {
        setRevenue(data.revenue)
        setUsage(data.usage)
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : 'Reports failed')
      })
      .finally(() => setLoading(false))
  }

  const total = revenue ? revenue.totals.amount : 0
  const payments = revenue ? revenue.totals.payments : 0
  const paying = revenue ? revenue.totals.payingHospitals : 0
  const thisMonth = revenue ? (revenue.series[revenue.series.length - 1]?.amount ?? 0) : 0
  const plansSold = revenue ? revenue.byPlan.length : 0
  const usingCount = usage ? usage.byHospital.length : 0

  const maxRevenue = revenue ? Math.max(...revenue.series.map((m) => m.amount), 1) : 1
  const maxPlanAmt = revenue ? Math.max(...revenue.byPlan.map((p) => p.amount), 1) : 1
  const maxHospitalAmt = revenue ? Math.max(...revenue.byHospital.map((h) => h.amount), 1) : 1

  const ranged = revenue && usage

  return (
    <div className="flex flex-col gap-2.5">
      {/* ------------------------------------------------ hero banner */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-cyan-600/50" />
          <div className="orb bottom-[-8rem] left-[24%] h-64 w-64 bg-indigo-500/35" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-violet-500/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>

        <div className="relative flex min-w-0 items-start gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg shadow-cyan-500/40"
            style={{ background: 'linear-gradient(135deg,#06b6d4,#4f46e5)' }}
          >
            <BarChart3 className="h-7 w-7 text-white" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.28em] text-cyan-300 uppercase">
              Analytics · Insights
              <span className="inline-flex items-center rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[9px] font-black tracking-wide text-amber-200 normal-case">
                separately requested
              </span>
            </p>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
              Revenue{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-indigo-300 to-violet-300 bg-clip-text text-transparent">
                & Usage
              </span>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-slate-300 tabular-nums">
              <span className="flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5 text-emerald-300" />
                {inr(total)} collected
              </span>
              <span className="flex items-center gap-1.5">
                <ReceiptText className="h-3.5 w-3.5 text-indigo-300" />
                {payments} payments
              </span>
              <span className="flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-cyan-300" />
                {paying} paying hospitals
              </span>
            </p>
          </div>
        </div>

        <div className="relative mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {RANGES.map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={() => {
                  setFrom(monthsAgo(r.months))
                  setTo(today())
                }}
                className={`rounded-full border px-3 py-1 text-[11px] font-black whitespace-nowrap transition-colors ${
                  from === monthsAgo(r.months) && to === today()
                    ? 'border-cyan-300 bg-cyan-400/20 text-cyan-100'
                    : 'border-white/10 bg-white/[0.06] text-slate-300 hover:bg-white/10'
                }`}
              >
                {r.label}
              </button>
            ))}
            <div className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
              From
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[11px] text-white transition-colors focus:border-cyan-300 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 [color-scheme:dark]"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
              To
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[11px] text-white transition-colors focus:border-cyan-300 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 [color-scheme:dark]"
              />
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" className={headerButtonClass} onClick={refresh} disabled={loading}>
              <RefreshCw size={13} aria-hidden className={loading ? 'animate-spin' : ''} />
              {loading ? 'Loading…' : 'Refresh'}
            </button>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-slate-300 whitespace-nowrap tabular-nums backdrop-blur">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              LIVE
            </span>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>
      ) : null}

      {ranged ? (
        <>
          {/* ------------------------------------------------ KPI row */}
          <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard
              label="Collected"
              value={inr(total)}
              hint={`${payments} payments`}
              icon={<Wallet className="h-5 w-5" />}
              gradient="linear-gradient(135deg,#10b981,#047857)"
            />
            <StatCard
              label="Paying hospitals"
              value={paying}
              hint="hospitals with a paid row"
              icon={<Building2 className="h-5 w-5" />}
              gradient="linear-gradient(135deg,#3b82f6,#1d4ed8)"
            />
            <StatCard
              label="This month"
              value={inr(thisMonth)}
              hint={revenue.series[revenue.series.length - 1]?.month ?? '—'}
              icon={<CalendarRange className="h-5 w-5" />}
              gradient="linear-gradient(135deg,#f59e0b,#b45309)"
            />
            <StatCard
              label="Payments made"
              value={payments}
              hint="subscription ledger rows"
              icon={<ReceiptText className="h-5 w-5" />}
              gradient="linear-gradient(135deg,#6366f1,#4338ca)"
            />
            <StatCard
              label="Plans sold"
              value={plansSold}
              hint="distinct plans in range"
              icon={<CheckCircle2 className="h-5 w-5" />}
              gradient="linear-gradient(135deg,#8b5cf6,#6d28d9)"
            />
            <StatCard
              label="Hospitals using"
              value={usingCount}
              hint="recorded tenant activity"
              icon={<TrendingUp className="h-5 w-5" />}
              gradient="linear-gradient(135deg,#06b6d4,#0e7490)"
            />
          </div>

          {/* --------------------------------------------- quick actions */}
          <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                  Drill into every tenant and its subscription
                </span>
              </span>
            </Link>
            <Link
              href="/saas-admin/plans"
              className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-emerald-500/30"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md">
                <ReceiptText className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-black text-slate-800">Plan catalog</span>
                <span className="block truncate text-[10px] font-semibold text-slate-400">
                  Review the pricing tiers behind this revenue
                </span>
              </span>
            </Link>
            <Link
              href="/saas-admin/subscriptions"
              className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-500/30"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md">
                <CreditCard className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-black text-slate-800">Subscription ledger</span>
                <span className="block truncate text-[10px] font-semibold text-slate-400">
                  Every purchase, trial and lifecycle state
                </span>
              </span>
            </Link>
          </div>

          {/* --------------------------------------------- trend + plan mix */}
          <div className="grid gap-2.5 lg:grid-cols-2">
            <Card title="Monthly revenue" icon={<BarChart3 className="h-4 w-4" />} badge={`${revenue.series.length} months`}>
              {revenue.series.length === 0 ? (
                <p className="text-xs text-slate-500">No revenue in range.</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                    <span className="w-14">Month</span>
                    <span className="flex-1" />
                    <span className="w-24 text-right">Amount</span>
                    <span className="w-16 text-right">Payments</span>
                  </div>
                  {revenue.series.map((m) => (
                    <div key={m.month} className="flex items-center gap-3 text-xs">
                      <span className="w-14 shrink-0 text-slate-500 tabular-nums">{m.month}</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all"
                          style={{ width: `${Math.max((m.amount / maxRevenue) * 100, m.amount > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                      <span className="w-24 shrink-0 text-right font-bold text-slate-700 tabular-nums">{inr(m.amount)}</span>
                      <span className="w-16 shrink-0 text-right text-[11px] text-slate-400 tabular-nums">{m.payments}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Revenue by plan" icon={<CheckCircle2 className="h-4 w-4" />} badge={`${plansSold} plans`}>
              {revenue.byPlan.length === 0 ? (
                <p className="text-xs text-slate-500">No paid revenue in range.</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                    <span className="flex-1">Plan</span>
                    <span className="w-12 text-right">Sold</span>
                    <span className="w-24 text-right">Amount</span>
                  </div>
                  {revenue.byPlan.map((p) => (
                    <div key={p.plan} className="flex items-center gap-3 text-xs">
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-700">{p.plan}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                            style={{ width: `${Math.max((p.amount / maxPlanAmt) * 100, p.amount > 0 ? 4 : 0)}%` }}
                          />
                        </div>
                      </div>
                      <span className="w-12 shrink-0 text-right text-slate-400 tabular-nums">{p.count}</span>
                      <span className="w-24 shrink-0 text-right font-bold text-emerald-600 tabular-nums">{inr(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* --------------------------------------------- revenue by hospital */}
          <Card
            title="Revenue by hospital"
            icon={<Building2 className="h-4 w-4" />}
            badge={`${revenue.byHospital.length} hospitals`}
          >
            {revenue.byHospital.length === 0 ? (
              <p className="text-xs text-slate-500">No paying hospitals in range.</p>
            ) : revenue.byHospital.length <= 8 ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  <span className="flex-1">Hospital</span>
                  <span className="w-16 text-right">Payments</span>
                  <span className="w-24 text-right">Amount</span>
                </div>
                {revenue.byHospital.map((h) => (
                  <div key={h.hospital_id} className="flex items-center gap-3 text-xs">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Avatar name={h.hospital} />
                      <span className="truncate text-slate-700">{h.hospital}</span>
                    </div>
                    <div className="hidden flex-1 h-1.5 overflow-hidden rounded-full bg-slate-100 md:block">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-400"
                        style={{ width: `${Math.max((h.amount / maxHospitalAmt) * 100, h.amount > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                    <span className="w-16 shrink-0 text-right text-[11px] text-slate-400 tabular-nums">{h.count}</span>
                    <span className="w-24 shrink-0 text-right font-bold text-violet-700 tabular-nums">{inr(h.amount)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="py-2 pr-4 font-medium">Hospital</th>
                      <th className="py-2 pr-4 text-right font-medium">Payments</th>
                      <th className="py-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {revenue.byHospital.map((h) => (
                      <tr key={h.hospital_id}>
                        <td className="py-2.5 pr-4 text-slate-700">{h.hospital}</td>
                        <td className="py-2.5 pr-4 text-right text-slate-400 tabular-nums">{h.count}</td>
                        <td className="py-2.5 text-right font-bold text-violet-700 tabular-nums">{inr(h.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* --------------------------------------------- feature usage */}
          <Card
            title="Feature usage by hospital"
            icon={<TrendingUp className="h-4 w-4" />}
            badge="patients · visits · bills · estimates"
          >
            {usage.byHospital.length === 0 ? (
              <EmptyState message="No usage recorded in the selected range." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-3 font-medium">Hospital</th>
                      <th className="px-4 py-3 font-medium">Patients</th>
                      <th className="px-4 py-3 font-medium">Visits</th>
                      <th className="px-4 py-3 font-medium">Bills</th>
                      <th className="px-4 py-3 font-medium">Estimates</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usage.byHospital.map((h) => (
                      <tr key={h.hospital_id} className="transition-colors hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={h.hospital} />
                            <span className="font-medium text-slate-800">{h.hospital}</span>
                          </div>
                        </td>
                        {[h.patients, h.visits, h.bills, h.estimates].map((n, i) => (
                          <td key={i} className="px-4 py-3 text-slate-700 tabular-nums">
                            {n.toLocaleString('en-IN')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : loading ? (
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-[104px] animate-pulse rounded-2xl border border-slate-200 bg-white/60" />
          ))}
        </div>
      ) : null}
    </div>
  )
}