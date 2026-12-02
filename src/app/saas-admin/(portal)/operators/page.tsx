import Link from 'next/link'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import {
  Ban,
  Building2,
  CheckCircle2,
  ClipboardList,
  EyeOff,
  Lock,
  Plus,
  ShieldCheck,
  TrendingUp,
  UserCog,
} from 'lucide-react'
import { StatusBadge, EmptyState, Card, StatCard, headerButtonClass } from '@/components/saas-admin/ui'
import { parseOperatorPermissions, OPERATOR_ACCESS_SECTIONS } from '@/lib/operator-access'
import AddOperatorForm from './add-operator-form'
import OperatorAccessPopup from './operator-access-popup'
import OperatorRolesManager from './operator-roles-manager'

export const metadata = { title: 'Operators · Platform Administration' }

export default async function OperatorsPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')

  const operators = await prisma.saas_superadmin.findMany({ orderBy: { id: 'asc' } })

  const active = operators.filter((o) => o.status === 'active').length
  const suspended = operators.filter((o) => o.status === 'suspended').length
  const readonly = operators.filter((o) => o.role === 'readonly').length
  const ipLocked = operators.filter((o) => o.allowedIp).length
  const twoFactor = operators.filter((o) => o.twoFactorEnabled === 'Y').length
  const me = await getSuperAdminAccount()

  return (
    <div className="flex flex-col gap-3">
      {/* ------------------------------------------------ hero banner */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-amber-500/40" />
          <div className="orb bottom-[-8rem] left-[28%] h-64 w-64 bg-orange-500/30" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-rose-500/20" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />
        </div>

        <div className="relative flex min-w-0 items-start gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg shadow-amber-500/40"
            style={{ background: 'linear-gradient(135deg,#f59e0b,#b45309)' }}
          >
            <UserCog className="h-7 w-7 text-white" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.28em] text-amber-300 uppercase">
              Console · Access
            </p>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
              Operator{' '}
              <span className="bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300 bg-clip-text text-transparent">
                Team
              </span>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold text-slate-300">
              <span className="truncate">Platform accounts only — never hospital members</span>
              <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 font-black tabular-nums">
                {operators.length} accounts
              </span>
              <span className="flex shrink-0 items-center gap-1 tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                {active} active
              </span>
            </p>
          </div>
        </div>

        <div className="relative mt-3 flex items-center justify-between gap-2 text-[11px] font-bold">
          <span className="truncate text-slate-400 tabular-nums">
            Create accounts, reset credentials, and strip access the moment it is no longer needed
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
          label="Operators"
          value={operators.length}
          hint="platform accounts"
          icon={<UserCog className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#f59e0b,#b45309)"
        />
        <StatCard
          label="Active"
          value={active}
          hint="can sign in"
          icon={<CheckCircle2 className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#10b981,#047857)"
        />
        <StatCard
          label="Suspended"
          value={suspended}
          hint="access stripped"
          icon={<Ban className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#ef4444,#b91c1c)"
        />
        <StatCard
          label="Read-only"
          value={readonly}
          hint="cannot make changes"
          icon={<EyeOff className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#0ea5e9,#0369a1)"
        />
        <StatCard
          label="IP-locked"
          value={ipLocked}
          hint="restricted entry"
          icon={<Lock className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#3b82f6,#1d4ed8)"
        />
        <StatCard
          label="2FA on"
          value={twoFactor}
          hint="authenticator enrolled"
          icon={<ShieldCheck className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#ec4899,#be185d)"
        />
      </div>

      {/* --------------------------------------------- quick actions */}
      <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
        <AddOperatorForm
          trigger={
            <button
              type="button"
              className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-amber-500/30"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md">
                <Plus className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-black text-slate-800">New operator</span>
                <span className="block truncate text-[10px] font-semibold text-slate-400">
                  Grant a console role to a trusted account
                </span>
              </span>
            </button>
          }
        />
        <Link
          href="/saas-admin"
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-violet-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md">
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
          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-500/30"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md">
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
      </div>

      {/* --------------------------------------------- platform roles */}
      <OperatorRolesManager canManage={me?.role === 'superadmin'} />

      {/* --------------------------------------------- accounts table */}
      <Card
        title="Operator accounts"
        icon={<UserCog className="h-4 w-4" />}
        badge={`${operators.length} accounts`}
        actions={
          <AddOperatorForm
            trigger={
              <button type="button" className={headerButtonClass}>
                <Plus size={14} aria-hidden />
                Add operator
              </button>
            }
          />
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 font-medium">Operator</th>
                <th className="px-4 py-3 font-medium">Role / sidebar options</th>
                <th className="px-4 py-3 font-medium">Sidebar access</th>
                <th className="px-4 py-3 font-medium">2FA</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Last login</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {operators.map((o) => (
                <tr key={o.id} className="transition-colors hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/saas-admin/operators/${o.id}`} className="font-medium text-slate-900 hover:text-indigo-600">
                      {o.fullName ?? o.username}
                    </Link>
                    <p className="mt-0.5 text-slate-500">
                      @{o.username}
                      {o.email ? ` · ${o.email}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    <span className="font-semibold">{o.role}</span>
                    <OperatorAccessPopup
                      operator={{
                        id: o.id,
                        username: o.username,
                        role: o.role,
                        permissions: o.permissions,
                      }}
                    />
                  </td>
                  <td className="px-4 py-3">
                    {o.role === 'superadmin' ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-700 ring-1 ring-emerald-100">All sections</span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-600">
                        {parseOperatorPermissions(o.permissions)?.length ?? OPERATOR_ACCESS_SECTIONS.length} / {OPERATOR_ACCESS_SECTIONS.length}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{o.twoFactorEnabled === 'Y' ? 'on' : 'off'}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={o.status} />
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {o.lastLoginAt ? o.lastLoginAt.toLocaleDateString('en-IN') : 'never'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/saas-admin/operators/${o.id}`} className="rounded-full bg-slate-100 px-2.5 py-1 font-black text-slate-600 transition-colors hover:bg-indigo-100 hover:text-indigo-700">
                      Open →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
            {operators.length === 0 ? <EmptyState message="No platform operators." /> : null}
          </table>
        </div>
      </Card>
    </div>
  )
}