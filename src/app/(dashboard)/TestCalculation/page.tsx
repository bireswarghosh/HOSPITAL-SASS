'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Ban,
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Droplets,
  Eye,
  FlaskConical,
  HelpCircle,
  History,
  Info,
  Loader2,
  MessageCircle,
  Moon,
  Phone,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  TriangleAlert,
  User,
  X,
} from 'lucide-react'
import { prepFor, prepSummary } from '@/lib/test-prep'
import { whyFor } from '@/lib/test-why'

type Option = { TestId: number; Test: string; Rate: number | null; SubDepartmentId: number | null }

/** A test the user has actually added to the estimate. */
type Item = { key: string; testId: number; label: string; rate: number | null }

type HistoryRow = {
  estimateId: number
  estimateNo: string
  patientName: string
  patientPhone: string
  total: number
  lineCount: number
  createdAt: string
}
type EstimateDetail = HistoryRow & {
  lines: { slNo: number; testName: string; whyReason: string | null; rate: number | null }[]
}

/** Monotonic counter for React keys only. NEVER use this in a DOM `id` or
 *  `aria-*` value: this module is evaluated independently on the server and on
 *  the client, so the two counters can disagree and produce a hydration
 *  mismatch. DOM ids come from useId() instead. */
let itemSeq = 0
const newItem = (o: Option): Item => ({
  key: `i${++itemSeq}`,
  testId: o.TestId,
  label: o.Test,
  rate: o.Rate,
})

const MAX_ITEMS = 100
const HISTORY_PAGE = 20
const money = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const digits = (s: string) => s.replace(/\D/g, '')

/** `2026-09-26T10:04:00.000Z` -> `26 Sep 2026, 3:34 pm`, computed after mount
 *  so the server and client markup agree (toLocaleString on a bare Date is
 *  timezone-dependent and would otherwise trip a hydration mismatch). */
const prettyDate = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

type Tab = 'estimate' | 'history'

export default function TestCalculationPage() {
  const [tab, setTab] = useState<Tab>('estimate')
  const [items, setItems] = useState<Item[]>([])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState<'pdf' | 'wa' | 'save' | null>(null)

  // Hydration-safe ids for the single header combobox.
  const uid = useId()
  const listboxId = `${uid}-listbox`
  const optionId = (oi: number) => `${uid}-opt-${oi}`

  // ---- Header test search (one combobox for the whole estimate) -----------
  const [term, setTerm] = useState('')
  const [options, setOptions] = useState<Option[]>([])
  const [picked, setPicked] = useState<Option | null>(null)
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [active, setActive] = useState(-1)
  const [rect, setRect] = useState<DOMRect | null>(null)

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const histTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listOpen = open && options.length > 0

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      if (histTimer.current) clearTimeout(histTimer.current)
    },
    []
  )

  // The list is portalled to <body> with position:fixed, so re-measure it
  // whenever the page scrolls or the window resizes while it is open.
  useEffect(() => {
    if (!listOpen) return
    const remeasure = () => {
      const el = inputRef.current
      if (el) setRect(el.getBoundingClientRect())
    }
    window.addEventListener('scroll', remeasure, true)
    window.addEventListener('resize', remeasure)
    return () => {
      window.removeEventListener('scroll', remeasure, true)
      window.removeEventListener('resize', remeasure)
    }
  }, [listOpen])

  const runSearch = useCallback(async (value: string) => {
    setSearching(true)
    setOpen(true)
    setRect(inputRef.current?.getBoundingClientRect() ?? null)
    try {
      const res = await fetch(`/api/test-calculation/search?test=${encodeURIComponent(value)}`)
      const json = await res.json()
      if (!json.success) {
        setError(json.message || 'Search failed')
        setOptions([])
        setSearching(false)
        return
      }
      setError(null)
      setOptions(json.data ?? [])
      setActive(-1)
      setSearching(false)
      setOpen(true)
      setRect(inputRef.current?.getBoundingClientRect() ?? null)
    } catch {
      setError('Search failed')
      setOptions([])
      setSearching(false)
    }
  }, [])

  const onType = (value: string) => {
    // Typing invalidates the staged pick, otherwise Add would append a test the
    // user can no longer see.
    setTerm(value)
    setPicked(null)
    setOpen(true)
    setActive(-1)
    setRect(inputRef.current?.getBoundingClientRect() ?? null)
    if (timer.current) clearTimeout(timer.current)
    const q = value.trim()
    if (!q) {
      setOptions([])
      setSearching(false)
      return
    }
    timer.current = setTimeout(() => void runSearch(q), 250)
  }

  const usedIds = useMemo(() => new Set(items.map((i) => i.testId)), [items])

  const commit = (opt: Option) => {
    if (usedIds.has(opt.TestId)) {
      setError(`"${opt.Test.trim()}" is already in this estimate`)
      return
    }
    if (items.length >= MAX_ITEMS) {
      setError(`An estimate can hold at most ${MAX_ITEMS} tests`)
      return
    }
    setError(null)
    setItems((prev) => [...prev, newItem(opt)])
    setTerm('')
    setOptions([])
    setPicked(null)
    setOpen(false)
    setActive(-1)
    setRect(null)
    // Keep the caret in the search box so the next test can be typed straight away.
    inputRef.current?.focus()
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!listOpen && term.trim()) void runSearch(term.trim())
      else setActive(Math.min(options.length - 1, active + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(Math.max(0, active - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const target = listOpen && active >= 0 ? options[active] : picked
      if (target) commit(target)
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
      setRect(null)
    }
  }

  const removeItem = (key: string) => {
    setError(null)
    setItems((prev) => prev.filter((i) => i.key !== key))
  }

  // Sum in paise so 0.1 + 0.2 does not render as 0.30000000000000004.
  const total = useMemo(
    () => items.reduce((sum, i) => sum + Math.round((i.rate ?? 0) * 100), 0) / 100,
    [items]
  )
  const noRate = items.filter((i) => i.rate === null)
  const fastingCount = items.filter((i) => prepFor(i.label).fasting === 'required').length
  const testIds = useMemo(() => items.map((i) => i.testId), [items])
  const canExport = items.length > 0

  // A saved name + number is what makes a history row identifiable, so both are
  // required for Save and for WhatsApp. The PDF is happy with a dash.
  const savedName = name.trim()
  const savedPhone = digits(phone)
  const phoneProblem =
    !savedPhone || savedPhone.length < 10 || savedPhone.length > 15
      ? 'Enter a valid WhatsApp number (10 to 15 digits, with country code).'
      : null

  const filenameFrom = (res: Response, fallback: string) => {
    const cd = res.headers.get('Content-Disposition') ?? ''
    const m = /filename="?([^";]+)"?/.exec(cd)
    return m ? m[1] : fallback
  }

  const postJson = async (url: string, body: unknown) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const j = await res.json().catch(() => null)
    if (!res.ok || !j?.success) {
      throw new Error(j?.message ?? `Request failed (HTTP ${res.status})`)
    }
    return j.data
  }

  const downloadPdf = async () => {
    if (!canExport || busy) return
    setBusy('pdf')
    setError(null)
    setNotice(null)
    try {
      const res = await fetch('/api/test-calculation/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patientName: savedName, patientPhone: savedPhone, testIds }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => null)
        throw new Error(j?.message ?? `Could not build the PDF (HTTP ${res.status})`)
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filenameFrom(res, 'test-estimate.pdf')
      document.body.appendChild(a)
      a.click()
      a.remove()
      // Revoke on the next tick so Safari has time to start the download.
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setNotice('PDF downloaded.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const saveEstimate = async () => {
    if (!canExport || busy) return
    if (!savedName) {
      setError('Enter the patient name before saving.')
      return
    }
    if (phoneProblem) {
      setError(phoneProblem)
      return
    }
    setBusy('save')
    setError(null)
    setNotice(null)
    try {
      const data = await postJson('/api/test-estimate/save', {
        patientName: savedName,
        patientPhone: savedPhone,
        testIds,
      })
      setNotice(`Saved as ${data.estimateNo}. Find it under the History tab.`)
      // Keep the tab badge and list honest if History happens to be open.
      if (tab === 'history') void loadHistory(histQ, 0)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const sendWhatsApp = async () => {
    if (!canExport || busy) return
    if (!savedName) {
      setError('Enter the patient name before sending on WhatsApp.')
      return
    }
    if (phoneProblem) {
      setError(phoneProblem)
      return
    }
    setBusy('wa')
    setError(null)
    setNotice(null)
    try {
      await postJson('/api/test-calculation/whatsapp', {
        patientName: savedName,
        patientPhone: savedPhone,
        testIds,
      })
      setNotice(`Estimate sent on WhatsApp to ${savedName}.`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  // ---- History tab -------------------------------------------------------
  const [histRows, setHistRows] = useState<HistoryRow[]>([])
  const [histTotal, setHistTotal] = useState(0)
  const [histOffset, setHistOffset] = useState(0)
  const [histQ, setHistQ] = useState('')
  const [histLoading, setHistLoading] = useState(false)
  const [detail, setDetail] = useState<EstimateDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // History is loaded by the handlers that reveal or change it (tab switch,
  // search, paging, refresh, save) rather than by an effect, so no render is
  // triggered from an effect body.
  const loadHistory = useCallback(async (q: string, offset: number) => {
    setHistLoading(true)
    try {
      const res = await fetch(
        `/api/test-estimate/history?limit=${HISTORY_PAGE}&offset=${offset}${
          q ? `&q=${encodeURIComponent(q)}` : ''
        }`
      )
      const j = await res.json().catch(() => null)
      if (!res.ok || !j?.success) {
        setError(j?.message ?? 'Could not load history')
        return
      }
      setError(null)
      setHistRows(j.data ?? [])
      setHistTotal(j.meta?.total ?? 0)
    } catch {
      setError('Could not load history')
    } finally {
      setHistLoading(false)
    }
  }, [])

  // Load on first reveal of the tab and after every save, so a freshly saved
  // estimate is already there when the user switches over.
  const selectTab = (next: Tab) => {
    setTab(next)
    if (next === 'history') void loadHistory(histQ, histOffset)
  }

  const goToPage = (offset: number) => {
    setHistOffset(offset)
    void loadHistory(histQ, offset)
  }

  const refreshHistory = () => void loadHistory(histQ, histOffset)

  const onSearchHistory = (value: string) => {
    setHistQ(value)
    setHistOffset(0)
    if (histTimer.current) clearTimeout(histTimer.current)
    histTimer.current = setTimeout(() => void loadHistory(value, 0), 300)
  }

  const openDetail = async (estimateId: number) => {
    setDetailLoading(true)
    try {
      const res = await fetch(`/api/test-estimate/${estimateId}`)
      const j = await res.json().catch(() => null)
      if (!res.ok || !j?.success) {
        setError(j?.message ?? 'Could not load that estimate')
        return
      }
      setDetail(j.data)
    } catch {
      setError('Could not load that estimate')
    } finally {
      setDetailLoading(false)
    }
  }

  // Print is a separate, read-only rendering of the same items, so the printed
  // page never shows inputs, spinners or the portalled dropdown.
  const printRows = useMemo(
    () => items.map((i) => ({ label: i.label, rate: i.rate, why: whyFor(i.label), prep: prepFor(i.label) })),
    [items]
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ---- Header: title, tabs, patient details, and the single test search ---- */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-cyan-100/70 blur-2xl" />
        <div className="relative flex flex-wrap items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-lg">
            <Calculator className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black tracking-tight">Test Estimate Calculation</h1>
            <p className="text-xs text-slate-500">
              {items.length} test{items.length === 1 ? '' : 's'} in this estimate
              {fastingCount > 0 && (
                <span className="ml-2 inline-flex items-center gap-1 font-semibold text-amber-600">
                  <Moon className="h-3 w-3" />
                  {fastingCount} need{fastingCount === 1 ? 's' : ''} fasting
                </span>
              )}
            </p>
          </div>

          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1" role="tablist" aria-label="Estimate views">
            <button
              role="tab"
              aria-selected={tab === 'estimate'}
              onClick={() => selectTab('estimate')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                tab === 'estimate' ? 'bg-white text-cyan-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Calculator className="h-3.5 w-3.5" /> Estimate
            </button>
            <button
              role="tab"
              aria-selected={tab === 'history'}
              onClick={() => selectTab('history')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                tab === 'history' ? 'bg-white text-cyan-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <History className="h-3.5 w-3.5" /> History
              {histTotal > 0 && (
                <span className="rounded-full bg-cyan-100 px-1.5 text-[10px] font-black text-cyan-700">{histTotal}</span>
              )}
            </button>
          </div>
        </div>

        {tab === 'estimate' && (
          <div className="relative mt-3 space-y-2.5">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-600">
                  <User className="h-3.5 w-3.5" /> Patient name
                  <span className="text-red-500">*</span>
                </span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  maxLength={80}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"
                />
              </label>
              <label className="block">
                <span className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-600">
                  <Phone className="h-3.5 w-3.5" /> WhatsApp number
                  <span className="text-red-500">*</span>
                </span>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  inputMode="numeric"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"
                />
              </label>
            </div>

            {/* One search box for the whole estimate. Pick a test, then Add. */}
            <div className="flex items-end gap-2">
              <div className="relative min-w-0 flex-1">
                <span className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-600">
                  <Search className="h-3.5 w-3.5" /> Search test
                </span>
                <div className="relative">
                  {searching ? (
                    <Loader2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-cyan-500" />
                  ) : (
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  )}
                  <input
                    ref={inputRef}
                    value={term}
                    onChange={(e) => onType(e.target.value)}
                    onKeyDown={onKeyDown}
                    onFocus={() => {
                      if (term.trim()) {
                        setOpen(true)
                        setRect(inputRef.current?.getBoundingClientRect() ?? null)
                      }
                    }}
                    onBlur={() => setTimeout(() => setOpen(false), 150)}
                    placeholder="Type a test name, then press Add..."
                    aria-label="Search test to add"
                    role="combobox"
                    aria-expanded={listOpen}
                    aria-autocomplete="list"
                    aria-controls={listboxId}
                    aria-activedescendant={listOpen && active >= 0 ? optionId(active) : undefined}
                    autoComplete="off"
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"
                  />
                </div>
              </div>
              <button
                onClick={() => picked && commit(picked)}
                disabled={!picked}
                className="inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-cyan-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <Plus className="h-4 w-4" /> Add
              </button>
            </div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
              {picked ? (
                <span className="font-semibold text-cyan-700">
                  Selected: {picked.Test}
                  {picked.Rate != null ? ` - Rs. ${money(picked.Rate)}` : ' - no rate set'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Ban className="h-3 w-3" /> Pick a test from the list, then press Add. Each test can be added only once.
                </span>
              )}
            </p>
          </div>
        )}
      </div>

      {tab === 'history' ? (
        /* ---- History tab: every saved estimate for this hospital ---- */
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={histQ}
                  onChange={(e) => onSearchHistory(e.target.value)}
                  placeholder="Search by patient name, number or estimate no..."
                  aria-label="Search saved estimates"
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"
                />
              </div>
              <button
                onClick={refreshHistory}
                className="inline-flex h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                {histLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Refresh
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Estimate No</th>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Number</th>
                    <th className="w-[90px] px-4 py-3 text-center">Tests</th>
                    <th className="w-[130px] px-4 py-3 text-right">Total (Rs.)</th>
                    <th className="w-[110px] px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {histRows.map((r) => (
                    <tr key={r.estimateId} className="border-b border-slate-100 align-top last:border-0 hover:bg-slate-50/60">
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500" suppressHydrationWarning>
                        {prettyDate(r.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-bold text-cyan-700">{r.estimateNo}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-700">{r.patientName}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-600">{r.patientPhone}</td>
                      <td className="px-4 py-2.5 text-center font-mono text-slate-600">{r.lineCount}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-700">{money(r.total)}</td>
                      <td className="px-4 py-2.5 text-center">
                        <button
                          onClick={() => void openDetail(r.estimateId)}
                          disabled={detailLoading}
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-600 bg-white px-2.5 py-1 text-xs font-bold text-cyan-700 hover:bg-cyan-50 disabled:opacity-50"
                        >
                          <Eye className="h-3 w-3" /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!histLoading && histRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-400">
                        {histQ
                          ? 'No saved estimate matches that search.'
                          : 'No estimates saved yet. Fill the Estimate tab and press Save.'}
                      </td>
                    </tr>
                  )}
                  {histLoading && histRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-400">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-cyan-500" />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {histTotal > HISTORY_PAGE && (
              <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
                <span>
                  Showing {histOffset + 1}-{Math.min(histOffset + HISTORY_PAGE, histTotal)} of {histTotal}
                </span>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => goToPage(Math.max(0, histOffset - HISTORY_PAGE))}
                    disabled={histOffset === 0}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <button
                    onClick={() => goToPage(histOffset + HISTORY_PAGE)}
                    disabled={histOffset + HISTORY_PAGE >= histTotal}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ---- Estimate tab: the table of added tests ---- */
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <th className="w-[70px] px-4 py-3 text-center">Sl No</th>
                    <th className="px-4 py-3">Test Name</th>
                    <th className="w-[250px] px-4 py-3">
                      <span className="inline-flex items-center gap-1">
                        <HelpCircle className="h-3.5 w-3.5 text-cyan-600" /> Why To Do
                      </span>
                    </th>
                    <th className="w-[290px] px-4 py-3">Patient Preparation</th>
                    <th className="w-[130px] px-4 py-3 text-right">Rate (Rs.)</th>
                    <th className="w-[110px] px-4 py-3 text-center print:hidden">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, i) => {
                    const prep = prepFor(item.label)
                    const why = whyFor(item.label)
                    return (
                      <tr key={item.key} className="border-b border-slate-100 align-top last:border-0">
                        <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-400">{i + 1}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">{item.label}</td>
                        <td className="px-4 py-2.5">
                          <div>
                            <p className="text-xs font-bold leading-snug text-slate-700">{why.reason}</p>
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{why.detail}</p>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                                  prep.fasting === 'required'
                                    ? 'bg-amber-100 text-amber-700'
                                    : prep.fasting === 'conditional'
                                      ? 'bg-violet-100 text-violet-700'
                                      : 'bg-emerald-100 text-emerald-700'
                                }`}
                              >
                                {prep.fasting === 'required' ? (
                                  <Moon className="h-3 w-3" />
                                ) : prep.fasting === 'conditional' ? (
                                  <Info className="h-3 w-3" />
                                ) : (
                                  <Check className="h-3 w-3" />
                                )}
                                {prepSummary(prep)}
                              </span>
                              {prep.fasting === 'required' && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700">
                                  <Droplets className="h-3 w-3" /> water only
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] leading-snug text-slate-500">{prep.drink}</p>
                            {prep.steps.length > 0 && (
                              <details className="text-[11px] leading-snug text-slate-500">
                                <summary className="cursor-pointer font-semibold text-cyan-700 hover:underline">
                                  Full instructions
                                </summary>
                                <ul className="mt-1 list-inside list-disc space-y-0.5">
                                  {prep.steps.map((st) => (
                                    <li key={st}>{st}</li>
                                  ))}
                                </ul>
                              </details>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-700">
                          {item.rate != null ? (
                            money(item.rate)
                          ) : (
                            <span className="font-sans text-xs font-semibold text-amber-600">no rate set</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <button
                            onClick={() => removeItem(item.key)}
                            title="Remove"
                            aria-label={`Remove ${item.label}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"
                          >
                            <Trash2 className="h-3 w-3" /> Remove
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-16 text-center">
                        <FlaskConical className="mx-auto h-8 w-8 text-slate-200" />
                        <p className="mt-2 text-sm font-semibold text-slate-400">No tests added yet</p>
                        <p className="text-xs text-slate-400">
                          Search for a test above and press Add to start the estimate.
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <FlaskConical className="h-4 w-4 text-cyan-600" /> Total Payable
                </span>
                <span className="font-mono text-2xl font-black text-cyan-700">Rs. {money(total)}</span>
              </div>
              {fastingCount > 0 && (
                <p className="mt-2 flex items-start gap-1 border-t border-slate-100 pt-2 text-[11px] text-amber-600">
                  <Moon className="mt-px h-3 w-3 shrink-0" />
                  {fastingCount} of these tests need fasting. Only plain water until the sample.
                </p>
              )}
              {noRate.length > 0 && (
                <p className="mt-2 flex items-start gap-1 border-t border-slate-100 pt-2 text-[11px] text-amber-600">
                  <TriangleAlert className="mt-px h-3 w-3 shrink-0" />
                  {noRate.length} selected test{noRate.length === 1 ? '' : 's'} ha{noRate.length === 1 ? 's' : 've'} no
                  rate set and contribute nothing to this total.
                </p>
              )}
              {items.length === 0 && <p className="mt-2 text-[11px] text-slate-400">Add at least one test to estimate.</p>}

              <div className="mt-3 grid grid-cols-4 gap-2 print:hidden">
                <button
                  onClick={() => window.print()}
                  disabled={!canExport}
                  title="Print"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                <button
                  onClick={downloadPdf}
                  disabled={!canExport || busy !== null}
                  title="Download PDF"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-600 bg-white px-2 py-2 text-xs font-bold text-cyan-700 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy === 'pdf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  PDF
                </button>
                <button
                  onClick={sendWhatsApp}
                  disabled={!canExport || busy !== null}
                  title="Send on WhatsApp"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-2 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy === 'wa' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />}
                  WhatsApp
                </button>
                <button
                  onClick={saveEstimate}
                  disabled={!canExport || busy !== null}
                  title="Save to history"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-700 px-2 py-2 text-xs font-bold text-white hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save
                </button>
              </div>
              {notice && (
                <p className="mt-2 flex items-start gap-1 border-t border-slate-100 pt-2 text-[11px] text-emerald-600">
                  <Check className="mt-px h-3 w-3 shrink-0" />
                  {notice}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Portalled to <body> so no scroll container can clip the list.
          A list only becomes open from a click or keystroke, never during SSR. */}
      {tab === 'estimate' &&
        listOpen &&
        rect &&
        createPortal(
          <ul
            id={listboxId}
            role="listbox"
            aria-label="Test matches"
            style={{
              position: 'fixed',
              left: rect.left,
              top: rect.bottom + 4,
              width: Math.max(rect.width, 300),
              zIndex: 9999,
              // Portalled to <body>, so it does NOT inherit Shell's
              // `text-slate-900`. globals.css gives body the dark-mode
              // foreground (#ededed), which would be white text on this white
              // panel, so the colours are pinned here.
              backgroundColor: '#ffffff',
              color: '#0f172a',
            }}
            className="max-h-60 overflow-auto rounded-lg border border-slate-300 py-1 shadow-2xl"
          >
            {options.map((opt, oi) => {
              const taken = usedIds.has(opt.TestId)
              const isPicked = picked?.TestId === opt.TestId
              return (
                <li key={opt.TestId} role="option" aria-selected={oi === active} aria-disabled={taken}>
                  <button
                    id={optionId(oi)}
                    type="button"
                    disabled={taken}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setPicked(opt)
                      setActive(oi)
                      setOpen(false)
                    }}
                    style={{
                      backgroundColor: taken
                        ? '#f8fafc'
                        : isPicked
                          ? '#ecfeff'
                          : oi === active
                            ? '#eff6ff'
                            : 'transparent',
                      color: taken ? '#94a3b8' : '#0f172a',
                    }}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {taken ? (
                        <Check className="h-3 w-3 shrink-0 text-emerald-500" />
                      ) : isPicked ? (
                        <Check className="h-3 w-3 shrink-0 text-cyan-600" />
                      ) : null}
                      <span className="truncate">{opt.Test}</span>
                      {taken && <span className="shrink-0 text-[10px] font-bold uppercase">added</span>}
                    </span>
                    <span className="shrink-0 font-mono text-xs" style={{ color: taken ? '#94a3b8' : '#475569' }}>
                      {opt.Rate != null ? money(opt.Rate) : 'no rate'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>,
          document.body
        )}

      {/* ---- View a saved estimate (read-only) ---- */}
      {detail && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/50 p-4 print:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDetail(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-title"
            className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
              <div>
                <h2 id="detail-title" className="text-base font-black text-slate-800">
                  {detail.estimateNo}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {detail.patientName} &middot; {detail.patientPhone} &middot;{' '}
                  <span suppressHydrationWarning>{prettyDate(detail.createdAt)}</span>
                </p>
              </div>
              <button
                onClick={() => setDetail(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="w-[50px] px-2 py-2 text-center">Sl</th>
                    <th className="px-2 py-2">Test</th>
                    <th className="px-2 py-2">Why To Do</th>
                    <th className="w-[110px] px-2 py-2 text-right">Rate (Rs.)</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.lines.map((l) => (
                    <tr key={l.slNo} className="border-b border-slate-100 align-top">
                      <td className="px-2 py-2 text-center font-mono text-slate-400">{l.slNo}</td>
                      <td className="px-2 py-2 font-semibold text-slate-700">{l.testName}</td>
                      <td className="px-2 py-2 text-[11px] text-slate-500">{l.whyReason ?? '-'}</td>
                      <td className="px-2 py-2 text-right font-mono text-slate-700">
                        {l.rate == null ? '-' : money(l.rate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200">
                    <td colSpan={3} className="px-2 py-2 text-right text-xs font-bold uppercase text-slate-500">
                      Total
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-base font-black text-cyan-700">
                      {money(detail.total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="flex justify-end border-t border-slate-100 p-4">
              <button
                onClick={() => setDetail(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---- Print-only rendering: the interactive table above is hidden by the
          print stylesheet, so what comes out of the printer is a clean
          read-only estimate with the same Why To Do and preparation notes. ---- */}
      <div className="print-only">
        <h1 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>Lords Health Care</h1>
        <p style={{ fontSize: 12, margin: '2px 0 0' }}>Diagnostic Test Estimate</p>
        <p style={{ fontSize: 10, margin: '2px 0 0' }}>
          {savedName ? `Patient: ${savedName}` : 'Patient: -'}
          {savedPhone ? `  |  Phone: ${savedPhone}` : ''}
        </p>
        <p style={{ fontSize: 10, margin: '2px 0 10px' }} suppressHydrationWarning>
          Printed {new Date().toLocaleString('en-IN')}
        </p>
        <table className="print-table">
          <thead>
            <tr>
              <th style={{ width: 28 }}>Sl</th>
              <th>Test</th>
              <th style={{ width: 170 }}>Why To Do</th>
              <th style={{ width: 150 }}>Preparation</th>
              <th style={{ width: 70, textAlign: 'right' }}>Rate (Rs.)</th>
            </tr>
          </thead>
          <tbody>
            {printRows.map((r, i) => (
              <tr key={`${r.label}-${i}`}>
                <td style={{ textAlign: 'center' }}>{i + 1}</td>
                <td>{r.label || '-'}</td>
                <td>
                  <strong>{r.why.reason}</strong>
                  <br />
                  {r.why.detail}
                </td>
                <td>
                  {prepSummary(r.prep)}
                  {r.prep.drink ? ` - ${r.prep.drink}` : ''}
                </td>
                <td style={{ textAlign: 'right' }}>{r.rate == null ? '-' : money(r.rate)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4} style={{ textAlign: 'right' }}>
                <strong>Estimated Total</strong>
              </td>
              <td style={{ textAlign: 'right' }}>
                <strong>{money(total)}</strong>
              </td>
            </tr>
          </tfoot>
        </table>
        {fastingCount > 0 && (
          <p style={{ fontSize: 10, marginTop: 8 }}>
            {fastingCount} of these tests require fasting. Only plain water until the sample is drawn.
          </p>
        )}
        <p style={{ fontSize: 9, marginTop: 10, fontStyle: 'italic' }}>
          This is an estimate of test charges only and is not a bill or a diagnosis. Preparation notes are
          general guidance; follow your doctor&apos;s instructions.
        </p>
      </div>

      {/* Scoped to this page: hides the app chrome and the editing UI when
          printing, and shows the read-only estimate above. The shell's <main>
          has no positioned ancestor, so the absolutely positioned report lands
          at the top-left of the printed page. */}
      <style>{`
        .print-only { display: none; }
        @media print {
          @page { margin: 14mm; }
          body * { visibility: hidden !important; }
          .print-only, .print-only * { visibility: visible !important; }
          .print-only {
            display: block !important;
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            color: #000;
            background: #fff;
          }
          .print-table { width: 100%; border-collapse: collapse; font-size: 10px; }
          .print-table th, .print-table td {
            border: 1px solid #999;
            padding: 4px 5px;
            text-align: left;
            vertical-align: top;
          }
          .print-table th { background: #eee; font-size: 9px; text-transform: uppercase; }
          .print-table tr { break-inside: avoid; page-break-inside: avoid; }
          .print-table tfoot td { font-weight: 700; background: #f4f4f4; }
        }
      `}</style>
    </div>
  )
}
