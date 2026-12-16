'use client'

/**
 * Final Billing Add (`/fina-bill-add-copy`), ported from the legacy
 * `src/pages/FinalBillingAddCopy.jsx` "add" mode.
 *
 * Flow matches legacy:
 *   1. Search & pick an admission (legacy `/admission/search`, here
 *      `/api/admissions?search=`).
 *   2. The whole running-charge pipeline (bed / other / OT / doctor /
 *      diagnostic / less-advance / package / service-charge computation) is
 *      done server-side by `GET /api/fb/prepare?admissionId=`, which returns a
 *      bill bundle (heads + itemized logs + bed details + settlement numbers).
 *   3. The explorer + settlement render that bundle; saving POSTs it through
 *      `/api/fb` (which also releases the last bed and marks it vacant, exactly
 *      as legacy did after `POST /fb`).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Bed,
  Check,
  ChevronDown,
  FileText,
  FlaskConical,
  FolderPlus,
  Gift,
  Hospital,
  IndianRupee,
  Loader2,
  MapPin,
  Percent,
  Phone,
  Pill,
  Receipt,
  Save,
  Search,
  UserRound,
  Wallet,
  Wrench,
  X,
} from 'lucide-react'
import { fetchBedPreviewWithMeta, windowRangeLabel, type BedPreviewRow } from '@/lib/bed-windows'

type PermissionMap = Record<string, boolean | string[]>

type AdmissionOption = {
  AdmitionId: string
  AdmitionNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
}

type Head = { SlNo: number; HeadName: string; Amount1: number; Amount2: number | null; Amount3: number }
type AllDtlRow = Record<string, unknown> & {
  slno?: number | null
  PrintHead?: string | null
  SubHead?: string | null
  Particular?: string | null
  Amount?: number | null
  AdmitionDate?: string | null
  ReceiptNo?: string | null
}
type BedDtlRow = Record<string, unknown> & {
  MyDate?: string | null
  BedRate?: number | null
  BedId?: number | null
}

type AdmissionRow = Record<string, unknown> & {
  AdmitionId?: string | null
  AdmitionNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | string | null
  AgeType?: string | null
  Sex?: string | null
  MStatus?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  DepartmentName?: string | null
  CashlessName?: string | null
  CashLess?: string | null
  CashlessId?: number | string | null
  AdmitionDate?: string | null
  Doctor1Name?: string | null
  Doctor2Name?: string | null
  Doctor3Name?: string | null
}

type Prepared = {
  admission: AdmissionRow
  heads: Head[]
  alldtl: AllDtlRow[]
  beddtl: BedDtlRow[]
  itmdtl: Array<Record<string, unknown>>
  fbdtl: Array<Record<string, unknown>>
  serviceCharge: number
  serviceChrgCalculated: number
  packageAmt: number
  netBal: number
  grossCharges: number
  larAmt: number
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}
const money = (n: number | null | undefined, digits = 2) =>
  `₹${num(n).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`

function toLocalDateStr(value: unknown): string {
  if (!value) return ''
  const s = String(value)
  if (s.includes('-') && !s.includes('T')) return s.slice(0, 10)
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return ''
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}
function toDisplayDate(value: unknown): string {
  const s = toLocalDateStr(value)
  return s ? s.split('-').reverse().join('/') : ''
}
const addDaysIso = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  d.setDate(d.getDate() + days)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}
function convertTo24Hour(time12: string | null | undefined): string {
  if (!time12) return ''
  const normalized = time12.trim().replace(/(\d)(AM|PM)/i, '$1 $2')
  const [time, modifier] = normalized.split(' ')
  const [h, m] = time.split(':')
  let hours = parseInt(h, 10) || 0
  const minutes = m || '00'
  if (modifier?.toUpperCase() === 'PM' && hours !== 12) hours += 12
  if (modifier?.toUpperCase() === 'AM' && hours === 12) hours = 0
  return `${String(hours).padStart(2, '0')}:${minutes}`
}
function convertTo12Hour(time24: string): string {
  const [h, m] = time24.split(':')
  let hours = parseInt(h, 10)
  const minutes = m || '00'
  const ampm = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12 || 12
  return `${hours}:${minutes} ${ampm}`
}
async function readJson(res: Response) {
  try {
    return await res.json()
  } catch {
    return { success: false, message: `Unexpected response (${res.status})` }
  }
}

export default function FinalBillingAdd({
  isSuperAdmin,
  permissions,
}: {
  isSuperAdmin: boolean
  permissions: PermissionMap
}) {
  const router = useRouter()
  const may = useCallback(
    (key: string) => isSuperAdmin || permissions[key] !== false,
    [isSuperAdmin, permissions]
  )

  // Admission search
  const [admQuery, setAdmQuery] = useState('')
  const [admOptions, setAdmOptions] = useState<AdmissionOption[]>([])
  const [admOpen, setAdmOpen] = useState(false)
  const [admBusy, setAdmBusy] = useState(false)
  const [selected, setSelected] = useState<AdmissionOption | null>(null)

  // Prepared bill
  const [preparing, setPreparing] = useState(false)
  const [bundle, setBundle] = useState<Prepared | null>(null)
  const [selectedHead, setSelectedHead] = useState('')
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    BillDate: toLocalDateStr(new Date()),
    BillTime: convertTo12Hour(new Date().toTimeString().slice(0, 5)),
    ReleaseTime: convertTo12Hour(new Date().toTimeString().slice(0, 5)),
    CashlessId: '',
    Approval: '0',
    Discount: '0',
    CB: '',
    ChequeNo: '',
    ChequeDt: toLocalDateStr(new Date()),
    BankName: '',
    Remarks: '',
  })

  const [toasts, setToasts] = useState<{ id: number; kind: 'ok' | 'err'; text: string }[]>([])
  const toastSeq = useRef(0)
  const toast = useCallback((kind: 'ok' | 'err', text: string) => {
    const id = ++toastSeq.current
    setToasts((prev) => [...prev, { id, kind, text }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500)
  }, [])

  const setField = (key: keyof typeof form, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  // Admission suggestions
  useEffect(() => {
    const q = admQuery.trim()
    const t = setTimeout(async () => {
      if (q.length < 2) {
        setAdmOptions([])
        return
      }
      setAdmBusy(true)
      try {
        const j = await readJson(
          await fetch(`/api/admissions?search=${encodeURIComponent(q)}&limit=15&page=1`)
        )
        setAdmOptions((j.success ? j.data : []) as AdmissionOption[])
      } catch {
        setAdmOptions([])
      } finally {
        setAdmBusy(false)
      }
    }, q.length < 2 ? 0 : 300)
    return () => clearTimeout(t)
  }, [admQuery])

  const prepare = useCallback(
    async (adm: AdmissionOption) => {
      setSelected(adm)
      setAdmQuery(`${adm.PatientName ?? ''} — ${adm.AdmitionNo ?? adm.AdmitionId}`)
      setAdmOpen(false)
      setPreparing(true)
      setBundle(null)
      try {
        const j = await readJson(
          await fetch(`/api/fb/prepare?admissionId=${encodeURIComponent(adm.AdmitionId)}`)
        )
        if (j.success && j.data) {
          const b = j.data as Prepared
          setBundle(b)
          setSelectedHead(b.heads[0]?.HeadName ?? '')
          setForm((prev) => ({ ...prev, CashlessId: b.admission.CashlessId != null ? String(b.admission.CashlessId) : '' }))
        } else {
          toast('err', j.message ?? 'Could not prepare the bill.')
          setSelected(null)
        }
      } catch {
        toast('err', 'Could not reach the server.')
        setSelected(null)
      } finally {
        setPreparing(false)
      }
    },
    [toast]
  )

  /* Deep link (parity with the register popups elsewhere): `?admissionId=`
     preselects that admission and prepares its bill, e.g. from a due-details
     shortcut or a bookmarked URL. Runs once on mount. */
  const deepLinkDone = useRef(false)
  useEffect(() => {
    if (deepLinkDone.current) return
    deepLinkDone.current = true
    let id = ''
    try {
      id = new URLSearchParams(window.location.search).get('admissionId')?.trim() ?? ''
    } catch {
      return
    }
    if (!id) return
    ;(async () => {
      try {
        const j = await readJson(
          await fetch(`/api/admissions?search=${encodeURIComponent(id)}&limit=5&page=1`)
        )
        const hits = (j.success ? (j.data ?? []) : []) as AdmissionOption[]
        const hit = hits.find((h) => h.AdmitionId === id) ?? hits[0]
        if (hit) await prepare(hit)
      } catch {
        // The admission picker still works by hand.
      }
    })()
    // Initial deep link only; prepare re-runs it on its own afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Live bed-day rows rebuilt through Bill Date / Discharge Time (legacy
  // `fetchBedsById`): changing the dates adds bed windows and moves the
  // bill amount, including future dates. Overrides the prepared Bed head,
  // itemized log and save payload while loaded.
  const [bedLive, setBedLive] = useState<{
    rows: BedPreviewRow[]
    total: number
    dagP: number
    bedServiceCharge: number
  } | null>(null)
  const [bedLoading, setBedLoading] = useState(false)

  // Estimate / Final mode (legacy `fbMode`): Save Settlement stays hidden
  // until the bill is marked Final.
  const [fbMode, setFbMode] = useState<'estimate' | 'final'>('estimate')

  useEffect(() => {
    const admissionId = String(bundle?.admission?.AdmitionId ?? '')
    let cancelled = false
    const t = setTimeout(() => {
      if (!admissionId || !form.BillDate || !form.ReleaseTime) {
        setBedLive((prev) => (prev ? null : prev))
        return
      }
      setBedLoading(true)
      void (async () => {
        try {
          const meta = await fetchBedPreviewWithMeta(admissionId, form.BillDate, form.ReleaseTime)
          if (!cancelled) setBedLive(meta)
        } catch {
          if (!cancelled) {
            setBedLive(null)
            toast('err', 'Could not recalculate bed charges.')
          }
        } finally {
          if (!cancelled) setBedLoading(false)
        }
      })()
    }, 600)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [bundle, form.BillDate, form.ReleaseTime, toast])

  const liveServiceCharge = useMemo(() => {
    if (!bedLive) return 0
    const ocSvc = (bundle?.alldtl ?? [])
      .filter((r) => String(r.PrintHead ?? '').trim() === '' && num(r.scharge) === 1 && r.Package !== 'Y')
      .reduce((s, r) => s + num(r.originalAmount ?? r.Amount) * (bedLive.dagP / 100), 0)
    return Number((bedLive.bedServiceCharge + ocSvc).toFixed(2))
  }, [bundle, bedLive])

  // Heads with live bed rows + recalculated service charges substituted in.
  const headsForCalc = useMemo(() => {
    const heads = bundle?.heads ?? []
    if (!bedLive) return heads
    return heads.map((h) => {
      if (h.HeadName === 'Bed Charges') return { ...h, Amount1: bedLive.total }
      if (h.HeadName === 'Service Charges' || h.SlNo === 7) return { ...h, Amount1: liveServiceCharge }
      return h
    })
  }, [bundle, bedLive, liveServiceCharge])

  // Settlement calculation (legacy formulas). While live bed rows are
  // active the bundle's precomputed netBal/grossCharges are stale, so the
  // totals are re-derived from the overridden heads.
  const { netBal, grossCharges, larAmt, packageAmt } = useMemo(() => {
    const heads = headsForCalc
    const total = heads.reduce((s, h) => s + num(h.Amount1), 0)
    const larAmt = bundle?.larAmt ?? num(heads.find((h) => h.SlNo === 9)?.Amount1)
    const packageAmt = bundle?.packageAmt ?? 0
    return {
      total,
      larAmt,
      packageAmt,
      netBal: bedLive ? total - 2 * larAmt + packageAmt : (bundle?.netBal ?? total - 2 * larAmt + packageAmt),
      grossCharges: bedLive ? total - larAmt + packageAmt : (bundle?.grossCharges ?? total - larAmt + packageAmt),
    }
  }, [bundle, headsForCalc, bedLive])

  const approval = num(form.Approval)
  const discount = num(form.Discount)
  const patientShare = netBal - approval
  const netDue = patientShare - discount

  const categories = useMemo(() => {
    const list: Array<{ HeadName: string; Amount1: number }> = []
    if (packageAmt > 0) list.push({ HeadName: 'Package Charges', Amount1: packageAmt })
    for (const h of headsForCalc) list.push({ HeadName: h.HeadName, Amount1: num(h.Amount1) })
    return list.filter((c) => c.HeadName)
  }, [headsForCalc, packageAmt])

  const activeSelectedHead = categories.some((c) => c.HeadName === selectedHead)
    ? selectedHead
    : (categories[0]?.HeadName ?? '')

  const alldtl = bundle?.alldtl ?? []
  const beddtl = bundle?.beddtl ?? []
  const othersRows = alldtl.filter((r) => (r.PrintHead ?? '').trim() === '')
  const bedRows = alldtl.filter((r) => (r.PrintHead ?? '').toUpperCase() === 'BED CHARGES')
  const otRows = alldtl.filter((r) => (r.PrintHead ?? '').toUpperCase() === 'O.T. CHARGES')
  const serviceRows = alldtl.filter((r) => (r.PrintHead ?? '').toUpperCase() === 'SERVICE CHARGES')
  const doctorRows = alldtl.filter((r) => (r.PrintHead ?? '').toUpperCase() === 'DOCTOR VISIT')
  const diagRows = alldtl.filter((r) => {
    const p = (r.PrintHead ?? '').toUpperCase()
    return p === 'DIAGNOSTIC CHARGES' || p === 'INVESTIGATION CHARGES'
  })
  const larRows = alldtl.filter((r) => (r.PrintHead ?? '') === 'Less Advance Receipt')

  const renderItemized = (head: string) => {
    switch (head) {
      case 'Package Charges':
        return <div className="px-3 py-6 text-center text-sm text-slate-400">Package details load on save.</div>
      case 'Bed Charges': {
        const live = bedLive?.rows ?? null
        const fallback: BedPreviewRow[] | null = live
          ? null
          : bedRows.length > 0
            ? bedRows.map((r) => {
                const iso = toLocalDateStr(r.AdmitionDate)
                return {
                  date: iso ? windowRangeLabel(iso, addDaysIso(iso, 1)) : toDisplayDate(r.AdmitionDate) || '-',
                  isoDate: iso,
                  toDate: iso ? addDaysIso(iso, 1) : '',
                  bed: String(r.SubHead ?? 'Bed'),
                  bedId: null,
                  amount: num(r.Amount),
                  attendant: 0,
                  rmo: 0,
                  covered: false,
                }
              })
            : beddtl.map((r) => {
                const iso = toLocalDateStr(r.MyDate)
                return {
                  date: iso ? windowRangeLabel(iso, addDaysIso(iso, 1)) : toDisplayDate(r.MyDate) || '-',
                  isoDate: iso,
                  toDate: iso ? addDaysIso(iso, 1) : '',
                  bed: r.BedId != null ? `Bed #${r.BedId}` : 'Bed',
                  bedId: r.BedId != null ? num(r.BedId) : null,
                  amount: num(r.BedRate),
                  attendant: 0,
                  rmo: 0,
                  covered: false,
                }
              })
        const rows = live ?? fallback ?? []
        if (bedLoading && rows.length === 0) {
          return <div className="flex items-center justify-center gap-2 px-3 py-6 text-xs text-slate-400"><Loader2 size={14} className="animate-spin" /> Recalculating bed charges…</div>
        }
        if (rows.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No bed charges.</div>
        }
        return (
          <>
            {live && (
              <div className="border-b border-amber-100 bg-amber-50 px-3 py-1.5 text-[10px] font-bold text-amber-700">
                Live bed history through {form.BillDate ? toDisplayDate(form.BillDate) : '-'} {form.ReleaseTime || ''} — moves with Bill Date.
              </div>
            )}
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Bed</th>
                  <th className="px-3 py-2 text-right">Rate</th>
                  <th className="px-3 py-2 text-right">Attendant</th>
                  <th className="px-3 py-2 text-right">RMO</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`b${i}`} className="border-b border-slate-100">
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600">{r.date}</td>
                    <td className="px-3 py-2 font-medium text-slate-800">
                      {r.bed}
                      {r.covered && (
                        <span className="ml-1 rounded bg-amber-100 px-1 py-px text-[9px] font-black text-amber-700">Pkg</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-800">{money(r.amount)}</td>
                    <td className="px-3 py-2 text-right text-slate-600">{money(r.attendant)}</td>
                    <td className="px-3 py-2 text-right text-slate-600">{money(r.rmo)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-100 font-semibold text-slate-800">
                  <td className="px-3 py-2 text-right" colSpan={2}>Bed Total:</td>
                  <td className="px-3 py-2 text-right">{money(rows.reduce((s, r) => s + r.amount, 0))}</td>
                  <td className="px-3 py-2 text-right">{money(rows.reduce((s, r) => s + r.attendant, 0))}</td>
                  <td className="px-3 py-2 text-right">{money(rows.reduce((s, r) => s + r.rmo, 0))}</td>
                </tr>
              </tbody>
            </table>
          </>
        )
      }
      case 'Others Charges':
        if (othersRows.length === 0) return <div className="px-3 py-6 text-center text-sm text-slate-400">No other charges.</div>
        return (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-3 py-2">Head</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2 text-right">Rate</th>
                <th className="px-3 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {othersRows.map((r, i) => {
                const parts = (r.Particular ?? '').trim().split('x')
                return (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="px-3 py-2 font-medium text-slate-800">{r.SubHead || '-'}</td>
                    <td className="px-3 py-2 text-right text-slate-600">{parts[0]?.trim()}</td>
                    <td className="px-3 py-2 text-right text-slate-600">{parts[1]?.trim()}</td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-800">{money(num(r.Amount))}</td>
                  </tr>
                )
              })}
              <tr className="bg-slate-100 font-semibold text-slate-800">
                <td className="px-3 py-2 text-right" colSpan={3}>Others Total:</td>
                <td className="px-3 py-2 text-right">{money(othersRows.reduce((s, r) => s + num(r.Amount), 0))}</td>
              </tr>
            </tbody>
          </table>
        )
      case 'O.T. Charges':
        if (otRows.length === 0) return <div className="px-3 py-6 text-center text-sm text-slate-400">No O.T. charges.</div>
        return (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-3 py-2">OT Charge</th>
                <th className="px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {otRows.map((r, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="px-3 py-2 font-medium text-slate-800">{r.SubHead || '-'}</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-800">{money(num(r.Amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      case 'Doctor Charges':
        if (doctorRows.length === 0) return <div className="px-3 py-6 text-center text-sm text-slate-400">No doctor charges.</div>
        return (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-3 py-2">Doctor</th>
                <th className="px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {doctorRows.map((r, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="px-3 py-2 font-medium text-slate-800">{r.SubHead || '-'}</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-800">{money(num(r.Amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      case 'Diagnostic Charges':
        if (diagRows.length === 0) return <div className="px-3 py-6 text-center text-sm text-slate-400">No diagnostic charges.</div>
        return (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-3 py-2">Case</th>
                <th className="px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {diagRows.map((r, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="px-3 py-2 font-medium text-slate-800">{r.SubHead || '-'}</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-800">{money(num(r.Amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      case 'Service Charges':
        if (serviceRows.length === 0) return <div className="px-3 py-6 text-center text-sm text-slate-400">No service charges.</div>
        return (
          <table className="w-full text-xs">
            <tbody>
              {serviceRows.map((r, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="px-3 py-2 font-medium text-slate-800">{r.SubHead || 'Service'}</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-800">{money(num(r.Amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      case 'Less Advance Receipt':
        if (larRows.length === 0) return <div className="px-3 py-6 text-center text-sm text-slate-400">No advance receipts.</div>
        return (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-3 py-2">Receipt</th>
                <th className="px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {larRows.map((r, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="px-3 py-2 font-medium text-slate-800">{r.ReceiptNo || r.SubHead || 'Advance'}</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-800">{money(num(r.Amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      default:
        return <div className="px-3 py-6 text-center text-sm text-slate-400">No items for this head.</div>
    }
  }

  const save = async () => {
    if (!bundle) return
    if (!may('indoor_finalBillQuery_create')) {
      toast('err', 'You do not have permission to create final bills.')
      return
    }
    setSaving(true)
    try {
      // Live bed rows (recomputed through Bill Date) replace the prepared
      // bed detail, head total and itemized log so the saved bill matches
      // the screen.
      const maxSlno = (bundle.alldtl ?? []).reduce((m, r) => Math.max(m, num(r.slno)), 0)
      const headsToSave = bedLive
        ? (bundle.heads ?? []).map((h) => {
            if (h.HeadName === 'Bed Charges') return { ...h, Amount1: bedLive.total }
            if (h.HeadName === 'Service Charges' || h.SlNo === 7) return { ...h, Amount1: liveServiceCharge }
            return h
          })
        : (bundle.heads ?? [])
      const bedDtlToSave = bedLive
        ? bedLive.rows.map((r) => ({
            AdmitionId: String(bundle.admission.AdmitionId ?? ''),
            NoofDays: 1,
            MyDate: r.isoDate,
            BedId: r.bedId,
            BedRate: r.amount,
          }))
        : (bundle.beddtl ?? [])
      const allDtlToSave = bedLive
        ? [
            ...(bundle.alldtl ?? []).filter((r) => {
              const p = String(r.PrintHead ?? '').toUpperCase()
              return p !== 'BED CHARGES' && p !== 'SERVICE CHARGES'
            }),
            ...bedLive.rows.map((r, i) => ({
              slno: maxSlno + 1 + i,
              PrintHead: 'BED CHARGES',
              SubHead: r.bed,
              Particular: '',
              Amount: r.amount,
              AdmitionDate: r.isoDate,
              MyPic: '',
            })),
            ...(liveServiceCharge !== 0
              ? [
                  {
                    slno: 999999999999999,
                    AdmitionDate: bundle.admission.AdmitionDate ?? '',
                    PrintHead: 'SERVICE CHARGES',
                    SubHead: 'SERVICE CHARGES',
                    Particular: '',
                    Amount: liveServiceCharge,
                    TotAmount: 0,
                    MyPic: '',
                    scharge: 0,
                  },
                ]
              : []),
          ]
        : (bundle.alldtl ?? [])
      const payload = {
        BillDate: form.BillDate,
        BillTime: form.BillTime,
        ReleaseTime: form.ReleaseTime,
        BillType: 'I',
        ReffId: String(bundle.admission.AdmitionId ?? ''),
        Discount: num(form.Discount),
        ReciptAmt: netDue,
        CB: form.CB,
        ChequeNo: form.ChequeNo,
        ChequeDt: form.ChequeDt,
        BankName: form.BankName,
        CashlessId: form.CashlessId ? num(form.CashlessId) : 0,
        Approval: num(form.Approval),
        Remarks: form.Remarks,
        PatiectPartyAmt: patientShare,
        CorpPabley: 0,
        details: {
          fbdtl: bundle.fbdtl ?? [],
          finalbillalldtl: allDtlToSave,
          finalbillbeddtl: bedDtlToSave,
          finalbilldtl: headsToSave,
          finalbillitmdtl: bundle.itmdtl ?? [],
        },
      }
      const j = await readJson(
        await fetch('/api/fb', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      )
      if (j.success) {
        toast('ok', j.message ?? 'Final bill added successfully')
        router.push('/fina-bill-list2')
        router.refresh()
      } else {
        toast('err', j.message ?? 'Could not save the final bill.')
      }
    } catch {
      toast('err', 'Could not save the final bill.')
    } finally {
      setSaving(false)
    }
  }

  const clearPatient = () => {
    setSelected(null)
    setBundle(null)
    setAdmQuery('')
    setAdmOptions([])
    setForm((prev) => ({ ...prev, CashlessId: '', Approval: '0', Discount: '0', CB: '' }))
  }

  const adm = bundle?.admission ?? null
  const inputCls =
    'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'
  const labelCls = 'mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500'

  return (
    <div className="mx-auto max-w-[1330px]">
      <style>{`
        .fba-root * { box-sizing: border-box; }
        .fba-root .orb { position: absolute; border-radius: 9999px; filter: blur(60px); pointer-events: none; }
        .fba-root .fba-toast { position: fixed; z-index: 60; top: 16px; right: 16px; display: flex; flex-direction: column; gap: 8px; max-width: 360px; }
        .fba-root .fba-toast-item { display: flex; align-items: flex-start; gap: 8px; padding: 10px 14px; border-radius: 10px; font-size: .85rem; color: #fff; box-shadow: 0 6px 18px rgba(15,23,42,.18); }
        .fba-root .fba-toast-item.ok { background: #059669; }
        .fba-root .fba-toast-item.err { background: #dc2626; }
        .fba-root .fba-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 1px 3px rgba(15,23,42,.06), 0 8px 24px -12px rgba(79,70,229,.12); }
        .fba-root .fba-card-head { display: flex; align-items: center; gap: 10px; border-bottom: 1px solid #f1f5f9; padding: 12px 16px; background: linear-gradient(90deg,#eef2ff 0%,#f8fafc 100%); border-radius: 16px 16px 0 0; }
        .fba-root .fba-card-head-icon { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 9px; background: linear-gradient(135deg,#6366f1,#06b6d4); color: #fff; box-shadow: 0 2px 6px rgba(79,70,229,.3); }
      `}</style>

      <div className="fba-root space-y-4">
        {/* HERO */}
        <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#04140d] px-6 py-6 text-white shadow-xl shadow-emerald-950/40 sm:px-8">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
            <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-500/30" />
            <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-teal-500/25" style={{ animationDelay: '-3s' }} />
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
          </div>

          <div className="relative flex flex-wrap items-center gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow-lg shadow-emerald-500/40">
                <FileText size={26} />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-[0.28em] text-emerald-300">Indoor · Final Billing</p>
                <h1 className="mt-1 truncate text-2xl font-black tracking-tight sm:text-[28px]">
                  Final Billing{' '}
                  <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                    Add
                  </span>
                </h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-slate-300">
                  {selected ? (
                    <>
                      <span className="inline-flex items-center gap-1"><UserRound size={12} /> {selected.PatientName || 'Unknown Patient'}</span>
                      <span className="inline-flex items-center gap-1"><MapPin size={12} /> {selected.AdmitionNo || selected.AdmitionId}</span>
                      {selected.PhoneNo ? (
                        <span className="inline-flex items-center gap-1"><Phone size={12} /> {selected.PhoneNo}</span>
                      ) : null}
                    </>
                  ) : (
                    <span>{preparing ? 'Computing running charges…' : 'Pick an admission — running charges, settlement and service charges are computed automatically.'}</span>
                  )}
                </p>
              </div>
            </div>

            <div className="ml-auto flex flex-wrap items-stretch gap-2">
              <span className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 text-white shadow">
                  <IndianRupee size={16} />
                </span>
                <span>
                  <span className="block text-lg leading-none font-black tabular-nums text-white">{money(grossCharges, 0)}</span>
                  <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">Total</span>
                </span>
              </span>
              <span className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-orange-400 text-white shadow">
                  <Wallet size={16} />
                </span>
                <span>
                  <span className="block text-lg leading-none font-black tabular-nums text-white">{money(larAmt, 0)}</span>
                  <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">Advance</span>
                </span>
              </span>
              <span className="flex items-center gap-2.5 rounded-2xl border border-emerald-400/40 bg-emerald-400/15 px-3 py-2 backdrop-blur">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow">
                  <Receipt size={16} />
                </span>
                <span>
                  <span className="block text-lg leading-none font-black tabular-nums text-emerald-200">{money(netDue, 0)}</span>
                  <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-emerald-200 uppercase">Net Due</span>
                </span>
              </span>
            </div>
          </div>

          <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-950">
              New Bill
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-amber-950">
              Interim
            </span>
            {selected ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-semibold text-slate-300 ring-1 ring-inset ring-white/10">
                IPD: {selected.AdmitionNo || selected.AdmitionId}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-semibold text-slate-400 ring-1 ring-inset ring-white/10">
                No admission selected yet
              </span>
            )}
            <span className="ml-auto flex flex-wrap items-center gap-2">
              <button
                onClick={() => router.push('/fina-bill-list2')}
                className="rounded-xl border border-white/20 bg-transparent px-3.5 py-2 text-xs font-bold text-slate-200 transition-colors hover:bg-white/10"
              >
                <span className="inline-flex items-center gap-1.5"><ArrowLeft size={14} /> Back</span>
              </button>
            </span>
          </div>
        </div>

        {/* ADMISSION PICKER */}
        <div className="fba-card">
          <div className="fba-card-head">
            <span className="fba-card-head-icon"><UserRound size={15} /></span>
            <h2 className="text-sm font-black tracking-wide text-slate-800">Select Patient / Admission</h2>
            {selected && (
              <button
                onClick={clearPatient}
                className="ml-auto rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-500 transition hover:bg-slate-50"
              >
                ✕ Clear
              </button>
            )}
          </div>
          <div className="p-4">
            <div className="relative max-w-xl">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={admQuery}
                onChange={(e) => setAdmQuery(e.target.value)}
                onFocus={() => setAdmOpen(true)}
                placeholder="Search Patient Name or Admission ID…"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-9 text-sm font-semibold text-slate-800 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
              />
              <button
                onClick={() => setAdmOpen((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Toggle suggestions"
              >
                <ChevronDown size={15} />
              </button>
              {admOpen && admOptions.length > 0 && (
                <div className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                  {admOptions.map((o) => (
                    <button
                      key={o.AdmitionId}
                      onClick={() => void prepare(o)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition hover:bg-indigo-50"
                    >
                      <span className="font-semibold text-slate-800">{o.PatientName || 'Unknown'}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-500">
                        {o.AdmitionNo || o.AdmitionId}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {admBusy && (
                <Loader2 size={14} className="absolute right-9 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
              )}
            </div>
          </div>
        </div>

        {preparing && (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-indigo-100 bg-indigo-50/60 py-10 text-sm font-bold text-indigo-600">
            <Loader2 size={18} className="animate-spin" /> Computing running charges…
          </div>
        )}

        {bundle && adm && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* LEFT */}
            <div className="space-y-4 lg:col-span-8">
              {/* Patient profile */}
              <div className="fba-card">
                <div className="fba-card-head">
                  <span className="fba-card-head-icon"><UserRound size={15} /></span>
                  <h2 className="text-sm font-black tracking-wide text-slate-800">Patient &amp; Admission Profile</h2>
                  <span className="ml-auto rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-black text-indigo-600 tabular-nums">
                    {String(adm.AdmitionNo ?? adm.AdmitionId ?? '')}
                  </span>
                </div>
                <div className="p-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="md:border-r md:border-slate-100 md:pr-4">
                      <div className="mb-3 flex items-center gap-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-lg font-black text-white shadow-lg shadow-indigo-500/30">
                          {String(adm.PatientName || '?').trim().charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-sm font-black text-slate-800">{adm.PatientName || 'Unknown Patient'}</div>
                          <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                            <Phone size={11} /> {adm.PhoneNo || 'N/A'}
                          </div>
                        </div>
                      </div>
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          Age: {adm.Age ?? 'N/A'} {adm.AgeType || 'Y'}
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          Gender: {adm.Sex || 'N/A'}
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          Marital: {adm.MStatus || 'N/A'}
                        </span>
                      </div>
                      <div className="inline-flex items-start gap-1 text-xs text-slate-500">
                        <MapPin size={12} className="mt-0.5 shrink-0" />
                        <span>{[adm.Add1, adm.Add2, adm.Add3].filter(Boolean).join(', ') || 'No address registered.'}</span>
                      </div>
                    </div>
                    <div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <div className={labelCls}>Department</div>
                          <div className="font-semibold text-slate-700">{String(adm.DepartmentName ?? 'N/A')}</div>
                        </div>
                        <div>
                          <div className={labelCls}>TPA / Corp</div>
                          <div className="rounded bg-sky-50 px-1.5 py-0.5 font-semibold text-sky-700">
                            {adm.CashlessName || (adm.CashLess === 'Y' ? 'Corporate' : 'Self Pay')}
                          </div>
                        </div>
                        <div>
                          <div className={labelCls}>Admission Date</div>
                          <div className="font-semibold text-slate-700">{toDisplayDate(adm.AdmitionDate)}</div>
                        </div>
                        <div>
                          <div className={labelCls}>Bill Date</div>
                          <input type="date" className={inputCls} value={form.BillDate}
                            onChange={(e) => setField('BillDate', e.target.value)} />
                        </div>
                        <div>
                          <div className={labelCls}>Bill Time</div>
                          <input type="time" className={inputCls} value={convertTo24Hour(form.BillTime)}
                            onChange={(e) => {
                              const t = convertTo12Hour(e.target.value)
                              setField('BillTime', t)
                              setField('ReleaseTime', t)
                            }} />
                        </div>
                        <div>
                          <div className={labelCls}>Discharge Time</div>
                          <input type="time" className={inputCls} value={convertTo24Hour(form.ReleaseTime)}
                            onChange={(e) => {
                              const t = convertTo12Hour(e.target.value)
                              setField('ReleaseTime', t)
                              setField('BillTime', t)
                            }} />
                        </div>
                      </div>
                      <div className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
                        Under Doctor:{' '}
                        <span className="font-medium">
                          {[adm.Doctor1Name, adm.Doctor2Name, adm.Doctor3Name].filter(Boolean).join(', ') || 'N/A'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Running charges explorer */}
              <div className="fba-card">
                <div className="fba-card-head">
                  <span className="fba-card-head-icon"><Receipt size={15} /></span>
                  <h2 className="text-sm font-black tracking-wide text-slate-800">Running Charges Explorer</h2>
                  {activeSelectedHead && (
                    <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-black text-indigo-600">
                      Category: <strong>{activeSelectedHead}</strong>
                    </span>
                  )}
                </div>
                <div className="p-4">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                    <div className="md:col-span-4">
                      <div className="max-h-[300px] space-y-1 overflow-y-auto pr-1">
                        {categories.map((c, idx) => {
                          const sel = selectedHead === c.HeadName
                          return (
                            <button
                              key={idx}
                              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-all ${
                                sel
                                  ? 'border-indigo-300 bg-gradient-to-r from-indigo-50 to-cyan-50 shadow-sm'
                                  : 'border-slate-200 bg-white hover:border-indigo-200 hover:bg-slate-50'
                              }`}
                              onClick={() => setSelectedHead(c.HeadName)}
                            >
                              <span className="flex items-center gap-2.5 text-xs font-bold text-slate-700">
                                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${sel ? 'bg-white shadow-sm' : 'bg-slate-100'}`}>
                                  {headIcon(c.HeadName)}
                                </span>
                                {c.HeadName}
                              </span>
                              <span className={`text-xs font-black tabular-nums ${sel ? 'text-indigo-700' : 'text-slate-700'}`}>
                                {money(c.Amount1, 2)}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    <div className="md:col-span-8">
                      <div className="rounded-xl border border-slate-200">
                        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-3 py-2">
                          <span className="text-xs font-black text-slate-700">Itemized Log</span>
                          <span className="rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 px-2.5 py-0.5 text-[11px] font-black text-white">
                            Subtotal: {money(categories.find((c) => c.HeadName === activeSelectedHead)?.Amount1 ?? 0)}
                          </span>
                        </div>
                        <div className="max-h-[300px] overflow-y-auto">
                          {activeSelectedHead ? renderItemized(activeSelectedHead) : (
                            <div className="px-3 py-6 text-center text-xs text-slate-400">Select a category to view logs</div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT / SETTLEMENT */}
            <div className="lg:col-span-4">
              <div className="fba-card overflow-hidden">
                <div className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-500 to-cyan-500 px-5 py-4 text-white">
                  <div className="orb right-[-3rem] top-[-4rem] h-40 w-40 bg-white/20" aria-hidden />
                  <div className="relative">
                    <div className="flex items-center justify-between">
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-100">
                        <Wallet size={13} /> Settlement Summary
                      </div>
                      <span className="rounded-md bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-widest">
                        {adm.AdmitionNo || adm.AdmitionId || ''}
                      </span>
                    </div>
                    <div className="mt-3 flex items-end justify-between">
                      <div>
                        <div className="text-[10px] font-black uppercase tracking-wider text-indigo-100">Net Due Amount</div>
                        <div className="text-3xl font-black tabular-nums">{money(netDue)}</div>
                      </div>
                      <div className="text-right text-[10px] font-semibold text-indigo-100">
                        <div>Patient Share</div>
                        <div className="text-sm font-black">{money(patientShare)}</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4">
                  <div className="mb-3 grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-center">
                      <div className="text-[9px] font-black uppercase tracking-wide text-slate-500">Total Charges</div>
                      <div className="mt-0.5 text-sm font-black text-slate-800 tabular-nums">{money(grossCharges, 0)}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-rose-50 p-2 text-center">
                      <div className="text-[9px] font-black uppercase tracking-wide text-rose-500">Less Adv Rcvd</div>
                      <div className="mt-0.5 text-sm font-black text-rose-600 tabular-nums">{money(-larAmt, 0)}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-indigo-50 p-2 text-center">
                      <div className="text-[9px] font-black uppercase tracking-wide text-indigo-500">Net Balance</div>
                      <div className="mt-0.5 text-sm font-black text-indigo-700 tabular-nums">{money(netBal, 0)}</div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className={labelCls}>Payment Party (TPA)</label>
                      <select className={inputCls} value={form.CashlessId}
                        onChange={(e) => setField('CashlessId', e.target.value)}>
                        <option value="">Select TPA / Payment Party</option>
                        <option value="0">Self Pay</option>
                        {adm.CashlessName && <option value={String(adm.CashlessId)}>{String(adm.CashlessName)}</option>}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelCls}>Approval Amt</label>
                        <input type="number" className={inputCls} value={form.Approval}
                          onChange={(e) => setField('Approval', e.target.value)} />
                      </div>
                      <div>
                        <label className={labelCls}>Discount</label>
                        <input type="number" className={inputCls} value={form.Discount}
                          onChange={(e) => setField('Discount', e.target.value)} />
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-slate-500">Corporate Share:</span>
                        <span className="font-semibold text-slate-700">{money(approval)}</span>
                      </div>
                      <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-2">
                        <span className="text-slate-500">Patient Share:</span>
                        <span className="font-semibold text-slate-700">{money(patientShare)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-800">Net Due Amount:</span>
                        <span className="text-lg font-black text-emerald-600">{money(netDue)}</span>
                      </div>
                    </div>

                    <div>
                      <label className={labelCls}>Payment Mode</label>
                      <select className={inputCls} value={form.CB}
                        onChange={(e) => setField('CB', e.target.value)}>
                        <option value="">Select Payment Mode</option>
                        <option value="C">Cash</option>
                        <option value="B">Bank / Cheque</option>
                        <option value="R">Card / Digital</option>
                      </select>
                    </div>

                    {form.CB && form.CB !== 'C' && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className={labelCls}>Chq/Card No</label>
                            <input className={inputCls} value={form.ChequeNo}
                              onChange={(e) => setField('ChequeNo', e.target.value)} />
                          </div>
                          <div>
                            <label className={labelCls}>Chq Date</label>
                            <input type="date" className={inputCls} value={form.ChequeDt}
                              onChange={(e) => setField('ChequeDt', e.target.value)} />
                          </div>
                          <div className="col-span-2">
                            <label className={labelCls}>Bank Name</label>
                            <input className={inputCls} value={form.BankName}
                              onChange={(e) => setField('BankName', e.target.value)} />
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className={labelCls}>Remarks</label>
                      <textarea className={inputCls} rows={2} value={form.Remarks}
                        onChange={(e) => setField('Remarks', e.target.value)} />
                    </div>
                  </div>

                  <button
                    onClick={() => void save()}
                    disabled={saving}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-sm font-black text-white shadow-lg shadow-emerald-600/30 transition hover:brightness-110 disabled:opacity-60"
                  >
                    {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Save Settlement
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="fba-root fba-toast" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`fba-toast-item ${t.kind}`}>
            <span className="flex-1">{t.text}</span>
            <button className="text-white/80 hover:text-white" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}>
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

function headIcon(head: string) {
  const props = { size: 14 }
  switch (head) {
    case 'Package Charges': return <Gift {...props} className="text-emerald-600" />
    case 'Bed Charges': return <Bed {...props} className="text-indigo-500" />
    case 'Others Charges': return <FolderPlus {...props} className="text-sky-500" />
    case 'O.T. Charges': return <Hospital {...props} className="text-rose-500" />
    case 'Doctor Charges': return <UserRound {...props} className="text-emerald-600" />
    case 'Diagnostic Charges': return <FlaskConical {...props} className="text-amber-500" />
    case 'Medicine Charges': return <Pill {...props} className="text-teal-500" />
    case 'Service Charges': return <Wrench {...props} className="text-slate-500" />
    case 'GST Amount': return <Percent {...props} className="text-rose-500" />
    case 'Less Advance Receipt': return <Receipt {...props} className="text-emerald-600" />
    default: return <IndianRupee {...props} className="text-slate-400" />
  }
}