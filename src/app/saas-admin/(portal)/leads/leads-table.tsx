'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Building2, Check, Copy, KeyRound, Mail, Phone, Search, Trash2, UserPlus, X } from 'lucide-react'
import { useRouter } from 'next/navigation'

export type LeadRow = {
  id: number
  hospital_name: string
  business_type: string | null
  speciality: string | null
  hospital_email: string | null
  phone: string | null
  address: string | null
  city: string | null
  state: string | null
  pin_code: string | null
  no_of_beds: number | null
  contact_name: string | null
  contact_email: string | null
  contact_phone: string | null
  notes: string | null
  status: string
  demo_hospital_id: number | null
  demo_username: string | null
  demo_issued_at: string | null
  converted_hospital_id: number | null
  created_at: string
}

export type DemoHospital = { id: number; name: string; code: string | null; isDemo: boolean }

const STATUS_TONE: Record<string, string> = {
  new: 'bg-amber-50 text-amber-700 ring-amber-200',
  contacted: 'bg-sky-50 text-sky-700 ring-sky-200',
  demo_given: 'bg-violet-50 text-violet-700 ring-violet-200',
  converted: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-slate-100 text-slate-500 ring-slate-200',
}

const STATUSES = ['all', 'new', 'contacted', 'demo_given', 'converted', 'rejected'] as const

async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.success) throw new Error(json?.message ?? 'Request failed')
  return json.data
}

function DemoDialog({
  lead,
  hospitals,
  onClose,
  onIssued,
}: {
  lead: LeadRow
  hospitals: DemoHospital[]
  onClose: () => void
  onIssued: (leadId: number, username: string, hospitalId: number) => void
}) {
  const router = useRouter()
  const demoDefault = hospitals.find((h) => h.isDemo) ?? hospitals[0]
  const [hospitalId, setHospitalId] = useState<string>(demoDefault ? String(demoDefault.id) : '')
  const [username, setUsername] = useState(`demo${lead.id}`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creds, setCreds] = useState<{ username: string; password: string } | null>(null)
  const [copied, setCopied] = useState(false)

  async function issue() {
    if (!hospitalId) {
      setError('Pick the demo hospital first')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const data = await api(`/api/saas-admin/leads/${lead.id}/demo`, {
        method: 'POST',
        body: JSON.stringify({ hospital_id: Number(hospitalId), username: username.trim() || undefined }),
      })
      setCreds({ username: data.username as string, password: data.temporaryPassword as string })
      onIssued(lead.id, data.username as string, Number(hospitalId))
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Issue failed')
    } finally {
      setBusy(false)
    }
  }

  function copy(text: string) {
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900">
              <KeyRound className="h-4 w-4 text-violet-600" /> Issue demo login
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">{lead.hospital_name} — trial access, read the password out once.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {creds ? (
          <div className="mt-4 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <p className="text-[11px] font-black text-emerald-800">Demo login ready — shown once, copy it now:</p>
            <p className="font-mono text-sm font-black text-slate-900">user: {creds.username}</p>
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-mono text-sm font-black text-slate-900">pass: {creds.password}</p>
              <button
                type="button"
                onClick={() => copy(`${creds.username} / ${creds.password}`)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-black text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-slate-900 px-4 py-2 text-xs font-black text-white hover:bg-violet-700"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Demo hospital</span>
              <select
                value={hospitalId}
                onChange={(e) => setHospitalId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-violet-400"
              >
                <option value="">Choose hospital…</option>
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}{h.code ? ` (${h.code})` : ''}{h.isDemo ? ' · DEMO' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Login username</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, '').slice(0, 20))}
                placeholder="demo42"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-800 outline-none focus:border-violet-400"
              />
            </label>
            {error ? <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600">{error}</p> : null}
            <button
              type="button"
              onClick={() => void issue()}
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-xs font-black text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {busy ? 'Issuing…' : 'Issue demo login'}
            </button>
            <p className="text-[10px] leading-relaxed text-slate-400">A plain member login is created (or rotated) on the demo hospital. Re-issuing the same lead rotates its password.</p>
          </div>
        )}
      </div>
    </div>
  )
}

export default function LeadsTable({ leads: initial, hospitals }: { leads: LeadRow[]; hospitals: DemoHospital[] }) {
  const router = useRouter()
  const [leads, setLeads] = useState(initial)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('all')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [demoFor, setDemoFor] = useState<LeadRow | null>(null)

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase()
    return leads.filter((l) => {
      if (status !== 'all' && l.status !== status) return false
      if (!term) return true
      const hay = `${l.hospital_name} ${l.contact_name ?? ''} ${l.contact_email ?? ''} ${l.contact_phone ?? ''} ${l.city ?? ''} ${l.state ?? ''} ${l.notes ?? ''} ${l.demo_username ?? ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [leads, query, status])

  async function changeLeadStatus(lead: LeadRow, next: string) {
    setBusyId(lead.id)
    try {
      const data = await api(`/api/saas-admin/leads/${lead.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      })
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, status: data.status as string } : l)))
      router.refresh()
    } catch {
      /* error surfaces on next render via refresh mismatch; keep silent here */
    } finally {
      setBusyId(null)
    }
  }

  async function removeLead(lead: LeadRow) {
    if (!window.confirm(`Delete lead "${lead.hospital_name}"? This cannot be undone.`)) return
    setBusyId(lead.id)
    try {
      await api(`/api/saas-admin/leads/${lead.id}`, { method: 'DELETE' })
      setLeads((prev) => prev.filter((l) => l.id !== lead.id))
      router.refresh()
    } catch {
      /* fallthrough */
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-amber-50/40 px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md">
          <Building2 className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-black text-slate-900">Leads inbox</h2>
          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">{rows.length} of {leads.length} shown · demo requests, not hospitals</p>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={`rounded-md px-2.5 py-1.5 text-[10px] font-black capitalize transition ${status === s ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              {s.replace('_', ' ')}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone, email…"
            className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-[11px] outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="px-4 py-12 text-center">
          <Building2 className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-xs font-black text-slate-600">No leads match this filter.</p>
          <p className="mt-1 text-[11px] text-slate-400">New /hospital-registration demo requests appear here automatically.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-black">Hospital</th>
                <th className="px-3 py-3 font-black">Contact</th>
                <th className="px-3 py-3 font-black">Type / beds</th>
                <th className="px-3 py-3 font-black">Notes</th>
                <th className="px-3 py-3 font-black">Status</th>
                <th className="px-3 py-3 font-black">Demo access</th>
                <th className="px-3 py-3 font-black">Received</th>
                <th className="px-4 py-3 text-right font-black">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((lead) => {
                const tone = STATUS_TONE[lead.status] ?? 'bg-slate-100 text-slate-600 ring-slate-200'
                return (
                  <tr key={lead.id} className="transition-colors hover:bg-amber-50/40">
                    <td className="px-4 py-3">
                      <p className="font-black text-slate-900">{lead.hospital_name}</p>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {lead.city || '—'}{lead.state ? `, ${lead.state}` : ''} · LEAD-{lead.id}
                      </p>
                      {lead.business_type ? (
                        <p className="mt-1 inline-block rounded-full bg-violet-50 px-2 py-0.5 text-[9px] font-black text-violet-700 ring-1 ring-violet-100">
                          {lead.business_type}
                        </p>
                      ) : null}
                      {lead.speciality ? (
                        <p className="mt-1 inline-block rounded-full bg-sky-50 px-2 py-0.5 text-[9px] font-black text-sky-700 ring-1 ring-sky-100">
                          {lead.speciality}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      <p className="font-bold">{lead.contact_name ?? '—'}</p>
                      <p className="mt-0.5 space-y-0.5 text-[10px] text-slate-500">
                        {lead.contact_phone ? (
                          <a href={`tel:${lead.contact_phone}`} className="flex items-center gap-1 hover:text-amber-700">
                            <Phone className="h-3 w-3" /> {lead.contact_phone}
                          </a>
                        ) : null}
                        {lead.contact_email ? (
                          <a href={`mailto:${lead.contact_email}`} className="flex items-center gap-1 hover:text-amber-700">
                            <Mail className="h-3 w-3" /> {lead.contact_email}
                          </a>
                        ) : null}
                        {!lead.contact_phone && !lead.contact_email ? 'no contact' : null}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      <p className="font-bold capitalize">{lead.speciality ?? '—'}</p>
                      <p className="text-[10px] text-slate-500">{lead.no_of_beds ?? '—'} beds</p>
                    </td>
                    <td className="max-w-[220px] px-3 py-3 text-[10px] text-slate-500">
                      <p className="line-clamp-3 whitespace-pre-line">{lead.notes ?? '—'}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-black lowercase ring-1 ${tone}`}>
                        {lead.status.replace('_', ' ')}
                      </span>
                      {lead.converted_hospital_id ? (
                        <p className="mt-1 text-[9px] font-bold text-emerald-600">→ hospital #{lead.converted_hospital_id}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      {lead.demo_username ? (
                        <p className="font-mono text-[11px] font-black text-violet-700" title={lead.demo_issued_at ? `Issued ${lead.demo_issued_at}` : undefined}>
                          {lead.demo_username}
                        </p>
                      ) : (
                        <span className="text-[10px] font-semibold text-slate-400">not issued</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[10px] text-slate-500">
                      {new Date(lead.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        <button
                          type="button"
                          disabled={busyId === lead.id || hospitals.length === 0}
                          onClick={() => setDemoFor(lead)}
                          title={hospitals.length === 0 ? 'No active hospitals to demo on' : 'Issue demo login'}
                          className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-2.5 py-1 text-[10px] font-black text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <UserPlus className="h-3 w-3" /> Demo
                        </button>
                        <select
                          value={lead.status}
                          disabled={busyId === lead.id}
                          onChange={(e) => void changeLeadStatus(lead, e.target.value)}
                          className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[10px] font-black capitalize text-slate-600 outline-none disabled:opacity-50"
                          aria-label="Lead status"
                        >
                          {['new', 'contacted', 'demo_given', 'converted', 'rejected'].map((s) => (
                            <option key={s} value={s}>{s.replace('_', ' ')}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busyId === lead.id}
                          onClick={() => void removeLead(lead)}
                          title="Delete lead"
                          className="inline-flex items-center rounded-full border border-red-200 bg-white px-2 py-1 text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {demoFor ? (
        <DemoDialog
          lead={demoFor}
          hospitals={hospitals}
          onClose={() => setDemoFor(null)}
          onIssued={(leadId, username) => {
            setLeads((prev) =>
              prev.map((l) =>
                l.id === leadId ? { ...l, demo_username: username, demo_issued_at: new Date().toISOString(), status: 'demo_given' } : l
              )
            )
          }}
        />
      ) : null}
    </section>
  )
}
