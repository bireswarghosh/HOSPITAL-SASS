'use client'

import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Brain, Sparkles } from 'lucide-react'

export type AiStat = {
  label: string
  value: string | number
  hint?: string
  icon?: LucideIcon
  tone?: string
}

export function aiTone(value: string): string {
  const v = value.toLowerCase()
  if (/(normal|completed|active|approved|on track|sent|healthy|low risk|resolved|read|success|stable)/.test(v)) {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-200'
  }
  if (/(pending|processing|warning|near target|monitor|medium|scheduled|draft|review|moderate)/.test(v)) {
    return 'bg-amber-50 text-amber-700 ring-amber-200'
  }
  if (/(critical|high|abnormal|failed|rejected|cancelled|below target|needs attention|expired|unread|danger)/.test(v)) {
    return 'bg-rose-50 text-rose-700 ring-rose-200'
  }
  if (/(info|low|new|blue)/.test(v)) return 'bg-sky-50 text-sky-700 ring-sky-200'
  return 'bg-slate-50 text-slate-600 ring-slate-200'
}

export function AiPill({ value }: { value: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ring-1 ring-inset ${aiTone(value)}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {value}
    </span>
  )
}

export function AiHero({
  icon: Icon = Brain,
  eyebrow = 'AI Intelligence',
  title,
  subtitle,
  badges,
  actions,
  tone = 'from-indigo-950 via-violet-950 to-slate-950',
}: {
  icon?: LucideIcon
  eyebrow?: string
  title: string
  subtitle: string
  badges?: string[]
  actions?: ReactNode
  tone?: string
}) {
  return (
    <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${tone} p-6 text-white shadow-xl shadow-indigo-950/25`}>
      <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-fuchsia-400/20 blur-3xl" />
      <div className="absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
            <Icon className="h-7 w-7 text-fuchsia-200" />
          </span>
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-fuchsia-200">{eyebrow}</p>
            <h1 className="mt-1 text-2xl font-black tracking-tight">{title}</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">{subtitle}</p>
            {badges?.length ? (
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                {badges.map((badge) => (
                  <span key={badge} className="rounded-full bg-white/10 px-3 py-1 font-bold text-slate-200 ring-1 ring-white/15">{badge}</span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </div>
  )
}

export function AiStats({ items, columns = 4 }: { items: AiStat[]; columns?: 3 | 4 | 6 }) {
  const grid = columns === 6 ? 'xl:grid-cols-6 md:grid-cols-3 sm:grid-cols-2' : columns === 3 ? 'xl:grid-cols-3 sm:grid-cols-2' : 'xl:grid-cols-4 sm:grid-cols-2'
  return (
    <div className={`grid gap-3 ${grid}`}>
      {items.map((stat) => {
        const Icon = stat.icon ?? Sparkles
        const tone = stat.tone ?? 'from-indigo-500 to-violet-600'
        return (
          <div key={stat.label} className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:ring-2 hover:ring-indigo-100">
            <span aria-hidden className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${tone} opacity-[0.08] transition-opacity duration-300 group-hover:opacity-[0.14]`} />
            <span aria-hidden className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${tone}`} />
            <span aria-hidden className={`absolute -bottom-8 -right-8 h-24 w-24 rounded-full bg-gradient-to-br ${tone} opacity-10 blur-xl transition-transform duration-300 group-hover:scale-125`} />
            <div className="relative flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wide text-slate-500">{stat.label}</p>
                <h3 className="mt-1 truncate text-2xl font-black tracking-tight text-slate-900" title={String(stat.value)}>{stat.value}</h3>
                {stat.hint ? <p className="mt-0.5 truncate text-[10px] font-medium text-slate-400" title={stat.hint}>{stat.hint}</p> : null}
              </div>
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${tone} text-white shadow-lg transition-transform duration-300 group-hover:rotate-6 group-hover:scale-110`}>
                <Icon className="h-5 w-5" />
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function AiPanel({
  title,
  icon: Icon,
  action,
  children,
  className = '',
  subtitle,
  tone = 'from-indigo-500 to-violet-600',
  tint = 'bg-slate-50/70',
}: {
  title: string
  icon?: LucideIcon
  action?: ReactNode
  children: ReactNode
  className?: string
  subtitle?: string
  tone?: string
  tint?: string
}) {
  return (
    <div className={`overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-shadow duration-300 hover:shadow-md ${className}`}>
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 ${tint}`}>
        <div className="flex items-center gap-2.5">
          {Icon ? (
            <span className={`flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br ${tone} text-white shadow`}>
              <Icon className="h-4 w-4" />
            </span>
          ) : null}
          <div>
            <h2 className="text-sm font-black tracking-tight text-slate-900">{title}</h2>
            {subtitle ? <p className="text-[10px] font-medium text-slate-400">{subtitle}</p> : null}
          </div>
        </div>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

export type AiColumn = {
  header: string
  accessor: string
  status?: boolean
  trend?: boolean
  money?: boolean
  date?: boolean
}

export function AiTable({
  columns,
  rows,
  empty = 'No records found.',
}: {
  columns: AiColumn[]
  rows: Record<string, unknown>[]
  empty?: string
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[12px]">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
            {columns.map((column) => (
              <th key={column.accessor} className="whitespace-nowrap px-3 py-2.5 font-black">{column.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-slate-400">{empty}</td></tr>
          ) : (
            rows.map((row, index) => (
              <tr key={String(row.id ?? index)} className="border-b border-slate-50 last:border-0 hover:bg-indigo-50/30">
                {columns.map((column) => {
                  const value = row[column.accessor]
                  return (
                    <td key={column.accessor} className="px-3 py-2.5 text-slate-600">
                      {column.status && value ? (
                        <AiPill value={String(value)} />
                      ) : column.trend ? (
                        <span className={`font-bold ${String(value).startsWith('+') ? 'text-emerald-600' : String(value).startsWith('-') ? 'text-rose-600' : 'text-slate-500'}`}>
                          {String(value ?? '—')}
                        </span>
                      ) : column.money ? (
                        <span className="font-semibold text-slate-700">{typeof value === 'number' ? `₹${value.toLocaleString('en-IN')}` : String(value ?? '—')}</span>
                      ) : (
                        <span className={column.accessor.includes('name') || column.accessor.includes('patient') ? 'font-semibold text-slate-800' : ''}>
                          {String(value ?? '—')}
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

export function AiInsights({ items }: { items: { title: string; detail: string; tone?: string }[] }) {
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={`${item.title}-${index}`} className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
          <div>
            <p className="text-xs font-bold text-slate-800">{item.title}</p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{item.detail}</p>
          </div>
          {item.tone ? <span className="ml-auto shrink-0"><AiPill value={item.tone} /></span> : null}
        </div>
      ))}
    </div>
  )
}

export function AiPatientSelect({
  value,
  onChange,
  patients,
  label = 'Select patient',
}: {
  value: number
  onChange: (id: number) => void
  patients: { id: number; name: string; mrn: string; department: string }[]
  label?: string
}) {
  return (
    <label className="block min-w-[240px] flex-1">
      <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
      >
        {patients.map((patient) => (
          <option key={patient.id} value={patient.id}>
            {patient.name} · {patient.mrn} · {patient.department}
          </option>
        ))}
      </select>
    </label>
  )
}

export function AiPatientBanner({
  patient,
}: {
  patient: {
    name: string
    age: number
    gender: string
    mrn: string
    department: string
    bed: string
    doctor: string
    diagnosis: string
    allergies?: string[]
    blood_group?: string
    status?: string
  }
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-white to-violet-50/60 px-4 py-3">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-black text-white shadow">
        {patient.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-black text-slate-900">{patient.name}</p>
        <p className="text-[10px] text-slate-500">
          {patient.age}y · {patient.gender} · {patient.mrn} · {patient.department} · Bed {patient.bed}
        </p>
      </div>
      <div className="ml-auto flex flex-wrap gap-1.5">
        <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold text-indigo-700 ring-1 ring-indigo-100">{patient.doctor}</span>
        <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold text-rose-700 ring-1 ring-rose-100">{patient.diagnosis}</span>
        {patient.blood_group ? <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold text-slate-600 ring-1 ring-slate-200">{patient.blood_group}</span> : null}
        {patient.status ? <AiPill value={patient.status} /> : null}
      </div>
    </div>
  )
}

export function AiBars({ items }: { items: { label: string; value: number; max?: number; color?: string }[] }) {
  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const max = item.max ?? 100
        const pct = Math.max(0, Math.min(100, Math.round((item.value / max) * 100)))
        return (
          <div key={item.label}>
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-500">
              <span>{item.label}</span>
              <span>{item.value}{item.max ? `/${item.max}` : '%'}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full ${item.color ?? 'bg-gradient-to-r from-indigo-500 to-violet-500'}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
