'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  BedDouble,
  Building2,
  CalendarDays,
  Check,
  Clock3,
  CreditCard,
  Edit3,
  Globe2,
  Hash,
  ImagePlus,
  LogIn,
  Mail,
  MapPin,
  Phone,
  ReceiptText,
  ShieldCheck,
  ShieldPlus,
  Trash2,
  Truck,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react'
import {
  inputClass,
  labelClass,
  buttonClass,
  ghostButtonClass,
  dangerButtonClass,
  StatusBadge,
  Card,
} from '@/components/saas-admin/ui'

export type HospitalView = {
  hospital_id: number
  hospital_name: string
  slug: string
  hospital_code: string | null
  is_demo: boolean
  hospital_email: string | null
  hospital_type: string
  hospital_logo: string | null
  phone: string | null
  address: string | null
  city: string | null
  state: string | null
  pin_code: string | null
  no_of_beds: number | null
  emergency_available: boolean
  ambulance_contact: string | null
  status: string
  is_verified: boolean
  timezone: string
  contact_name: string | null
  contact_email: string | null
  contact_phone: string | null
  registration_notes: string | null
  registration_source: string
  created_at: string
}

export type HospitalUserView = {
  id: number
  userId: number | null
  role: string
  isActive: boolean
  username: string | null
  email: string | null
  authActive: string | null
}

export type PaymentView = { payment_id: number; amount: string; currency: string; payment_method: string | null; paid_at: string | null }

const STATUS_TRANSITIONS: Record<string, { to: string; label: string; confirm: string }> = {
  pending: { to: 'active', label: 'Approve', confirm: 'Approve this hospital?' },
  active: { to: 'suspended', label: 'Suspend', confirm: 'Suspend this hospital? Its users will be locked out.' },
  suspended: { to: 'active', label: 'Reactivate', confirm: 'Reactivate this hospital?' },
}

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) throw new Error(data?.message ?? 'Request failed')
}

async function put(url: string, body: unknown) {
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) throw new Error(data?.message ?? 'Request failed')
  return data
}

function useMutation() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

export default function HospitalDetail({
  hospital,
  users,
  members,
  subscription,
  payments,
}: {
  hospital: HospitalView
  users: HospitalUserView[]
  members: number
  subscription: { subscription_id: number; status: string; planName: string; period: string | null; autoRenew: boolean } | null
  payments: PaymentView[]
}) {
  return (
    <div className="space-y-5">
      <Link
        href="/saas-admin/hospitals"
        className="inline-flex items-center gap-1.5 text-xs text-slate-500 transition-colors hover:text-indigo-600"
      >
        <ArrowLeft size={13} aria-hidden />
        Back to hospitals
      </Link>

      <div className="relative overflow-hidden rounded-3xl bg-[#0b1026] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="absolute right-[-4rem] top-[-6rem] h-64 w-64 rounded-full bg-violet-500/35 blur-3xl" />
          <div className="absolute bottom-[-7rem] left-[30%] h-56 w-56 rounded-full bg-cyan-500/25 blur-3xl" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            {hospital.hospital_logo ? (
              <img src={hospital.hospital_logo} alt={hospital.hospital_name} className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-2 ring-white/20" />
            ) : (
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-indigo-600 to-cyan-400 text-xl font-black shadow-lg shadow-violet-500/40">
                {hospital.hospital_name.slice(0, 2).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`rounded-full px-2.5 py-1 text-[9px] font-black uppercase ring-1 ${hospital.status === 'active' ? 'bg-emerald-400/15 text-emerald-200 ring-emerald-300/30' : hospital.status === 'pending' ? 'bg-amber-400/15 text-amber-200 ring-amber-300/30' : 'bg-rose-400/15 text-rose-200 ring-rose-300/30'}`}>{hospital.status}</span>
                {hospital.is_verified ? <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[9px] font-bold text-emerald-200 ring-1 ring-white/15"><Check className="h-2.5 w-2.5" /> verified</span> : <span className="rounded-full bg-white/10 px-2.5 py-1 text-[9px] font-bold text-slate-300 ring-1 ring-white/15">not verified</span>}
                {hospital.is_demo ? <span className="inline-flex items-center rounded-full bg-amber-400/20 px-2.5 py-1 text-[9px] font-black text-amber-200 ring-1 ring-amber-300/40">DEMO hospital</span> : null}
                {hospital.hospital_code ? <span className="rounded-full bg-white/10 px-2.5 py-1 font-mono text-[9px] font-black tracking-wider text-white ring-1 ring-white/15">ID {hospital.hospital_code}</span> : null}
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[9px] font-bold text-slate-300 ring-1 ring-white/15">{hospital.hospital_type}</span>
              </div>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight">{hospital.hospital_name}</h1>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-300">{hospital.slug} · hospital #{hospital.hospital_id}</p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[9px] font-semibold text-slate-300">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 ring-1 ring-white/10"><MapPin className="h-2.5 w-2.5 text-cyan-300" /> {hospital.city || '—'}{hospital.state ? `, ${hospital.state}` : ''}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 ring-1 ring-white/10"><BedDouble className="h-2.5 w-2.5 text-sky-300" /> {hospital.no_of_beds ?? 0} beds</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 ring-1 ring-white/10"><Users className="h-2.5 w-2.5 text-emerald-300" /> {members} users</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusTransition hospital={hospital} />
            <DemoToggle hospital={hospital} />
            <HospitalLogoUpload hospital={hospital} />
            <EditProfile hospital={hospital} />
            <DeleteHospital hospital={hospital} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[
          { label: 'Beds', value: hospital.no_of_beds ?? '—', icon: BedDouble, tone: 'from-sky-500 to-blue-600' },
          { label: 'Hospital users', value: members, icon: Users, tone: 'from-emerald-500 to-teal-600' },
          { label: 'Plan', value: subscription?.planName ?? 'No plan', icon: CreditCard, tone: 'from-violet-500 to-fuchsia-600' },
          { label: 'Created', value: new Date(hospital.created_at).toLocaleDateString('en-IN'), icon: CalendarDays, tone: 'from-amber-500 to-orange-600' },
        ].map((stat) => (
          <div key={stat.label} className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${stat.tone} text-white shadow`}><stat.icon className="h-4 w-4" /></span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-black text-slate-800">{String(stat.value)}</span>
              <span className="mt-0.5 block text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">{stat.label}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Profile" icon={<Building2 size={14} aria-hidden />}>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {[
                { label: 'Email', value: hospital.hospital_email ?? '—', icon: Mail, tone: 'border-sky-100 bg-gradient-to-br from-sky-50 to-white', iconTone: 'from-sky-500 to-blue-600' },
                { label: 'Phone', value: hospital.phone ?? '—', icon: Phone, tone: 'border-emerald-100 bg-gradient-to-br from-emerald-50 to-white', iconTone: 'from-emerald-500 to-teal-600' },
                { label: 'Type', value: hospital.hospital_type, icon: Building2, tone: 'border-violet-100 bg-gradient-to-br from-violet-50 to-white', iconTone: 'from-violet-500 to-fuchsia-600' },
                { label: 'City', value: hospital.city ?? '—', icon: MapPin, tone: 'border-indigo-100 bg-gradient-to-br from-indigo-50 to-white', iconTone: 'from-indigo-500 to-blue-600' },
                { label: 'State', value: hospital.state ?? '—', icon: Globe2, tone: 'border-cyan-100 bg-gradient-to-br from-cyan-50 to-white', iconTone: 'from-cyan-500 to-sky-600' },
                { label: 'PIN code', value: hospital.pin_code ?? '—', icon: Hash, tone: 'border-slate-200 bg-gradient-to-br from-slate-50 to-white', iconTone: 'from-slate-500 to-slate-700' },
                { label: 'Timezone', value: hospital.timezone, icon: Clock3, tone: 'border-teal-100 bg-gradient-to-br from-teal-50 to-white', iconTone: 'from-teal-500 to-emerald-600' },
                { label: 'Emergency', value: hospital.emergency_available ? 'Available' : 'No', icon: AlertCircle, tone: 'border-rose-100 bg-gradient-to-br from-rose-50 to-white', iconTone: 'from-rose-500 to-red-600' },
                { label: 'Ambulance', value: hospital.ambulance_contact ?? '—', icon: Truck, tone: 'border-amber-100 bg-gradient-to-br from-amber-50 to-white', iconTone: 'from-amber-500 to-orange-600' },
                { label: 'Beds', value: hospital.no_of_beds == null ? '—' : String(hospital.no_of_beds), icon: BedDouble, tone: 'border-blue-100 bg-gradient-to-br from-blue-50 to-white', iconTone: 'from-blue-500 to-indigo-600' },
              ].map((item) => (
                <div key={item.label} className={`rounded-xl border p-2.5 ${item.tone}`}>
                  <div className="flex items-center gap-2">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br ${item.iconTone} text-white shadow-sm`}><item.icon className="h-3 w-3" /></span>
                    <p className="text-[8px] font-black uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                  </div>
                  <p className="mt-1.5 truncate text-[11px] font-bold text-slate-800">{item.value}</p>
                </div>
              ))}
            </div>
            {hospital.address ? (
              <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-100 bg-gradient-to-r from-amber-50 to-white px-3 py-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <p className="text-[11px] leading-relaxed text-slate-600">{hospital.address}</p>
              </div>
            ) : null}
          </Card>

          {hospital.registration_source === 'public-form' || hospital.contact_name ? (
            <Card title="Registration request" icon={<UserCheck size={14} aria-hidden />} badge="via public link">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs sm:grid-cols-3">
                {[
                  ['Contact person', hospital.contact_name ?? '—'],
                  ['Contact phone', hospital.contact_phone ?? '—'],
                  ['Contact email', hospital.contact_email ?? '—'],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[11px] uppercase tracking-wide text-slate-500">{k}</dt>
                    <dd className="mt-0.5 text-slate-700">{v}</dd>
                  </div>
                ))}
              </dl>
              {hospital.registration_notes ? (
                <p className="mt-3 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-slate-600">
                  “{hospital.registration_notes}”
                </p>
              ) : null}
              {hospital.status === 'pending' ? (
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  Verify by phone/email, then press <span className="font-bold text-slate-700">Approve</span> above
                  to activate. After approval, designate the hospital-only super admin and assign a plan.
                </p>
              ) : null}
            </Card>
          ) : null}

          <Card title="Hospital users" icon={<Users size={14} aria-hidden />} badge={`${users.length} of ${members}`}>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Every user-management account assigned to this hospital. Membership is how tenancy is decided at
              sign-in, so these are the accounts that can actually enter this tenant.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white px-3 py-2">
                <p className="text-[9px] font-black uppercase tracking-wide text-emerald-600">Active users</p>
                <p className="text-xl font-black text-emerald-800">{users.filter((user) => user.isActive).length}</p>
              </div>
              <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white px-3 py-2">
                <p className="text-[9px] font-black uppercase tracking-wide text-indigo-600">Can sign in</p>
                <p className="text-xl font-black text-indigo-800">{users.filter((user) => user.isActive && (!user.authActive || user.authActive === 'Y')).length}</p>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {users.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-5 text-center text-xs font-semibold text-slate-500">
                  No users assigned to this hospital yet.
                </p>
              ) : (
                users.map((s) => (
                  <div key={s.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${s.isActive ? 'border-slate-100 bg-white hover:bg-slate-50/70' : 'border-slate-100 bg-slate-50 opacity-70'}`}>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 text-[10px] font-black text-white">
                        {(s.username ?? '?').slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 text-xs font-black text-slate-900">
                          {s.username ?? `user #${s.userId ?? '?'}`}
                          <span className="rounded-full bg-violet-50 px-1.5 py-0.5 text-[8px] font-black uppercase text-violet-700 ring-1 ring-violet-100">{s.role}</span>
                          {s.authActive && s.authActive !== 'Y' ? <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[8px] font-black text-rose-600">login off</span> : null}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {s.email ?? 'no email'} · {s.isActive ? 'membership active' : 'membership disabled'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <AutoLogin userId={s.userId} hospitalId={hospital.hospital_id} username={s.username} active={s.isActive} signInEnabled={s.authActive} />
                      <MemberToggle userId={s.userId} hospitalId={hospital.hospital_id} active={s.isActive} />
                      <RevokeSuperadmin userId={s.userId} hospitalId={hospital.hospital_id} username={s.username} />
                    </div>
                  </div>
                ))
              )}
            </div>

            <AddSuperadmin hospitalId={hospital.hospital_id} hospitalName={hospital.hospital_name} />
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Subscription" icon={<ReceiptText size={14} aria-hidden />}>
            {subscription ? (
              <div className="space-y-3 text-xs">
                <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-3 text-white shadow-md">
                  <div aria-hidden className="absolute -right-5 -top-5 h-20 w-20 rounded-full bg-white/15 blur-2xl" />
                  <p className="relative text-[8px] font-black uppercase tracking-[0.16em] text-indigo-200">Current plan</p>
                  <p className="relative mt-1 text-lg font-black">{subscription.planName}</p>
                  <div className="relative mt-1 flex items-center gap-2">
                    <StatusBadge status={subscription.status} />
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold ring-1 ring-white/20">{subscription.autoRenew ? 'auto-renew on' : 'auto-renew off'}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="flex items-center gap-1.5 text-slate-500"><CalendarDays className="h-3 w-3" /> Period ends</span>
                  <span className="font-bold text-slate-700">{subscription.period ? new Date(subscription.period).toLocaleDateString('en-IN') : '—'}</span>
                </div>
                <Link href={`/saas-admin/subscriptions/${subscription.subscription_id}`} className={`${ghostButtonClass} w-full`}>
                  Manage subscription →
                </Link>
              </div>
            ) : (
              <div className="text-xs">
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-5 text-center">
                  <CreditCard className="mx-auto h-6 w-6 text-slate-300" />
                  <p className="mt-2 font-semibold text-slate-500">No active subscription on this hospital.</p>
                </div>
                <Link href="/saas-admin/subscriptions" className={`${buttonClass} mt-3 w-full`}>
                  Assign a plan →
                </Link>
              </div>
            )}
          </Card>

          <Card title="Recent payments" icon={<ReceiptText size={14} aria-hidden />}>
            {payments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs font-semibold text-slate-500">No paid payments recorded.</p>
            ) : (
              <ul className="space-y-2">
                {payments.map((p) => (
                  <li key={p.payment_id} className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 px-2.5 py-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700"><ReceiptText className="h-3.5 w-3.5" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold text-slate-700">{p.payment_method ?? 'manual'}</p>
                      <p className="text-[9px] text-slate-400">{p.paid_at ? new Date(p.paid_at).toLocaleDateString('en-IN') : '—'}</p>
                    </div>
                    <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-700 ring-1 ring-emerald-100">{p.currency} {Number(p.amount).toLocaleString('en-IN')}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function StatusTransition({ hospital }: { hospital: HospitalView }) {
  const transition = STATUS_TRANSITIONS[hospital.status]
  const { busy, error, run } = useMutation()
  if (!transition) return null
  return (
    <>
      {error ? <p className="text-[11px] text-red-600">{error}</p> : null}
      <button
        type="button"
        className={transition.to === 'active' ? buttonClass : dangerButtonClass}
        disabled={busy}
        onClick={() => run(() => post(`/api/saas-admin/hospitals/${hospital.hospital_id}/status`, { status: transition.to }))}
      >
        {transition.label}
      </button>
    </>
  )
}

function DemoToggle({ hospital }: { hospital: HospitalView }) {
  const { busy, error, run } = useMutation()
  return (
    <>
      {error ? <span className="text-[11px] font-semibold text-red-300">{error}</span> : null}
      <button
        type="button"
        title={hospital.is_demo ? 'Unmark as the demo hospital' : 'Mark as the demo hospital for lead trials'}
        className={ghostButtonClass}
        disabled={busy}
        onClick={() => run(() => put(`/api/saas-admin/hospitals/${hospital.hospital_id}`, { is_demo: !hospital.is_demo }))}
      >
        <BadgeCheck size={13} aria-hidden />
        {busy ? 'Saving…' : hospital.is_demo ? 'Unmark demo' : 'Mark as demo'}
      </button>
    </>
  )
}

function DeleteHospital({ hospital }: { hospital: HospitalView }) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const { busy, error, run } = useMutation()
  return (
    <>
      {confirming ? (
        <span className="inline-flex items-center gap-2 rounded-xl border border-red-300/40 bg-red-500/10 px-3 py-1.5 text-[11px] font-bold text-red-200">
          Delete “{hospital.hospital_name}” forever? Empty test/duplicate tenants only — lived-in hospitals are refused.
          <button
            type="button"
            className="rounded-lg bg-red-600 px-2.5 py-1 text-[10px] font-black text-white transition hover:bg-red-500 disabled:opacity-50"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await post(`/api/saas-admin/hospitals/${hospital.hospital_id}/delete`, {})
                router.push('/saas-admin/hospitals')
              })
            }
          >
            {busy ? 'Deleting…' : 'Yes, delete'}
          </button>
          <button
            type="button"
            className="rounded-lg border border-white/20 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-white/10"
            disabled={busy}
            onClick={() => setConfirming(false)}
          >
            Keep
          </button>
        </span>
      ) : (
        <button type="button" className={dangerButtonClass} onClick={() => setConfirming(true)} title="Permanently delete this hospital and its empty-tenant data">
          <Trash2 size={13} aria-hidden /> Delete
        </button>
      )}
      {error ? <span className="block w-full text-[11px] font-semibold text-red-300">{error}</span> : null}
    </>
  )
}

function HospitalLogoUpload({ hospital }: { hospital: HospitalView }) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const { busy, error, run } = useMutation()

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          void run(async () => {
            const form = new FormData()
            form.append('logo', file)
            const response = await fetch(`/api/saas-admin/hospitals/${hospital.hospital_id}/logo`, {
              method: 'POST',
              body: form,
            })
            const json = await response.json().catch(() => null)
            if (!response.ok || !json?.success) throw new Error(json?.message ?? 'Logo upload failed')
          })
        }}
      />
      <button
        type="button"
        className={ghostButtonClass}
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        title="Upload this hospital's logo"
      >
        <ImagePlus size={13} aria-hidden />
        {busy ? 'Uploading…' : hospital.hospital_logo ? 'Change logo' : 'Add logo'}
      </button>
      {error ? <span className="text-[10px] font-semibold text-rose-200">{error}</span> : null}
    </>
  )
}

function EditProfile({ hospital }: { hospital: HospitalView }) {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({
    hospital_email: hospital.hospital_email ?? '',
    phone: hospital.phone ?? '',
    address: hospital.address ?? '',
    city: hospital.city ?? '',
    state: hospital.state ?? '',
    pin_code: hospital.pin_code ?? '',
    no_of_beds: hospital.no_of_beds == null ? '' : String(hospital.no_of_beds),
  })
  const { busy, error, run } = useMutation()

  return (
    <>
      <button type="button" className={ghostButtonClass} onClick={() => setOpen(true)}>
        <Edit3 size={13} aria-hidden />
        Edit
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="-mx-5 -mt-5 mb-4 flex items-center justify-between gap-2 rounded-t-2xl border-b border-white/15 bg-gradient-to-r from-indigo-600 to-cyan-500 px-5 py-3">
              <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-white">
                <Building2 size={15} aria-hidden />
                Edit hospital profile
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-1 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
                aria-label="Close"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
            <form
              className="mt-4 grid grid-cols-2 gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                void run(async () => {
                  await post(`/api/saas-admin/hospitals/${hospital.hospital_id}`, {
                    hospital_email: values.hospital_email || null,
                    phone: values.phone || null,
                    address: values.address || null,
                    city: values.city || null,
                    state: values.state || null,
                    pin_code: values.pin_code || null,
                    no_of_beds: values.no_of_beds ? Number(values.no_of_beds) : null,
                  })
                  setOpen(false)
                })
              }}
            >
              {[
                ['hospital_email', 'Email', 'email'],
                ['phone', 'Phone', 'tel'],
                ['city', 'City'],
                ['state', 'State'],
                ['pin_code', 'PIN code'],
                ['no_of_beds', 'Beds', 'number'],
              ].map(([key, label, type]) => (
                <div key={key}>
                  <label className={labelClass} htmlFor={key}>
                    {label}
                  </label>
                  <input
                    id={key}
                    type={(type as string) || 'text'}
                    value={values[key]}
                    onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                    className={`${inputClass} mt-1.5`}
                  />
                </div>
              ))}
              <div className="col-span-2">
                <label className={labelClass} htmlFor="address">
                  Address
                </label>
                <textarea
                  id="address"
                  rows={2}
                  value={values.address}
                  onChange={(e) => setValues((v) => ({ ...v, address: e.target.value }))}
                  className={`${inputClass} mt-1.5 resize-none`}
                />
              </div>
              {error ? <p className="col-span-2 text-xs text-red-600">{error}</p> : null}
              <div className="col-span-2 flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className={buttonClass} disabled={busy}>
                  {busy ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}

function AddSuperadmin({ hospitalId, hospitalName }: { hospitalId: number; hospitalName: string }) {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const { busy, error, run } = useMutation()

  return (
    <>
      <button type="button" className={`${buttonClass} mt-4`} onClick={() => setOpen(true)}>
        <ShieldPlus size={13} aria-hidden />
        Designate super admin
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="-mx-5 -mt-5 mb-4 flex items-center justify-between gap-2 rounded-t-2xl border-b border-white/15 bg-gradient-to-r from-indigo-600 to-cyan-500 px-5 py-3">
              <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-white">
                <ShieldPlus size={15} aria-hidden />
                Designate hospital super admin
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-1 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
                aria-label="Close"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Creates the sign-in account for <span className="text-slate-700">{hospitalName}</span>. The username
              must be unique across the platform.
            </p>
            <form
              className="mt-4 space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                void run(async () => {
                  await post(`/api/saas-admin/hospitals/${hospitalId}/admins`, {
                    username: values.username,
                    password: values.password,
                    email: values.email || null,
                    fullName: values.fullName || null,
                  })
                  setValues({})
                  setOpen(false)
                })
              }}
            >
              {[
                { key: 'username', label: 'Username', required: true },
                { key: 'password', label: 'Password (min 8 chars)', type: 'password', required: true },
                { key: 'fullName', label: 'Full name' },
                { key: 'email', label: 'Email', type: 'email' },
              ].map((f) => (
                <div key={f.key}>
                  <label className={labelClass} htmlFor={`sa-${f.key}`}>
                    {f.label}
                  </label>
                  <input
                    id={`sa-${f.key}`}
                    type={f.type ?? 'text'}
                    required={f.required}
                    value={values[f.key] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    className={`${inputClass} mt-1.5`}
                  />
                </div>
              ))}
              {error ? <p className="text-xs text-red-600">{error}</p> : null}
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className={buttonClass} disabled={busy}>
                  {busy ? 'Creating…' : 'Create account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}

function RevokeSuperadmin({
  userId,
  hospitalId,
  username,
}: {
  userId: number | null
  hospitalId: number
  username: string | null
}) {
  const { busy, error, run } = useMutation()
  const [confirm, setConfirm] = useState(false)

  if (userId == null) return null

  return (
    <>
      {error ? <p className="text-[11px] text-red-600">{error}</p> : null}
      {confirm ? (
        <button
          type="button"
          className={dangerButtonClass}
          disabled={busy}
          onClick={() => {
            setConfirm(false)
            void run(() => post(`/api/saas-admin/hospitals/${hospitalId}/admins/${userId}`))
          }}
        >
          {busy ? 'Revoking…' : 'Confirm revoke'}
        </button>
      ) : (
        <button type="button" className={ghostButtonClass} onClick={() => setConfirm(true)} title={`Revoke ${username ?? 'account'}`}>
          <Trash2 size={13} aria-hidden />
        </button>
      )}
    </>
  )
}

/**
 * Platform "Auto-login": sign in as this hospital superadmin in one click.
 *
 * POSTs to the impersonate endpoint (which mints the hospital session and
 * swaps the cookie), then navigates the browser to the hospital dashboard.
 * Only offered for sign-in-capable rows; the API re-checks everything anyway.
 */
function AutoLogin({
  userId,
  hospitalId,
  username,
  active,
  signInEnabled,
}: {
  userId: number | null
  hospitalId: number
  username: string | null
  active: boolean
  signInEnabled: string | null
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (userId == null) return null
  const canEnter = active && (!signInEnabled || signInEnabled === 'Y')
  if (!canEnter) return null

  async function enter() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/saas-admin/hospitals/${hospitalId}/impersonate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) throw new Error(data?.message ?? 'Request failed')
      // Hard navigation on purpose: the impersonate endpoint just replaced the
      // session cookie, and only a full document load guarantees proxy +
      // every server layout re-evaluates the new hospital session together.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = '/'
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
      setBusy(false)
      setConfirm(false)
    }
  }

  return (
    <>
      {error ? <p className="text-[11px] text-red-600">{error}</p> : null}
      {confirm ? (
        <button
          type="button"
          className={buttonClass}
          disabled={busy}
          onClick={enter}
          title={`Sign in as ${username ?? 'this account'}. Your platform session will be replaced.`}
        >
          <LogIn size={13} aria-hidden />
          {busy ? 'Entering…' : 'Confirm auto-login'}
        </button>
      ) : (
        <button
          type="button"
          className={ghostButtonClass}
          onClick={() => setConfirm(true)}
          title={`Auto-login as ${username ?? 'this account'}`}
        >
          <LogIn size={13} aria-hidden />
          Auto-login
        </button>
      )}
    </>
  )
}

function MemberToggle({
  userId,
  hospitalId,
  active,
}: {
  userId: number | null
  hospitalId: number
  active: boolean
}) {
  const { busy, run } = useMutation()
  if (userId == null) return null
  return (
    <button
      type="button"
      className={active ? ghostButtonClass : buttonClass}
      disabled={busy}
      title={active ? 'Disable membership (locks the account out)' : 'Enable membership'}
      onClick={() => run(() => post(`/api/saas-admin/hospitals/${hospitalId}/members/${userId}/active`, { active: !active }))}
    >
      {active ? <UserX size={13} aria-hidden /> : <UserCheck size={13} aria-hidden />}
      {active ? 'Disable' : 'Enable'}
    </button>
  )
}