'use client'

/**
 * OT Operating Billing (`/OTBillingIpd`), ported from the legacy
 * `src/templates/OTBillingIpd.jsx` in the Vite app.
 *
 * The layout, colours and copy come from that file's "Premium Injected Styles"
 * block, now living in `./ot-billing.css`. The libraries the legacy page leaned
 * on are replaced with equivalents this app already has:
 *   react-select     -> a small accessible combobox (admission) + native selects
 *   react-toastify   -> `otb-toast-stack` rendered at the bottom of this file
 *   Bootstrap        -> the prefixed CSS grid/flex rules
 *   FontAwesome      -> lucide-react
 *
 * Screen API, in order: list with date/name filters, three stat widgets, the
 * invoice table, and a full-screen drawer that serves add, edit and view.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, Download, Eye,
  FileText, IndianRupee, Info, Loader2, MessageCircle, PencilLine, Plus, Printer,
  RotateCcw, Scissors, Search, ShieldCheck, Trash2, X,
} from 'lucide-react'
import {
  buildOtBillPdf,
  type OtBillPdfData,
  type OtBillPdfDetail,
} from '@/components/ot-billing/ot-bill-pdf'
// Aliased: this component already has a local `isPackageActive` useMemo, and a
// same-named import would be silently shadowed inside it.
import { isPackageActive as isPackageActiveInWindow } from '@/lib/package-window'
import './ot-billing.css'

/* ------------------------------------------------------------------ *
 * Types
 * ------------------------------------------------------------------ */

type OtBillRow = {
  OtBillId: string
  OtBillNo: string | null
  BillDate: string | null
  AdmitionId: string | null
  PatientName: string | null
  Phone: string | null
  TotalAmt: number | null
}

type OtBillDetail = OtBillPdfData & {
  OtItemName?: string | null
  otBillDetails?: OtBillPdfDetail[]
  Phone?: string | null
  Age?: number | null
  Sex?: string | null
  CashLess?: string | null
  CashLessId?: number | null
  optotinc?: number | null
  PackagesList?: string | null
  packagestart?: string | null
  packagevalid?: string | null
  PackageId?: number | null
  PackageAmount?: number | null
  packagestart2?: string | null
  packagevalid2?: string | null
  PackageId2?: number | null
  PackageAmount2?: number | null
  packagestart3?: string | null
  packagevalid3?: string | null
  PackageId3?: number | null
  PackageAmount3?: number | null
  packagestart4?: string | null
  packagevalid4?: string | null
  PackageId4?: number | null
  PackageAmount4?: number | null
}

type AdmissionOption = {
  AdmitionId: string
  AdmitionNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  Add1?: string | null
  RegistrationDate?: string | null
  Bed?: string | null
  Status?: string | null
}

type ChargeRow = {
  OtItemId: string
  OtItem: string
  Rate: number
  Qty: number
  Amount: number
  Unit: string
  Package: 'Y' | 'N'
  /** Master/default rate, remembered so un-ticking Package can restore it. */
  originalRate: number
  /** Rate the line was saved with, preferred when re-opening a saved bill. */
  dbRate?: number
}

type Mode = 'add' | 'edit' | 'view'

/** The invoice form is split in two. See the `step` state for why. */
type Step = 1 | 2

const STEPS: { n: Step; label: string; hint: string }[] = [
  { n: 1, label: 'Details', hint: 'Patient, doctors & OT' },
  { n: 2, label: 'Charges & total', hint: 'Line items and amount' },
]

type FormState = {
  OtBillId: string
  OtBillNo: string
  BillDate: string
  AdmitionId: string
  PatientName: string
  Phone: string
  Age: string
  Sex: string
  AnesthesiaDocId: string
  anttype: string
  AnesthesiaAmt: string
  SergonDocId: string
  SergonDocAmt: string
  OthersDocId: string
  OthersDocAmt: string
  OTId: string
  OTSlotId: string
  OtTypeId: string
  OTType: string
  OTAmt: string
  OTHr: string
  OTMinit: string
  ServiceCharge: string
  Remarks: string
  CashLess: string
  CashLessId: string
}

const emptyForm = (): FormState => ({
  OtBillId: '',
  OtBillNo: '',
  BillDate: new Date().toISOString().slice(0, 10),
  AdmitionId: '',
  PatientName: '',
  Phone: '',
  Age: '',
  Sex: '',
  AnesthesiaDocId: '',
  anttype: '',
  AnesthesiaAmt: '0',
  SergonDocId: '',
  SergonDocAmt: '0',
  OthersDocId: '',
  OthersDocAmt: '0',
  OTId: '',
  OTSlotId: '',
  OtTypeId: '',
  OTType: '',
  OTAmt: '0',
  OTHr: '0',
  OTMinit: '0',
  ServiceCharge: '0',
  Remarks: '',
  CashLess: 'N',
  CashLessId: '',
})

type Master = { [id: string]: string | number | null }

/* ------------------------------------------------------------------ *
 * Small helpers
 * ------------------------------------------------------------------ */

const money = (n: unknown) =>
  Number(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/**
 * `YYYY-MM-DD` for today in the *user's own* timezone.
 *
 * `toISOString()` is UTC-based, so it rolls over up to 5h30m early for IST:
 * a filter defaulting to "today" would have shown yesterday to anyone working
 * a night shift, and the bill date would default to the wrong day. These are
 * plain calendar days, so no offset conversion is involved - the local parts
 * are formatted directly.
 */
const today = () => {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

const shortDate = (v: unknown) => (v ? String(v).slice(0, 10) : '-')

/* ---------------- list filter persistence ---------------- */

/**
 * `localStorage` key for the list filter.
 *
 * The filter is remembered so that reloading the page - or navigating away to an
 * invoice and back - does not silently throw away the date range the user
 * narrowed the list down to. Only the Reset button clears it.
 */
const FILTER_KEY = 'otb:list-filter'

type ListFilter = { startDate: string; endDate: string; patientName: string }

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * Both date pickers default to today, so the list opens on the current day's
 * billing rather than every invoice ever recorded.
 */
const defaultFilter = (): ListFilter => ({
  startDate: today(),
  endDate: today(),
  patientName: '',
})

/**
 * The filter the user last applied, or null on a first visit.
 *
 * Values are validated rather than trusted. This is untyped input from storage
 * that any other script on the origin - or an older build of this page - may
 * have written, and a malformed `YYYY-MM-DD` would be forwarded straight to the
 * API as `fromDate`/`toDate`. A bad field falls back to its default instead of
 * poisoning the query.
 */
function readStoredFilter(): ListFilter | null {
  if (typeof window === 'undefined') return null
  let parsed: unknown
  try {
    const raw = window.localStorage.getItem(FILTER_KEY)
    if (!raw) return null
    parsed = JSON.parse(raw)
  } catch {
    // Unavailable (private mode, blocked cookies) or corrupt JSON: fall back to
    // the defaults rather than failing the page.
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const p = parsed as Partial<ListFilter>
  const d = defaultFilter()
  return {
    startDate: typeof p.startDate === 'string' && ISO_DAY.test(p.startDate) ? p.startDate : d.startDate,
    endDate: typeof p.endDate === 'string' && ISO_DAY.test(p.endDate) ? p.endDate : d.endDate,
    patientName: typeof p.patientName === 'string' ? p.patientName : '',
  }
}

function writeStoredFilter(f: ListFilter) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(FILTER_KEY, JSON.stringify(f))
  } catch {
    // Remembering the filter is a convenience; a full or blocked store must not
    // break filtering.
  }
}

/**
 * The OT-specific spelling of the shared package-window check: gated on
 * `optotinc`. Mirrors the legacy `isOtPackageActive`.
 */
function isOtPackageActive(adm: OtBillDetail | null, billDate: string): boolean {
  return isPackageActiveInWindow(adm, billDate, adm?.optotinc)
}

/** The amount fields the legacy screen zeroed while a package was active. */
const PACKAGE_ZEROED = [
  'AnesthesiaAmt',
  'SergonDocAmt',
  'OthersDocAmt',
  'OTAmt',
  'ServiceCharge',
] as const satisfies readonly (keyof FormState)[]

/** Zeroes the covered amounts, leaving everything else untouched. */
function zeroPackagedAmounts(form: FormState): FormState {
  if (PACKAGE_ZEROED.every((k) => num(form[k]) === 0)) return form
  const next = { ...form }
  for (const k of PACKAGE_ZEROED) next[k] = '0'
  return next
}

async function readJson(res: Response) {
  try {
    return await res.json()
  } catch {
    return { success: false, message: `Unexpected response (${res.status})` }
  }
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

export default function OTBillingIpdPage() {
  /* ---------------- list state ---------------- */
  const [rows, setRows] = useState<OtBillRow[]>([])
  const [loading, setLoading] = useState(true)
  // Deliberately empty on the first render and filled in by the mount effect
  // below. Reading `localStorage` in a `useState` initialiser would also run
  // during SSR, where there is no storage and `today()` is the *server's*
  // timezone - the first client render would then disagree with the server
  // HTML. The mount effect resolves the filter before the first request, so the
  // list still loads with the right range.
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [patientName, setPatientName] = useState('')
  const [filterReady, setFilterReady] = useState(false)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [sumAmt, setSumAmt] = useState(0)

  /* ---------------- masters ---------------- */
  const [doctors, setDoctors] = useState<Master[]>([])
  const [otItems, setOtItems] = useState<Master[]>([])
  const [otMasters, setOtMasters] = useState<Master[]>([])
  const [otSlots, setOtSlots] = useState<Master[]>([])
  const [otTypes, setOtTypes] = useState<Master[]>([])

  /* ---------------- drawer ---------------- */
  const [drawer, setDrawer] = useState<{ open: boolean; mode: Mode; billId: string | null }>({
    open: false,
    mode: 'add',
    billId: null,
  })
  const [form, setForm] = useState<FormState>(emptyForm)
  const [items, setItems] = useState<ChargeRow[]>([])
  const [admission, setAdmission] = useState<OtBillDetail | null>(null)
  const [saving, setSaving] = useState(false)
  const [loadingBill, setLoadingBill] = useState(false)
  const [pdfBusy, setPdfBusy] = useState<'pdf' | 'print' | null>(null)
  const [sendingWa, setSendingWa] = useState(false)
  /**
   * Which half of the invoice form is showing.
   *
   * The form is one long scroll - five sections, of which the charge-items grid
   * is by far the tallest - so everything above the items was pushed off screen
   * and reaching Save meant scrolling past the whole bill. Splitting it in two
   * puts the identification fields and the money on separate screens, and lets
   * the running total sit in a fixed footer instead of at the end of a scroll.
   */
  const [step, setStep] = useState<Step>(1)

  /* ---------------- admission combobox ---------------- */
  const [admQuery, setAdmQuery] = useState('')
  const [admOptions, setAdmOptions] = useState<AdmissionOption[]>([])
  const [admOpen, setAdmOpen] = useState(false)
  const [admBusy, setAdmBusy] = useState(false)

  /* ---------------- confirm + toasts ---------------- */
  const [confirm, setConfirm] = useState<{ id: string; label: string } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [toasts, setToasts] = useState<{ id: number; kind: 'ok' | 'err' | 'info'; text: string }[]>([])

  const toastSeq = useRef(0)
  const toast = useCallback((kind: 'ok' | 'err' | 'info', text: string) => {
    const id = ++toastSeq.current
    setToasts((prev) => [...prev, { id, kind, text }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500)
  }, [])

  /* ---------------- list loader ---------------- */

  const load = useCallback(
    async (pageNo = 1, override?: { startDate?: string; endDate?: string; patientName?: string }) => {
      setLoading(true)
      try {
        // `override` lets a caller that has just changed the filter state query
        // the cleared values, which the closure would not have seen yet.
        const from = override ? override.startDate : startDate
        const to = override ? override.endDate : endDate
        const name = override ? (override.patientName ?? '') : patientName
        const qs = new URLSearchParams({ page: String(pageNo), limit: '20' })
        if (from) qs.set('fromDate', from)
        if (to) qs.set('toDate', to)
        if (name.trim()) qs.set('patientName', name.trim())
        const j = await readJson(await fetch(`/api/ot-billing?${qs.toString()}`))
        setRows(j.success ? (j.data ?? []) : [])
        setTotal(j.pagination?.total ?? 0)
        setTotalPages(Math.max(1, j.pagination?.totalPages ?? 1))
        setPage(j.pagination?.page ?? pageNo)
        setSumAmt(num(j.sumAmt))
      } catch {
        setRows([])
        toast('err', 'Could not reach the server. Please try again.')
      } finally {
        setLoading(false)
      }
    },
    [startDate, endDate, patientName, toast]
  )

  useEffect(() => {
    // Restore the filter the user last applied, falling back to today for both
    // ends of the range. This is the only place the filter is seeded, which is
    // what stops a reload (or any other re-render) from resetting what the user
    // applied - the Search button and Reset are the only things that change it
    // afterwards.
    const next = readStoredFilter() ?? defaultFilter()
    // Deferred to a task for two reasons: the first paint happens before the
    // request goes out, and the setters are not called synchronously in the
    // effect body, which would cascade an extra render on every mount.
    // `next` is passed as an override because the state setters have not landed
    // by the time `load` runs, so its closure would still see the empty defaults.
    const t = setTimeout(() => {
      setStartDate(next.startDate)
      setEndDate(next.endDate)
      setPatientName(next.patientName)
      setFilterReady(true)
      void load(1, next)
    }, 0)
    return () => clearTimeout(t)
    // Initial load only; the filter buttons re-run `load` explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    // Gated on `filterReady` so this cannot fire with the empty defaults and
    // overwrite the value the mount effect just read back.
    if (!filterReady) return
    writeStoredFilter({ startDate, endDate, patientName })
  }, [filterReady, startDate, endDate, patientName])

  /**
   * Page turn: load the page, then bring the table back into view.
   *
   * Without the scroll, a reader who paged down through 20 rows would click
   * Next and stay exactly where they were, looking at the tail of a list they
   * had already read. `smooth` matches the page-fade animation so the movement
   * does not feel like two unrelated things happening at once. The drawer is
   * checked so an open modal is never scrolled out from under the user.
   */
  const tableTopRef = useRef<HTMLDivElement | null>(null)
  const goToPage = useCallback(
    async (pageNo: number) => {
      if (pageNo < 1 || pageNo > totalPages) return
      await load(pageNo)
      if (drawer.open) return
      const el = tableTopRef.current
      if (!el) return
      const y = el.getBoundingClientRect().top + window.scrollY - 96
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' })
    },
    [load, totalPages, drawer.open]
  )

  /* ---------------- masters loader ---------------- */

  useEffect(() => {
    const get = async (url: string) => {
      try {
        const j = await readJson(await fetch(url))
        return j.success ? (j.data ?? []) : []
      } catch {
        return []
      }
    }
    void (async () => {
      const [d, i, m, s, t] = await Promise.all([
        get('/api/doctors'),
        get('/api/ot-item?status=active'),
        get('/api/ot-master?status=active'),
        get('/api/ot-slot?status=active'),
        get('/api/ot-type'),
      ])
      setDoctors(d)
      setOtItems(i)
      setOtMasters(m)
      setOtSlots(s)
      setOtTypes(t)
    })()
  }, [])

  /* ---------------- derived ---------------- */

  const itemTotal = useMemo(() => items.reduce((sum, i) => sum + num(i.Amount), 0), [items])

  /**
   * Mirrors the legacy `calculateTotal`. The four component columns the legacy
   * file also summed (consumables, instruments, medicines, other charges) were
   * commented out there and are excluded here too, so the stored `TotalAmt`
   * matches what the old screen displayed.
   */
  const grandTotal = useMemo(
    () =>
      itemTotal +
      num(form.AnesthesiaAmt) +
      num(form.SergonDocAmt) +
      num(form.OthersDocAmt) +
      num(form.OTAmt) +
      num(form.ServiceCharge),
    [itemTotal, form.AnesthesiaAmt, form.SergonDocAmt, form.OthersDocAmt, form.OTAmt, form.ServiceCharge]
  )

  const isPackageActive = useMemo(
    () => isOtPackageActive(admission, form.BillDate),
    [admission, form.BillDate]
  )

  const readOnly = drawer.mode === 'view'

  /**
   * Jumping to the charges step needs an admission, because every charge line
   * hangs off one - picking OT items before a patient is chosen would let the
   * clerk bill against nobody. This is the same rule `save()` enforces, checked
   * up front so the stepper can refuse the jump instead of letting them fill in
   * a screen they cannot save.
   */
  const goStep = (next: Step) => {
    if (next === step) return
    if (next === 2 && !form.AdmitionId.trim()) {
      toast('err', 'Please select an admission first.')
      return
    }
    setStep(next)
  }

  // The package covers everything charged on the bill date, so lines that already
  // exist have to be absorbed too - not just the doctor/OT fields. Only reacts to
  // the moment the package becomes active, so a line the clerk unticks by hand
  // afterwards is left alone.
  const packageWasActive = useRef(false)
  useEffect(() => {
    if (isPackageActive && !packageWasActive.current && items.length > 0) {
      setItems((prev) =>
        prev.map((row) => ({ ...row, Package: 'Y', Rate: 0, Amount: 0 }))
      )
    }
    packageWasActive.current = isPackageActive
  }, [isPackageActive, items.length])

  /* ---------------- drawer open ---------------- */

  const openAdd = () => {
    setForm(emptyForm())
    setItems([])
    setAdmission(null)
    setAdmQuery('')
    setAdmOptions([])
    setStep(1)
    setDrawer({ open: true, mode: 'add', billId: null })
  }

  const openBill = async (billId: string, mode: Mode) => {
    setDrawer({ open: true, mode, billId })
    setStep(1)
    setLoadingBill(true)
    setAdmOptions([])
    try {
      const j = await readJson(
        await fetch(`/api/ot-billing/${encodeURIComponent(billId)}`)
      )
      if (!j.success) {
        toast('err', j.message ?? 'Could not load the invoice.')
        setDrawer({ open: false, mode: 'add', billId: null })
        return
      }
      const d = (j.data ?? {}) as OtBillDetail
      setAdmission(d)
      setForm({
        OtBillId: d.OtBillId ?? billId,
        OtBillNo: d.OtBillNo ?? '',
        BillDate: shortDate(d.BillDate),
        AdmitionId: d.AdmitionId ?? '',
        PatientName: d.PatientName ?? '',
        Phone: d.Phone ?? '',
        Age: d.Age != null ? String(d.Age) : '',
        Sex: d.Sex ?? '',
        AnesthesiaDocId: d.AnesthesiaDocId != null ? String(d.AnesthesiaDocId) : '',
        anttype: d.anttype ?? '',
        AnesthesiaAmt: String(d.AnesthesiaAmt ?? 0),
        SergonDocId: d.SergonDocId != null ? String(d.SergonDocId) : '',
        SergonDocAmt: String(d.SergonDocAmt ?? 0),
        OthersDocId: d.OthersDocId != null ? String(d.OthersDocId) : '',
        OthersDocAmt: String(d.OthersDocAmt ?? 0),
        OTId: d.OTId != null ? String(d.OTId) : '',
        OTSlotId: (d as Record<string, unknown>).OTSlotId != null ? String((d as Record<string, unknown>).OTSlotId) : '',
        OtTypeId: (d as Record<string, unknown>).OtTypeId != null ? String((d as Record<string, unknown>).OtTypeId) : '',
        OTType: d.OTType ?? '',
        OTAmt: String(d.OTAmt ?? 0),
        OTHr: String(d.OTHr ?? 0),
        OTMinit: String(d.OTMinit ?? 0),
        ServiceCharge: String(d.ServiceCharge ?? 0),
        Remarks: d.Remarks ?? '',
        CashLess: d.CashLess === 'Y' ? 'Y' : 'N',
        CashLessId: d.CashLessId != null ? String(d.CashLessId) : '',
      })
      setAdmQuery(d.AdmitionId ?? '')
      setItems(
        (d.otBillDetails ?? []).map((row) => {
          const rate = num(row.Rate)
          return {
            OtItemId: row.OtItemId != null ? String(row.OtItemId) : '',
            OtItem: row.OtItemName ?? row.OtItem ?? '',
            Rate: rate,
            Qty: num(row.Qty) || 1,
            Amount: num(row.Amount) || rate * (num(row.Qty) || 1),
            Unit: row.Unit ?? '',
            Package: row.Package === 'Y' ? 'Y' : 'N',
            originalRate: rate,
            dbRate: rate,
          }
        })
      )
    } catch {
      toast('err', 'Could not load the invoice.')
      setDrawer({ open: false, mode: 'add', billId: null })
    } finally {
      setLoadingBill(false)
    }
  }

  const closeDrawer = useCallback(() => {
    if (saving) return
    setDrawer({ open: false, mode: 'add', billId: null })
    setAdmission(null)
    setItems([])
    setAdmQuery('')
    setAdmOptions([])
    setStep(1)
  }, [saving])

  /* ---------------- modal behaviour ----------------
     A full-screen dialog owns the viewport, so the page behind it must not
     scroll under the user's wheel, and Escape must close it. Both are attached
     only while it is open, and the scrollbar width is padded back in so the
     page underneath does not visibly jump sideways as it locks. */
  useEffect(() => {
    if (!drawer.open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer()
    }
    document.addEventListener('keydown', onKey)
    const gutter = window.innerWidth - document.documentElement.clientWidth
    const prevOverflow = document.body.style.overflow
    const prevPadding = document.body.style.paddingRight
    document.body.style.overflow = 'hidden'
    if (gutter > 0) document.body.style.paddingRight = `${gutter}px`
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      document.body.style.paddingRight = prevPadding
    }
  }, [drawer.open, closeDrawer])

  /* ---------------- admission search ---------------- */

  useEffect(() => {
    if (!drawer.open) return
    const q = admQuery.trim()
    if (q.length === 0) return
    // Once a bill is open the field shows the chosen id; don't re-search for it.
    if (drawer.mode !== 'add' && q === drawer.billId) return
    const timer = setTimeout(async () => {
      setAdmBusy(true)
      try {
        const j = await readJson(
          await fetch(`/api/admissions?search=${encodeURIComponent(q)}&limit=20&page=1`)
        )
        setAdmOptions(j.success ? (j.data ?? []) : [])
      } catch {
        setAdmOptions([])
      } finally {
        setAdmBusy(false)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [admQuery, drawer.open, drawer.mode, drawer.billId])

  /* ---------------- deep link ----------------
     Parity with the legacy admission-driven entry (`location.state.admissionId`
     on `/other-charges`): `?otBillId=<id>&mode=view|edit` opens that invoice,
     `?admissionId=<id>` starts a new invoice for that admission - e.g. from
     PatientWiseDueDetails or a bookmarked URL. Runs once on mount. */
  const deepLinkDone = useRef(false)
  useEffect(() => {
    if (deepLinkDone.current) return
    deepLinkDone.current = true
    let qs: URLSearchParams
    try {
      qs = new URLSearchParams(window.location.search)
    } catch {
      return
    }
    const billId = (qs.get('otBillId') ?? '').trim()
    if (billId) {
      const m = (qs.get('mode') ?? 'view').toLowerCase()
      void openBill(billId, m === 'edit' ? 'edit' : 'view')
      return
    }
    const admId = (qs.get('admissionId') ?? '').trim()
    if (admId) {
      openAdd()
      void chooseAdmission({ AdmitionId: admId })
    }
    // Initial deep link only; openBill/chooseAdmission re-run it themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const chooseAdmission = async (option: AdmissionOption) => {
    setForm((prev) => ({
      ...prev,
      AdmitionId: option.AdmitionId,
      PatientName: option.PatientName ?? '',
      Phone: option.PhoneNo ?? '',
      Age: option.Age != null ? String(option.Age) : '',
      Sex: option.Sex ?? '',
    }))
    setAdmQuery(option.AdmitionId)
    setAdmOptions([])
    setAdmOpen(false)

    // Package + cashless details decide whether rates are suppressed.
    try {
      const j = await readJson(await fetch(`/api/admissions/${encodeURIComponent(option.AdmitionId)}`))
      if (j.success && j.data?.admission) {
        const adm = j.data.admission as OtBillDetail
        setAdmission(adm)
        setForm((prev) => {
          const base: FormState = {
            ...prev,
            PatientName: adm.PatientName ?? prev.PatientName,
            CashLess: adm.CashLess === 'Y' ? 'Y' : 'N',
            CashLessId: adm.CashLessId != null ? String(adm.CashLessId) : '',
          }
          // A package covering the bill date means these charges are included.
          return isOtPackageActive(adm, base.BillDate) ? zeroPackagedAmounts(base) : base
        })
      } else {
        setAdmission(null)
      }
    } catch {
      setAdmission(null)
    }
  }

  /* ---------------- cashless company rates ---------------- */

  const itemSignature = useMemo(
    () => JSON.stringify(items.map((i) => [i.OtItemId, i.Qty])),
    [items]
  )
  const cashlessApplied = useRef('')

  useEffect(() => {
    if (readOnly) return
    if (form.CashLess !== 'Y' || !form.CashLessId) return
    if (isPackageActive) return
    if (!items.some((i) => i.OtItemId)) return

    const key = `${form.CashLessId}:${itemSignature}`
    if (cashlessApplied.current === key) return

    let cancelled = false
    void (async () => {
      try {
        const j = await readJson(
          await fetch(`/api/company-wise-ot-item-rate?cashlessId=${encodeURIComponent(form.CashLessId)}`)
        )
        if (cancelled || !j.success || !Array.isArray(j.data)) return
        const rates = j.data as { ot_item_id: number; rate: number }[]
        cashlessApplied.current = key
        setItems((prev) =>
          prev.map((row) => {
            // A packaged line is not billed to the patient, so the company rate
            // must not be applied to it.
            if (row.Package === 'Y') return row
            const match = rates.find((r) => num(r.ot_item_id) === num(row.OtItemId))
            if (!match) return row
            const rate = num(match.rate)
            // `dbRate` is what un-ticking the package restores, so the company
            // rate has to be recorded there too.
            return { ...row, Rate: rate, Amount: rate * (num(row.Qty) || 1), dbRate: rate }
          })
        )
      } catch {
        // No company rate configured: keep the master rates.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [form.CashLess, form.CashLessId, itemSignature, items, isPackageActive, readOnly])

  /* ---------------- charge item edits ---------------- */

  const addCharge = () => {
    setItems((prev) => [
      ...prev,
      {
        OtItemId: '',
        OtItem: '',
        Rate: 0,
        Qty: 1,
        Amount: 0,
        Unit: '',
        Package: isPackageActive ? 'Y' : 'N',
        originalRate: 0,
      },
    ])
  }

  const removeCharge = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index))
  }

  const updateCharge = (index: number, field: string, value: string) => {
    setItems((prev) => {
      const next = [...prev]
      const row = { ...next[index] }

      if (field === 'OtItemId') {
        const master = otItems.find((m) => String(m.OtItemId) === value)
        row.OtItemId = value
        row.OtItem = String(master?.OtItem ?? '')
        row.Unit = String(master?.Unit ?? '')
        row.originalRate = num(master?.Rate)
        row.Rate = row.Package === 'Y' ? 0 : row.originalRate
        row.Amount = row.Rate * (num(row.Qty) || 1)
      } else if (field === 'Package') {
        const pkg = value === 'Y' ? 'Y' : 'N'
        row.Package = pkg
        row.Rate = pkg === 'Y' ? 0 : num(row.dbRate) || num(row.originalRate)
        row.Amount = row.Rate * (num(row.Qty) || 1)
      } else if (field === 'Rate') {
        const rate = num(value)
        row.Rate = rate
        if (row.Package !== 'Y') row.originalRate = rate
        row.Amount = rate * (num(row.Qty) || 1)
      } else if (field === 'Qty') {
        const qty = num(value) || 1
        row.Qty = qty
        row.Amount = num(row.Rate) * qty
      } else {
        ;(row as unknown as Record<string, unknown>)[field] = value
      }

      next[index] = row
      return next
    })
  }

  /* ---------------- save ---------------- */

  const save = async () => {
    if (!form.AdmitionId.trim()) {
      toast('err', 'Please select an admission first.')
      return
    }
    const clean = items.filter((i) => i.OtItemId)
    if (clean.length === 0 && grandTotal === 0) {
      toast('err', 'Add at least one charge item, or enter an amount.')
      return
    }

    const payload = {
      AdmitionId: form.AdmitionId.trim(),
      BillDate: form.BillDate || today(),
      AnesthesiaDocId: form.AnesthesiaDocId || null,
      anttype: form.anttype || null,
      AnesthesiaAmt: num(form.AnesthesiaAmt),
      SergonDocId: form.SergonDocId || null,
      SergonDocAmt: num(form.SergonDocAmt),
      OthersDocId: form.OthersDocId || null,
      OthersDocAmt: num(form.OthersDocAmt),
      OTId: form.OTId || null,
      OTSlotId: form.OTSlotId || null,
      OtTypeId: form.OtTypeId || null,
      OTType: form.OTType || null,
      OTAmt: num(form.OTAmt),
      OTHr: num(form.OTHr),
      OTMinit: num(form.OTMinit),
      ServiceCharge: num(form.ServiceCharge),
      Remarks: form.Remarks || null,
      TotalAmt: grandTotal,
      otBillDetails: clean.map((i) => ({
        OtItemId: Number(i.OtItemId),
        Rate: i.Rate,
        Unit: i.Unit || null,
        Qty: i.Qty,
        Amount: i.Amount,
        Package: i.Package,
      })),
    }

    setSaving(true)
    try {
      const isEdit = drawer.mode === 'edit' && drawer.billId
      const url = isEdit
        ? `/api/ot-billing/${encodeURIComponent(drawer.billId as string)}`
        : '/api/ot-billing'
      const j = await readJson(
        await fetch(url, {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      )
      if (!j.success) {
        toast('err', j.message ?? 'Could not save the invoice.')
        return
      }
      toast('ok', j.message ?? 'Saved successfully')
      const createdId = j.data?.OtBillId as string | undefined
      closeDrawer()
      if (isEdit) {
        await load(page)
      } else if (createdId) {
        const savedDate = form.BillDate || new Date().toISOString().slice(0, 10)
        if ((startDate && savedDate < startDate) || (endDate && savedDate > endDate)) {
          const nextStart = startDate && savedDate < startDate ? savedDate : startDate
          const nextEnd = endDate && savedDate > endDate ? savedDate : endDate
          setStartDate(nextStart)
          setEndDate(nextEnd)
          await load(1, { startDate: nextStart, endDate: nextEnd })
        } else {
          await load(1)
        }
        // Land straight on the invoice that was just created.
        await openBill(createdId, 'view')
      } else {
        await load(1)
      }
    } catch {
      toast('err', 'Could not save the invoice.')
    } finally {
      setSaving(false)
    }
  }

  /* ---------------- delete ---------------- */

  const doDelete = async () => {
    if (!confirm) return
    setDeleting(true)
    try {
      const j = await readJson(
        await fetch(`/api/ot-billing/${encodeURIComponent(confirm.id)}`, { method: 'DELETE' })
      )
      if (j.success) {
        toast('ok', j.message ?? 'Invoice deleted.')
        setConfirm(null)
        await load(page > 1 && rows.length === 1 ? page - 1 : page)
      } else {
        toast('err', j.message ?? 'Could not delete the invoice.')
      }
    } catch {
      toast('err', 'Could not delete the invoice.')
    } finally {
      setDeleting(false)
    }
  }

  /* ---------------- PDF / print ---------------- */

  const pdfLookups = useMemo(
    () => ({
      doctorName: (id: number | null | undefined) => {
        const found = doctors.find((d) => num(d.DoctorId) === num(id))
        return found ? String(found.Doctor ?? '-') : '-'
      },
      otMasterName: (id: number | null | undefined) => {
        const found = otMasters.find((m) => num(m.OtMasterId) === num(id))
        return found ? String(found.OtMaster ?? '-') : '-'
      },
    }),
    [doctors, otMasters]
  )

  const buildPdf = async () => {
    const data: OtBillPdfData = {
      OtBillId: form.OtBillId,
      OtBillNo: form.OtBillNo,
      BillDate: form.BillDate,
      AdmitionId: form.AdmitionId,
      PatientName: form.PatientName,
      anttype: form.anttype,
      AnesthesiaDocId: num(form.AnesthesiaDocId) || null,
      AnesthesiaAmt: num(form.AnesthesiaAmt),
      SergonDocId: num(form.SergonDocId) || null,
      SergonDocAmt: num(form.SergonDocAmt),
      OthersDocId: num(form.OthersDocId) || null,
      OthersDocAmt: num(form.OthersDocAmt),
      OTId: num(form.OTId) || null,
      OTType: form.OTType,
      OTAmt: num(form.OTAmt),
      OTHr: num(form.OTHr),
      OTMinit: num(form.OTMinit),
      Remarks: form.Remarks,
      ServiceCharge: num(form.ServiceCharge),
      TotalAmt: grandTotal,
    }
    const lines: OtBillPdfDetail[] = items
      .filter((i) => i.OtItemId)
      .map((i) => ({
        OtItemId: Number(i.OtItemId),
        OtItemName: i.OtItem,
        Unit: i.Unit,
        Rate: i.Rate,
        Qty: i.Qty,
        Amount: i.Amount,
        Package: i.Package,
      }))
    const printedBy =
      (typeof window !== 'undefined' && window.localStorage.getItem('username')) || 'Admin'
    return buildOtBillPdf(data, lines, pdfLookups, {}, printedBy)
  }

  const downloadPdf = async () => {
    setPdfBusy('pdf')
    try {
      const doc = await buildPdf()
      doc.save(`OT_Bill_${form.OtBillNo || form.OtBillId || 'new'}.pdf`)
      toast('ok', 'Invoice downloaded.')
    } catch {
      toast('err', 'Could not generate the PDF.')
    } finally {
      setPdfBusy(null)
    }
  }

  const printPdf = async () => {
    setPdfBusy('print')
    try {
      const doc = await buildPdf()
      doc.autoPrint()
      window.open(doc.output('bloburl'), '_blank')
    } catch {
      toast('err', 'Could not open the print window.')
    } finally {
      setPdfBusy(null)
    }
  }

  /* ---------------- whatsapp ---------------- */

  const sendWhatsApp = async () => {
    if (!drawer.billId) {
      toast('err', 'Save the invoice before sending it on WhatsApp.')
      return
    }
    const phone = form.Phone.replace(/\D/g, '')
    if (!phone) {
      toast('err', 'No phone number is available for this patient.')
      return
    }
    setSendingWa(true)
    try {
      const j = await readJson(
        await fetch(`/api/ot-billing/${encodeURIComponent(drawer.billId)}/whatsapp`, {
          method: 'POST',
        })
      )
      if (j.success) toast('ok', 'Invoice sent on WhatsApp.')
      else toast('err', j.message ?? 'Could not send the invoice.')
    } catch {
      toast('err', 'Could not send the invoice.')
    } finally {
      setSendingWa(false)
    }
  }

  /* ---------------- render helpers ---------------- */

  const setField = (key: keyof FormState, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const stats = [
    {
      label: 'Total Invoices',
      value: total.toLocaleString('en-IN'),
      tone: 'blue',
      Icon: FileText,
    },
    { label: 'Total Value', value: `₹ ${money(sumAmt)}`, tone: 'green', Icon: IndianRupee },
    {
      label: 'Operations Today',
      value: String(rows.filter((r) => shortDate(r.BillDate) === today()).length),
      tone: 'purple',
      Icon: Scissors,
    },
  ]

  return (
    <div className="otb-root">
      <div className="otb-dashboard-card">
        {/* ---------------- header ----------------
            One single line: the identity block (dot, title, subtitle), then the
            date range / patient search that scopes the list, then the primary
            action on the right. Everything you need to scope the list is
            visible at the same time instead of below the fold of the card. */}
        <div className="otb-header-bar">
          <div className="otb-title-block">
            <span className="otb-pulse-dot" />
            <h1 className="otb-title-text">
              OT Operating Billing
              <span className="otb-title-sub">Surgical theatre invoices &amp; charges</span>
            </h1>
          </div>

          <div className="otb-filter-container">
            <span className="otb-input-icon">
              <CalendarDays size={16} />
              <input
                type="date"
                aria-label="Start date"
                className="otb-input-field otb-filter-date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </span>
            <span className="otb-input-icon">
              <CalendarDays size={16} />
              <input
                type="date"
                aria-label="End date"
                className="otb-input-field otb-filter-date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </span>
            <span className="otb-input-icon">
              <Search size={16} />
              <input
                type="text"
                aria-label="Patient name"
                className="otb-input-field otb-filter-name"
                placeholder="Patient name"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void load(1)
                }}
              />
            </span>

            <span className="otb-filter-spacer" />

            <span className="otb-filter-actions">
              <button
                type="button"
                className="otb-btn otb-btn-primary"
                title="Search"
                onClick={() => void load(1)}
                disabled={loading}
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                <span className="otb-btn-label">Search</span>
              </button>
              <button
                type="button"
                className="otb-btn otb-btn-secondary"
                onClick={() => {
                  // Reset goes back to the *defaults* (today/today, no name)
                  // rather than to empty strings. The pickers default to today,
                  // so clearing them to '' would leave a state a fresh visit can
                  // never reach. The persist effect above rewrites the stored
                  // value with these defaults, which is exactly "forget my
                  // filter".
                  const next = defaultFilter()
                  setStartDate(next.startDate)
                  setEndDate(next.endDate)
                  setPatientName(next.patientName)
                  void load(1, next)
                }}
              >
                <RotateCcw size={15} />
                <span className="otb-btn-label">Reset</span>
              </button>
            </span>
          </div>

          <button
            type="button"
            className="otb-btn otb-btn-primary otb-header-cta"
            onClick={openAdd}
            disabled={loadingBill}
          >
            <Plus size={16} strokeWidth={3} /> Add Invoice
          </button>
        </div>

        {/* ---------------- stats ---------------- */}
        <div className="otb-stats-row">
          {stats.map(({ label, value, tone, Icon }) => (
            <div key={label} className="otb-stat-widget">
              <span className={`otb-stat-icon-box ${tone}`}>
                <Icon size={21} />
              </span>
              <span className="otb-stat-info">
                <span className="otb-stat-label">{label}</span>
                <span className="otb-stat-value">{loading ? '…' : value}</span>
              </span>
            </div>
          ))}
        </div>

        {/* ---------------- related links (parity map: legacy masters + due-details shortcuts) ---------------- */}
        <div className="otb-related-bar">
          <span className="otb-related-title">Related:</span>
          <a href="/OTMaster">OT Master</a>
          <a href="/OTSlotMaster">OT Slot</a>
          <a href="/OTType">OT Type</a>
          <a href="/OTItemMaster">OT Items</a>
          <a href="/CompanyWiseOtItemRate">Company-wise Rates</a>
          <a href="/PatientRegistrationList">Admission List</a>
          <a href="/PatientWiseDueDetails">Patient Due Details</a>
          <a href="/fina-bill-list2">Final Bill Query</a>
          <span className="otb-related-hint">deep link: ?otBillId=…&amp;mode=view · ?admissionId=…</span>
        </div>

        {/* ---------------- table ---------------- */}
        <div className="otb-table-container" ref={tableTopRef}>
          <table className="otb-table">
            <thead>
              <tr>
                <th style={{ width: 150 }}>Action</th>
                <th style={{ width: 70 }}>Sl No</th>
                <th>Bill Date</th>
                <th>Admission No</th>
                <th>Patient Name</th>
                <th className="otb-num">Total Amount</th>
              </tr>
            </thead>
            {/* Keyed on the page so React remounts the tbody and replays the
                fade/slide animation on every page turn. */}
            <tbody key={page}>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6}>
                      <div className="otb-skeleton" style={{ height: 16, width: '100%' }} />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="otb-empty">
                      <span className="otb-empty-icon">
                        <AlertTriangle size={26} />
                      </span>
                      <p className="otb-empty-title">No OT invoices found</p>
                      <p className="otb-empty-hint">
                        Try widening the date range or clearing the patient name.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={r.OtBillId}>
                    <td>
                      <div className="otb-action-group">
                        <button
                          type="button"
                          className="otb-action-pill view"
                          title="View"
                          aria-label={`View invoice ${r.OtBillNo ?? r.OtBillId}`}
                          onClick={() => void openBill(r.OtBillId, 'view')}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          className="otb-action-pill edit"
                          title="Edit"
                          aria-label={`Edit invoice ${r.OtBillNo ?? r.OtBillId}`}
                          onClick={() => void openBill(r.OtBillId, 'edit')}
                        >
                          <PencilLine size={15} />
                        </button>
                        <button
                          type="button"
                          className="otb-action-pill wa"
                          title="Send on WhatsApp"
                          aria-label={`Send invoice ${r.OtBillNo ?? r.OtBillId} on WhatsApp`}
                          onClick={() => {
                            setForm((prev) => ({ ...prev, OtBillId: r.OtBillId }))
                            void openBill(r.OtBillId, 'view')
                          }}
                        >
                          <MessageCircle size={15} />
                        </button>
                        <button
                          type="button"
                          className="otb-action-pill delete"
                          title="Delete"
                          aria-label={`Delete invoice ${r.OtBillNo ?? r.OtBillId}`}
                          onClick={() =>
                            setConfirm({ id: r.OtBillId, label: r.OtBillNo ?? r.OtBillId })
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                    {/* `otb-num` right-aligns and uses tabular figures so the
                        digits line up down the column instead of jittering. */}
                    <td className="otb-num" style={{ color: '#64748b' }}>
                      {(page - 1) * 20 + i + 1}
                    </td>
                    <td className="otb-num" style={{ color: 'var(--otb-muted)' }}>
                      {shortDate(r.BillDate)}
                    </td>
                    <td>
                      <span className="otb-badge-id">{r.AdmitionId ?? '-'}</span>
                    </td>
                    <td className="otb-strong">{r.PatientName ?? '-'}</td>
                    <td className="otb-num">
                      <span className="otb-badge-amount">₹ {money(r.TotalAmt)}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* ---------------- floating pagination ----------------
            `position: sticky` in CSS keeps this on screen while the table
            scrolls. `goToPage` also returns the viewport to the top of the
            table, because otherwise turning the page leaves the reader looking
            at the middle of the new rows. */}
        <div className="otb-pagination-wrap">
          <div className="otb-pagination" role="navigation" aria-label="Invoice pages">
            <span className="otb-page-indicator">
              Page <strong>{page}</strong> of <strong>{totalPages}</strong> ·{' '}
              {total.toLocaleString('en-IN')} invoices
            </span>
            <button
              type="button"
              className="otb-btn otb-btn-secondary"
              disabled={page <= 1 || loading}
              onClick={() => goToPage(page - 1)}
            >
              <ChevronLeft size={15} />
              <span className="otb-btn-label">Prev</span>
            </button>
            <button
              type="button"
              className="otb-btn otb-btn-primary"
              disabled={page >= totalPages || loading}
              onClick={() => goToPage(page + 1)}
            >
              <span className="otb-btn-label">Next</span>
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* ---------------- drawer ---------------- */}
      {drawer.open && (
        <>
          <div
            className="otb-drawer-scrim"
            aria-hidden="true"
            onClick={() => !saving && closeDrawer()}
          />
          <div
            className="otb-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="OT invoice"
          >
            <div className="otb-drawer-header">
              <span className="otb-drawer-title">
                <FileText size={18} className="otb-drawer-title-icon" />
                <span className="otb-drawer-title-text">
                  {drawer.mode === 'add' ? 'New OT Invoice' : form.OtBillNo || 'OT Invoice'}
                  <span className="otb-drawer-sub">
                    {drawer.mode === 'add'
                      ? 'Fill the invoice below and save to create it'
                      : form.PatientName
                        ? `${form.PatientName}${form.AdmitionId ? ` · Admission ${form.AdmitionId}` : ''}`
                        : 'Saved OT invoice'}
                  </span>
                </span>
                <span className={`otb-mode-chip ${drawer.mode}`}>
                  {drawer.mode === 'add' ? 'New' : drawer.mode === 'edit' ? 'Edit' : 'View only'}
                </span>
                {/* Cashless used to be a full-width `.otb-alert` at the top of the
                    scrolling body. That pushed Basic Information down the fold on
                    every company admission to say something that is really just a
                    status, not a warning - and it scrolled away, so the rates it
                    refers to were being overridden with no visible explanation
                    left on screen. A chip in the header keeps it in view for the
                    whole form. The full sentence is kept as the tooltip since the
                    chip has no room for the rationale. */}
                {form.CashLess === 'Y' && form.CashLessId && (
                  <span
                    className="otb-cashless-chip"
                    aria-label={`Cashless admission, company ${form.CashLessId}. Company item rates are applied automatically.`}
                    title={`Cashless admission (company ${form.CashLessId}) — company item rates are applied automatically.`}
                  >
                    <ShieldCheck size={13} />
                    <span className="otb-cashless-chip-text">Cashless · {form.CashLessId}</span>
                  </span>
                )}
              </span>
            </div>
            <button
              type="button"
              className="otb-drawer-close"
              aria-label="Close"
              onClick={closeDrawer}
            >
              <X size={18} />
            </button>

            {/* Step rail. Sits outside the scrolling body so it is pinned for
                the whole form, and doubles as the progress read-out. */}
            <ol className="otb-steps" aria-label="Invoice steps">
              {STEPS.map((s, i) => (
                <li
                  key={s.n}
                  className={`otb-step ${step === s.n ? 'is-active' : ''} ${
                    step > s.n ? 'is-done' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => goStep(s.n)}
                    aria-current={step === s.n ? 'step' : undefined}
                  >
                    <span className="otb-step-dot">
                      {step > s.n ? <Check size={13} strokeWidth={3} /> : s.n}
                    </span>
                    <span className="otb-step-text">
                      <span className="otb-step-label">{s.label}</span>
                      <span className="otb-step-hint">{s.hint}</span>
                    </span>
                  </button>
                  {i < STEPS.length - 1 && <span className="otb-step-line" aria-hidden />}
                </li>
              ))}
            </ol>

          <div className="otb-drawer-body">
            {loadingBill ? (
              <div className="otb-loader">
                <div className="otb-spinner" />
              </div>
            ) : (
              <div className="otb-drawer-inner">
                {isPackageActive && (
                  <div className="otb-alert otb-alert-warn">
                    <Info size={16} style={{ flex: 'none', marginTop: 1 }} />
                    <span>
                      An OT package covers this bill date, so included charges are billed at zero.
                      Rates you type are remembered and restored if you untick Package.
                    </span>
                  </div>
                )}

                {/* ================= step 1: identification ================= */}
                {step === 1 && (
                  <>
                {/* ---- basic info ---- */}
                <div className="otb-section-card">
                  <h2 className="otb-section-title">Basic Information</h2>
                  <div className="otb-grid otb-grid-4">
                    <div>
                      <label className="otb-label" htmlFor="otb-adm">
                        Admission No
                      </label>
                      <div className="otb-combobox">
                        <input
                          id="otb-adm"
                          className="otb-input-field"
                          placeholder="Type name, phone or admission no"
                          value={admQuery}
                          disabled={readOnly}
                          autoComplete="off"
                          onFocus={() => setAdmOpen(true)}
                          onChange={(e) => {
                            setAdmQuery(e.target.value)
                            setAdmOpen(true)
                          }}
                          onBlur={() => setTimeout(() => setAdmOpen(false), 150)}
                        />
                        {admOpen && !readOnly && (
                          <div className="otb-combobox-list">
                            {admBusy && <div className="otb-combobox-empty">Searching…</div>}
                            {!admBusy && admOptions.length === 0 && (
                              <div className="otb-combobox-empty">No admissions found</div>
                            )}
                            {admOptions.map((o) => (
                              <button
                                type="button"
                                key={o.AdmitionId}
                                className="otb-combobox-option"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => void chooseAdmission(o)}
                              >
                                {o.AdmitionId}
                                <small>
                                  {o.PatientName ?? '-'}
                                  {o.PhoneNo ? ` · ${o.PhoneNo}` : ''}
                                  {o.Bed ? ` · Bed ${o.Bed}` : ''}
                                </small>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="otb-label" htmlFor="otb-date">
                        Bill Date
                      </label>
                      <input
                        id="otb-date"
                        type="date"
                        className="otb-input-field"
                        value={form.BillDate}
                        disabled={readOnly}
                        onChange={(e) => {
                          // Moving the date in or out of a package window changes
                          // whether the covered charges are billable.
                          const v = e.target.value
                          setForm((prev) => {
                            const next = { ...prev, BillDate: v }
                            return isOtPackageActive(admission, v)
                              ? zeroPackagedAmounts(next)
                              : next
                          })
                        }}
                      />
                    </div>
                    <div>
                      <label className="otb-label" htmlFor="otb-patient">
                        Patient Name
                      </label>
                      <input
                        id="otb-patient"
                        className="otb-input-field"
                        value={form.PatientName}
                        disabled={readOnly}
                        onChange={(e) => setField('PatientName', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="otb-label" htmlFor="otb-phone">
                        Mobile
                      </label>
                      <input
                        id="otb-phone"
                        className="otb-input-field"
                        value={form.Phone}
                        disabled={readOnly}
                        onChange={(e) => setField('Phone', e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* ---- doctors ---- */}
                <div className="otb-section-card">
                  <h2 className="otb-section-title">Doctors</h2>
                  <div className="otb-grid otb-grid-2 otb-row-gap">
                    <div className="otb-grid otb-grid-3">
                      <div>
                        <label className="otb-label" htmlFor="otb-anes-doc">
                          Anesthesia Doctor
                        </label>
                        <select
                          id="otb-anes-doc"
                          className="otb-input-field"
                          value={form.AnesthesiaDocId}
                          disabled={readOnly}
                          onChange={(e) => setField('AnesthesiaDocId', e.target.value)}
                        >
                          <option value="">Select</option>
                          {doctors.map((d) => (
                            <option key={String(d.DoctorId)} value={String(d.DoctorId)}>
                              {String(d.Doctor)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="otb-label" htmlFor="otb-antes">
                          Anesthesia Type
                        </label>
                        <input
                          id="otb-antes"
                          className="otb-input-field"
                          placeholder="e.g. GA / SA"
                          list="otb-antes-list"
                          value={form.anttype}
                          disabled={readOnly}
                          onChange={(e) => setField('anttype', e.target.value)}
                        />
                        {/* Legacy anesthesia types (parity with OTBillingIpd.jsx) - free text still allowed. */}
                        <datalist id="otb-antes-list">
                          {['SA', 'GA', 'LA', 'TIVA', 'BRACHIAL', 'WRIST', 'BLOCK', 'SADDLE'].map((t) => (
                            <option key={t} value={t} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="otb-label" htmlFor="otb-anes-amt">
                          Amount
                        </label>
                        <input
                          id="otb-anes-amt"
                          type="number"
                          className="otb-input-field"
                          value={form.AnesthesiaAmt}
                          disabled={readOnly}
                          onChange={(e) => setField('AnesthesiaAmt', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="otb-grid otb-grid-3">
                      <div>
                        <label className="otb-label" htmlFor="otb-sur-doc">
                          Surgeon Doctor
                        </label>
                        <select
                          id="otb-sur-doc"
                          className="otb-input-field"
                          value={form.SergonDocId}
                          disabled={readOnly}
                          onChange={(e) => setField('SergonDocId', e.target.value)}
                        >
                          <option value="">Select</option>
                          {doctors.map((d) => (
                            <option key={String(d.DoctorId)} value={String(d.DoctorId)}>
                              {String(d.Doctor)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="otb-label" htmlFor="otb-sur-amt">
                          Amount
                        </label>
                        <input
                          id="otb-sur-amt"
                          type="number"
                          className="otb-input-field"
                          value={form.SergonDocAmt}
                          disabled={readOnly}
                          onChange={(e) => setField('SergonDocAmt', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="otb-grid otb-grid-3">
                      <div>
                        <label className="otb-label" htmlFor="otb-care-doc">
                          Under Care Doctor
                        </label>
                        <select
                          id="otb-care-doc"
                          className="otb-input-field"
                          value={form.OthersDocId}
                          disabled={readOnly}
                          onChange={(e) => setField('OthersDocId', e.target.value)}
                        >
                          <option value="">Select</option>
                          {doctors.map((d) => (
                            <option key={String(d.DoctorId)} value={String(d.DoctorId)}>
                              {String(d.Doctor)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="otb-label" htmlFor="otb-care-amt">
                          Amount
                        </label>
                        <input
                          id="otb-care-amt"
                          type="number"
                          className="otb-input-field"
                          value={form.OthersDocAmt}
                          disabled={readOnly}
                          onChange={(e) => setField('OthersDocAmt', e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* ---- OT allocation ---- */}
                <div className="otb-section-card">
                  <h2 className="otb-section-title">OT Allocation</h2>
                  <div className="otb-grid otb-grid-4 otb-row-gap">
                    <div>
                      <label className="otb-label" htmlFor="otb-room">
                        OT Room
                      </label>
                      <select
                        id="otb-room"
                        className="otb-input-field"
                        value={form.OTId}
                        disabled={readOnly}
                        onChange={(e) => setField('OTId', e.target.value)}
                      >
                        <option value="">Select</option>
                        {otMasters.map((m) => (
                          <option key={String(m.OtMasterId)} value={String(m.OtMasterId)}>
                            {String(m.OtMaster)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="otb-label" htmlFor="otb-slot">
                        OT Slot
                      </label>
                      <select
                        id="otb-slot"
                        className="otb-input-field"
                        value={form.OTSlotId}
                        disabled={readOnly}
                        onChange={(e) => setField('OTSlotId', e.target.value)}
                      >
                        <option value="">Select</option>
                        {otSlots
                          .filter(
                            (s) => !form.OTId || String(s.OtMasterId ?? '') === form.OTId
                          )
                          .map((s) => (
                            <option key={String(s.OTSlotId)} value={String(s.OTSlotId)}>
                              {String(s.OTSlot)}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="otb-label" htmlFor="otb-type">
                        OT Type
                      </label>
                      <select
                        id="otb-type"
                        className="otb-input-field"
                        value={form.OtTypeId}
                        disabled={readOnly}
                        onChange={(e) => {
                          const id = e.target.value
                          const found = otTypes.find((t) => String(t.OtTypeId) === id)
                          setForm((prev) => ({
                            ...prev,
                            OtTypeId: id,
                            OTType: found ? String(found.OtType ?? '') : '',
                          }))
                        }}
                      >
                        <option value="">Select</option>
                        {otTypes.map((t) => (
                          <option key={String(t.OtTypeId)} value={String(t.OtTypeId)}>
                            {String(t.OtType)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="otb-label" htmlFor="otb-ot-amt">
                        OT Charge
                      </label>
                      <input
                        id="otb-ot-amt"
                        type="number"
                        className="otb-input-field"
                        value={form.OTAmt}
                        disabled={readOnly}
                        onChange={(e) => setField('OTAmt', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="otb-label" htmlFor="otb-hr">
                        Hours
                      </label>
                      <input
                        id="otb-hr"
                        type="number"
                        className="otb-input-field"
                        value={form.OTHr}
                        disabled={readOnly}
                        onChange={(e) => setField('OTHr', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="otb-label" htmlFor="otb-min">
                        Minutes
                      </label>
                      <input
                        id="otb-min"
                        type="number"
                        className="otb-input-field"
                        value={form.OTMinit}
                        disabled={readOnly}
                        onChange={(e) => setField('OTMinit', e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                  </>
                )}

                {/* ================= step 2: money ================= */}
                {step === 2 && (
                  <>
                {/* ---- charge items ---- */}
                <div className="otb-section-card">
                  <h2 className="otb-section-title otb-section-title-split">
                    Charge Items
                    {!readOnly && (
                      <button type="button" className="otb-btn otb-btn-secondary" onClick={addCharge}>
                        <Plus size={15} /> Add Item
                      </button>
                    )}
                  </h2>

                  <div style={{ overflowX: 'auto' }}>
                    <table className="otb-charge-table">
                      <thead>
                        <tr>
                        <th style={{ width: '30%' }}>Item</th>
                        <th style={{ width: '10%' }}>Unit</th>
                        <th style={{ width: '15%', textAlign: 'right' }}>Rate</th>
                        <th style={{ width: '10%', textAlign: 'center' }}>Qty</th>
                        <th style={{ width: '11%', textAlign: 'right' }}>Amount</th>
                          <th style={{ width: '10%', textAlign: 'center' }}>Package</th>
                          <th style={{ width: '6%' }} />
                        </tr>
                      </thead>
                      <tbody>
                        {items.length === 0 && (
                          <tr>
                            <td colSpan={7} className="otb-empty">
                              No charge items yet.
                            </td>
                          </tr>
                        )}
                        {items.map((row, i) => (
                          <tr key={i}>
                            <td>
                              <select
                                className="otb-input-field otb-input-sm"
                                aria-label={`Charge item ${i + 1}`}
                                value={row.OtItemId}
                                disabled={readOnly}
                                onChange={(e) => updateCharge(i, 'OtItemId', e.target.value)}
                              >
                                <option value="">Select item</option>
                                {otItems.map((it) => (
                                  <option key={String(it.OtItemId)} value={String(it.OtItemId)}>
                                    {String(it.OtItem)}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td style={{ color: '#94a3b8' }}>{row.Unit || '-'}</td>
                            <td>
                              <input
                                type="number"
                                className="otb-input-field otb-input-sm"
                                aria-label={`Rate ${i + 1}`}
                                style={{ textAlign: 'right' }}
                                value={row.Rate}
                                disabled={readOnly}
                                onChange={(e) => updateCharge(i, 'Rate', e.target.value)}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                className="otb-input-field otb-input-sm"
                                aria-label={`Quantity ${i + 1}`}
                                style={{ textAlign: 'center' }}
                                value={row.Qty}
                                disabled={readOnly}
                                onChange={(e) => updateCharge(i, 'Qty', e.target.value)}
                              />
                            </td>
                            <td
                              className="otb-badge-amount"
                              style={{ textAlign: 'right', display: 'block' }}
                            >
                              ₹ {money(row.Amount)}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                className="otb-switch"
                                aria-label={`Included in package, item ${i + 1}`}
                                checked={row.Package === 'Y'}
                                disabled={readOnly}
                                onChange={(e) => updateCharge(i, 'Package', e.target.checked ? 'Y' : 'N')}
                              />
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              {!readOnly && (
                                <button
                                  type="button"
                                  className="otb-action-pill delete"
                                  aria-label={`Remove item ${i + 1}`}
                                  onClick={() => removeCharge(i)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* ---- summary ----
                    The "Summary" heading, its hairline rule and the wrapping
                    `.otb-section-card` were all removed. With the title gone the
                    card was a bordered box around another bordered box, and the
                    receipt panel is self-describing, so the outer layer only
                    cost a border and 32px of padding. The panel is now the
                    card. The running total also shows in the fixed footer. */}
                <div className="otb-receipt-panel">
                    <div>
                      <div className="otb-grid otb-grid-2 otb-row-gap">
                        <div>
                          <label className="otb-label" htmlFor="otb-service">
                            Service Charge
                          </label>
                          <input
                            id="otb-service"
                            type="number"
                            className="otb-input-field"
                            value={form.ServiceCharge}
                            disabled={readOnly}
                            onChange={(e) => setField('ServiceCharge', e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="otb-label" htmlFor="otb-remarks">
                            Remarks
                          </label>
                          <input
                            id="otb-remarks"
                            className="otb-input-field"
                            value={form.Remarks}
                            disabled={readOnly}
                            onChange={(e) => setField('Remarks', e.target.value)}
                          />
                        </div>
                      </div>
                      <div style={{ marginTop: 16, fontSize: '0.82rem', color: '#94a3b8' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Charge items</span>
                          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                            ₹ {money(itemTotal)}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Doctors &amp; OT</span>
                          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                            ₹{' '}
                            {money(
                              num(form.AnesthesiaAmt) +
                                num(form.SergonDocAmt) +
                                num(form.OthersDocAmt) +
                                num(form.OTAmt)
                            )}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Service charge</span>
                          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                            ₹ {money(form.ServiceCharge)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="otb-digital-total">
                      <div className="otb-digital-total-label">Total Amount</div>
                      <div className="otb-digital-total-val">₹ {money(grandTotal)}</div>
                    </div>
                  </div>
                  </>
                )}
              </div>
            )}
          </div>

            {/*
              The action bar is a real footer of the dialog, not a child of the
              scrolling body. It used to be `position: sticky` inside the summary
              card, which only worked because that card happened to be last; with
              the form split in two there is no single card that is, and a
              sticky element needs a scrollport taller than itself to pin at all.
              As a flex child of `.otb-drawer` it is simply always visible, and
              the running total can live in the middle of it.
            */}
            <div className="otb-drawer-footer">
              <div className="otb-action-bar">
                <div className="otb-action-bar-left">
                  {step === 2 && (
                    <button
                      type="button"
                      className="otb-btn otb-btn-secondary"
                      onClick={() => goStep(1)}
                      disabled={saving}
                    >
                      <ChevronLeft size={15} />
                      Back
                    </button>
                  )}
                  <button
                    type="button"
                    className="otb-btn otb-btn-secondary"
                    onClick={closeDrawer}
                    disabled={saving}
                  >
                    Close
                  </button>
                </div>

                {step === 2 && (
                  <div className="otb-footer-total">
                    <span className="otb-footer-total-label">Total</span>
                    <span className="otb-footer-total-val">₹ {money(grandTotal)}</span>
                  </div>
                )}

                <div className="otb-action-bar-right">
                  {step === 1 ? (
                    <button type="button" className="otb-btn otb-btn-primary" onClick={() => goStep(2)}>
                      Next: Charges &amp; Total
                      <ChevronRight size={15} />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="otb-btn otb-btn-pdf"
                        onClick={() => void downloadPdf()}
                        disabled={pdfBusy !== null}
                      >
                        {pdfBusy === 'pdf' ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <Download size={15} />
                        )}
                        Download PDF
                      </button>
                      <button
                        type="button"
                        className="otb-btn otb-btn-print"
                        onClick={() => void printPdf()}
                        disabled={pdfBusy !== null}
                      >
                        {pdfBusy === 'print' ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <Printer size={15} />
                        )}
                        Print
                      </button>
                      {drawer.billId && (
                        <button
                          type="button"
                          className="otb-btn otb-btn-whatsapp"
                          onClick={() => void sendWhatsApp()}
                          disabled={sendingWa}
                        >
                          {sendingWa ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <MessageCircle size={15} />
                          )}
                          WhatsApp
                        </button>
                      )}
                      {drawer.mode !== 'view' && (
                        <button
                          type="button"
                          className="otb-btn otb-btn-save"
                          onClick={() => void save()}
                          disabled={saving}
                        >
                          {saving ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <CheckCircle2 size={15} />
                          )}
                          Save Invoice
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ---------------- delete confirm ---------------- */}
      {confirm && (
        <div
          className="otb-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => !deleting && setConfirm(null)}
        >
          <div className="otb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="otb-modal-header">Delete OT Invoice</div>
            <div className="otb-modal-body">
              <span className="otb-modal-icon">
                <Trash2 size={26} />
              </span>
              <p style={{ marginTop: 0 }}>
                Delete invoice <strong>{confirm.label}</strong>? This also removes its charge
                items and cannot be undone.
              </p>
              <div className="otb-modal-actions">
                <button
                  type="button"
                  className="otb-btn otb-btn-secondary"
                  onClick={() => setConfirm(null)}
                  disabled={deleting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="otb-btn otb-btn-primary"
                  style={{ background: 'linear-gradient(135deg,#ef4444,#dc2626)' }}
                  onClick={() => void doDelete()}
                  disabled={deleting}
                >
                  {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- toasts ---------------- */}
      {toasts.length > 0 && (
        <div className="otb-toast-stack" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`otb-toast ${t.kind}`}>
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
