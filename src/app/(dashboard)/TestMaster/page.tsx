'use client'

import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Beaker,
  Eye,
  FileCode2,
  Loader2,
  FlaskConical,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import {
  BOTTOM_FLAGS,
  DESC_FORMATS,
  FLAG_FIELDS,
  INTERPRETATION_MAX,
  METHOD_MAX,
  RATE_FIELDS,
  REPORTING_NAME_MAX,
  TEST_CODE_MAX,
  TEST_NAME_MAX,
  TOP_FLAGS,
  defaultTestPageSize,
  emptyTestMasterForm,
  formatRate,
  toTestMasterForm,
  type FlagFieldKey,
  type RateFieldKey,
  type SampleTypeOption,
  type SubDepartmentRow,
  type TestMasterForm,
  type TestMasterRow,
} from '@/lib/test-master-types'

type Status = 'active' | 'inactive'
type Filters = { status: Status; term: string; sub: string; page: number; size: number }
type Counts = { active: number; inactive: number; all: number }
type Toast = { kind: 'ok' | 'error'; text: string } | null

/**
 * Builds the Google OAuth callback toast from the server-provided search params.
 * Using the prop rather than `window.location` matters: `window` differs between
 * the server render and hydration, which React reports as a mismatch.
 */
const googleCallbackToast = (sp: Record<string, string | string[] | undefined>): Toast => {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const google = first(sp.google)
  if (!google) return null
  const message = first(sp.message)
  return {
    kind: google === 'connected' ? 'ok' : 'error',
    text: message || (google === 'connected' ? 'Google account connected' : 'Google connection failed'),
  }
}

const EMPTY_COUNTS: Counts = { active: 0, inactive: 0, all: 0 }
const nf = (n: number) => n.toLocaleString('en-IN')

const PAGE_SIZES = [20, 50, 100]

const numberOrNull = (raw: string): number | null => {
  if (!raw.trim()) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

function Field({
  label,
  required,
  hint,
  counter,
  span,
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  counter?: string
  span?: string
  children: React.ReactNode
}) {
  return (
    <label className={`block min-w-0 ${span ?? ''}`}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">
          {label}
          {required && <span className="ml-0.5 text-red-500">*</span>}
        </span>
        {(counter || hint) && (
          <span className="shrink-0 text-[10px] font-medium text-slate-400">{counter ?? hint}</span>
        )}
      </span>
      <div className="mt-1">{children}</div>
    </label>
  )
}

const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-500'

const dash = (v: unknown) => (v === null || v === undefined || v === '' ? '-' : String(v))

function Panel({ title, cols, children }: { title: string; cols: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-700">{title}</h4>
      <div className={`grid gap-x-5 gap-y-2 ${cols}`}>{children}</div>
    </section>
  )
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value) : ''
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="truncate text-[13px] font-semibold text-slate-800" title={text || undefined}>
        {value}
      </div>
    </div>
  )
}

function Check({
  label,
  on,
  onChange,
}: {
  label: string
  on: boolean
  onChange: (v: number) => void
}) {
  return (
    <label
      className={`flex cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
        on
          ? 'border-cyan-400 bg-cyan-50 text-cyan-800'
          : 'border-slate-300 bg-white text-slate-500 hover:bg-slate-50'
      }`}
    >
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => onChange(e.target.checked ? 1 : 0)}
        className="h-3.5 w-3.5 accent-cyan-600"
      />
      {label}
    </label>
  )
}

function FlagChip({ label, on }: { label: string; on: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
        on ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-emerald-500' : 'bg-slate-300'}`} />
      {label}
    </span>
  )
}

export default function TestMasterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [tests, setTests] = useState<TestMasterRow[]>([])
  const [subDepartments, setSubDepartments] = useState<SubDepartmentRow[]>([])
  const [sampleTypes, setSampleTypes] = useState<SampleTypeOption[]>([])
  const [filters, setFilters] = useState<Filters>({
    status: 'active',
    term: '',
    sub: '',
    page: 1,
    size: defaultTestPageSize(),
  })
  const [searchTerm, setSearchTerm] = useState('')
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState<Counts>(EMPTY_COUNTS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  // resolved from the RSC payload, so the server render and hydration agree
  const initialSearchParams = use(searchParams)
  const [toast, setToast] = useState<Toast>(() => googleCallbackToast(initialSearchParams))
  const [showModal, setShowModal] = useState(false)
  const [viewOnly, setViewOnly] = useState(false)
  const [editing, setEditing] = useState<TestMasterRow | null>(null)
  const [archiving, setArchiving] = useState<TestMasterRow | null>(null)
  const [form, setForm] = useState<TestMasterForm>(emptyTestMasterForm())
  const [formError, setFormError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [openingDocId, setOpeningDocId] = useState<number | null>(null)
  // docs opened in this session, so their edits can be pulled back in
  const openedDocs = useRef<Map<number, string>>(new Map())
  const [syncedNames, setSyncedNames] = useState<Record<number, string>>({})

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const drag = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null)
  const [offset, setOffset] = useState({ x: 0, y: 0 })

  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
  }, [])

  // scrub the OAuth callback params from the URL so a refresh does not re-toast
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (!params.get('google')) return
    params.delete('google')
    params.delete('message')
    const qs = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''))
  }, [])

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    drag.current = { startX: e.clientX, startY: e.clientY, originX: offset.x, originY: offset.y }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    setOffset({ x: d.originX + (e.clientX - d.startX), y: d.originY + (e.clientY - d.startY) })
  }

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }

  const recentre = () => {
    drag.current = null
    setOffset({ x: 0, y: 0 })
  }

  const closeModal = useCallback(() => {
    recentre()
    setShowModal(false)
  }, [])

  const applyFilter = useCallback(<K extends keyof Omit<Filters, 'page'>>(key: K, value: Filters[K]) => {
    setLoading(true)
    setFilters((f) => ({ ...f, [key]: value, page: 1 }))
  }, [])

  const changePage = useCallback((page: number) => {
    setLoading(true)
    setFilters((f) => ({ ...f, page }))
  }, [])

  const handleSearch = useCallback(
    (value: string) => {
      setSearchTerm(value)
      if (searchTimer.current) clearTimeout(searchTimer.current)
      searchTimer.current = setTimeout(() => applyFilter('term', value.trim()), 300)
    },
    [applyFilter]
  )

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        const r = await fetch('/api/tests/lookups', { signal: ctrl.signal }).then((x) => x.json())
        if (!r.success) throw new Error(r.error || r.message || 'Failed to fetch lookups')
        setSubDepartments(r.subDepartments ?? [])
        setSampleTypes(r.sampleTypes ?? [])
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setToast({ kind: 'error', text: (e as Error).message })
      }
    })()
    return () => ctrl.abort()
  }, [])

  const loadTests = useCallback(
    async (target: Filters, signal?: AbortSignal) => {
      const qs = new URLSearchParams({ page: String(target.page), limit: String(target.size) })
      qs.set('status', target.status)
      if (target.term) qs.set('test', target.term)
      if (target.sub) qs.set('subDepartmentId', target.sub)
      const r = await fetch(`/api/tests?${qs.toString()}`, { signal }).then((x) => x.json())
      if (!r.success) throw new Error(r.error || r.message || 'Failed to fetch tests')
      return r as {
        data?: TestMasterRow[]
        pagination?: { total: number; totalPages: number }
        counts?: Counts
      }
    },
    []
  )

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        const r = await loadTests(filters, ctrl.signal)
        setTotal(r.pagination?.total ?? 0)
        setTotalPages(Math.max(1, r.pagination?.totalPages ?? 1))
        setCounts(r.counts ?? EMPTY_COUNTS)
        setTests(r.data ?? [])
        setLoading(false)
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
        setToast({ kind: 'error', text: (e as Error).message })
        setLoading(false)
      }
    })()
    return () => ctrl.abort()
  }, [filters, loadTests, reloadToken])

  const refresh = useCallback(() => {
    setLoading(true)
    setReloadToken((t) => t + 1)
  }, [])

  const reload = useCallback(() => {
    refresh()
    setToast(null)
  }, [refresh])

  const subName = useCallback(
    (id: number | null | undefined) => {
      if (id === null || id === undefined) return '-'
      const sd = subDepartments.find((s) => s.SubDepartmentId === id)
      if (!sd) return `#${id}`
      return sd.Department ? `${sd.Department} / ${sd.SubDepartment}` : (sd.SubDepartment ?? `#${id}`)
    },
    [subDepartments]
  )

  /**
   * The name shown for a row's Google Doc. `file_name` is the legacy uploaded
   * source file and is empty on most rows, so fall back to the title the Doc
   * route uses: "<Test> Template".
   */
  const docName = useCallback((row: TestMasterRow) => {
    const legacy = row.file_name?.trim()
    if (legacy) return legacy
    if (row.google_doc_id) return `${row.Test?.trim() || `Test ${row.TestId}`} Template`
    return ''
  }, [])

  const sdName = useCallback(
    (id: number | null | undefined) => {
      if (id === null || id === undefined) return ''
      return subDepartments.find((s) => s.SubDepartmentId === id)?.SubDepartment ?? ''
    },
    [subDepartments]
  )

  const deptName = useCallback(
    (id: number | null | undefined) => {
      if (id === null || id === undefined) return ''
      return subDepartments.find((s) => s.SubDepartmentId === id)?.Department ?? ''
    },
    [subDepartments]
  )

  const grouped = useMemo(() => {
    const map = new Map<string, SubDepartmentRow[]>()
    for (const sd of subDepartments) {
      const key = sd.Department ?? 'Unassigned'
      const list = map.get(key) ?? []
      list.push(sd)
      map.set(key, list)
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [subDepartments])

  const openAdd = () => {
    recentre()
    setEditing(null)
    setViewOnly(false)
    setForm(emptyTestMasterForm())
    setFormError(null)
    setToast(null)
    setShowModal(true)
  }

  const openEdit = (row: TestMasterRow) => {
    recentre()
    setEditing(row)
    setViewOnly(false)
    setForm(toTestMasterForm(row))
    setFormError(null)
    setToast(null)
    setShowModal(true)
  }

  const openView = (row: TestMasterRow) => {
    recentre()
    setEditing(row)
    setViewOnly(true)
    setForm(toTestMasterForm(row))
    setFormError(null)
    setToast(null)
    setShowModal(true)
  }

  const setField = <K extends keyof TestMasterForm>(key: K, value: TestMasterForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const setFlag = (key: FlagFieldKey, value: number) =>
    setForm((f) => ({ ...f, [key]: value as TestMasterForm[FlagFieldKey] }))

  const buildPayload = () => {
    const payload: Record<string, unknown> = {
      Test: form.Test.trim(),
      ReportingName: form.ReportingName.trim() || null,
      TestCode: form.TestCode.trim() || null,
      Method: form.Method.trim() || null,
      SubDepartmentId: numberOrNull(form.SubDepartmentId),
      SampleTypeId: numberOrNull(form.SampleTypeId),
      DeliveryAfter: numberOrNull(form.DeliveryAfter),
      Interpretation: form.Interpretation.trim() || null,
      NABLTag: form.NABLTag,
      Active: form.Active,
    }
    for (const { key } of RATE_FIELDS) payload[key] = numberOrNull(form[key as RateFieldKey])
    for (const { key } of FLAG_FIELDS) payload[key] = form[key as FlagFieldKey]
    return payload
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.Test.trim()) {
      setFormError('Test name is required')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const r = editing
        ? await fetch(`/api/tests/${editing.TestId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(buildPayload()),
          }).then((x) => x.json())
        : await fetch('/api/tests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(buildPayload()),
          }).then((x) => x.json())
      if (r.success) {
        closeModal()
        setToast({ kind: 'ok', text: r.message ?? (editing ? 'Test updated' : 'Test created') })
        refresh()
      } else {
        setFormError(r.error || r.message || 'Failed to save')
      }
    } catch {
      setFormError('Failed to save')
    } finally {
      setSaving(false)
    }
  }

  /**
   * Opens the real Google Docs editor. The Doc is created from the stored
   * template on first use, and remembered for every click after that.
   */
  const openInGoogleDocs = useCallback(async (row: TestMasterRow) => {
    setOpeningDocId(row.TestId)
    try {
      const res = await fetch(`/api/tests/${row.TestId}/google-doc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body?.message || `Google request failed (${res.status})`)

      const url = body.editorUrl as string | undefined
      if (!url) throw new Error('Google did not return a document link')

      openedDocs.current.set(row.TestId, row.Test || `Test ${row.TestId}`)
      // remember the link so the list can show it as connected without a reload
      setTests((prev) =>
        prev.map((r) =>
          r.TestId === row.TestId
            ? { ...r, google_doc_id: (body.docId as string) ?? r.google_doc_id }
            : r
        )
      )

      window.open(url, '_blank', 'noopener,noreferrer')
      if (body.created) {
        setToast({ kind: 'ok', text: `Google Doc created for ${row.Test || 'this test'}` })
      }
    } catch (e) {
      setToast({
        kind: 'error',
        text: e instanceof Error ? e.message : 'Could not open Google Docs',
      })
    } finally {
      setOpeningDocId(null)
    }
  }, [])

  /**
   * Pulls edits made in Google Docs back into the database. Google has no push
   * channel here, so this runs on an interval and whenever the tab regains
   * focus; the server compares the Drive version and only exports real changes.
   */
  const syncOpenedDocs = useCallback(async () => {
    const ids = Array.from(openedDocs.current.keys())
    if (!ids.length) return

    for (const testId of ids) {
      try {
        const res = await fetch(`/api/tests/${testId}/google-doc/sync`, { method: 'POST' })
        const body = await res.json().catch(() => ({}))
        if (!res.ok || !body?.changed) continue

        const name = openedDocs.current.get(testId) || `Test ${testId}`
        setSyncedNames((prev) => ({ ...prev, [testId]: name }))
        setToast({ kind: 'ok', text: `Saved your Google Docs changes for ${name}` })
        setReloadToken((n) => n + 1)
      } catch {
        // a failed poll is not worth interrupting the user over; the next one retries
      }
    }
  }, [])

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void syncOpenedDocs()
    }, 20_000)
    return () => clearInterval(timer)
  }, [syncOpenedDocs])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncOpenedDocs()
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [syncOpenedDocs])

  const toggleStatus = async (row: TestMasterRow) => {
    setSaving(true)
    try {
      const next = row.Active === 1 ? 0 : 1
      const r = await fetch(`/api/tests/${row.TestId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Active: next }),
      }).then((x) => x.json())
      if (r.success) {
        setToast({ kind: 'ok', text: r.message })
        refresh()
      } else {
        setToast({ kind: 'error', text: r.error || r.message || 'Failed to change status' })
      }
    } catch {
      setToast({ kind: 'error', text: 'Failed to change status' })
    } finally {
      setSaving(false)
    }
  }

  const handleArchive = async () => {
    if (!archiving) return
    setSaving(true)
    try {
      const r = await fetch(`/api/tests/${archiving.TestId}`, { method: 'DELETE' }).then((x) => x.json())
      if (r.success) {
        setArchiving(null)
        setToast({ kind: 'ok', text: r.message ?? 'Test archived' })
        refresh()
      } else {
        setToast({ kind: 'error', text: r.error || r.message || 'Failed to archive' })
      }
    } catch {
      setToast({ kind: 'error', text: 'Failed to archive' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}
    >
      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-semibold ${
            toast.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-red-200 bg-red-50 text-red-600'
          }`}
        >
          {toast.text}
          <button onClick={() => setToast(null)} className="rounded-lg p-1 hover:bg-black/5">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-cyan-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-lg">
              <FlaskConical className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight">Test Master</h1>
              <p className="text-xs text-slate-500">
                {loading && total === 0
                  ? 'Loading...'
                  : `${nf(counts.active)} active · ${nf(counts.inactive)} inactive · ${nf(counts.all)} total`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-xl border border-slate-300">
              {(['active', 'inactive'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => applyFilter('status', s)}
                  className={`flex items-center gap-2 px-3 py-2 text-xs font-bold capitalize ${
                    filters.status === s ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {s}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-black tabular-nums ${
                      filters.status === s ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {nf(counts[s])}
                  </span>
                </button>
              ))}
            </div>

            <select
              value={filters.sub}
              onChange={(e) => applyFilter('sub', e.target.value)}
              className="w-48 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"
            >
              <option value="">All sub-departments</option>
              {grouped.map(([dept, rows]) => (
                <optgroup key={dept} label={dept}>
                  {rows.map((sd) => (
                    <option key={sd.SubDepartmentId} value={sd.SubDepartmentId}>
                      {sd.SubDepartment ?? `#${sd.SubDepartmentId}`}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchTerm}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="Search test, code, document..."
                className="w-64 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"
              />
              {searchTerm && (
                <button
                  onClick={() => handleSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              onClick={reload}
              title="Refresh"
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
            </button>

            <button
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Add Test
            </button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <th className="w-[128px] px-4 py-3 text-center">Action</th>
                <th className="w-[70px] px-4 py-3 text-center">Sl.</th>
              <th className="px-4 py-3">Test</th>
              <th className="w-[170px] px-4 py-3">Google Doc</th>
              <th className="px-4 py-3">Reporting Name</th>
              <th className="px-4 py-3">Sub-Department</th>
                <th className="w-[90px] px-4 py-3 text-right">Rate</th>
                <th className="w-[80px] px-4 py-3 text-center">TAT</th>
                <th className="w-[110px] px-4 py-3 text-center">Description</th>
                <th className="w-[80px] px-4 py-3 text-center">NABL</th>
                <th className="w-[80px] px-4 py-3 text-center">Profile</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-slate-400">
                    <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
                  </td>
                </tr>
              ) : tests.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-slate-500">
                    {filters.term || filters.sub
                      ? 'No test matches your filters'
                      : filters.status === 'active'
                        ? 'No active tests found'
                        : 'No inactive tests found'}
                  </td>
                </tr>
              ) : (
                tests.map((row, i) => {
                  const isActive = row.Active === 1
                  return (
                    <tr key={row.TestId} className="border-b border-slate-100 hover:bg-cyan-50/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openView(row)}
                            title="View test"
                            aria-label={`View ${row.Test ?? 'test'}`}
                            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => openEdit(row)}
                            title="Edit test"
                            aria-label={`Edit ${row.Test ?? 'test'}`}
                            className="rounded-lg border border-blue-200 bg-blue-50 p-1.5 text-blue-700 transition hover:bg-blue-100"
                          >
                            <PencilLine className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => openInGoogleDocs(row)}
                            disabled={openingDocId === row.TestId}
                            title={
                              row.google_doc_id
                                ? `Open in Google Docs${row.file_name ? ` (${row.file_name})` : ''}`
                                : 'Create the Google Doc and open it'
                            }
                            aria-label={`Open in Google Docs: ${row.Test ?? 'test'}`}
                            className="rounded-lg border border-violet-200 bg-violet-50 p-1.5 text-violet-700 transition hover:bg-violet-100 disabled:opacity-60"
                          >
                            {openingDocId === row.TestId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FileCode2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            onClick={() => toggleStatus(row)}
                            disabled={saving}
                            title={isActive ? 'Deactivate test' : 'Activate test'}
                            aria-label={isActive ? `Deactivate ${row.Test ?? 'test'}` : `Activate ${row.Test ?? 'test'}`}
                            className={`rounded-lg border p-1.5 transition disabled:opacity-60 ${
                              isActive
                                ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </button>
                          {isActive && (
                            <button
                              onClick={() => setArchiving(row)}
                              title="Archive test"
                              aria-label={`Archive ${row.Test ?? 'test'}`}
                              className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 transition hover:bg-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-slate-400">
                        {row.RSlNo ?? (filters.page - 1) * filters.size + i + 1}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{row.Test || '-'}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            row.google_doc_id
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                          title={
                            row.google_doc_id
                              ? `Connected to Google Doc ${row.google_doc_id}`
                              : 'No Google Doc linked yet — open it once to create one'
                          }
                        >
                          {row.google_doc_id ? 'Connected' : 'Not connected'}
                        </span>
                        {syncedNames[row.TestId] && (
                          <span
                            className="ml-1 inline-block rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-bold text-cyan-700"
                            title="Latest Google Docs changes were saved to the database"
                          >
                            Saved
                          </span>
                        )}
                        <div
                          className="mt-1 truncate text-[11px] text-slate-500"
                          title={docName(row) || 'No file name'}
                        >
                          {docName(row) || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{row.ReportingName || '-'}</td>
                      <td className="px-4 py-3 text-slate-600">{subName(row.SubDepartmentId)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-700">
                        {formatRate(row.Rate)}
                      </td>
                      <td className="px-4 py-3 text-center text-slate-600">
                        {row.DeliveryAfter ?? '-'}
                        {row.Delivery ? ` ${row.Delivery}` : ''}
                      </td>
                      <td className="px-4 py-3 text-center text-xs text-slate-600">
                        {DESC_FORMATS.find((d) => d.value === row.DescFormat)?.label ?? row.DescFormat ?? '-'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            row.NABLTag === 1 ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {row.NABLTag === 1 ? 'Yes' : 'No'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            row.IsProfile === 1 ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {row.IsProfile === 1 ? 'Yes' : 'No'}
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>
              Page {filters.page} of {totalPages} &middot; {nf(counts[filters.status])} {filters.status} test{counts[filters.status] === 1 ? '' : 's'} shown of {nf(counts.all)}
            </span>
            <select
              value={filters.size}
              onChange={(e) => applyFilter('size', Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-cyan-400"
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n} per page
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => changePage(Math.max(1, filters.page - 1))}
              disabled={filters.page <= 1 || loading}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-bold disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => changePage(Math.min(totalPages, filters.page + 1))}
              disabled={filters.page >= totalPages || loading}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-bold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={closeModal} />
          <div
            className="relative flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
          >
            <div
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onDoubleClick={recentre}
              title="Drag to move · double-click to recentre"
              style={{ touchAction: 'none' }}
              className="flex cursor-grab select-none items-center justify-between gap-3 rounded-t-2xl bg-[#0a1735] px-5 py-3 text-white active:cursor-grabbing"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <Beaker className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-base font-black leading-tight">
                    {viewOnly ? editing?.Test || 'Test details' : editing ? 'Edit Test' : 'Add Test'}
                  </h3>
                  <p className="truncate text-[11px] font-medium text-white/60">
                    {viewOnly && editing
                      ? `Test ID ${editing.TestId} · ${subName(editing.SubDepartmentId)} · ${
                          editing.Active === 1 ? 'Active' : 'Inactive'
                        }`
                      : editing
                        ? `Test ID ${editing.TestId} · only real test-table columns are saved`
                        : 'Only real test-table columns are saved'}
                  </p>
                </div>
              </div>
              <button
                onClick={closeModal}
                aria-label="Close"
                className="shrink-0 rounded-lg p-1 text-white/70 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {viewOnly && editing ? (
              <>
                <div className="min-h-0 flex-1 space-y-3.5 overflow-hidden p-5">
                  <section>
                    <h4 className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-700">
                      Flags
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      <FlagChip label="NABL" on={editing.NABLTag === 1} />
                      {FLAG_FIELDS.map(({ key, label }) => (
                        <FlagChip key={key} label={label} on={editing[key] === 1} />
                      ))}
                      <FlagChip label="Active" on={editing.Active === 1} />
                    </div>
                  </section>

                  <Panel title="Test Details" cols="grid-cols-2 sm:grid-cols-4">
                    <Detail label="Test Name" value={dash(editing.Test)} />
                    <Detail label="Reporting Name" value={dash(editing.ReportingName)} />
                    <Detail label="Test Code" value={dash(editing.TestCode)} />
                    <Detail label="Method" value={dash(editing.Method?.trim())} />
                    <Detail label="Sub Department" value={dash(sdName(editing.SubDepartmentId))} />
                    <Detail label="Department" value={dash(deptName(editing.SubDepartmentId))} />
                    <Detail
                      label="Sample Type"
                      value={
                        sampleTypes.find((s) => s.SampleTypeId === editing.SampleTypeId)?.SampleType ?? '-'
                      }
                    />
                    <Detail label="Delivery After" value={dash(editing.DeliveryAfter)} />
                  </Panel>

                  <Panel title="Pricing" cols="grid-cols-3 sm:grid-cols-6">
                    {RATE_FIELDS.map(({ key, label }) => (
                      <Detail key={key} label={label} value={formatRate(editing[key])} />
                    ))}
                  </Panel>

                  {editing.Interpretation ? (
                    <section>
                      <h4 className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-700">
                        Interpretation
                      </h4>
                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                        <div className="max-h-28 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                          {editing.Interpretation}
                        </div>
                      </div>
                    </section>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
                  <p className="text-[11px] text-slate-500">
                    Scoped to your hospital &middot; other hospitals cannot read this test.
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={closeModal}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold hover:bg-slate-50"
                    >
                      Close
                    </button>
                    <button
                      onClick={() => {
                        setViewOnly(false)
                        setForm(toTestMasterForm(editing))
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      <PencilLine className="h-3.5 w-3.5" /> Edit this test
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <form onSubmit={handleSubmit} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                  {formError}
                </div>
              )}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      NABL Tag
                    </span>
                    {[
                      { v: 1, l: 'NABL' },
                      { v: 0, l: 'NOT NABL' },
                    ].map((o) => (
                      <label
                        key={o.v}
                        className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700"
                      >
                        <input
                          type="radio"
                          name="nablTag"
                          checked={form.NABLTag === o.v}
                          onChange={() => setField('NABLTag', o.v)}
                          className="h-3.5 w-3.5 accent-cyan-600"
                        />
                        {o.l}
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {TOP_FLAGS.map(({ key, label }) => (
                      <Check
                        key={key}
                        label={label}
                        on={form[key as FlagFieldKey] === 1}
                        onChange={(v) => setFlag(key as FlagFieldKey, v)}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-2.5">
                  <Field
                    label="Test Name"
                    required
                    span="col-span-12 sm:col-span-6 lg:col-span-4"
                    counter={`${form.Test.length}/${TEST_NAME_MAX}`}
                  >
                    <input
                      value={form.Test}
                      onChange={(e) => setField('Test', e.target.value)}
                      maxLength={TEST_NAME_MAX}
                      required
                      className={inputClass}
                    />
                  </Field>
                  <Field
                    label="Reporting Name"
                    span="col-span-12 sm:col-span-6 lg:col-span-4"
                    counter={`${form.ReportingName.length}/${REPORTING_NAME_MAX}`}
                  >
                    <input
                      value={form.ReportingName}
                      onChange={(e) => setField('ReportingName', e.target.value)}
                      maxLength={REPORTING_NAME_MAX}
                      className={inputClass}
                    />
                  </Field>
                  <Field
                    label="Test Code"
                    span="col-span-6 sm:col-span-3 lg:col-span-2"
                    counter={`${form.TestCode.length}/${TEST_CODE_MAX}`}
                  >
                    <input
                      value={form.TestCode}
                      onChange={(e) => setField('TestCode', e.target.value)}
                      maxLength={TEST_CODE_MAX}
                      className={inputClass}
                    />
                  </Field>
                  <Field
                    label="Method"
                    span="col-span-6 sm:col-span-3 lg:col-span-2"
                    counter={`${form.Method.length}/${METHOD_MAX}`}
                  >
                    <input
                      value={form.Method}
                      onChange={(e) => setField('Method', e.target.value)}
                      maxLength={METHOD_MAX}
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Sub Department" span="col-span-12 sm:col-span-6 lg:col-span-3">
                    <select
                      value={form.SubDepartmentId}
                      onChange={(e) => setField('SubDepartmentId', e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Select</option>
                      {subDepartments.map((sd) => (
                        <option key={sd.SubDepartmentId} value={sd.SubDepartmentId}>
                          {sd.SubDepartment}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Department" span="col-span-12 sm:col-span-6 lg:col-span-3">
                    <input
                      value={deptName(numberOrNull(form.SubDepartmentId))}
                      disabled
                      readOnly
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Sample Type" span="col-span-12 sm:col-span-8 lg:col-span-4">
                    <select
                      value={form.SampleTypeId}
                      onChange={(e) => setField('SampleTypeId', e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Select</option>
                      {sampleTypes.map((s) => (
                        <option key={s.SampleTypeId} value={s.SampleTypeId}>
                          {s.SampleType}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Delivery After" span="col-span-12 sm:col-span-4 lg:col-span-2">
                    <input
                      type="number"
                      value={form.DeliveryAfter}
                      onChange={(e) => setField('DeliveryAfter', e.target.value)}
                      placeholder="Days"
                      className={inputClass}
                    />
                  </Field>

                  {RATE_FIELDS.map(({ key, label }) => (
                    <Field
                      key={key}
                      label={label}
                      span="col-span-6 sm:col-span-4 lg:col-span-2"
                    >
                      <input
                        type="number"
                        value={form[key as RateFieldKey]}
                        onChange={(e) =>
                          setField(key as RateFieldKey, e.target.value as TestMasterForm[RateFieldKey])
                        }
                        className={inputClass}
                      />
                    </Field>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {BOTTOM_FLAGS.map(({ key, label }) => (
                    <Check
                      key={key}
                      label={label}
                      on={form[key as FlagFieldKey] === 1}
                      onChange={(v) => setFlag(key as FlagFieldKey, v)}
                    />
                  ))}
                </div>

                <Field
                  label="Interpretation"
                  counter={`${form.Interpretation.length}/${INTERPRETATION_MAX}`}
                >
                  <textarea
                    value={form.Interpretation}
                    onChange={(e) => setField('Interpretation', e.target.value)}
                    maxLength={INTERPRETATION_MAX}
                    rows={3}
                    className={inputClass}
                  />
                </Field>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold"
                >
                  Close
                </button>
                {!viewOnly && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : editing ? 'Update Test' : 'Save Test'}
                  </button>
                )}
              </div>
              </form>
            )}
          </div>
        </div>
      )}

      {archiving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setArchiving(null)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <h3 className="text-lg font-black text-slate-800">Archive test?</h3>
            <p className="mt-2 text-sm text-slate-500">
              &ldquo;{archiving.Test}&rdquo; will be moved to the inactive list. Saved estimates and billed
              records that already use it are kept, and you can activate it again at any time.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setArchiving(null)}
                className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleArchive}
                disabled={saving}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {saving ? 'Archiving...' : 'Archive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}