'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlarmClock, Bell, Pause, Pill, Play, Plus, Search, Trash2, X } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Reminder = {
  id: number
  patient_id: number
  medicine_name: string
  dosage: string
  frequency: 'daily' | 'weekly' | 'custom'
  days: string[]
  times: string[]
  start_date: string | null
  end_date: string | null
  notes: string
  active: boolean
  created_by: string
  created_at: string
  patient: { id: number; name: string; mobile: string } | null
}

type PatientOption = { id: number; fullName: string; mobileNo: string; email?: string }

const emptyForm = {
  patientId: '',
  patientLabel: '',
  medicine_name: '',
  dosage: '',
  frequency: 'daily' as Reminder['frequency'],
  days: [] as string[],
  times: '08:00',
  start_date: '',
  end_date: '',
  notes: '',
}

const DAYS = [
  ['mon', 'Mon'],
  ['tue', 'Tue'],
  ['wed', 'Wed'],
  ['thu', 'Thu'],
  ['fri', 'Fri'],
  ['sat', 'Sat'],
  ['sun', 'Sun'],
] as const

export default function MedicineRemindersPage() {
  const [rows, setRows] = useState<Reminder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'paused'>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ ...emptyForm })
  const [patientQ, setPatientQ] = useState('')
  const [patientResults, setPatientResults] = useState<PatientOption[]>([])
  const [patientLoading, setPatientLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ limit: '200' })
      if (search.trim()) qs.set('search', search.trim())
      if (filter === 'active') qs.set('active', 'true')
      if (filter === 'paused') qs.set('active', 'false')
      const r = await fetch(`/api/medicine-reminders?${qs.toString()}`).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Could not load reminders')
      setRows(r.reminders ?? [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load reminders')
    } finally {
      setLoading(false)
    }
  }, [search, filter])

  useEffect(() => {
    const t = setTimeout(() => void load(), 250)
    return () => clearTimeout(t)
  }, [load])

  const stats = useMemo(
    () => ({
      total: rows.length,
      active: rows.filter((r) => r.active).length,
      patients: new Set(rows.map((r) => r.patient_id)).size,
    }),
    [rows]
  )

  const openAdd = () => {
    setForm({ ...emptyForm })
    setPatientQ('')
    setPatientResults([])
    setError(null)
    setNotice(null)
    setModalOpen(true)
  }

  useEffect(() => {
    if (!modalOpen) return
    let active = true
    const q = patientQ.trim()
    const t = setTimeout(async () => {
      if (q.length < 2) {
        if (active) setPatientResults([])
        return
      }
      if (active) setPatientLoading(true)
      try {
        const r = await fetch(
          `/api/booking-patients?search=${encodeURIComponent(q)}&limit=10`
        ).then((x) => x.json())
        if (!active) return
        const list = (r.data ?? r.patients ?? r.rows ?? []) as PatientOption[]
        setPatientResults(Array.isArray(list) ? list : [])
      } catch {
        if (active) setPatientResults([])
      } finally {
        if (active) setPatientLoading(false)
      }
    }, 250)
    return () => {
      active = false
      clearTimeout(t)
    }
  }, [patientQ, modalOpen])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    if (!form.patientId) {
      setError('Pick a patient first')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const times = form.times
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
      const body = {
        patientId: Number(form.patientId),
        medicine_name: form.medicine_name,
        dosage: form.dosage,
        frequency: form.frequency,
        days: form.days,
        times,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        notes: form.notes,
        active: true,
      }
      const res = await fetch('/api/medicine-reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const r = await res.json().catch(() => null)
      if (!res.ok || !r?.success) throw new Error(r?.message ?? 'Could not save the reminder')
      setNotice('Medicine reminder added')
      setModalOpen(false)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the reminder')
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (row: Reminder) => {
    setError(null)
    try {
      const res = await fetch(`/api/medicine-reminders/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !row.active }),
      })
      const r = await res.json().catch(() => null)
      if (!res.ok || !r?.success) throw new Error(r?.message ?? 'Could not update')
      setNotice(row.active ? 'Reminder paused' : 'Reminder resumed')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update')
    }
  }

  const remove = async (row: Reminder) => {
    if (!(await swalConfirm(`Delete the ${row.medicine_name} reminder for ${row.patient?.name ?? 'this patient'}?`))) return
    setError(null)
    try {
      const res = await fetch(`/api/medicine-reminders/${row.id}`, { method: 'DELETE' })
      const r = await res.json().catch(() => null)
      if (!res.ok || !r?.success) throw new Error(r?.message ?? 'Could not delete')
      setNotice('Reminder deleted')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete')
    }
  }

  const schedule = (r: Reminder) => {
    if (r.frequency === 'weekly' && r.days.length) {
      return `${r.days.map((d) => d.slice(0, 1).toUpperCase() + d.slice(1)).join(', ')} · ${r.times.join(', ')}`
    }
    return `${r.frequency === 'daily' ? 'Every day' : 'Custom'} · ${r.times.join(', ')}`
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-white/60 bg-white/70 p-4 shadow-sm backdrop-blur-xl">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-violet-600">
            <Bell className="h-3.5 w-3.5" /> Booking App
          </p>
          <h1 className="mt-1 text-xl font-black tracking-tight text-slate-800">Medicine Reminders</h1>
          <p className="mt-0.5 text-[12px] font-semibold text-slate-500">
            Patients set these in the app; this screen reviews and manages them.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-[12px] font-black text-white shadow-md transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" /> Add reminder
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {[
          { label: 'Reminders', value: stats.total, tone: 'text-violet-700' },
          { label: 'Active', value: stats.active, tone: 'text-emerald-700' },
          { label: 'Patients', value: stats.patients, tone: 'text-sky-700' },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-white/70 bg-white/60 px-3 py-2.5 backdrop-blur-md">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{s.label}</p>
            <p className={`text-lg font-black ${s.tone}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/60 bg-white/70 p-3 backdrop-blur-xl">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicine, patient or mobile…"
            className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[12px] font-medium text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
          />
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as typeof filter)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-[12px] font-bold text-slate-700 outline-none"
        >
          <option value="all">All</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
        </select>
      </div>

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-bold text-red-700">{error}</p> : null}
      {notice ? <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] font-bold text-emerald-700">{notice}</p> : null}

      <div className="overflow-hidden rounded-2xl border border-white/60 bg-white/70 shadow-sm backdrop-blur-xl">
        {loading ? (
          <p className="p-6 text-center text-[12px] font-semibold text-slate-400">Loading reminders…</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-center text-[12px] font-semibold text-slate-400">No medicine reminders yet.</p>
        ) : (
          <table className="min-w-full text-[12px]">
            <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">Patient</th>
                <th className="px-3 py-2 text-left">Medicine</th>
                <th className="px-3 py-2 text-left">Schedule</th>
                <th className="px-3 py-2 text-left">Dates</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 hover:bg-violet-50/40">
                  <td className="px-3 py-2">
                    <p className="font-bold text-slate-800">{r.patient?.name ?? `Patient #${r.patient_id}`}</p>
                    <p className="text-[10px] font-semibold text-slate-400">{r.patient?.mobile ?? ''}</p>
                  </td>
                  <td className="px-3 py-2">
                    <p className="flex items-center gap-1.5 font-bold text-slate-800">
                      <Pill className="h-3.5 w-3.5 text-violet-500" /> {r.medicine_name}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-400">{r.dosage || '—'}</p>
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <AlarmClock className="h-3.5 w-3.5 text-slate-400" /> {schedule(r)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-[11px] text-slate-500 tabular-nums">
                    {r.start_date || '—'} → {r.end_date || 'ongoing'}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                        r.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {r.active ? 'Active' : 'Paused'}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => toggle(r)}
                        title={r.active ? 'Pause' : 'Resume'}
                        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                      >
                        {r.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(r)}
                        title="Delete"
                        className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm" onClick={() => setModalOpen(false)}>
          <form
            onSubmit={save}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between bg-gradient-to-r from-violet-700 to-fuchsia-700 px-4 py-3 text-white">
              <h2 className="text-[12px] font-black uppercase tracking-wider">New Medicine Reminder</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 hover:bg-white/15">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3 p-4">
              <label className="block">
                <span className="text-[10px] font-black uppercase tracking-wide text-slate-500">Patient *</span>
                {form.patientId ? (
                  <div className="mt-1 flex items-center justify-between rounded-xl border border-violet-200 bg-violet-50 px-3 py-2">
                    <span className="text-[12px] font-bold text-violet-800">{form.patientLabel}</span>
                    <button type="button" onClick={() => setForm((f) => ({ ...f, patientId: '', patientLabel: '' }))} className="text-[10px] font-black text-violet-700">Change</button>
                  </div>
                ) : (
                  <>
                    <input
                      value={patientQ}
                      onChange={(e) => setPatientQ(e.target.value)}
                      placeholder="Search patient name or mobile…"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                    />
                    {patientLoading ? <p className="mt-1 text-[10px] text-slate-400">Searching…</p> : null}
                    {patientResults.length ? (
                      <div className="mt-1 max-h-40 overflow-y-auto rounded-xl border border-slate-200">
                        {patientResults.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setForm((f) => ({ ...f, patientId: String(p.id), patientLabel: `${p.fullName} · ${p.mobileNo}` }))
                              setPatientQ('')
                              setPatientResults([])
                            }}
                            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[11.5px] hover:bg-violet-50"
                          >
                            <span className="font-bold text-slate-700">{p.fullName}</span>
                            <span className="text-slate-400">{p.mobileNo}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                )}
              </label>

              <label className="block">
                <span className="text-[10px] font-black uppercase tracking-wide text-slate-500">Medicine *</span>
                <input
                  value={form.medicine_name}
                  onChange={(e) => setForm((f) => ({ ...f, medicine_name: e.target.value }))}
                  maxLength={150}
                  placeholder="e.g. Metformin"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[10px] font-black uppercase tracking-wide text-slate-500">Dosage</span>
                  <input
                    value={form.dosage}
                    onChange={(e) => setForm((f) => ({ ...f, dosage: e.target.value }))}
                    maxLength={100}
                    placeholder="500 mg"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-black uppercase tracking-wide text-slate-500">Times (comma separated)</span>
                  <input
                    value={form.times}
                    onChange={(e) => setForm((f) => ({ ...f, times: e.target.value }))}
                    placeholder="08:00, 20:00"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[10px] font-black uppercase tracking-wide text-slate-500">Frequency</span>
                <select
                  value={form.frequency}
                  onChange={(e) => setForm((f) => ({ ...f, frequency: e.target.value as Reminder['frequency'] }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] outline-none"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly (pick days)</option>
                  <option value="custom">Custom</option>
                </select>
              </label>

              {form.frequency === 'weekly' ? (
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map(([key, label]) => {
                    const on = form.days.includes(key)
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            days: on ? f.days.filter((d) => d !== key) : [...f.days, key],
                          }))
                        }
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition ${
                          on ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[10px] font-black uppercase tracking-wide text-slate-500">Start date</span>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-black uppercase tracking-wide text-slate-500">End date</span>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] outline-none"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[10px] font-black uppercase tracking-wide text-slate-500">Notes</span>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={2}
                  maxLength={300}
                  placeholder="After food…"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                />
              </label>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-[12px] font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !form.patientId || !form.medicine_name.trim()}
                  className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-[12px] font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save reminder'}
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
