import Link from 'next/link'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import {
  Ambulance,
  Ban,
  BedDouble,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  MessageCircle,
  Plus,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { StatusBadge, EmptyState, Card, StatCard, headerButtonClass } from '@/components/saas-admin/ui'
import AddPlanForm from './add-plan-form'

export const metadata = { title: 'Plans · Platform Administration' }

const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

function objectOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

const FEATURES = [
  { key: 'ai', label: 'AI', icon: Sparkles },
  { key: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { key: 'ambulance', label: 'Ambulance', icon: Ambulance },
  { key: 'app_booking', label: 'App booking', icon: CalendarCheck },
  { key: 'dedicated', label: 'Dedicated', icon: ShieldCheck },
] as const

const PLAN_GRADIENTS = [
  'from-sky-500 via-blue-600 to-indigo-600',
  'from-emerald-500 via-teal-600 to-cyan-600',
  'from-violet-500 via-purple-600 to-fuchsia-600',
  'from-amber-500 via-orange-500 to-rose-500',
  'from-pink-500 via-rose-500 to-red-500',
]

export default async function PlansPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')

  const plans = await prisma.plan.findMany({
    orderBy: [{ is_active: 'desc' }, { plan_id: 'asc' }],
    include: { _count: { select: { subscription: true } } },
  })

  const live = plans.filter((p) => p.is_active).length
  const disabled = plans.length - live
  const sold = plans.reduce((n, p) => n + p._count.subscription, 0)
  const cheapest = plans.length ? Math.min(...plans.map((p) => Number(p.price_monthly))) : 0
  const priciest = plans.length ? Math.max(...plans.map((p) => Number(p.price_monthly))) : 0

  return (
    <div className="flex flex-col gap-3">
      {/* ------------------------------------------------ hero banner */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-500/40" />
          <div className="orb bottom-[-8rem] left-[28%] h-64 w-64 bg-teal-500/30" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-indigo-500/20" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
        </div>

        <div className="relative flex min-w-0 items-start gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg shadow-emerald-500/40"
            style={{ background: 'linear-gradient(135deg,#10b981,#047857)' }}
          >
            <ReceiptText className="h-7 w-7 text-white" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.28em] text-emerald-300 uppercase">
              Catalog · Sellable
            </p>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
              Plan{' '}
              <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                Catalog
              </span>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold text-slate-300">
              <span className="truncate">Catalog entries ready to assign — a plan is not a subscription</span>
              <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 font-black tabular-nums">
                {plans.length} plans
              </span>
              <span className="flex shrink-0 items-center gap-1 tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                {live} live
              </span>
            </p>
          </div>
        </div>

        <div className="relative mt-3 flex items-center justify-between gap-2 text-[11px] font-bold">
          <span className="truncate text-slate-400 tabular-nums">
            Configure prices, feature JSON and limits JSON, then sell to hospitals
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 whitespace-nowrap text-slate-300 tabular-nums backdrop-blur">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            {sold} SOLD
          </span>
        </div>
      </div>

      {/* ------------------------------------------------ KPI row */}
      <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Plans"
          value={plans.length}
          hint="catalog entries"
          icon={<ReceiptText className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#10b981,#047857)"
        />
        <StatCard
          label="Live"
          value={live}
          hint="available to sell"
          icon={<CheckCircle2 className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#059669,#065f46)"
        />
        <StatCard
          label="Disabled"
          value={disabled}
          hint="not sellable"
          icon={<Ban className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#ef4444,#b91c1c)"
        />
        <StatCard
          label="Subscriptions sold"
          value={sold}
          hint="across all plans"
          icon={<CreditCard className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#3b82f6,#1d4ed8)"
        />
        <StatCard
          label="Entry monthly"
          value={inr(cheapest)}
          hint="lowest price"
          icon={<Wallet className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#0ea5e9,#0369a1)"
        />
        <StatCard
          label="Top monthly"
          value={inr(priciest)}
          hint="highest price"
          icon={<TrendingUp className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#ec4899,#be185d)"
        />
      </div>

      {/* --------------------------------------------- quick actions */}
      <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
        <AddPlanForm
          trigger={
            <button
              type="button"
              className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-emerald-500/30"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md">
                <Plus className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-black text-slate-800">New plan</span>
                <span className="block truncate text-[10px] font-semibold text-slate-400">
                  Add a catalog entry with prices and feature limits
                </span>
              </span>
            </button>
          }
        />
        <Link
          href="/saas-admin/subscriptions"
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md">
            <CreditCard className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-black text-slate-800">Assign a plan</span>
            <span className="block truncate text-[10px] font-semibold text-slate-400">
              Sell a plan to a hospital and manage lifecycles
            </span>
          </span>
        </Link>
        <Link
          href="/saas-admin/reports"
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-violet-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md">
            <TrendingUp className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-black text-slate-800">Revenue and usage</span>
            <span className="block truncate text-[10px] font-semibold text-slate-400">
              Which plans bring in the money and how much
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

      {/* --------------------------------------------- plan catalog cards */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-emerald-50/40 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20"><ReceiptText className="h-4 w-4" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black text-slate-900">Plan catalog</h2>
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Sellable plans · {plans.length} entries</p>
          </div>
          <AddPlanForm trigger={<button type="button" className={headerButtonClass}><Plus size={14} aria-hidden /> Add plan</button>} />
        </div>

        {plans.length === 0 ? (
          <div className="p-4"><EmptyState message="No plans defined yet." /></div>
        ) : (
          <div className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((p, index) => {
              const features = objectOf(p.feature_json)
              const limits = objectOf(p.limits_json)
              const modules = Array.isArray(features.modules) ? (features.modules as string[]) : []
              const gradient = PLAN_GRADIENTS[index % PLAN_GRADIENTS.length]
              return (
                <div key={p.plan_id} className={`group relative overflow-hidden rounded-2xl border bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl ${p.is_active ? 'border-slate-200' : 'border-slate-200 opacity-80'}`}>
                  <div className={`h-1.5 bg-gradient-to-r ${gradient}`} />
                  <div className={`relative overflow-hidden bg-gradient-to-br ${gradient} px-4 py-3.5 text-white`}>
                    <div aria-hidden className="absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/15 blur-2xl" />
                    <div className="relative flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[9px] font-black uppercase tracking-[0.18em] text-white/70">{p.code}</p>
                        <h3 className="text-lg font-black">{p.name}</h3>
                        <p className="mt-0.5 line-clamp-1 text-[10px] font-semibold text-white/80">{p.description ?? 'No description'}</p>
                      </div>
                      <StatusBadge status={p.is_active ? 'active' : 'disabled'} />
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="flex items-end justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
                      <div>
                        <p className="text-[9px] font-black uppercase tracking-wide text-slate-400">Monthly</p>
                        <p className="text-xl font-black text-slate-900">{inr(Number(p.price_monthly))}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] font-black uppercase tracking-wide text-slate-400">Yearly</p>
                        <p className="text-xs font-black text-slate-700">{inr(Number(p.price_yearly))}</p>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1">
                      {FEATURES.map((feature) => {
                        const enabled = features[feature.key] === true
                        const Icon = feature.icon
                        return (
                          <span key={feature.key} className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[8px] font-black ${enabled ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100' : 'bg-slate-50 text-slate-300 ring-1 ring-slate-100'}`}>
                            <Icon className="h-2.5 w-2.5" /> {feature.label}
                          </span>
                        )
                      })}
                    </div>

                    {modules.length ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {modules.slice(0, 6).map((module) => <span key={module} className="rounded bg-indigo-50 px-1.5 py-0.5 text-[8px] font-black uppercase text-indigo-700">{module}</span>)}
                        {modules.length > 6 ? <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[8px] font-black text-slate-500">+{modules.length - 6}</span> : null}
                      </div>
                    ) : null}

                    <div className="mt-3 grid grid-cols-3 gap-1.5 text-[9px]">
                      <div className="rounded-lg bg-sky-50 px-2 py-1.5 text-sky-700"><span className="flex items-center gap-1 font-bold"><BedDouble className="h-2.5 w-2.5" /> Beds</span><span className="text-sm font-black">{String(limits.max_beds ?? '—')}</span></div>
                      <div className="rounded-lg bg-violet-50 px-2 py-1.5 text-violet-700"><span className="flex items-center gap-1 font-bold"><Users className="h-2.5 w-2.5" /> Users</span><span className="text-sm font-black">{String(limits.max_users ?? '—')}</span></div>
                      <div className="rounded-lg bg-amber-50 px-2 py-1.5 text-amber-700"><span className="flex items-center gap-1 font-bold"><Stethoscope className="h-2.5 w-2.5" /> Doctors</span><span className="text-sm font-black">{String(limits.max_doctors ?? '—')}</span></div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-black text-slate-600"><CreditCard className="h-2.5 w-2.5" /> {p._count.subscription} subscriptions</span>
                      <Link href={`/saas-admin/plans/${p.plan_id}`} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[9px] font-black text-white transition hover:bg-indigo-600">Open <TrendingUp className="h-2.5 w-2.5" /></Link>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}