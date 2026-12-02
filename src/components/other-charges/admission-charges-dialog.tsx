'use client'

/**
 * IPD "Other Charges" popup, ported from the legacy
 * `src/pages/bireswar_pages/outdoor/Other_Charges/OtherChargesIPD.jsx` in the
 * Vite app.
 *
 * Opens from the admission register at `/othercharges` and owns the whole
 * charge-entry surface for one admission:
 *   - read-only patient detail (the admission-detail endpoint already returns
 *     everything shown here, including the bed and cashless company joins)
 *   - the master-charge picker, honouring company-wise rate overrides
 *   - the editable line table, where Amount is always Rate x Qty
 *   - SGST / CGST / grand total, and a WhatsApp summary send
 *
 * The legacy screen wrote `admitionotherscharg` through a separate backend; in
 * this app that table is served by `/api/admission-charges`.
 *
 * Two legacy behaviours are deliberately preserved:
 *   - the Package switch persists immediately and zeroes / restores the rate
 *   - when a package covers the admission on the charge date, new lines are
 *     added at rate 0, flagged `Y`, with the remark "Included in package"
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle, Check, HandCoins, IndianRupee, Loader2, MessageCircle,
  PencilLine, Plus, RefreshCw, Save, Search, Trash2, X,
} from 'lucide-react'
import { isPackageActive, todayLocal } from '@/lib/package-window'

type Admission = {
  AdmitionId: string
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  MStatus?: string | null
  Add1?: string | null
  Remarks?: string | null
  GurdianName?: string | null
  Company?: string | null
  CompanyId?: number | null
  CashLess?: string | null
  CashLessId?: number | null
  CashLessName?: string | null
  Package?: string | null
  Bed?: string | null
  AdmitionDate?: string | null
  optotherchargeinc?: number | null
  PackagesList?: string | null
  PackageId?: number | null
  packagestart?: string | null
  packagevalid?: string | null
  PackageId2?: number | null
  packagestart2?: string | null
  packagevalid2?: string | null
  PackageId3?: number | null
  packagestart3?: string | null
  packagevalid3?: string | null
  PackageId4?: number | null
  packagestart4?: string | null
  packagevalid4?: string | null
}

type Line = {
  Id: number
  OtherChargesId: number | null
  OtherCharges?: string | null
  Unit?: string | null
  Rate: number | null
  Qty: number | null
  Amount: number | null
  Remarks?: string | null
  Package?: string | null
  EDate?: string | null
  sgst?: number | null
  cgst?: number | null
}

type MasterCharge = {
  OtherChargesId: number
  OtherCharges?: string | null
  Unit?: string | null
  Rate?: number | null
}

type CompanyRate = { other_charges_id: number; rate: number | null }

type Draft = { Rate: string; Qty: string; Remarks: string; Package: 'Y' | 'N'; dbRate: number }

const PACKAGE_REMARK = 'Included in package'

const num = (v: unknown) => {
  const n = Number(v)
  return v === undefined || v === null || v === '' || Number.isNaN(n) ? 0 : n
}

const money = (n: number) => n.toFixed(2)

/** `YYYY-MM-DD` -> `DD/MM/YYYY`. The legacy screen printed these raw. */
function fmtDay(value: unknown): string {
  if (!value) return '-'
  const s = String(value).slice(0, 10)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s
}

const sexLabel = (s: string | null | undefined) =>
  s === 'M' ? 'Male' : s === 'F' ? 'Female' : s === 'O' ? 'Other' : (s ?? '')

const fieldLabel = 'mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400'
const fieldInput =
  'h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[12px] font-semibold text-slate-700 outline-none focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100'
const miniInput =
  'h-7 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100'

const toDraft = (l: Line): Draft => ({
  Rate: String(num(l.Rate)),
  Qty: String(num(l.Qty)),
  Remarks: l.Remarks ?? '',
  Package: l.Package === 'Y' ? 'Y' : 'N',
  dbRate: num(l.Rate),
})

export default function AdmissionChargesDialog({
  admissionId,
  onClose,
  readOnly = false,
}: {
  admissionId: string
  onClose: () => void
  /**
   * View-only mode: the popup renders identically but every mutating control
   * (add, save, delete, package toggle) is removed, and the editable cells fall
   * back to plain text. Refresh and the WhatsApp summary stay available.
   */
  readOnly?: boolean
}) {
  const [admission, setAdmission] = useState<Admission | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [master, setMaster] = useState<MasterCharge[]>([])
  const [companyRates, setCompanyRates] = useState<Map<number, number>>(new Map())
  const [drafts, setDrafts] = useState<Record<number, Draft>>({})

  const [chargeDate, setChargeDate] = useState(todayLocal)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)

  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerSearch, setPickerSearch] = useState('')
  const [picked, setPicked] = useState<number[]>([])
  const [confirmId, setConfirmId] = useState<number | null>(null)

  const flash = useCallback((tone: 'ok' | 'bad', text: string) => {
    setNotice({ tone, text })
    window.setTimeout(() => setNotice(null), 4000)
  }, [])

  const readJson = useCallback(async (res: Response) => {
    const j = await res.json().catch(() => null)
    if (!res.ok || !j?.success) {
      throw new Error(j?.message ?? j?.error ?? `Request failed (${res.status})`)
    }
    return j
  }, [])

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const admRes = await fetch(`/api/admissions/${encodeURIComponent(admissionId)}`)
      const adm = (await readJson(admRes)).data?.admission as Admission
      setAdmission(adm)

      const [lineRes, masterRes] = await Promise.all([
        fetch(`/api/admission-charges?admissionId=${encodeURIComponent(admissionId)}`),
        fetch('/api/other-charges'),
      ])
      const [lineJson, masterJson] = await Promise.all([readJson(lineRes), readJson(masterRes)])

      const rows = (lineJson.data ?? []) as Line[]
      setLines(rows)
      setDrafts(Object.fromEntries(rows.map((r) => [r.Id, toDraft(r)])))
      setMaster((masterJson.data ?? []) as MasterCharge[])

      // Company-wise rates override the master rate for a cashless admission.
      if (num(adm?.CashLessId) > 0) {
        const crRes = await fetch(
          `/api/company-wise-other-charges?cashlessId=${encodeURIComponent(String(adm.CashLessId))}`
        )
        const crJson = await readJson(crRes)
        setCompanyRates(
          new Map(
            ((crJson.data ?? []) as CompanyRate[]).map((c) => [Number(c.other_charges_id), num(c.rate)])
          )
        )
      } else {
        setCompanyRates(new Map())
      }
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [admissionId, readJson, flash])

  // Initial load only; the Refresh button and every save/delete below re-run
  // `reload` themselves.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload()
  }, [reload])

  // Esc closes, and the body behind the overlay must not scroll.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (confirmId !== null) setConfirmId(null)
      else if (pickerOpen) setPickerOpen(false)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose, pickerOpen, confirmId])

  const packageActive = useMemo(
    () => isPackageActive(admission, chargeDate, admission?.optotherchargeinc),
    [admission, chargeDate]
  )

  const masterById = useMemo(() => new Map(master.map((m) => [m.OtherChargesId, m])), [master])

  /** Master rate, overridden by the cashless company rate when one exists. */
  const rateFor = useCallback(
    (otherChargesId: number | null) => {
      if (otherChargesId == null) return 0
      const override = companyRates.get(Number(otherChargesId))
      if (override != null) return override
      return num(masterById.get(Number(otherChargesId))?.Rate)
    },
    [companyRates, masterById]
  )

  const setDraft = (id: number, patch: Partial<Draft>) =>
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))

  const lineAmount = useCallback(
    (l: Line) => {
      const d = drafts[l.Id]
      return d ? num(d.Rate) * num(d.Qty) : num(l.Amount)
    },
    [drafts]
  )

  const totals = useMemo(() => {
    const subtotal = lines.reduce((s, l) => s + lineAmount(l), 0)
    const sgst = lines.reduce((s, l) => s + num(l.sgst), 0)
    const cgst = lines.reduce((s, l) => s + num(l.cgst), 0)
    return { subtotal, sgst, cgst, total: subtotal + sgst + cgst }
  }, [lines, lineAmount])

  const isDirty = (l: Line) => {
    const d = drafts[l.Id]
    if (!d) return false
    return (
      num(d.Rate) !== num(l.Rate) ||
      num(d.Qty) !== num(l.Qty) ||
      d.Remarks !== (l.Remarks ?? '') ||
      d.Package !== (l.Package === 'Y' ? 'Y' : 'N')
    )
  }

  const addSelected = async () => {
    if (picked.length === 0) return
    setAdding(true)
    try {
      const charges = picked.map((id) => {
        const rate = packageActive ? 0 : rateFor(id)
        return {
          OtherChargesId: id,
          Rate: rate,
          Qty: 1,
          EDate: chargeDate,
          Remarks: packageActive ? PACKAGE_REMARK : '',
          Package: packageActive ? 'Y' : 'N',
        }
      })
      const j = await readJson(
        await fetch('/api/admission-charges', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ AdmitionId: admissionId, charges }),
        })
      )
      setPickerOpen(false)
      setPicked([])
      setPickerSearch('')
      flash('ok', j.message ?? 'Charges added')
      await reload()
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setAdding(false)
    }
  }

  const saveLine = async (l: Line) => {
    const d = drafts[l.Id]
    if (!d) return
    setBusyId(l.Id)
    try {
      await readJson(
        await fetch(`/api/admission-charges/${l.Id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            Rate: num(d.Rate),
            Qty: num(d.Qty),
            Remarks: d.Remarks,
            Package: d.Package,
          }),
        })
      )
      flash('ok', `${l.OtherCharges ?? 'Charge'} updated`)
      await reload()
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  /**
   * The legacy switch saved straight away and swapped the rate: to 0 when
   * covering the line, back to the stored rate when uncovering it.
   */
  const togglePackage = async (l: Line) => {
    const d = drafts[l.Id]
    if (!d) return
    const next = d.Package === 'Y' ? 'N' : 'Y'
    const restore = d.dbRate > 0 ? d.dbRate : rateFor(l.OtherChargesId)
    const rate = next === 'Y' ? 0 : restore
    setDraft(l.Id, { Package: next, Rate: String(rate) })
    setBusyId(l.Id)
    try {
      await readJson(
        await fetch(`/api/admission-charges/${l.Id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ Rate: rate, Qty: num(d.Qty), Remarks: d.Remarks, Package: next }),
        })
      )
      await reload()
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const removeLine = async (id: number) => {
    setBusyId(id)
    try {
      await readJson(await fetch(`/api/admission-charges/${id}`, { method: 'DELETE' }))
      setConfirmId(null)
      flash('ok', 'Charge deleted')
      await reload()
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const sendWhatsApp = async () => {
    const phone = admission?.PhoneNo
    if (!phone) {
      flash('bad', 'This admission has no phone number')
      return
    }
    if (lines.length === 0) {
      flash('bad', 'There are no charges to send')
      return
    }
    setSending(true)
    try {
      const body = [
        'Lords Health Care - Other Charges',
        `${admission?.PatientName ?? ''} (${admissionId})`,
        `Date: ${fmtDay(chargeDate)}`,
        '',
        ...lines.map((l, i) => {
          const d = drafts[l.Id]
          const qty = d ? num(d.Qty) : num(l.Qty)
          return `${i + 1}. ${l.OtherCharges ?? 'Charge'}  ${qty} x ${money(num(d ? d.Rate : l.Rate))} = ${money(
            lineAmount(l)
          )}${d?.Package === 'Y' || l.Package === 'Y' ? '  [package]' : ''}`
        }),
        '',
        `Total: Rs. ${money(totals.total)}`,
      ].join('\n')

      const j = await readJson(
        await fetch('/api/whatsapp-settings/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contactNo: phone, messageType: 'text', message: body }),
        })
      )
      flash('ok', j.message ?? 'Sent')
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setSending(false)
    }
  }

  const filteredMaster = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase()
    if (!q) return master
    return master.filter(
      (m) =>
        (m.OtherCharges ?? '').toLowerCase().includes(q) ||
        String(m.OtherChargesId).includes(q)
    )
  }, [master, pickerSearch])

  const target = confirmId != null ? lines.find((l) => l.Id === confirmId) : null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Other charges"
        className="rise-in flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[min(900px,calc(100vh-2rem))] sm:max-w-[1180px] sm:rounded-3xl"
      >
        {/* ── Header ── */}
        <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 px-5 py-3.5 text-white">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-amber-500/25 blur-3xl" />
          </div>
          <div className="relative flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-lg shadow-amber-500/30">
              <HandCoins className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-[15px] font-black tracking-tight">Other Charges</h2>
              <p className="truncate text-[11px] text-amber-100/85">
                {admission?.PatientName ?? '—'} · {admissionId}
                {admission?.Bed ? ` · Bed ${admission.Bed}` : ''}
              </p>
            </div>
            {packageActive && (
              <span className="hidden shrink-0 items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-1 text-[10px] font-black text-amber-200 ring-1 ring-amber-400/40 sm:inline-flex">
                Package active
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="shrink-0 rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* ── Body ── */}
        <div className="theme-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Identity row */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div>
              <label className={fieldLabel} htmlFor="oc-date">Current Date</label>
              <input
                id="oc-date"
                type="date"
                value={chargeDate}
                onChange={(e) => setChargeDate(e.target.value)}
                className={`${fieldInput} tabular-nums`}
              />
            </div>
            <div>
              <label className={fieldLabel}>Patient&apos;s Name</label>
              <input readOnly className={fieldInput} value={admission?.PatientName ?? ''} />
            </div>
            <div>
              <label className={fieldLabel}>Admission No</label>
              <input readOnly className={`${fieldInput} font-mono`} value={admissionId} />
            </div>
            <div>
              <label className={fieldLabel}>Bed No</label>
              <input readOnly className={`${fieldInput} font-mono`} value={admission?.Bed ?? ''} />
            </div>
          </div>

          {/* Patient detail */}
          <section className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
            <h3 className="mb-3 text-[11px] font-black uppercase tracking-[0.14em] text-amber-700">
              Patient Detail
            </h3>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { k: 'Address', v: admission?.Add1 ?? '', wide: true, span: 'col-span-2' },
                { k: 'Age', v: admission?.Age != null ? String(admission.Age) : '' },
                { k: 'Sex', v: sexLabel(admission?.Sex) },
                { k: 'Phone', v: admission?.PhoneNo ?? '', mono: true },
                { k: 'Marital Status[U/M]', v: admission?.MStatus ?? '' },
                { k: 'Admission Date', v: fmtDay(admission?.AdmitionDate) },
                { k: 'Guardian', v: admission?.GurdianName ?? '' },
                { k: 'Remarks', v: admission?.Remarks ?? '' },
                {
                  k: 'Company',
                  v:
                    admission?.Company === 'Y'
                      ? admission?.CashLessName ?? String(admission?.CompanyId ?? '') ?? ''
                      : '',
                },
                {
                  k: 'Cash Less',
                  v:
                    admission?.CashLess === 'Y'
                      ? admission?.CashLessName ?? String(admission?.CashLessId ?? '') ?? ''
                      : '',
                },
                { k: 'Package', v: admission?.Package === 'Y' ? 'Yes' : '' },
              ].map((f) => (
                <div key={f.k} className={f.span ?? ''}>
                  <label className={fieldLabel}>{f.k}</label>
                  <input
                    readOnly
                    className={`${fieldInput} ${f.mono ? 'font-mono' : ''}`}
                    value={f.v}
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Available charges */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-emerald-700">
              Available Charges
            </h3>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-black text-emerald-700">
                {master.length} charges
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  disabled={loading}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-3.5 text-[11px] font-black text-white shadow-md shadow-emerald-500/25 transition-all hover:brightness-110 active:scale-[0.97]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              )}
            </div>
          </div>

          {/* Existing lines */}
          <section className="overflow-hidden rounded-2xl border border-slate-200">
            <h3 className="border-b border-slate-200 bg-amber-50/70 px-4 py-2.5 text-[11px] font-black uppercase tracking-[0.14em] text-amber-700">
              Existing Patient Charges
            </h3>
            <div className="scroll-warm max-h-[320px] overflow-auto">
              <table className="w-full min-w-[860px] border-collapse text-[11px]">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="text-left text-[10px] font-black uppercase tracking-[0.1em] text-slate-400">
                    {!readOnly && <th className="px-2.5 py-2">Action</th>}
                    <th className="px-2.5 py-2">Charge Name</th>
                    <th className="px-2.5 py-2">Rate(₹)</th>
                    <th className="px-2.5 py-2">Unit</th>
                    <th className="px-2.5 py-2">Qty</th>
                    <th className="px-2.5 py-2 text-right">Amount</th>
                    <th className="px-2.5 py-2">Remarks</th>
                    <th className="px-2.5 py-2 text-center">
                      Package (Need to ask Lords what is the purpose of it)
                    </th>
                    <th className="px-2.5 py-2">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={readOnly ? 8 : 9} className="px-3 py-10 text-center text-slate-400">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                      </td>
                    </tr>
                  ) : lines.length === 0 ? (
                    <tr>
                      <td colSpan={readOnly ? 8 : 9} className="px-3 py-10 text-center text-slate-400">
                        No charges found
                      </td>
                    </tr>
                  ) : (
                    lines.map((l, i) => {
                      const d = drafts[l.Id]
                      const dirty = isDirty(l)
                      const busy = busyId === l.Id
                      const covered = d?.Package === 'Y'
                      return (
                        <tr
                          key={l.Id}
                          className={`border-b border-slate-50 last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'}`}
                        >
                          {!readOnly && (
                            <td className="whitespace-nowrap px-2 py-1.5">
                              <span className="inline-flex gap-1">
                                <button
                                  type="button"
                                  title={dirty ? 'Save changes' : 'No changes to save'}
                                  disabled={busy || !dirty}
                                  onClick={() => saveLine(l)}
                                  className="rounded-lg p-1.5 text-cyan-500 transition-all hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-35"
                                >
                                  {busy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : dirty ? (
                                    <Save className="h-3.5 w-3.5" />
                                  ) : (
                                    <PencilLine className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  title="Delete"
                                  disabled={busy}
                                  onClick={() => setConfirmId(l.Id)}
                                  className="rounded-lg p-1.5 text-rose-500 transition-all hover:bg-rose-50 disabled:opacity-35"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </span>
                            </td>
                          )}
                          <td className="px-2.5 py-1.5">
                            <span className="block max-w-[190px] truncate font-bold text-slate-800" title={l.OtherCharges ?? ''}>
                              {l.OtherCharges ?? (l.OtherChargesId != null ? `Charge ID: ${l.OtherChargesId}` : '-')}
                            </span>
                            {covered && (
                              <span className="mt-0.5 inline-block rounded-md bg-amber-100 px-1.5 py-0.5 text-[9px] font-black text-amber-700">
                                Package Included (Covered)
                              </span>
                            )}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {readOnly ? (
                              <span className="block w-[74px] text-center font-mono text-[11px] font-bold tabular-nums text-slate-700">
                                {money(num(d?.Rate))}
                              </span>
                            ) : (
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                aria-label="Rate"
                                className={`${miniInput} w-[74px] tabular-nums`}
                                value={d?.Rate ?? ''}
                                onChange={(e) => setDraft(l.Id, { Rate: e.target.value })}
                              />
                            )}
                          </td>
                          <td className="px-2.5 py-1.5 font-semibold text-slate-500">
                            {l.Unit || masterById.get(Number(l.OtherChargesId))?.Unit || '-'}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {readOnly ? (
                              <span className="block w-[62px] text-center font-mono text-[11px] font-bold tabular-nums text-slate-700">
                                {num(d?.Qty)}
                              </span>
                            ) : (
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                aria-label="Qty"
                                className={`${miniInput} w-[62px] tabular-nums`}
                                value={d?.Qty ?? ''}
                                onChange={(e) => setDraft(l.Id, { Qty: e.target.value })}
                              />
                            )}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-mono font-black text-slate-800">
                            ₹{money(lineAmount(l))}
                          </td>
                          <td className="px-1.5 py-1.5">
                            {readOnly ? (
                              <span
                                className="block max-w-[130px] truncate text-[11px] font-semibold text-slate-600"
                                title={d?.Remarks ?? ''}
                              >
                                {d?.Remarks || '-'}
                              </span>
                            ) : (
                              <input
                                type="text"
                                aria-label="Remarks"
                                className={`${miniInput} w-[130px]`}
                                value={d?.Remarks ?? ''}
                                onChange={(e) => setDraft(l.Id, { Remarks: e.target.value })}
                              />
                            )}
                          </td>
                          <td className="px-2.5 py-1.5">
                            <span className="flex justify-center">
                              {readOnly ? (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[9px] font-black ${
                                    covered ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-400'
                                  }`}
                                >
                                  {covered ? 'Y' : 'N'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={covered}
                                  aria-label="Package"
                                  disabled={busy}
                                  onClick={() => togglePackage(l)}
                                  className={`relative h-5 w-9 rounded-full transition-colors ${
                                    covered ? 'bg-amber-500' : 'bg-slate-300'
                                  } ${busy ? 'opacity-50' : ''}`}
                                >
                                  <span
                                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                                      covered ? 'left-[18px]' : 'left-0.5'
                                    }`}
                                  />
                                </button>
                              )}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 font-semibold tabular-nums text-slate-500">
                            {fmtDay(l.EDate)}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Totals */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-start-2">
              <label className={fieldLabel}>SGST Total</label>
              <input readOnly className={`${fieldInput} tabular-nums`} value={money(totals.sgst)} />
            </div>
            <div>
              <label className={fieldLabel}>CGST Total</label>
              <input readOnly className={`${fieldInput} tabular-nums`} value={money(totals.cgst)} />
            </div>
            <div>
              <label className={fieldLabel}>Total Amt</label>
              <input
                readOnly
                className={`${fieldInput} tabular-nums font-black text-rose-600`}
                value={money(totals.total)}
              />
            </div>
          </div>
        </div>

        {/* ── Footer ── */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-100 bg-gradient-to-r from-amber-50/60 via-white to-orange-50/60 px-4 py-3">
          {notice && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                notice.tone === 'ok'
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
              }`}
            >
              {notice.tone === 'ok' ? <Check className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
              {notice.text}
            </span>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void reload()}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-[11px] font-black text-slate-600 shadow-sm transition-all hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={sendWhatsApp}
              disabled={sending || lines.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-3.5 text-[11px] font-black text-white shadow-md shadow-emerald-500/25 transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />}
              Send WhatsApp
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-[11px] font-black text-white shadow-md shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              {readOnly ? <X className="h-3.5 w-3.5" /> : <IndianRupee className="h-3.5 w-3.5" />}{' '}
              {readOnly ? 'Close' : 'Done'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Picker ── */}
      {pickerOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add charges"
            className="rise-in flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <div>
                <h3 className="text-[14px] font-black tracking-tight text-slate-900">Available Charges</h3>
                <p className="text-[11px] text-slate-500">
                  {picked.length} selected of {master.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Close"
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="shrink-0 px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  autoFocus
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search charge name or id…"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-xs font-semibold outline-none focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100"
                />
              </div>
            {readOnly && (
              <span className="shrink-0 rounded-full bg-sky-400/20 px-2.5 py-1 text-[10px] font-black text-sky-200 ring-1 ring-sky-400/40">
                View only
              </span>
            )}
            {packageActive && (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700">
                  A package is active for {fmtDay(chargeDate)} - new lines will be added at rate 0 and flagged as covered.
                </p>
              )}
            </div>
            <div className="theme-scroll min-h-0 flex-1 overflow-y-auto border-t border-slate-100 px-2 py-2">
              {filteredMaster.length === 0 ? (
                <p className="px-3 py-10 text-center text-xs text-slate-400">No charges match</p>
              ) : (
                filteredMaster.map((m) => {
                  const on = picked.includes(m.OtherChargesId)
                  const rate = companyRates.get(m.OtherChargesId) ?? num(m.Rate)
                  return (
                    <label
                      key={m.OtherChargesId}
                      className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-amber-50/70"
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() =>
                          setPicked((prev) =>
                            prev.includes(m.OtherChargesId)
                              ? prev.filter((x) => x !== m.OtherChargesId)
                              : [...prev, m.OtherChargesId]
                          )
                        }
                        className="h-4 w-4 shrink-0 accent-amber-500"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-bold text-slate-800">
                          {m.OtherCharges}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {m.Unit || '—'} · #{m.OtherChargesId}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 font-mono text-[12px] font-black tabular-nums ${
                          companyRates.has(m.OtherChargesId) ? 'text-violet-600' : 'text-slate-700'
                        }`}
                      >
                        ₹{money(packageActive ? 0 : rate)}
                      </span>
                    </label>
                  )
                })
              )}
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-[11px] font-black text-slate-600 transition-all hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={addSelected}
                disabled={picked.length === 0 || adding}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 text-[11px] font-black text-white shadow-md shadow-emerald-500/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Add {picked.length > 0 ? `(${picked.length})` : ''}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete confirm ── */}
      {target && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Delete charge"
            className="rise-in w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl"
          >
            <div className="px-5 py-4">
              <h3 className="text-[14px] font-black text-slate-900">Delete this charge?</h3>
              <p className="mt-1 text-[12px] font-semibold text-slate-600">
                {target.OtherCharges ?? 'Charge'} · ₹{money(lineAmount(target))} will be removed from this
                admission. This cannot be undone.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                onClick={() => setConfirmId(null)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-[11px] font-black text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => removeLine(target.Id)}
                disabled={busyId === target.Id}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-[11px] font-black text-white shadow-md shadow-rose-500/25 hover:brightness-110 disabled:opacity-50"
              >
                {busyId === target.Id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
