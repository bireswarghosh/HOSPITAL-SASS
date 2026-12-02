'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Ambulance,
  Activity,
  BedDouble,
  Boxes,
  CalendarCheck,
  Check,
  FlaskConical,
  Layers,
  MessageCircle,
  Package,
  Pill,
  Power,
  ReceiptText,
  Salad,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Users,
  X,
} from 'lucide-react'
import { inputClass, labelClass, Card } from '@/components/saas-admin/ui'
import { MODULE_CATALOG as MODULE_META, MODULE_GROUPS } from '@/lib/module-catalog'

export type PlanView = {
  plan_id: number
  name: string
  code: string
  description: string | null
  price_monthly: string
  price_yearly: string
  currency: string
  feature_json: string
  limits_json: string
  is_active: boolean
}

export type PlanSubscriptionView = { subscription_id: number; hospital_name: string; hospital_status: string; status: string }

const FEATURE_META = [
  { key: 'ai', label: 'AI features', description: 'Summaries, analytics and document AI', icon: Sparkles },
  { key: 'whatsapp', label: 'WhatsApp', description: 'Broadcasts and patient messaging', icon: MessageCircle },
  { key: 'ambulance', label: 'Ambulance', description: 'Ambulance fleet and pickup requests', icon: Ambulance },
  { key: 'app_booking', label: 'App booking', description: 'Booking App patient flows', icon: CalendarCheck },
  { key: 'dedicated', label: 'Dedicated support', description: 'Priority / dedicated account manager', icon: ShieldCheck },
] as const

const LIMIT_META = [
  { key: 'max_beds', label: 'Maximum beds', icon: BedDouble, hint: '999 means effectively unlimited' },
  { key: 'max_users', label: 'Maximum users', icon: Users, hint: 'Staff logins allowed on this plan' },
  { key: 'max_doctors', label: 'Maximum doctors', icon: Stethoscope, hint: 'Doctor master records allowed' },
] as const

function parseObject(value: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export default function PlanDetail({ plan, subscriptions }: { plan: PlanView; subscriptions: PlanSubscriptionView[] }) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card title="Plan configuration" icon={<SlidersHorizontal size={14} aria-hidden />}>
          <EditPlanFields plan={plan} />
        </Card>
      </div>

      <div className="space-y-5">
        <Card title="Plan status" icon={<Power size={14} aria-hidden />}>
          <PlanStatus plan={plan} />
        </Card>

        <Card title="Sold to" icon={<ReceiptText size={14} aria-hidden />} badge={`${subscriptions.length}`}>
          {subscriptions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-6 text-center">
              <ReceiptText className="mx-auto h-6 w-6 text-slate-300" />
              <p className="mt-2 text-xs font-semibold text-slate-500">This plan has not been assigned yet.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {subscriptions.map((s) => (
                <li key={s.subscription_id} className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
                  <Link href={`/saas-admin/subscriptions/${s.subscription_id}`} className="text-xs font-bold text-slate-700 hover:text-indigo-600">
                    {s.hospital_name}
                  </Link>
                  <p className="text-[10px] text-slate-500">
                    Subscription {s.status} · Hospital {s.hospital_status}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

function PlanStatus({ plan }: { plan: PlanView }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState(plan.is_active)

  async function toggle() {
    setBusy(true)
    setError(null)
    try {
      const next = !active
      const res = await fetch(`/api/saas-admin/plans/${plan.plan_id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: next }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message ?? 'Request failed')
      setActive(next)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className={`rounded-2xl border p-4 ${active ? 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-white' : 'border-slate-200 bg-slate-50'}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.16em] text-slate-400">Plan visibility</p>
            <p className={`mt-1 text-lg font-black ${active ? 'text-emerald-700' : 'text-slate-600'}`}>{active ? 'Active' : 'Inactive'}</p>
            <p className="text-[10px] font-semibold text-slate-500">{active ? 'Available for new subscriptions' : 'Hidden from new subscriptions'}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={active}
            onClick={() => void toggle()}
            disabled={busy}
            className={`relative h-9 w-16 shrink-0 rounded-full p-1 transition ${active ? 'bg-emerald-500' : 'bg-slate-300'} disabled:opacity-50`}
          >
            <span className={`flex h-7 w-7 items-center justify-center rounded-full bg-white shadow-md transition-transform ${active ? 'translate-x-7' : 'translate-x-0'}`}>
              <span className={`h-2 w-2 rounded-full ${active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            </span>
          </button>
        </div>
        {error ? <p className="mt-2 text-[11px] font-semibold text-red-600">{error}</p> : null}
      </div>
      <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[10px] font-semibold text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5 text-indigo-500" />
        Inactive plans keep existing subscriptions but cannot be selected for new hospitals.
      </div>
    </div>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition ${checked ? 'bg-emerald-500' : 'bg-slate-300'}`}
    >
      <span className={`flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`}>
        {checked ? <Check className="h-3 w-3 text-emerald-600" /> : <X className="h-3 w-3 text-slate-400" />}
      </span>
    </button>
  )
}

function EditPlanFields({ plan }: { plan: PlanView }) {
  const router = useRouter()
  const baseFeatures = useMemo(() => parseObject(plan.feature_json), [plan.feature_json])
  const baseLimits = useMemo(() => parseObject(plan.limits_json), [plan.limits_json])
  const baseModules = Array.isArray(baseFeatures.modules) ? (baseFeatures.modules as string[]) : []

  const [values, setValues] = useState({
    name: plan.name,
    description: plan.description ?? '',
    price_monthly: plan.price_monthly,
    price_yearly: plan.price_yearly,
    currency: plan.currency,
  })
  const [features, setFeatures] = useState<Record<string, boolean>>(() => {
    const out: Record<string, boolean> = {}
    for (const meta of FEATURE_META) out[meta.key] = Boolean(baseFeatures[meta.key])
    return out
  })
  const [modules, setModules] = useState<string[]>(baseModules)
  const [limits, setLimits] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {}
    for (const meta of LIMIT_META) out[meta.key] = String(baseLimits[meta.key] ?? '')
    return out
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  function set(key: keyof typeof values, value: string) {
    setValues((v) => ({ ...v, [key]: value }))
    setSaved(false)
  }

  function toggleFeature(key: string) {
    setFeatures((current) => ({ ...current, [key]: !current[key] }))
    setSaved(false)
  }

  function toggleModule(key: string) {
    setModules((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key])
    setSaved(false)
  }

  function toggleGroup(keys: string[]) {
    setModules((current) => {
      const allEnabled = keys.every((key) => current.includes(key))
      return allEnabled
        ? current.filter((key) => !keys.includes(key))
        : Array.from(new Set([...current, ...keys]))
    })
    setSaved(false)
  }

  const canBulkToggle = (group: string) => group !== 'Custom'

  function setLimit(key: string, value: string) {
    setLimits((current) => ({ ...current, [key]: value }))
    setSaved(false)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const feature_json: Record<string, unknown> = { ...baseFeatures, ...features, modules }
      for (const meta of FEATURE_META) feature_json[meta.key] = features[meta.key]
      const limits_json: Record<string, unknown> = { ...baseLimits }
      for (const meta of LIMIT_META) {
        const n = Number(limits[meta.key])
        limits_json[meta.key] = Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
      }
      const res = await fetch(`/api/saas-admin/plans/${plan.plan_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: values.name,
          description: values.description || null,
          price_monthly: values.price_monthly ? Number(values.price_monthly) : 0,
          price_yearly: values.price_yearly ? Number(values.price_yearly) : 0,
          currency: values.currency,
          feature_json,
          limits_json,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message ?? 'Request failed')
      setSaved(true)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  const unknownModules = baseModules.filter((m) => !MODULE_META.some((meta) => meta.key === m))

  return (
    <form onSubmit={submit} className="space-y-5">
      <section>
        <SectionTitle icon={<ReceiptText size={13} />} title="Identity & pricing" subtitle="Plan name, description and billing" />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="p-name">Name <span className="text-red-500">*</span></label>
            <input id="p-name" required value={values.name} onChange={(e) => set('name', e.target.value)} className={`${inputClass} mt-1.5`} />
          </div>
          <div>
            <label className={labelClass} htmlFor="p-code">Code</label>
            <input id="p-code" disabled value={plan.code} className={`${inputClass} mt-1.5 opacity-60`} />
            <p className="mt-1 text-[10px] text-slate-400">Locked while subscriptions reference this plan.</p>
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="p-description">Description</label>
            <input id="p-description" value={values.description} onChange={(e) => set('description', e.target.value)} className={`${inputClass} mt-1.5`} />
          </div>
          <div>
            <label className={labelClass} htmlFor="p-monthly">Monthly price (₹)</label>
            <input id="p-monthly" type="number" min="0" step="0.01" value={values.price_monthly} onChange={(e) => set('price_monthly', e.target.value)} className={`${inputClass} mt-1.5`} />
          </div>
          <div>
            <label className={labelClass} htmlFor="p-yearly">Yearly price (₹)</label>
            <input id="p-yearly" type="number" min="0" step="0.01" value={values.price_yearly} onChange={(e) => set('price_yearly', e.target.value)} className={`${inputClass} mt-1.5`} />
          </div>
          <div>
            <label className={labelClass} htmlFor="p-currency">Currency</label>
            <input id="p-currency" value={values.currency} onChange={(e) => set('currency', e.target.value)} className={`${inputClass} mt-1.5`} />
          </div>
        </div>
      </section>

      <section>
        <SectionTitle icon={<Sparkles size={13} />} title="Feature switches" subtitle="Yes / No controls stored in feature_json" />
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {FEATURE_META.map((meta) => {
            const Icon = meta.icon
            const enabled = Boolean(features[meta.key])
            return (
              <div key={meta.key} className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition ${enabled ? 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-white' : 'border-slate-200 bg-slate-50/70'}`}>
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-white text-slate-400 ring-1 ring-slate-200'}`}><Icon className="h-4 w-4" /></span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800">{meta.label}</p>
                    <p className="truncate text-[10px] text-slate-500">{meta.description}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={`text-[10px] font-black ${enabled ? 'text-emerald-600' : 'text-slate-400'}`}>{enabled ? 'YES' : 'NO'}</span>
                  <Toggle checked={enabled} onChange={() => toggleFeature(meta.key)} label={`${meta.label} ${enabled ? 'yes' : 'no'}`} />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <SectionTitle icon={<Layers size={13} />} title="Included modules" subtitle="Every system section available on this plan" />
        <div className="mt-3 space-y-3">
          {[...MODULE_GROUPS, 'Custom'].map((group) => {
            const items = group === 'Custom'
              ? unknownModules.map((key) => ({ key, label: key.toUpperCase(), icon: Package, group: 'Custom' as const }))
              : MODULE_META.filter((meta) => meta.group === group)
            if (items.length === 0) return null
            const enabledCount = items.filter((item) => modules.includes(item.key)).length
            return (
              <div key={group} className="rounded-xl border border-slate-100 bg-slate-50/50 p-2.5">
                <div className="mb-2 flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${group === 'Clinical' ? 'bg-sky-500' : group === 'Operations' ? 'bg-emerald-500' : group === 'Growth' ? 'bg-amber-500' : group === 'Platform' ? 'bg-violet-500' : 'bg-slate-400'}`} />
                  <p className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-500">{group}</p>
                  <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[8px] font-black text-slate-500 ring-1 ring-slate-200">{enabledCount}/{items.length}</span>
                  {canBulkToggle(group) ? (
                    <button type="button" onClick={() => toggleGroup(items.map((item) => item.key))} className="text-[9px] font-black text-indigo-600 hover:underline">
                      {enabledCount === items.length ? 'Clear' : 'Select all'}
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {items.map((meta) => {
                    const Icon = meta.icon
                    const enabled = modules.includes(meta.key)
                    return (
                      <button
                        key={meta.key}
                        type="button"
                        onClick={() => toggleModule(meta.key)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] font-bold transition ${enabled ? 'border-indigo-300 bg-gradient-to-r from-indigo-50 to-violet-50 text-indigo-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-indigo-200 hover:bg-indigo-50/40'}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {meta.label}
                        {enabled ? <Check className="h-3 w-3 text-indigo-600" /> : <X className="h-3 w-3 text-slate-300" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <SectionTitle icon={<Boxes size={13} />} title="Plan limits" subtitle="Usage caps for hospitals on this plan" />
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {LIMIT_META.map((meta) => {
            const Icon = meta.icon
            return (
              <div key={meta.key} className="rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-indigo-600 ring-1 ring-slate-200"><Icon className="h-3.5 w-3.5" /></span>
                  <p className="text-[10px] font-black uppercase tracking-wide text-slate-500">{meta.label}</p>
                </div>
                <input
                  type="number"
                  min="0"
                  value={limits[meta.key] ?? ''}
                  onChange={(e) => setLimit(meta.key, e.target.value)}
                  className={`${inputClass} mt-2 text-lg font-black`}
                />
                <p className="mt-1 text-[9px] text-slate-400">{meta.hint}</p>
              </div>
            )
          })}
        </div>
      </section>

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p> : null}
      {saved ? <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">Plan saved successfully.</p> : null}

      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <p className="text-[10px] font-semibold text-slate-400">Changes apply to future subscriptions immediately.</p>
        <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50">
          <Save className="h-3.5 w-3.5" /> {busy ? 'Saving…' : 'Save plan'}
        </button>
      </div>
    </form>
  )
}

function SectionTitle({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">{icon}</span>
      <div>
        <h3 className="text-xs font-black text-slate-800">{title}</h3>
        <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">{subtitle}</p>
      </div>
    </div>
  )
}
