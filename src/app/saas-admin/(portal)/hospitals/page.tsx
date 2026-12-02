import Link from 'next/link'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import {
  Activity,
  Ban,
  BedDouble,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  IndianRupee,
  Layers,
  Plus,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'
import { EmptyState, Card, StatCard } from '@/components/saas-admin/ui'
import AddHospitalForm from './add-hospital-form'
import RegistrationLinkCard from './registration-link-card'
import HospitalRegistry from './hospital-registry'
import { MODULE_CATALOG, moduleStorageKey } from '@/lib/module-catalog'

export const metadata = { title: 'Hospitals · Platform Administration' }

const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

function planModuleKeys(value: unknown): Set<string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return new Set()
  const modules = (value as { modules?: unknown }).modules
  if (!Array.isArray(modules)) return new Set()
  return new Set(modules.filter((key): key is string => typeof key === 'string'))
}

export default async function HospitalsPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')

  const hospitals = await prisma.hospital.findMany({
    orderBy: { created_at: 'desc' },
    include: {
      subscription: {
        where: { status: { in: ['active', 'trial'] } },
        include: { plan: true },
        take: 1,
        orderBy: { updated_at: 'desc' },
      },
      hospital_user: {
        where: { role: 'superadmin' },
        select: { user_id: true },
      },
      _count: {
        select: { hospital_user: { where: { is_active: true } } },
      },
    },
  })

  const moduleRows = await prisma.hospital_module.findMany({
    where: { hospital_id: { in: hospitals.map((hospital) => hospital.hospital_id) } },
    select: { hospital_id: true, module_key: true, enabled: true },
  })
  const modulesByHospital = new Map<number, Map<string, boolean>>()
  for (const row of moduleRows) {
    const current = modulesByHospital.get(row.hospital_id) ?? new Map<string, boolean>()
    current.set(row.module_key, row.enabled)
    modulesByHospital.set(row.hospital_id, current)
  }

  const active = hospitals.filter((h) => h.status === 'active').length
  const pending = hospitals.filter((h) => h.status === 'pending').length
  const suspended = hospitals.filter((h) => h.status === 'suspended').length
  const beds = hospitals.reduce((n, h) => n + (h.no_of_beds ?? 0), 0)
  const admins = hospitals.filter((h) => h.hospital_user.length > 0).length
  const publicPending = hospitals.filter(
    (h) => (h as { registration_source?: string | null }).registration_source === 'public-form' && h.status === 'pending'
  )

  const paidSubscriptions = hospitals.flatMap((h) => (h.subscription[0] ? [h.subscription[0]] : []))
  const mrr = paidSubscriptions
    .filter((sub) => sub.status === 'active')
    .reduce((sum, sub) => sum + Number(sub.plan.price_monthly ?? 0), 0)
  const planCounts = new Map<string, number>()
  for (const sub of paidSubscriptions) {
    const name = sub.plan.name
    planCounts.set(name, (planCounts.get(name) ?? 0) + 1)
  }
  const planMix = Array.from(planCounts.entries()).sort((a, b) => b[1] - a[1])
  const maxPlanCount = Math.max(1, ...planMix.map(([, count]) => count))
  const statusMix = [
    { label: 'Active', value: active, tone: 'from-emerald-500 to-teal-500', text: 'text-emerald-700' },
    { label: 'Pending', value: pending, tone: 'from-amber-500 to-orange-500', text: 'text-amber-700' },
    { label: 'Suspended', value: suspended, tone: 'from-rose-500 to-red-500', text: 'text-rose-700' },
    { label: 'Other', value: Math.max(0, hospitals.length - active - pending - suspended), tone: 'from-slate-400 to-slate-600', text: 'text-slate-600' },
  ]

  return (
    <div className="flex flex-col gap-3">
      {/* ------------------------------------------------ hero banner */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-violet-600/50" />
          <div className="orb bottom-[-8rem] left-[28%] h-64 w-64 bg-indigo-500/35" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-cyan-500/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/60 to-transparent" />
        </div>

        <div className="relative flex min-w-0 items-start gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg shadow-violet-500/40"
            style={{ background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)' }}
          >
            <Building2 className="h-7 w-7 text-white" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.28em] text-violet-300 uppercase">
              Tenants · Registry
            </p>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
              Hospital{' '}
              <span className="bg-gradient-to-r from-violet-300 via-indigo-300 to-cyan-300 bg-clip-text text-transparent">
                Registry
              </span>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold text-slate-300">
              <span className="truncate">Every tenant, its plan and its hospital-only super admin</span>
              <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 font-black tabular-nums">
                {hospitals.length} hospitals
              </span>
              <span className="flex shrink-0 items-center gap-1 tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                {active} active
              </span>
              <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 font-black tabular-nums">
                {admins} with super admin
              </span>
            </p>
          </div>
        </div>

        <div className="relative mt-3 flex items-center justify-between gap-2 text-[11px] font-bold">
          <span className="truncate text-slate-400 tabular-nums">
            Register, verify and designate a hospital-only super admin per tenant
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 whitespace-nowrap text-slate-300 tabular-nums backdrop-blur">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            {active} LIVE
          </span>
        </div>
      </div>

      {/* ------------------------------------------------ KPI row */}
      <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Total hospitals"
          value={hospitals.length}
          hint="all tenants"
          icon={<Building2 className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#8b5cf6,#6d28d9)"
        />
        <StatCard
          label="Active"
          value={active}
          hint="verified & live"
          icon={<CheckCircle2 className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#10b981,#047857)"
        />
        <StatCard
          label="Pending"
          value={pending}
          hint="awaiting approval"
          icon={<ClipboardList className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#f59e0b,#b45309)"
        />
        <StatCard
          label="Suspended"
          value={suspended}
          hint="paused tenants"
          icon={<Ban className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#ef4444,#b91c1c)"
        />
        <StatCard
          label="Beds"
          value={beds}
          hint="across tenants"
          icon={<BedDouble className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#0ea5e9,#0369a1)"
        />
        <StatCard
          label="Monthly revenue"
          value={`₹${mrr.toLocaleString('en-IN')}`}
          hint={`${paidSubscriptions.filter((sub) => sub.status === 'active').length} active plans`}
          icon={<IndianRupee className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#ec4899,#be185d)"
        />
      </div>

      {/* --------------------------------------------- quick actions */}
      <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <RegistrationLinkCard pendingCount={publicPending.length} />
        </div>
        <AddHospitalForm
          trigger={
            <button
              type="button"
              className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-violet-500/30"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md">
                <Plus className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-black text-slate-800">Onboard a hospital</span>
                <span className="block truncate text-[10px] font-semibold text-slate-400">
                  Register a new tenant and verify it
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
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-emerald-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md">
            <TrendingUp className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-black text-slate-800">Revenue and usage</span>
            <span className="block truncate text-[10px] font-semibold text-slate-400">
              See which tenants are paying and how much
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

      {/* --------------------------------------------- tenant analytics */}
      <div className="grid shrink-0 gap-3 lg:grid-cols-2">
        <Card title="Tenant health" icon={<Activity className="h-4 w-4" />} badge={`${hospitals.length} total`}>
          <div className="space-y-3">
            {statusMix.map((item) => {
              const pct = hospitals.length ? Math.round((item.value / hospitals.length) * 100) : 0
              return (
                <div key={item.label}>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-600">{item.label}</span>
                    <span className={item.text}>{item.value} <span className="font-semibold text-slate-400">({pct}%)</span></span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full bg-gradient-to-r ${item.tone}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <div className="rounded-xl bg-emerald-50 px-3 py-2">
                <p className="text-[9px] font-black uppercase tracking-wide text-emerald-600">Live tenants</p>
                <p className="text-lg font-black text-emerald-800">{active}</p>
              </div>
              <div className="rounded-xl bg-indigo-50 px-3 py-2">
                <p className="text-[9px] font-black uppercase tracking-wide text-indigo-600">Monthly revenue</p>
                <p className="text-lg font-black text-indigo-800">₹{mrr.toLocaleString('en-IN')}</p>
              </div>
            </div>
          </div>
        </Card>

        <Card title="Plan mix" icon={<Layers className="h-4 w-4" />} badge={`${paidSubscriptions.length} subscriptions`}>
          {planMix.length === 0 ? (
            <EmptyState message="No active subscriptions yet." />
          ) : (
            <div className="space-y-3">
              {planMix.map(([name, count], index) => {
                const pct = Math.round((count / maxPlanCount) * 100)
                const tones = ['from-violet-500 to-indigo-500', 'from-sky-500 to-cyan-500', 'from-emerald-500 to-teal-500', 'from-amber-500 to-orange-500', 'from-pink-500 to-rose-500']
                return (
                  <div key={name}>
                    <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                      <span className="flex items-center gap-1.5 text-slate-600">
                        <span className={`h-2 w-2 rounded-full bg-gradient-to-r ${tones[index % tones.length]}`} />
                        {name}
                      </span>
                      <span className="text-slate-500">{count} hospital{count === 1 ? '' : 's'}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full bg-gradient-to-r ${tones[index % tones.length]}`} style={{ width: `${Math.max(6, pct)}%` }} />
                    </div>
                  </div>
                )
              })}
              <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[10px] font-semibold text-slate-500">
                Plan mix is calculated from active and trial subscriptions assigned to hospitals.
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* --------------------------------------------- public requests inbox */}
      {publicPending.length > 0 ? (
        <Card
          title="Registration requests"
          icon={<ClipboardList className="h-4 w-4" />}
          badge={`${publicPending.length} awaiting review`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3 font-medium">Hospital</th>
                  <th className="px-4 py-3 font-medium">Contact person</th>
                  <th className="px-4 py-3 font-medium">Received</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {publicPending.map((h) => {
                  const contact = h as unknown as {
                    hospital_id: number
                    hospital_name: string
                    slug: string
                    city: string | null
                    state: string | null
                    contact_name: string | null
                    contact_phone: string | null
                    contact_email: string | null
                    created_at: Date
                  }
                  return (
                    <tr key={contact.hospital_id} className="bg-amber-50/40 transition-colors hover:bg-amber-50">
                      <td className="px-4 py-3">
                        <Link href={`/saas-admin/hospitals/${contact.hospital_id}`} className="font-medium text-slate-900 hover:text-indigo-600">
                          {contact.hospital_name}
                        </Link>
                        <p className="mt-0.5 text-slate-500">
                          {contact.city || '—'}
                          {contact.state ? `, ${contact.state}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {contact.contact_name ?? '—'}
                        <p className="mt-0.5 text-slate-500">
                          {[contact.contact_phone, contact.contact_email].filter(Boolean).join(' · ') || 'no contact'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{fmtDate(contact.created_at)}</td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/saas-admin/hospitals/${contact.hospital_id}`}
                          className="rounded-full bg-amber-100 px-2.5 py-1 font-black text-amber-700 transition-colors hover:bg-amber-200"
                        >
                          Review →
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <HospitalRegistry
        hospitals={hospitals.map((h) => {
          const planModules = planModuleKeys(h.subscription[0]?.plan.feature_json)
          const overrides = modulesByHospital.get(h.hospital_id)
          return {
            hospital_id: h.hospital_id,
            hospital_name: h.hospital_name,
            slug: h.slug,
            hospital_code: h.hospital_code,
            logo: h.hospital_logo,
            status: h.status,
            city: h.city,
            state: h.state,
            hospital_type: h.hospital_type,
            plan: h.subscription[0]?.plan.name ?? null,
            members: h._count.hospital_user,
            hasSuperAdmin: h.hospital_user.length > 0,
            viaPublic: (h as { registration_source?: string | null }).registration_source === 'public-form',
            created_at: h.created_at.toISOString(),
            modules: MODULE_CATALOG.map((module) => {
              const override = overrides?.get(moduleStorageKey(module.key))
              return {
                key: module.key,
                enabled: override ?? planModules.has(module.key),
              }
            }),
          }
        })}
      />
    </div>
  )
}