'use client'

/**
 * Final Billing Detail (`/fina-bill-copy/:id/view` and `:id/edit`), ported from
 * the legacy `src/pages/FinalBillingAddCopy.jsx`.
 *
 * The legacy route was one screen serving view, edit and add. This port covers
 * the two modes the Final Bill Query list links to:
 *
 *  - view: a read-only rendering of the saved bill (headers, itemized logs,
 *    settlement summary) with a print button.
 *  - edit: the same layout with the settlement fields editable, saving back
 *    through `PUT /api/fb/[id]`, which replaces the detail rows the same way
 *    the legacy `FbModel.update` did.
 *
 * Everything is driven by `GET /api/fb/[id]` (the saved `finalbillalldtl` is
 * the itemization shown under each billing head), and the settlement numbers
 * reproduce the legacy formulas exactly:
 *
 *   total         = sum of every head's Amount1
 *   larAmt        = the "Less Advance Receipt" head's Amount1
 *   netBal        = total - 2 * larAmt + packageAmt
 *   grossCharges  = total - larAmt + packageAmt
 *   patientShare  = netBal - Approval
 *   netDue        = patientShare - Discount
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import JsBarcode from 'jsbarcode'
import { fetchBedPreviewWithMeta, windowRangeLabel, type BedPreviewRow } from '@/lib/bed-windows'
import {
  handlePrint1,
  handlePrint2,
  handlePrint3,
  handlePrint4,
  handlePrint5,
  handlePrint7,
  handleprint6,
} from './final-bill-print-func'
import {
  buildBillData1,
  buildInvoiceData,
  buildOtPrintData,
  printDate,
  type ReportBillSource,
  type ReportOptions,
} from './final-bill-report-data'
import {
  captureReportHtml,
  downloadCsv,
  downloadExcel,
  downloadWord,
  printApprovalCopy,
  printDoctorVisit,
  printExtraCharges,
  printMedicineDetail,
  printNonPayable,
  printOthersCopy,
  printPackagePpn,
  type ExtraReportSource,
} from './final-bill-extra-reports'
import BillReportPopup, { type BillReportAction, type BillReportType } from './bill-report-popup'
import {
  ArrowLeft,
  Bed,
  CalendarDays,
  ChevronRight,
  Clock,
  FileText,
  FlaskConical,
  FolderPlus,
  Gift,
  Hospital,
  IndianRupee,
  Loader2,
  MapPin,
  Minus,
  Percent,
  Phone,
  Pill,
  Plus,
  Printer,
  Receipt,
  Save,
  ShieldCheck,
  StickyNote,
  UserRound,
  Wallet,
  Wrench,
  X,
} from 'lucide-react'

type PermissionMap = Record<string, boolean | string[]>

type BillHead = {
  SlNo?: number | null
  HeadName?: string | null
  Amount1?: number | null
  Amount2?: number | null
  Amount3?: number | null
}

type AllDtlRow = {
  slno?: number | null
  PrintHead?: string | null
  SubHead?: string | null
  Particular?: string | null
  Amount?: number | null
  AdmitionDate?: string | null
  MyPic?: string | null
  scharge?: number | null
}

type ItmDtlRow = {
  SlNo?: number | null
  HeadName?: string | null
  ItemId?: number | null
  BillAmt?: number | null
  DiscAmt?: number | null
  RefAmt?: number | null
  BalAmt?: number | null
}

type BedDtlRow = {
  AdmitionId?: string | null
  NoofDays?: number | null
  MyDate?: string | null
  BedId?: number | null
  BedRate?: number | null
}

type Details = {
  fbdtl: Array<Record<string, unknown>>
  finalbillalldtl: AllDtlRow[]
  finalbillbeddtl: BedDtlRow[]
  finalbilldtl: BillHead[]
  finalbillitmdtl: ItmDtlRow[]
}

type PackageRow = {
  PackageId?: number | string | null
  Package?: string | null
  PackageAmount?: number | string | null
  packagestart?: string | null
  packagevalid?: string | null
}

type BillBundle = Record<string, unknown> & {
  FinalBillId: string
  BillNo?: string | null
  BillDate?: string | null
  BillTime?: string | null
  ReleaseTime?: string | null
  BillType?: string | null
  ReffId?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  AdmitionNo?: string | null
  AdmitionDate?: string | null
  AdmitionTime?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  MStatus?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  Remarks?: string | null
  DepartmentName?: string | null
  CashlessName?: string | null
  CashLess?: string | null
  CashlessId?: number | string | null
  UCDoctor1Id?: number | null
  UCDoctor2Id?: number | null
  UCDoctor3Id?: number | null
  Doctor1Name?: string | null
  Doctor2Name?: string | null
  Doctor3Name?: string | null
  Discount?: number | null
  Approval?: number | null
  PatiectPartyAmt?: number | null
  ReciptAmt?: number | null
  CB?: string | null
  ChequeNo?: string | null
  ChequeDt?: string | null
  BankName?: string | null
  PackageId?: number | null
  PackageAmount?: number | null
  PackageId2?: number | null
  PackageAmount2?: number | null
  PackageId3?: number | null
  PackageAmount3?: number | null
  PackageId4?: number | null
  PackageAmount4?: number | null
  packagestart?: string | null
  packagevalid?: string | null
  packagestart2?: string | null
  packagevalid2?: string | null
  packagestart3?: string | null
  packagevalid3?: string | null
  packagestart4?: string | null
  packagevalid4?: string | null
  PackagesList?: string | null
  details: Details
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

function convertTo24Hour(time12: string | null | undefined): string {
  if (!time12) return ''
  const normalized = time12.trim().replace(/(\d)(AM|PM)/i, '$1 $2')
  const [time, modifier] = normalized.split(' ')
  const [hoursStr, minutesStr] = time.split(':')
  let hours = parseInt(hoursStr, 10) || 0
  const minutes = minutesStr || '00'
  if (modifier?.toUpperCase() === 'PM' && hours !== 12) hours += 12
  if (modifier?.toUpperCase() === 'AM' && hours === 12) hours = 0
  return `${String(hours).padStart(2, '0')}:${minutes}`
}

function convertTo12Hour(time24: string): string {
  const [hoursStr, minutesStr] = time24.split(':')
  let hours = parseInt(hoursStr, 10)
  const minutes = minutesStr || '00'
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

const addDaysIso = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  d.setDate(d.getDate() + days)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export default function FinalBillingCopy({
  billId,
  mode,
  isSuperAdmin,
  permissions,
  hideHeader = false,
  onClose,
  onSaved,
}: {
  billId: string
  mode: 'view' | 'edit'
  isSuperAdmin: boolean
  permissions: PermissionMap
  hideHeader?: boolean
  /** Inside a popup: Back/Exit dismiss instead of routing to the register. */
  onClose?: () => void
  /** Inside a popup: called after a successful save instead of routing. */
  onSaved?: () => void
}) {
  const router = useRouter()
  // A user who cannot edit is shown the read-only view even on the edit route,
  // mirroring the list screen's Edit-button gating.
  const editAllowed =
    mode === 'edit' && (isSuperAdmin || permissions.indoor_finalBillQuery_edit !== false)
  const readOnly = !editAllowed

  const [bill, setBill] = useState<BillBundle | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedHead, setSelectedHead] = useState<string>('')
  const [headerOpen, setHeaderOpen] = useState(false)
  const [showReportPopup, setShowReportPopup] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toasts, setToasts] = useState<{ id: number; kind: 'ok' | 'err'; text: string }[]>([])
  const toastSeq = useRef(0)
  const toast = useCallback((kind: 'ok' | 'err', text: string) => {
    const id = ++toastSeq.current
    setToasts((prev) => [...prev, { id, kind, text }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500)
  }, [])

  const [packages, setPackages] = useState<Array<Record<string, unknown>>>([])
  useEffect(() => {
    fetch('/api/packages')
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.data)) setPackages(j.data)
      })
      .catch(() => {})
  }, [])

  // ---- editable settlement fields ----
  const [form, setForm] = useState({
    Approval: '0',
    Discount: '0',
    CashlessId: '',
    CB: '',
    ChequeNo: '',
    ChequeDt: '',
    BankName: '',
    Remarks: '',
    BillDate: '',
    BillTime: '',
    ReleaseTime: '',
  })

  // ---- Estimate / Final mode (legacy `fbMode`): Save Settlement stays
  // hidden until the bill is marked Final.
  const [fbMode, setFbMode] = useState<'estimate' | 'final'>('estimate')

  // ---- Bed recalculation (legacy `fetchBedsById` + date windows) ----
  // When Bill Date / Discharge Time changes in edit mode, bed charges are
  // recomputed through the new discharge datetime — including future dates,
  // so an admin can project what the bill would be.
  const [bedRecalc, setBedRecalc] = useState<{ rows: BedPreviewRow[]; total: number; bedServiceCharge: number; dagP: number; thruDate: string; thruTime: string } | null>(null)
  const [bedPreview, setBedPreview] = useState<{ rows: BedPreviewRow[]; total: number } | null>(null)
  const [recalcLoading, setRecalcLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/fb/${encodeURIComponent(billId)}`)
      .then(readJson)
      .then((j) => {
        if (cancelled) return
        if (j.success && j.data) {
          const data = j.data as BillBundle
          setBill(data)
          setBedRecalc(null)
          setFbMode('estimate')
          const first = data.details.finalbilldtl[0]?.HeadName ?? ''
          setSelectedHead(first)
          setForm({
            Approval: String(data.Approval ?? 0),
            Discount: String(data.Discount ?? 0),
            CashlessId: data.CashlessId != null ? String(data.CashlessId) : '',
            CB: data.CB ?? '',
            ChequeNo: data.ChequeNo ?? '',
            ChequeDt: toLocalDateStr(data.ChequeDt),
            BankName: data.BankName ?? '',
            Remarks: data.Remarks ?? '',
            BillDate: toLocalDateStr(data.BillDate),
            BillTime: data.BillTime ?? '',
            ReleaseTime: data.ReleaseTime || data.BillTime || '',
          })
        } else {
          setBill(null)
          toast('err', j.message ?? 'Could not load the final bill.')
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBill(null)
          toast('err', 'Could not reach the server.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [billId, toast])

  const setField = (key: keyof typeof form, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const liveServiceCharge = useMemo(() => {
    if (!bedRecalc || !bill) return 0
    const ocSvc = bill.details.finalbillalldtl
      .filter((r) => (r.PrintHead ?? '').trim() === '' && num(r.scharge) === 1)
      .reduce((s, r) => s + num(r.Amount) * (bedRecalc.dagP / 100), 0)
    return Number((bedRecalc.bedServiceCharge + ocSvc).toFixed(2))
  }, [bill, bedRecalc])

  // Heads with a live bed recalculation substituted in (edit mode only).
  const headsForCalc = useMemo(() => {
    const heads = bill?.details.finalbilldtl ?? []
    if (!bedRecalc) return heads
    return heads.map((h) => {
      if (h.HeadName === 'Bed Charges') return { ...h, Amount1: bedRecalc.total }
      if (h.HeadName === 'Service Charges' || h.SlNo === 7) return { ...h, Amount1: liveServiceCharge }
      return h
    })
  }, [bill, bedRecalc, liveServiceCharge])

  // ---- settlement calculation (legacy formulas) ----
  const { larAmt, packageAmt, netBal, grossCharges } = useMemo(() => {
    const heads = headsForCalc
    const total = heads.reduce((s, h) => s + num(h.Amount1), 0)
    const larAmt = num(heads.find((h) => h.SlNo === 9)?.Amount1)
    const pkgList = activePackages(bill)
    const packageAmt = pkgList.reduce((s, p) => s + num(p.PackageAmount), 0)
    return {
      total,
      larAmt,
      packageAmt,
      netBal: total - 2 * larAmt + packageAmt,
      grossCharges: total - larAmt + packageAmt,
    }
  }, [bill, headsForCalc])

  const approval = num(form.Approval)
  const discount = num(form.Discount)
  const patientShare = netBal - approval
  const netDue = patientShare - discount

  // ---- categories (left rail) ----
  const categories = useMemo(() => {
    const list: Array<{ HeadName: string; Amount1: number }> = []
    if (packageAmt > 0) list.push({ HeadName: 'Package Charges', Amount1: packageAmt })
    for (const h of headsForCalc) {
      list.push({ HeadName: h.HeadName ?? '', Amount1: num(h.Amount1) })
    }
    return list.filter((c) => c.HeadName)
  }, [headsForCalc, packageAmt])

  // The selected head stays in state for the click handler; this derived value
  // keeps the panel honest if the list ever changes under it.
  const activeSelectedHead = categories.some((c) => c.HeadName === selectedHead)
    ? selectedHead
    : (categories[0]?.HeadName ?? '')

  // ---- itemized log per head ----
  const alldtl = bill?.details.finalbillalldtl ?? []
  const itmdtl = bill?.details.finalbillitmdtl ?? []
  const beddtl = bill?.details.finalbillbeddtl ?? []

  const othersRows = alldtl.filter((r) => (r.PrintHead ?? '').trim() === '')
  const bedRows = alldtl.filter((r) => (r.PrintHead ?? '').toUpperCase() === 'BED CHARGES')
  const otRows = alldtl.filter((r) => (r.PrintHead ?? '').toUpperCase() === 'O.T. CHARGES')
  const serviceRows = alldtl.filter((r) => (r.PrintHead ?? '').toUpperCase() === 'SERVICE CHARGES')
  const doctorRows = alldtl.filter((r) => (r.PrintHead ?? '').toUpperCase() === 'DOCTOR VISIT')
  const diagRows = alldtl.filter((r) => {
    const p = (r.PrintHead ?? '').toUpperCase()
    return p === 'DIAGNOSTIC CHARGES' || p === 'INVESTIGATION CHARGES'
  })
  const medicineRows = itmdtl.filter((r) => (r.HeadName ?? '') === 'Medicine Charges')
  const gstRows = itmdtl.filter((r) => (r.HeadName ?? '') === 'GST Amount')
  const larRows = alldtl.filter((r) => (r.PrintHead ?? '') === 'Less Advance Receipt')

  const packageList = useMemo(() => activePackages(bill).map((p) => {
    const master = packages.find((m) => String(m.PackageId) === String(p.PackageId))
    return {
      ...p,
      name: String(master?.Package ?? `Package #${p.PackageId}`),
    }
  }), [bill, packages])

  // Live bed-day rows from the bed-preview API (12PM windows with names,
  // rates, attendant/RMO). In edit mode the form dates drive it; in view
  // mode the saved dates do. `bedRecalc` additionally overrides the head
  // total + reports + save payload while the dates differ from saved.
  useEffect(() => {
    if (!bill?.ReffId) return
    const effDate = !readOnly && form.BillDate ? form.BillDate : toLocalDateStr(bill.BillDate)
    const effTime =
      (!readOnly && form.ReleaseTime ? form.ReleaseTime : null) ??
      bill.ReleaseTime ??
      bill.BillTime ??
      ''
    if (!effDate || !effTime) return
    let cancelled = false
    const run = async () => {
      if (!readOnly) setRecalcLoading(true)
      try {
        const meta = await fetchBedPreviewWithMeta(bill.ReffId ?? '', effDate, effTime)
        if (cancelled) return
        setBedPreview({ rows: meta.rows, total: meta.total })
        if (!readOnly) {
          const same =
            effDate === toLocalDateStr(bill.BillDate) &&
            effTime === (bill.ReleaseTime || bill.BillTime || '')
          setBedRecalc(
            same
              ? null
              : {
                  rows: meta.rows,
                  total: meta.total,
                  bedServiceCharge: meta.bedServiceCharge,
                  dagP: meta.dagP,
                  thruDate: effDate,
                  thruTime: effTime,
                }
          )
          if (!same) {
            toast(
              'ok',
              `Bed charges recalculated through ${toDisplayDate(effDate)} (${meta.rows.length} day${meta.rows.length === 1 ? '' : 's'}) — save to persist.`
            )
          }
        }
      } catch {
        if (!cancelled) {
          setBedPreview(null)
          if (!readOnly) {
            setBedRecalc(null)
            toast('err', 'Could not recalculate bed charges.')
          }
        }
      } finally {
        if (!cancelled && !readOnly) setRecalcLoading(false)
      }
    }
    const t = setTimeout(
      () => {
        void run()
      },
      !readOnly ? 600 : 0
    )
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [bill, readOnly, form.BillDate, form.ReleaseTime, toast])

  const renderItemized = (head: string) => {
    switch (head) {
      case 'Package Charges': {
        if (packageList.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No active packages found.</div>
        }
        return (
          <table className="fbc-table">
            <thead>
              <tr>
                <th>Package Name</th>
                <th>Start Date</th>
                <th>Valid Date</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {packageList.map((p, idx) => (
                <tr key={idx}>
                  <td className="font-semibold text-slate-800">{p.name}</td>
                  <td>{toDisplayDate(p.packagestart)}</td>
                  <td>{toDisplayDate(p.packagevalid)}</td>
                  <td className="text-right font-bold text-slate-800">{money(num(p.PackageAmount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      }
      case 'Bed Charges': {
        const live = bedRecalc?.rows ?? bedPreview?.rows ?? null
        const fallback: BedPreviewRow[] | null = live
          ? null
          : bedRows.length > 0
            ? bedRows.map((r) => {
                const iso = toLocalDateStr(r.AdmitionDate)
                return {
                  date: iso ? windowRangeLabel(iso, addDaysIso(iso, 1)) : toDisplayDate(r.AdmitionDate) || '-',
                  isoDate: iso,
                  toDate: iso ? addDaysIso(iso, 1) : '',
                  bed: r.SubHead || 'Bed',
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
                  bedId: r.BedId ?? null,
                  amount: num(r.BedRate),
                  attendant: 0,
                  rmo: 0,
                  covered: false,
                }
              })
        const rows = live ?? fallback ?? []
        if (recalcLoading && rows.length === 0) {
          return <div className="flex items-center justify-center gap-2 px-3 py-6 text-xs text-slate-400"><Loader2 size={14} className="animate-spin" /> Recalculating bed charges…</div>
        }
        if (rows.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No bed charges recorded.</div>
        }
        return (
          <>
            {bedRecalc && !readOnly && (
              <div className="border-b border-amber-100 bg-amber-50 px-3 py-1.5 text-[10px] font-bold text-amber-700">
                Recalculated through {toDisplayDate(bedRecalc.thruDate)} {bedRecalc.thruTime} — save to persist.
              </div>
            )}
            <table className="fbc-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Bed</th>
                  <th className="text-right">Rate</th>
                  <th className="text-right">Attendant</th>
                  <th className="text-right">RMO</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`b${i}`}>
                    <td className="whitespace-nowrap">{r.date}</td>
                    <td className="font-semibold text-slate-800">
                      {r.bed}
                      {r.covered && (
                        <span className="ml-1 rounded bg-amber-100 px-1 py-px text-[9px] font-black text-amber-700">Pkg</span>
                      )}
                    </td>
                    <td className="text-right font-bold text-slate-800">{money(r.amount)}</td>
                    <td className="text-right">{money(r.attendant)}</td>
                    <td className="text-right">{money(r.rmo)}</td>
                  </tr>
                ))}
                <tr className="fbc-row-total">
                  <td className="text-right" colSpan={2}>Bed Total:</td>
                  <td className="text-right">{money(rows.reduce((s, r) => s + r.amount, 0))}</td>
                  <td className="text-right">{money(rows.reduce((s, r) => s + r.attendant, 0))}</td>
                  <td className="text-right">{money(rows.reduce((s, r) => s + r.rmo, 0))}</td>
                </tr>
              </tbody>
            </table>
          </>
        )
      }
      case 'Others Charges':
        if (othersRows.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No other charges recorded.</div>
        }
return (
          <table className="fbc-table">
            <thead>
              <tr>
                <th>Head</th>
                <th className="text-right">Qty</th>
                <th className="text-right">Rate</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {othersRows.map((r, i) => {
                const parts = (r.Particular ?? '').trim().split('x')
                const qty = parts[0]?.trim() ?? ''
                const rate = parts[1]?.trim() ?? ''
                return (
                  <tr key={i}>
                    <td className="font-semibold text-slate-800">{r.SubHead || '-'}</td>
                    <td className="text-right">{qty}</td>
                    <td className="text-right">{rate}</td>
                    <td className="text-right font-bold text-slate-800">{money(num(r.Amount))}</td>
                  </tr>
                )
              })}
              <tr className="fbc-row-total">
                <td className="text-right" colSpan={3}>Others Total:</td>
                <td className="text-right">{money(othersRows.reduce((s, r) => s + num(r.Amount), 0))}</td>
              </tr>
            </tbody>
          </table>
        )
      case 'O.T. Charges':
        if (otRows.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No O.T. charges recorded.</div>
        }
return (
          <table className="fbc-table">
            <thead>
              <tr>
                <th>OT Charge</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {otRows.map((r, i) => (
                <tr key={i}>
                  <td className="font-semibold text-slate-800">{r.SubHead || '-'}</td>
                  <td className="text-right font-bold text-slate-800">{money(num(r.Amount))}</td>
                </tr>
              ))}
              <tr className="fbc-row-total">
                <td className="text-right">OT Total:</td>
                <td className="text-right">{money(otRows.reduce((s, r) => s + num(r.Amount), 0))}</td>
              </tr>
            </tbody>
          </table>
        )
      case 'Doctor Charges':
        if (doctorRows.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No doctor charges recorded.</div>
        }
return (
          <table className="fbc-table">
            <thead>
              <tr>
                <th>Doctor</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {doctorRows.map((r, i) => (
                <tr key={i}>
                  <td className="font-semibold text-slate-800">{r.SubHead || '-'}</td>
                  <td className="text-right font-bold text-slate-800">{money(num(r.Amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      case 'Diagnostic Charges':
        if (diagRows.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No diagnostic charges recorded.</div>
        }
return (
          <table className="fbc-table">
            <thead>
              <tr>
                <th>Case / Test</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {diagRows.map((r, i) => (
                <tr key={i}>
                  <td className="font-semibold text-slate-800">{r.SubHead || '-'}</td>
                  <td className="text-right font-bold text-slate-800">{money(num(r.Amount))}</td>
                </tr>
              ))}
              <tr className="fbc-row-total">
                <td className="text-right">Diagnostic Total:</td>
                <td className="text-right">{money(diagRows.reduce((s, r) => s + num(r.Amount), 0))}</td>
              </tr>
            </tbody>
          </table>
        )
      case 'Medicine Charges':
        if (medicineRows.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No medicine charges recorded.</div>
        }
return (
          <table className="fbc-table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {medicineRows.map((r, i) => (
                <tr key={i}>
                  <td className="font-semibold text-slate-800">Item #{r.ItemId ?? '-'}</td>
                  <td className="text-right font-bold text-slate-800">{money(num(r.BillAmt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      case 'Service Charges':
        if (serviceRows.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No service charges recorded.</div>
        }
return (
          <table className="fbc-table">
            <thead>
              <tr>
                <th>Service</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {serviceRows.map((r, i) => (
                <tr key={i}>
                  <td className="font-semibold text-slate-800">{r.SubHead || '-'}</td>
                  <td className="text-right font-bold text-slate-800">{money(num(r.Amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      case 'GST Amount':
        if (gstRows.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No GST recorded.</div>
        }
return (
          <table className="fbc-table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {gstRows.map((r, i) => (
                <tr key={i}>
                  <td className="font-semibold text-slate-800">Item #{r.ItemId ?? '-'}</td>
                  <td className="text-right font-bold text-slate-800">{money(num(r.BillAmt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      case 'Less Advance Receipt':
        if (larRows.length === 0) {
          return <div className="px-3 py-6 text-center text-sm text-slate-400">No advance receipts recorded.</div>
        }
return (
          <table className="fbc-table">
            <thead>
              <tr>
                <th>Receipt</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {larRows.map((r, i) => (
                <tr key={i}>
                  <td className="font-semibold text-slate-800">{r.SubHead || 'Advance'}</td>
                  <td className="text-right font-bold text-slate-800">{money(num(r.Amount))}</td>
                </tr>
              ))}
              <tr className="fbc-row-total">
                <td className="text-right">Total Advance:</td>
                <td className="text-right">{money(larRows.reduce((s, r) => s + num(r.Amount), 0))}</td>
              </tr>
            </tbody>
          </table>
        )
      default:
        return <div className="px-3 py-6 text-center text-sm text-slate-400">No items for this head.</div>
    }
  }

  // Bill details with a live bed recalculation substituted in, so saving
  // persists the recomputed bed rows, service charge, head total, and itemized log together.
  const recalcDetails = () => {
    if (!bill || !bedRecalc) return bill?.details
    const maxSlno = bill.details.finalbillalldtl.reduce((m, r) => Math.max(m, num(r.slno)), 0)
    const filteredAllDtl = bill.details.finalbillalldtl.filter((r) => {
      const p = (r.PrintHead ?? '').toUpperCase()
      return p !== 'BED CHARGES' && p !== 'SERVICE CHARGES'
    })
    return {
      ...bill.details,
      finalbilldtl: bill.details.finalbilldtl.map((h) => {
        if (h.HeadName === 'Bed Charges') return { ...h, Amount1: bedRecalc.total }
        if (h.HeadName === 'Service Charges' || h.SlNo === 7) return { ...h, Amount1: liveServiceCharge }
        return h
      }),
      finalbillbeddtl: bedRecalc.rows.map((r) => ({
        AdmitionId: bill.ReffId ?? '',
        NoofDays: 1,
        MyDate: r.isoDate,
        BedId: r.bedId,
        BedRate: r.amount,
      })),
      finalbillalldtl: [
        ...filteredAllDtl,
        ...bedRecalc.rows.map((r, i) => ({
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
                PrintHead: 'SERVICE CHARGES',
                SubHead: 'SERVICE CHARGES',
                Particular: '',
                Amount: liveServiceCharge,
                AdmitionDate: bill.AdmitionDate ?? '',
                MyPic: '',
              },
            ]
          : []),
      ],
    }
  }

  const save = async () => {
    if (!bill) return
    setSaving(true)
    try {
      const payload = {
        BillNo: bill.BillNo ?? '',
        BillDate: form.BillDate || toLocalDateStr(bill.BillDate),
        BillTime: form.BillTime,
        ReleaseTime: form.ReleaseTime,
        BillType: bill.BillType ?? 'I',
        ReffId: bill.ReffId ?? '',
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
        CorpPabley: bill.CorpPabley ?? 0,
        details: bedRecalc ? recalcDetails() : bill.details,
      }
      const res = await readJson(
        await fetch(`/api/fb/${encodeURIComponent(bill.FinalBillId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      )
      if (res.success) {
        toast('ok', res.message ?? 'Final bill updated successfully')
        if (onSaved) onSaved()
        else {
          router.push('/fina-bill-list2')
          router.refresh()
        }
      } else {
        toast('err', res.message ?? 'Could not save the final bill.')
      }
    } catch {
      toast('err', 'Could not save the final bill.')
    } finally {
      setSaving(false)
    }
  }

  /** Fresh legacy inputs per action (builders sort/mutate rows in place). */
  const reportSource = (): ReportBillSource | null => {
    if (!bill) return null
    return {
      BillNo: bill.BillNo,
      BillDate: bill.BillDate,
      BillTime: bill.BillTime,
      ReleaseTime: bill.ReleaseTime,
      ReffId: bill.ReffId,
      PatientName: bill.PatientName,
      PhoneNo: bill.PhoneNo,
      AdmitionNo: bill.AdmitionNo,
      AdmitionDate: bill.AdmitionDate,
      AdmitionTime: bill.AdmitionTime,
      Age: bill.Age,
      AgeType: bill.AgeType,
      Sex: bill.Sex,
      Add1: bill.Add1,
      Add2: bill.Add2,
      Add3: bill.Add3,
      Doctor1Name: bill.Doctor1Name,
      CashlessName: bill.CashlessName,
      headTotals: categories.map((c) => ({ name: c.HeadName, amount: c.Amount1 })),
      packages: packageList.map((p) => ({
        name: p.name,
        startDate: printDate(p.packagestart),
        endDate: printDate(p.packagevalid),
        amount: num(p.PackageAmount),
      })),
      bedRows: bedRecalc
        ? bedRecalc.rows.map((r) => ({ AdmitionDate: r.isoDate, SubHead: r.bed, Amount: r.amount }))
        : bedRows,
      bedDtl: beddtl,
      otRows,
      doctorRows,
      othersRows,
      diagRows,
      serviceRows,
      larAmt,
      grossCharges,
      approval,
      discount,
      netDue,
    }
  }

  const extraSource = (): ExtraReportSource | null => {
    if (!bill) return null
    return {
      billNo: bill.BillNo || bill.FinalBillId,
      billDate: toDisplayDate(bill.BillDate),
      patientName: bill.PatientName || '',
      address: [bill.Add1, bill.Add2, bill.Add3].filter(Boolean).join(', '),
      phone: bill.PhoneNo || '',
      age: `${bill.Age ?? ''} ${bill.AgeType || 'Y'}`.trim(),
      sex: bill.Sex || '',
      admNo: bill.AdmitionNo || bill.ReffId || '',
      admDate: `${toDisplayDate(bill.AdmitionDate)} Time: ${bill.AdmitionTime || ''}`,
      disDate: `${toDisplayDate(bill.BillDate)} Time: ${form.ReleaseTime || bill.BillTime || ''}`,
      doctor: [bill.Doctor1Name, bill.Doctor2Name, bill.Doctor3Name].filter(Boolean).join(', '),
      department: bill.DepartmentName || '',
      tpaName: bill.CashlessName || (bill.CashLess === 'Y' ? 'Corporate' : 'Self Pay'),
      gross: grossCharges,
      advance: larAmt,
      netBal,
      approval,
      patientShare,
      discount,
      due: netDue,
      packageAmt,
      packages: packageList.map((p) => ({
        name: p.name,
        startDate: printDate(p.packagestart),
        endDate: printDate(p.packagevalid),
        amount: num(p.PackageAmount),
      })),
      othersRows,
      serviceRows,
      doctorRows,
      medicineRows,
      gstRows,
    }
  }

  const runReportBuilder = (report: BillReportType, src: ReportBillSource, extra: ExtraReportSource, opts: ReportOptions) => {
    switch (report) {
      case 'estimate': return handlePrint5(buildBillData1(src, opts))
      case 'billSummary': return handlePrint1(buildBillData1(src, opts))
      case 'patientCopy': return handlePrint3(buildBillData1(src, opts))
      case 'diagnosticDetail': return handlePrint2(buildInvoiceData(src))
      case 'indoorCopy': return handlePrint4(buildBillData1(src, opts))
      case 'otBillDetail': {
        const { otObj, otCharges } = buildOtPrintData(src)
        return handleprint6(otObj, otCharges)
      }
      case 'dateWise': return handlePrint7(buildBillData1(src, opts))
      case 'medicineDetail': return printMedicineDetail(extra, opts)
      case 'doctorVisit': return printDoctorVisit(extra, opts)
      case 'approvalCopy': return printApprovalCopy(extra, opts)
      case 'othersCopy': return printOthersCopy(extra, opts)
      case 'extraCharges': return printExtraCharges(extra, opts)
      case 'packagePpn': return printPackagePpn(extra, opts)
      case 'nonPayable': return printNonPayable(extra, opts)
      default: return null
    }
  }

  const REPORT_LABELS: Record<BillReportType, string> = {
    estimate: 'Estimate',
    billSummary: 'Bill Summary',
    patientCopy: 'Patient Copy',
    diagnosticDetail: 'Diagnostic Detail',
    otBillDetail: 'OT Bill Detail',
    medicineDetail: 'Medicine Detail',
    doctorVisit: 'Doctor Visit',
    dateWise: 'Date Wise',
    indoorCopy: 'TPA Copy (Indoor)',
    approvalCopy: 'Approval Copy',
    othersCopy: 'Others Copy',
    extraCharges: 'Extra Charges',
    packagePpn: 'Package PPN',
    nonPayable: 'Non Payable Item',
  }

  const runReportAction = (report: BillReportType | '', action: BillReportAction, opts: ReportOptions) => {
    if (!report) {
      toast('err', 'Please select a report type first.')
      return
    }
    const src = reportSource()
    const extra = extraSource()
    if (!src || !extra || !bill) {
      toast('err', 'Bill data not loaded yet.')
      return
    }
    if (action === 'print') {
      setShowReportPopup(false)
      runReportBuilder(report, src, extra, opts)
      return
    }
    const html = captureReportHtml(() => {
      runReportBuilder(report, src, extra, opts)
    })
    if (!html) {
      toast('err', 'No report content found to export.')
      return
    }
    const fileBase = `${report}_report_${String(bill.BillNo || bill.FinalBillId || 'bill').replace(/[^A-Za-z0-9_-]+/g, '_')}`
    if (action === 'excel') {
      downloadExcel(html, `${fileBase}.xls`)
      toast('ok', `${REPORT_LABELS[report]} exported to Excel.`)
    } else if (action === 'word') {
      downloadWord(html, `${fileBase}.doc`)
      toast('ok', `${REPORT_LABELS[report]} exported to Word.`)
    } else {
      downloadCsv(html, `${fileBase}.csv`)
      toast('ok', `${REPORT_LABELS[report]} exported to CSV.`)
    }
    setShowReportPopup(false)
  }

  const inputCls =
    'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100 disabled:text-slate-500'
  const labelCls = 'mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500'

  // Scannable admission id for the profile-card barcode (e.g. "A-000646/26-27").
  const barcodeValue = admissionBarcodeValue(bill)

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-400">
        <Loader2 size={28} className="animate-spin" />
      </div>
    )
  }

  if (!bill) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-medium text-slate-700">Final bill not found</p>
        <button
          className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          onClick={() => (onClose ? onClose() : router.push('/fina-bill-list2'))}
        >
          <ArrowLeft size={15} /> Back to Final Bill Query
        </button>
      </div>
    )
  }

  // Estimate/Final + Save controls for the collapsed slim bar (rendered twice:
  // absolutely centered on desktop, centered wrapped row on mobile).
  const slimControls = (
    <>
      <span className="inline-flex shrink-0 items-center rounded-lg border border-white/15 bg-white/5 p-0.5" role="group" aria-label="Bill mode">
        {(['estimate', 'final'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setFbMode(m)}
            aria-pressed={fbMode === m}
            className={`rounded-md px-2 py-0.5 text-[9px] font-black uppercase tracking-wider transition-all ${
              fbMode === m ? 'bg-white text-indigo-700 shadow' : 'text-slate-300 hover:text-white'
            }`}
          >
            {m === 'estimate' ? 'Est' : 'Final'}
          </button>
        ))}
      </span>
      {mode === 'edit' && fbMode === 'final' && (
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-1 text-[11px] font-black text-white shadow transition hover:brightness-110 active:scale-[0.97] disabled:opacity-60"
        >
          {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save
        </button>
      )}
    </>
  )

  return (
    <div className="mx-auto max-w-7xl">
      <style>{`
        .fbc-root * { box-sizing: border-box; }
        .fbc-root .orb {
          position: absolute; border-radius: 9999px; filter: blur(60px); pointer-events: none;
        }
        .fbc-root .fbc-toast {
          position: fixed; z-index: 60; top: 16px; right: 16px;
          display: flex; flex-direction: column; gap: 8px; max-width: 360px;
        }
        .fbc-root .fbc-toast-item {
          display: flex; align-items: flex-start; gap: 8px;
          padding: 10px 14px; border-radius: 10px; font-size: 0.85rem;
          color: #fff; box-shadow: 0 6px 18px rgba(15,23,42,.18);
        }
        .fbc-root .fbc-toast-item.ok { background: #059669; }
        .fbc-root .fbc-toast-item.err { background: #dc2626; }
        .fbc-root .fbc-card {
          background: #fff; border: 1px solid #e2e8f0; border-radius: 16px;
          box-shadow: 0 1px 3px rgba(15,23,42,.06), 0 8px 24px -12px rgba(79,70,229,.12);
        }
        .fbc-root .fbc-card-head {
          display: flex; align-items: center; gap: 10px;
          border-bottom: 1px solid #f1f5f9; padding: 12px 16px;
          background: linear-gradient(90deg, #eef2ff 0%, #f8fafc 100%);
          border-radius: 16px 16px 0 0;
        }
        .fbc-root .fbc-card-head-icon {
          display: inline-flex; align-items: center; justify-content: center;
          width: 30px; height: 30px; border-radius: 9px;
          background: linear-gradient(135deg, #6366f1, #06b6d4); color: #fff;
          box-shadow: 0 2px 6px rgba(79,70,229,.3);
        }
        .fbc-root .fbc-fade { animation: fbcFade .28s ease-out; }
        @keyframes fbcFade { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        .fbc-root .fbc-grid-pattern {
          background-image:
            linear-gradient(rgba(255,255,255,.055) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,.055) 1px, transparent 1px);
          background-size: 26px 26px;
          mask-image: radial-gradient(ellipse 80% 90% at 50% 0%, #000 40%, transparent 100%);
          -webkit-mask-image: radial-gradient(ellipse 80% 90% at 50% 0%, #000 40%, transparent 100%);
        }
        .fbc-root .fbc-table { width: 100%; border-collapse: separate; border-spacing: 0; }
        .fbc-root .fbc-table thead th {
          position: sticky; top: 0; z-index: 5; text-align: left;
          padding: 8px 12px; font-size: 9px; font-weight: 800; letter-spacing: .09em;
          text-transform: uppercase; color: #475569; background: #f1f5f9;
          border-bottom: 1px solid #e2e8f0;
        }
        .fbc-root .fbc-table thead th:first-child { border-top-left-radius: 8px; }
        .fbc-root .fbc-table thead th:last-child { border-top-right-radius: 8px; }
        .fbc-root .fbc-table tbody tr { transition: background .15s ease; }
        .fbc-root .fbc-table tbody tr:nth-child(even) { background: #fafbfc; }
        .fbc-root .fbc-table tbody tr:hover { background: #eef2ff; }
        .fbc-root .fbc-table tbody td { padding: 7px 12px; font-size: 12px; color: #334155; border-bottom: 1px solid #f1f5f9; }
        .fbc-root .fbc-table .fbc-row-total { background: linear-gradient(90deg,#eef2ff,#f0fdfa) !important; font-weight: 800; color: #1e293b; }
        .fbc-root .fbc-swipe { position: relative; overflow: hidden; }
        .fbc-root .fbc-swipe::after {
          content: ''; position: absolute; inset: 0;
          background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,.45) 50%, transparent 70%);
          transform: translateX(-160%); animation: fbcSweep 5s ease-in-out infinite; pointer-events: none;
        }
        @keyframes fbcSweep { 0%, 45% { transform: translateX(-160%); } 75%, 100% { transform: translateX(160%); } }
        .fbc-root .fbc-paybar { height: 9px; border-radius: 9999px; background: #e2e8f0; overflow: hidden; }
        .fbc-root .fbc-paybar > div { height: 100%; border-radius: 9999px; background: linear-gradient(90deg,#6366f1,#06b6d4); transition: width .6s cubic-bezier(.2,.8,.2,1); }
        .fbc-root .fbc-stat-chip { display: inline-flex; align-items: center; gap: 5px; border-radius: 9999px; padding: 3px 10px; font-size: 10px; font-weight: 800; letter-spacing: .04em; }
        .fbc-root .fbc-hero-fold { display: grid; grid-template-rows: 1fr; transition: grid-template-rows .55s cubic-bezier(.4,0,.2,1); }
        .fbc-root .fbc-hero-fold.closed { grid-template-rows: 0fr; }
        .fbc-root .fbc-hero-fold-inner { overflow: hidden; min-height: 0; opacity: 1; transform: translateY(0); transition: opacity .45s ease, transform .55s cubic-bezier(.4,0,.2,1); }
        .fbc-root .fbc-hero-rows.closed .fbc-hero-fold-inner { opacity: 0; transform: translateY(-12px); }
        .fbc-root .fbc-hero-slim.closed .fbc-hero-fold-inner { opacity: 0; transform: translateY(12px); }
        .fbc-root .fbc-fold-btn svg { transition: transform .35s cubic-bezier(.3,.7,.3,1); }
        .fbc-root .fbc-fold-btn.closed svg { transform: rotate(180deg); }
        .fbc-root .fbc-fold-btn.neon {
          box-shadow: 0 0 16px 3px rgba(16,185,129,.85), 0 0 44px 10px rgba(16,185,129,.35), 0 10px 24px -8px rgba(0,0,0,.7);
        }
      `}</style>

      <div className="fbc-root space-y-4">
        {/* ===================== HERO ===================== */}
        {!hideHeader && (
        <div className="relative shrink-0 overflow-visible rounded-3xl bg-[#04140d] px-6 text-white shadow-xl shadow-emerald-950/40 sm:px-8">
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
            <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
            <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-500/30" />
            <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-teal-500/25" style={{ animationDelay: '-3s' }} />
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
          </div>

          <div className={`fbc-hero-fold fbc-hero-slim ${headerOpen ? 'closed' : ''}`}>
            <div className="fbc-hero-fold-inner">
            <div className="relative flex flex-wrap items-center gap-x-4 gap-y-1 py-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow ring-1 ring-white/20">
                <FileText size={17} />
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-black uppercase tracking-[0.28em] text-emerald-300">Final Bill</span>
                <span className="block truncate text-base font-black leading-tight">
                  <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                    {bill.BillNo || bill.FinalBillId}
                  </span>
                </span>
              </span>
              <span className="hidden min-w-0 items-center gap-1.5 text-xs font-semibold text-slate-300 sm:inline-flex">
                <UserRound size={12} /> <span className="truncate">{bill.PatientName || 'Unknown Patient'}</span>
              </span>
              <span className="ml-auto rounded-xl bg-emerald-400/15 px-3 py-1.5 text-right ring-1 ring-emerald-400/40">
                <span className="block text-[9px] font-black uppercase tracking-[0.18em] text-emerald-300">Net Due</span>
                <span className="block text-sm font-black text-emerald-200 tabular-nums">{money(netDue, 0)}</span>
              </span>
              {!readOnly && (
                <>
                  <span className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 md:inline-flex">
                    {slimControls}
                  </span>
                  <span className="inline-flex w-full items-center justify-center gap-1.5 md:hidden">
                    {slimControls}
                  </span>
                </>
              )}
            </div>
            </div>
          </div>
          <div className={`fbc-hero-fold fbc-hero-rows ${headerOpen ? '' : 'closed'}`}>
            <div className="fbc-hero-fold-inner">
          <div className="relative flex flex-wrap items-center gap-4 pt-6">
            <div className="flex min-w-0 items-center gap-4">
              <span className="fbc-swipe flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow-lg shadow-emerald-500/40">
                <FileText size={26} />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-[0.28em] text-emerald-300">Indoor · Final Billing</p>
                <h1 className="mt-1 truncate text-2xl font-black tracking-tight sm:text-[28px]">
                  Final Bill{' '}
                  <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                    {bill.BillNo || bill.FinalBillId}
                  </span>
                </h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-slate-300">
                  <span className="inline-flex items-center gap-1"><UserRound size={12} /> {bill.PatientName || 'Unknown Patient'}</span>
                  <span className="inline-flex items-center gap-1"><CalendarDays size={12} /> {toDisplayDate(bill.BillDate)}</span>
                  <span className="inline-flex items-center gap-1"><Clock size={12} /> {bill.BillTime || '—'}</span>
                  <span className="inline-flex items-center gap-1"><MapPin size={12} /> {bill.DepartmentName || 'N/A'}</span>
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

          <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pb-6 pt-4">
            <span className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black uppercase tracking-wider ${
              readOnly ? 'bg-white/[0.08] text-cyan-200 ring-1 ring-inset ring-white/20' : 'bg-amber-400 text-amber-950'
            }`}>
              {readOnly ? <ShieldCheck size={13} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />} {readOnly ? 'View Mode' : 'Edit Mode'}
            </span>
            <span className="inline-flex items-center rounded-xl bg-emerald-400 px-3 py-2 text-xs font-black uppercase tracking-wider text-emerald-950">
              {bill.BillType === 'I' ? 'Interim' : bill.BillType === 'F' ? 'Final' : bill.BillType || 'Bill'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-semibold text-slate-300 ring-1 ring-inset ring-white/10">
              <Phone size={13} /> {bill.PhoneNo || 'N/A'}
              <span className="text-slate-600">·</span> IPD: {bill.AdmitionNo || bill.ReffId || '—'}
            </span>
            <span className="ml-auto flex flex-wrap items-center gap-2">
              {!readOnly && (
                <span className="inline-flex items-center rounded-xl border border-white/15 bg-white/5 p-0.5" role="group" aria-label="Bill mode">
                  {(['estimate', 'final'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFbMode(m)}
                      aria-pressed={fbMode === m}
                      className={`rounded-lg px-2.5 py-1 text-[10px] font-black uppercase tracking-wider transition-all ${
                        fbMode === m ? 'bg-white text-indigo-700 shadow' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {m === 'estimate' ? 'Estimate' : 'Final'}
                    </button>
                  ))}
                </span>
              )}
              <button
                onClick={() => setShowReportPopup(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.08] px-3.5 py-2 text-xs font-black text-white ring-1 ring-inset ring-white/20 transition-all hover:bg-white/[0.16] active:scale-[0.97]"
              >
                <Printer size={14} /> Print
              </button>
              {mode === 'edit' && !readOnly && fbMode === 'final' && (
                <button
                  onClick={() => void save()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-xs font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.97] disabled:opacity-60"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save Settlement
                </button>
              )}
              <button
                onClick={() => (onClose ? onClose() : router.push('/fina-bill-list2'))}
                className="rounded-xl border border-white/20 bg-transparent px-3.5 py-2 text-xs font-bold text-slate-200 transition-colors hover:bg-white/10"
              >
                <span className="inline-flex items-center gap-1.5"><ArrowLeft size={14} /> Back</span>
              </button>
            </span>
            </div>
          </div>
          </div>
          <button
            onClick={() => setHeaderOpen((o) => !o)}
            title={headerOpen ? 'Collapse header' : 'Expand header'}
            aria-expanded={headerOpen}
            aria-label={headerOpen ? 'Collapse header' : 'Expand header'}
            className={`fbc-fold-btn absolute -bottom-4 left-1/2 z-10 flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-950/60 ring-2 ring-[#04140d] transition hover:brightness-110 active:scale-95 ${headerOpen ? '' : 'closed neon'}`}
          >
            {!headerOpen && (
              <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-emerald-400/50" />
            )}
            {headerOpen ? <Minus size={15} /> : <Plus size={15} />}
          </button>
        </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* LEFT / MAIN */}
          <div className="space-y-4 lg:col-span-8">
            {/* Patient & Admission Profile */}
            <div className="fbc-card">
              <div className="fbc-card-head">
                <span className="fbc-card-head-icon"><UserRound size={15} /></span>
                <h2 className="text-sm font-black tracking-wide text-slate-800">Patient &amp; Admission Profile</h2>
                <div className="flex min-w-0 flex-1 justify-center px-2">
                  {barcodeValue ? (
                    <span className="rounded-lg bg-white px-2.5 py-1 shadow-sm ring-1 ring-slate-200">
                      <AdmissionBarcode value={barcodeValue} />
                    </span>
                  ) : null}
                </div>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-black text-indigo-600 tabular-nums">
                  {bill.AdmitionNo || bill.ReffId || '—'}
                </span>
              </div>
              <div className="p-4">
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div className="md:border-r md:border-slate-100 md:pr-5">
                    <div className="mb-3 flex items-center gap-3">
                      <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-xl font-black text-white shadow-lg shadow-indigo-500/30 ring-2 ring-white ring-offset-2 ring-offset-slate-50">
                        {(bill.PatientName || '?').trim().charAt(0).toUpperCase()}
                        <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-white">
                          <ShieldCheck size={9} className="text-white" />
                        </span>
                      </div>
                      <div>
                        <div className="text-sm font-black text-slate-800">{bill.PatientName || 'Unknown Patient'}</div>
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <Phone size={11} /> {bill.PhoneNo || 'N/A'}
                        </div>
                      </div>
                    </div>
                    <div className="mb-3 flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full border border-indigo-100 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-600">
                        <UserRound size={10} /> Age: {bill.Age ?? 'N/A'} {bill.AgeType || 'Y'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-cyan-100 bg-cyan-50 px-2 py-0.5 text-[11px] font-bold text-cyan-700">
                        Gender: {bill.Sex || 'N/A'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                        Marital: {bill.MStatus || 'N/A'}
                      </span>
                    </div>
                    <div className="inline-flex items-start gap-1.5 rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2 text-xs text-slate-600">
                      <MapPin size={12} className="mt-0.5 shrink-0 text-indigo-400" />
                      <span>{[bill.Add1, bill.Add2, bill.Add3].filter(Boolean).join(', ') || 'No address registered.'}</span>
                    </div>
                  </div>
                  <div>
                    <div className="grid grid-cols-3 gap-2.5 text-xs">
                      <div>
                        <div className={labelCls}>Department</div>
                        <div className="font-semibold text-slate-700">{bill.DepartmentName || 'N/A'}</div>
                      </div>
                      <div>
                        <div className={labelCls}>TPA / Corp</div>
                        <div className="rounded bg-sky-50 px-1.5 py-0.5 font-semibold text-sky-700">
                          {bill.CashlessName || (bill.CashLess === 'Y' ? 'Corporate' : 'Self Pay')}
                        </div>
                      </div>
                      <div>
                        <div className={labelCls}>Bill Type</div>
                        <div className="font-semibold text-slate-700">{bill.BillType === 'I' ? 'Interim' : bill.BillType === 'F' ? 'Final' : bill.BillType || 'N/A'}</div>
                      </div>
                      <div>
                        <div className={labelCls}>Bill Date</div>
                        <div className="relative">
                          <CalendarDays size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input type="date" className={`${inputCls} pl-8`} value={form.BillDate} disabled={readOnly}
                            onChange={(e) => setField('BillDate', e.target.value)} />
                        </div>
                      </div>
                      <div>
                        <div className={labelCls}>Bill Time</div>
                        <div className="relative">
                          <Clock size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input type="time" className={`${inputCls} pl-8`} value={convertTo24Hour(form.BillTime)} disabled={readOnly}
                            onChange={(e) => {
                              const t = convertTo12Hour(e.target.value)
                              setField('BillTime', t)
                              setField('ReleaseTime', t)
                            }} />
                        </div>
                      </div>
                      <div>
                        <div className={labelCls}>Discharge Time</div>
                        <div className="relative">
                          <Clock size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input type="time" className={`${inputCls} pl-8`} value={convertTo24Hour(form.ReleaseTime)} disabled={readOnly}
                            onChange={(e) => {
                              const t = convertTo12Hour(e.target.value)
                              setField('ReleaseTime', t)
                              setField('BillTime', t)
                            }} />
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2 text-xs text-slate-600">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-orange-400 text-white">
                        <UserRound size={12} />
                      </span>
                      Under Doctor:{' '}
                      <span className="font-semibold">
                        {[bill.Doctor1Name, bill.Doctor2Name, bill.Doctor3Name].filter(Boolean).join(', ') || 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Running Charges Explorer */}
            <div className="fbc-card">
              <div className="fbc-card-head">
                <span className="fbc-card-head-icon"><Receipt size={15} /></span>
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
                    <div className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
                      {categories.length === 0 && (
                        <div className="py-6 text-center text-sm text-slate-400">No billing heads found.</div>
                      )}
                      {categories.map((c, idx) => {
                        const selected = selectedHead === c.HeadName
                        const maxAmt = Math.max(...categories.map((x) => x.Amount1), 1)
                        const pct = Math.max(4, (c.Amount1 / maxAmt) * 100)
                        return (
                          <button
                            key={idx}
                            className={`group relative w-full overflow-hidden rounded-xl border px-3 py-2.5 text-left transition-all ${
                              selected
                                ? 'border-indigo-300 bg-gradient-to-r from-indigo-50 to-cyan-50 shadow-md shadow-indigo-100'
                                : 'border-slate-200 bg-white hover:border-indigo-200 hover:bg-slate-50'
                            }`}
                            onClick={() => setSelectedHead(c.HeadName)}
                          >
                            <span
                              className={`absolute inset-y-0 left-0 bg-gradient-to-br transition-opacity ${selected ? 'from-indigo-400/30 to-cyan-400/20 opacity-100' : 'opacity-0 group-hover:opacity-60'}`}
                              style={{ width: `${pct}%` }}
                            />
                            <span className="relative flex w-full items-center justify-between">
                              <span className="flex items-center gap-2.5 text-xs font-bold text-slate-700">
                                <span className={`flex h-7 w-7 items-center justify-center rounded-lg transition-all ${selected ? 'bg-white shadow-sm ring-1 ring-indigo-100' : 'bg-slate-100 group-hover:bg-white'}`}>
                                  {headIcon(c.HeadName)}
                                </span>
                                {c.HeadName}
                              </span>
                              <span className={`flex items-center gap-1 text-xs font-black tabular-nums ${selected ? 'text-indigo-700' : 'text-slate-700'}`}>
                                {money(c.Amount1, 2)}
                                <ChevronRight size={13} className={`transition-transform ${selected ? 'translate-x-0 text-indigo-500' : '-translate-x-1 text-slate-300 group-hover:translate-x-0'}`} />
                              </span>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  <div className="md:col-span-8">
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                      <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-slate-50 via-slate-50 to-indigo-50/50 px-3 py-2">
                        <span className="flex items-center gap-1.5 text-xs font-black text-slate-700">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 text-white">
                            {headIcon(activeSelectedHead)}
                          </span>
                          Itemized Log
                        </span>
                        <span className="rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 px-2.5 py-0.5 text-[11px] font-black text-white shadow-sm">
                          Subtotal: {money(categories.find((c) => c.HeadName === activeSelectedHead)?.Amount1 ?? 0)}
                        </span>
                      </div>
                      <div className="max-h-[300px] overflow-y-auto scroll-cool">
                        {activeSelectedHead ? renderItemized(activeSelectedHead) : (
                          <div className="px-3 py-6 text-center text-xs text-slate-400">
                            Select a billing category from the left to view logs
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Admission Notes */}
            {bill.Remarks && (
              <div className="fbc-card">
                <div className="fbc-card-head" style={{ background: 'linear-gradient(90deg,#fffbeb 0%,#f8fafc 100%)' }}>
                  <span className="fbc-card-head-icon" style={{ background: 'linear-gradient(135deg,#f59e0b,#f97316)' }}>
                    <StickyNote size={15} />
                  </span>
                  <h2 className="text-sm font-black tracking-wide text-amber-700">Clinical &amp; Admission Notes</h2>
                </div>
                <div className="p-4">
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-amber-600">
                    <StickyNote size={13} className="mt-0.5 shrink-0" />
                    <span>Remarks recorded during admission &amp; treatment</span>
                  </div>
                  <div className="whitespace-pre-wrap rounded-xl border border-slate-100 bg-slate-50/50 p-3 text-xs leading-relaxed text-slate-600">
                    {bill.Remarks}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT / SETTLEMENT */}
          <div className="lg:col-span-4">
            <div className="fbc-card overflow-hidden">
              {/* Net due banner */}
              <div className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-500 to-cyan-500 px-5 py-4 text-white">
                <div className="orb right-[-3rem] top-[-4rem] h-40 w-40 bg-white/20" aria-hidden />
                <div className="relative">
                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-100">
                      <Wallet size={13} /> Settlement Summary
                    </div>
                    <span className="rounded-md bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-widest">
                      {bill.AdmitionNo || bill.ReffId || ''}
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
                  {grossCharges > 0 && (
                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[9px] font-black uppercase tracking-wider text-indigo-100">
                        <span>Paid / Covered</span>
                        <span className="tabular-nums">
                          {Math.min(100, Math.round(((grossCharges - netDue) / grossCharges) * 100))}%
                        </span>
                      </div>
                      <div className="fbc-paybar">
                        <div
                          style={{ width: `${Math.max(2, Math.min(100, ((grossCharges - netDue) / grossCharges) * 100))}%` }}
                        />
                      </div>
                    </div>
                  )}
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
                    <div className="relative">
                      <ShieldCheck size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <select className={`${inputCls} pl-8`} value={form.CashlessId} disabled={readOnly}
                        onChange={(e) => setField('CashlessId', e.target.value)}>
                        <option value="">Select TPA / Payment Party</option>
                        <option value="0">Self Pay</option>
                        {bill.CashlessName && <option value={String(bill.CashlessId)}>{bill.CashlessName}</option>}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>Approval Amt</label>
                      <div className="relative">
                        <ShieldCheck size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input type="number" className={`${inputCls} pl-8`} value={form.Approval} disabled={readOnly}
                          onChange={(e) => setField('Approval', e.target.value)} />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Discount</label>
                      <div className="relative">
                        <Percent size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input type="number" className={`${inputCls} pl-8`} value={form.Discount} disabled={readOnly}
                          onChange={(e) => setField('Discount', e.target.value)} />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-3 text-xs">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1 text-slate-500">
                        <ShieldCheck size={11} className="text-sky-400" /> Corporate Share:
                      </span>
                      <span className="font-semibold text-slate-700 tabular-nums">{money(approval)}</span>
                    </div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1 text-slate-500">
                        <UserRound size={11} className="text-indigo-400" /> Patient Share:
                      </span>
                      <span className="font-semibold text-slate-700 tabular-nums">{money(patientShare)}</span>
                    </div>
                    <div className="mb-1.5 flex items-center justify-between border-b border-slate-200 pb-1.5">
                      <span className="flex items-center gap-1 text-slate-500">
                        <Percent size={11} className="text-rose-400" /> Discount:
                      </span>
                      <span className="font-semibold text-rose-600 tabular-nums">− {money(discount)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800">Net Due Amount:</span>
                      <span className="text-lg font-black text-emerald-600 tabular-nums">{money(netDue)}</span>
                    </div>
                  </div>

                  <div>
                    <label className={labelCls}>Payment Mode</label>
                    <div className="relative">
                      <Wallet size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <select className={`${inputCls} pl-8`} value={form.CB} disabled={readOnly}
                        onChange={(e) => setField('CB', e.target.value)}>
                        <option value="">Select Payment Mode</option>
                        <option value="C">Cash</option>
                        <option value="B">Bank / Cheque</option>
                        <option value="R">Card / Digital</option>
                      </select>
                    </div>
                  </div>

                  {form.CB && form.CB !== 'C' && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={labelCls}>Chq/Card No</label>
                          <input className={inputCls} value={form.ChequeNo} disabled={readOnly}
                            onChange={(e) => setField('ChequeNo', e.target.value)} />
                        </div>
                        <div>
                          <label className={labelCls}>Chq Date</label>
                          <input type="date" className={inputCls} value={form.ChequeDt} disabled={readOnly}
                            onChange={(e) => setField('ChequeDt', e.target.value)} />
                        </div>
                        <div className="col-span-2">
                          <label className={labelCls}>Bank Name</label>
                          <input className={inputCls} value={form.BankName} disabled={readOnly}
                            onChange={(e) => setField('BankName', e.target.value)} />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className={labelCls}>Remarks</label>
                    <textarea className={inputCls} rows={2} value={form.Remarks} disabled={readOnly}
                      onChange={(e) => setField('Remarks', e.target.value)} />
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-cyan-50 px-3 py-2 text-xs font-black text-indigo-700 transition hover:from-indigo-100 hover:to-cyan-100"
                    onClick={() => setShowReportPopup(true)}
                  >
                    <Printer size={14} /> Print
                  </button>
                  <button
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-black text-slate-700 transition hover:bg-slate-50"
                    onClick={() => (onClose ? onClose() : router.push('/fina-bill-list2'))}
                  >
                    <ArrowLeft size={14} /> {onClose ? 'Close' : 'Exit'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="fbc-root fbc-toast" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`fbc-toast-item ${t.kind}`}>
            <span className="flex-1">{t.text}</span>
            <button className="text-white/80 hover:text-white" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}>
              <X size={14} />
            </button>
          </div>
        ))}
      </div>

      <BillReportPopup
        open={showReportPopup}
        billNo={bill.BillNo || bill.FinalBillId}
        onClose={() => setShowReportPopup(false)}
        onAction={runReportAction}
      />
    </div>
  )
}

/** Admission id encoded in the profile-card barcode, e.g. "A-000646/26-27". */
function admissionBarcodeValue(bill: BillBundle | null): string {
  if (!bill) return ''
  const raw = String(bill.AdmitionNo ?? bill.ReffId ?? '').trim()
  if (!raw) return ''
  return /^a-/i.test(raw) ? raw.toUpperCase() : `A-${raw}`
}

/** Real scannable Code128 barcode rendered to SVG via JsBarcode. */
function AdmissionBarcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (ref.current && value) {
      try {
        JsBarcode(ref.current, value, {
          format: 'CODE128',
          lineColor: '#0f172a',
          background: '#ffffff',
          width: 1.6,
          height: 30,
          displayValue: true,
          font: 'monospace',
          fontSize: 10,
          margin: 3,
        })
      } catch {
        /* invalid value: leave blank */
      }
    }
  }, [value])
  if (!value) return null
  return <svg ref={ref} className="block h-10 w-auto" role="img" aria-label={`Admission barcode ${value}`} />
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

function activePackages(bill: BillBundle | null): PackageRow[] {
  if (!bill) return []
  let list: PackageRow[] = []
  try {
    if (bill.PackagesList) {
      const parsed = JSON.parse(bill.PackagesList)
      if (Array.isArray(parsed)) list = parsed as PackageRow[]
    }
  } catch {
    // fall through to the legacy columns
  }
  if (list.length === 0) {
    const slots: Array<[keyof BillBundle, keyof BillBundle, keyof BillBundle, keyof BillBundle]> = [
      ['PackageId', 'PackageAmount', 'packagestart', 'packagevalid'],
      ['PackageId2', 'PackageAmount2', 'packagestart2', 'packagevalid2'],
      ['PackageId3', 'PackageAmount3', 'packagestart3', 'packagevalid3'],
      ['PackageId4', 'PackageAmount4', 'packagestart4', 'packagevalid4'],
    ]
    for (const [idKey, amtKey, startKey, endKey] of slots) {
      const id = bill[idKey]
      if (id != null && num(id) !== 0) {
        list.push({
          PackageId: num(id),
          PackageAmount: bill[amtKey] != null ? num(bill[amtKey]) : 0,
          packagestart: bill[startKey] ? String(bill[startKey]) : null,
          packagevalid: bill[endKey] ? String(bill[endKey]) : null,
        })
      }
    }
  }
  return list
}
