'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import {
  Search,
  Plus,
  Eye,
  PencilLine,
  Trash2,
  Dna,
  SlidersHorizontal,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Upload,
  FlaskConical,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

/**
 * Ported from the legacy `pages/bireswar_pages/outdoor/IVF/IVFBIODATAMASTER.jsx`.
 *
 * The legacy screen was 1036 lines of Bootstrap + a right-hand drawer. The
 * layout, columns, categories and field set are reproduced here in this app's
 * house style (Tailwind, lucide icons, right-side modal), and the parts that
 * never worked against the legacy Express router are implemented for real.
 * Everything below is a deliberate deviation:
 *
 * 1. Search, advanced search and pagination did nothing. The router answered
 *    with a bare `SELECT * FROM ivfbiodata` and ignored `page`, `limit`,
 *    `search` and all four filters, so the controls were decorative. They are
 *    now server-side and real.
 * 2. Delete 404'd - the router has no DELETE route at all. Added.
 * 3. Edit silently did nothing. The page PUT to `/ivf/ivf-biodata/${IVFNo}`
 *    while the router matched `WHERE IVFId = ?`, so every update touched zero
 *    rows and still returned success. Both now key on `IVFId`, and the row
 *    count is checked so a miss is a 404.
 * 4. The Registration No field was disabled while editing, so the value the
 *    page keyed on could never be corrected. It is now editable, and the API
 *    rejects a duplicate within the tenant.
 * 5. The Date input had no `name` attribute, so it was never submitted and
 *    `IVFDate` was always stamped server-side. It is wired up now.
 * 6. Photos had nowhere to go. The form sent `husbandPhoto`/`wifePhoto` as
 *    FormData while the router read `HusbandPhoto`/`WifePhoto` from a JSON
 *    body, and the table had neither column. Migration 0006 added the columns;
 *    uploads are stored outside `public/` and served through an authenticated,
 *    tenant-checked route. An edit with no new file keeps the stored photo.
 * 7. The leading checkbox column is kept for layout parity but is disabled:
 *    legacy had no bulk handler, and a checkbox that selects nothing is worse
 *    than no checkbox.
 * 8. The "Blood Test Results" panel is still the hard-coded placeholder from
 *    legacy. `ivfbloodtesthdr` / `ivfbloodtestdtl` do join to `IVFId`, but
 *    neither carries a `hospital_id`, so reading them would expose one
 *    hospital's results to another. It needs its own tenancy migration first.
 */

type IvfRow = {
  IVFId: string
  IVFNo: string | null
  IVFDate: string | null
  Type: string | null
  Name: string | null
  Age: number | null
  Add1: string | null
  Complexion: string | null
  EyeColour: string | null
  BloodGroup: string | null
  Height: string | null
  Weight: string | null
  Occupation: string | null
  PhoneNo: string | null
  WName: string | null
  WAge: number | null
  WAdd1: string | null
  WComplexion: string | null
  WEyeColour: string | null
  WBloodGroup: string | null
  WHeight: string | null
  WWeight: string | null
  WOccupation: string | null
  WPhoneNo: string | null
  HusbandName: string | null
  AgentName: string | null
  HusbandPhoto: string | null
  WifePhoto: string | null
}

const CATEGORIES = ['PATIENT', 'SURROGACY', 'EGG DONOR', 'SPERM DONOR'] as const
const PAGE_SIZE = 10

const EMPTY_FORM = {
  IVFNo: '',
  Type: 'PATIENT',
  IVFDate: new Date().toISOString().slice(0, 10),
  Name: '',
  Age: '',
  Add1: '',
  Complexion: '',
  EyeColour: '',
  BloodGroup: '',
  Height: '',
  Weight: '',
  Occupation: '',
  PhoneNo: '',
  WName: '',
  WAge: '',
  WAdd1: '',
  WComplexion: '',
  WEyeColour: '',
  WBloodGroup: '',
  WHeight: '',
  WWeight: '',
  WOccupation: '',
  WPhoneNo: '',
  HusbandName: '',
  AgentName: '',
}

type FormState = typeof EMPTY_FORM

type IvfFilters = {
  ivfNo: string
  name: string
  phoneNo: string
  bloodGroup: string
}

type IvfQuery = { search: string; filters: IvfFilters }

const EMPTY_FILTERS: IvfFilters = { ivfNo: '', name: '', phoneNo: '', bloodGroup: '' }
const DEFAULT_QUERY: IvfQuery = { search: '', filters: EMPTY_FILTERS }

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))

function formFromRow(row: IvfRow): FormState {
  return {
    IVFNo: str(row.IVFNo),
    Type: str(row.Type) || 'PATIENT',
    IVFDate: row.IVFDate ? String(row.IVFDate).slice(0, 10) : new Date().toISOString().slice(0, 10),
    Name: str(row.Name),
    Age: str(row.Age),
    Add1: str(row.Add1),
    Complexion: str(row.Complexion),
    EyeColour: str(row.EyeColour),
    BloodGroup: str(row.BloodGroup),
    Height: str(row.Height),
    Weight: str(row.Weight),
    Occupation: str(row.Occupation),
    PhoneNo: str(row.PhoneNo),
    WName: str(row.WName),
    WAge: str(row.WAge),
    WAdd1: str(row.WAdd1),
    WComplexion: str(row.WComplexion),
    WEyeColour: str(row.WEyeColour),
    WBloodGroup: str(row.WBloodGroup),
    WHeight: str(row.WHeight),
    WWeight: str(row.WWeight),
    WOccupation: str(row.WOccupation),
    WPhoneNo: str(row.WPhoneNo),
    HusbandName: str(row.HusbandName),
    AgentName: str(row.AgentName),
  }
}

const photoUrl = (name: string | null) =>
  name ? `/api/ivf/ivf-biodata/photo/${encodeURIComponent(name)}` : null

/** The list shows the wife for a PATIENT row and the subject for a donor. */
function displayName(row: IvfRow) {
  return (row.Type === 'PATIENT' ? row.WName : row.Name) || '—'
}
function displayAge(row: IvfRow) {
  const age = row.Type === 'PATIENT' ? row.WAge : row.Age
  return age === null || age === undefined ? '—' : String(age)
}
function displayPhone(row: IvfRow) {
  return (row.Type === 'PATIENT' ? row.WPhoneNo : row.PhoneNo) || '—'
}
function displayBloodGroup(row: IvfRow) {
  return (row.Type === 'PATIENT' ? row.WBloodGroup : row.BloodGroup) || '—'
}

export default function IvfBiodataMasterPage() {
  const [rows, setRows] = useState<IvfRow[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [search, setSearch] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [filters, setFilters] = useState({ ivfNo: '', name: '', phoneNo: '', bloodGroup: '' })

  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState<'add' | 'edit' | 'view'>('add')
  const [selected, setSelected] = useState<IvfRow | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [photos, setPhotos] = useState<{ husband: File | null; wife: File | null }>({
    husband: null,
    wife: null,
  })
  const [previews, setPreviews] = useState<{ husband: string | null; wife: string | null }>({
    husband: null,
    wife: null,
  })
  const [saving, setSaving] = useState(false)
  const previewUrls = useRef<string[]>([])
  // Guards against a slow earlier request overwriting a newer result set.
  const requestId = useRef(0)

  /**
   * The applied query is separate from the input state on purpose: typing only
   * edits the inputs, and the list refetches when Search (or Clear) is pressed.
   * Deriving the request from the live inputs instead would refetch on every
   * keystroke and make Clear search re-send the query it was clearing.
   */
  const [applied, setApplied] = useState<IvfQuery>(DEFAULT_QUERY)

  /** Builds the query. A non-empty general search replaces the filters, as in legacy. */
  const buildQuery = useCallback((targetPage: number, q: IvfQuery) => {
    const p = new URLSearchParams({ page: String(targetPage), limit: String(PAGE_SIZE) })
    if (q.search.trim()) {
      p.set('search', q.search.trim())
    } else {
      for (const [key, value] of Object.entries(q.filters)) {
        if (value.trim()) p.set(key, value.trim())
      }
    }
    return p.toString()
  }, [])

  const load = useCallback(
    async (targetPage: number, q: IvfQuery) => {
      const ticket = ++requestId.current
      setLoading(true)
      setError('')
      try {
        const res = await fetch(`/api/ivf/ivf-biodata?${buildQuery(targetPage, q)}`).then((r) => r.json())
        // A slower earlier request must not overwrite a newer result set.
        if (ticket !== requestId.current) return
        if (!res.success) throw new Error(res.message || 'Failed to load')
        setRows(res.data || [])
        setTotal(res.pagination?.total ?? (res.data || []).length)
        setTotalPages(res.pagination?.totalPages ?? 1)
        setPage(res.pagination?.page ?? targetPage)
      } catch (e) {
        if (ticket !== requestId.current) return
        setError(e instanceof Error ? e.message : 'Failed to load')
      } finally {
        if (ticket === requestId.current) setLoading(false)
      }
    },
    [buildQuery]
  )

  useEffect(() => {
    // Initial load, once. `load` is stable, so this cannot re-run per keystroke.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(1, DEFAULT_QUERY)
  }, [load])

  // Object URLs for a freshly picked file are revoked when replaced or on unmount.
  useEffect(() => {
    const urls = previewUrls.current
    return () => {
      for (const url of urls) URL.revokeObjectURL(url)
      urls.length = 0
    }
  }, [])

  const clearPreviews = () => {
    for (const url of previewUrls.current) URL.revokeObjectURL(url)
    previewUrls.current = []
    setPreviews({ husband: null, wife: null })
  }

  const closeModal = () => {
    setShowModal(false)
    setSelected(null)
    setForm(EMPTY_FORM)
    setPhotos({ husband: null, wife: null })
    clearPreviews()
  }

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, IVFDate: new Date().toISOString().slice(0, 10) })
    setSelected(null)
    setPhotos({ husband: null, wife: null })
    clearPreviews()
    setModalType('add')
    setShowModal(true)
  }

  const openRow = (row: IvfRow, type: 'edit' | 'view') => {
    setForm(formFromRow(row))
    setSelected(row)
    setPhotos({ husband: null, wife: null })
    clearPreviews()
    setModalType(type)
    setShowModal(true)
  }

  const handleSearch = () => {
    const next = { search, filters }
    setApplied(next)
    setPage(1)
    void load(1, next)
  }

  const handleClearSearch = () => {
    setSearch('')
    setFilters(EMPTY_FILTERS)
    setApplied(DEFAULT_QUERY)
    setPage(1)
    void load(1, DEFAULT_QUERY)
  }

  const handleDelete = async (row: IvfRow) => {
    if (!await swalConfirm(`Delete IVF record ${row.IVFNo || row.IVFId}? This cannot be undone.`)) return
    setError('')
    try {
      const res = await fetch(`/api/ivf/ivf-biodata/${encodeURIComponent(row.IVFId)}`, {
        method: 'DELETE',
      }).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Delete failed')
      setNotice(`Deleted ${row.IVFNo || row.IVFId}`)
      // Stepping back a page avoids landing on an empty last page.
      const nextPage = rows.length === 1 && page > 1 ? page - 1 : page
      await load(nextPage, applied)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed')
    }
  }

  const handlePickPhoto = (kind: 'husband' | 'wife') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    setPhotos((prev) => ({ ...prev, [kind]: file }))
    if (file) {
      const url = URL.createObjectURL(file)
      previewUrls.current.push(url)
      setPreviews((prev) => ({ ...prev, [kind]: url }))
    } else {
      setPreviews((prev) => ({ ...prev, [kind]: null }))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const body = new FormData()
      for (const [key, value] of Object.entries(form)) body.append(key, value)
      if (photos.husband) body.append('husbandPhoto', photos.husband)
      if (photos.wife) body.append('wifePhoto', photos.wife)

      const url =
        modalType === 'edit' && selected
          ? `/api/ivf/ivf-biodata/${encodeURIComponent(selected.IVFId)}`
          : '/api/ivf/ivf-biodata'
      const res = await fetch(url, { method: modalType === 'edit' ? 'PUT' : 'POST', body }).then((r) =>
        r.json()
      )
      if (!res.success) throw new Error(res.message || 'Save failed')

      setNotice(modalType === 'edit' ? `Updated ${form.IVFNo}` : `Created ${form.IVFNo}`)
      closeModal()
      await load(page, applied)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const isView = modalType === 'view'
  const isPatient = form.Type === 'PATIENT'
  const disabled = isView ? true : undefined

  const pageNumbers = (() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1)
    const start = Math.max(1, Math.min(page - 3, totalPages - 6))
    return Array.from({ length: 7 }, (_, i) => start + i)
  })()

  const field = (
    label: string,
    key: keyof FormState,
    opts: { type?: string; required?: boolean } = {}
  ) => (
    <label className="block">
      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
        {label}
        {opts.required && !isView ? <span className="text-rose-500"> *</span> : null}
      </span>
      <input
        type={opts.type || 'text'}
        value={form[key]}
        onChange={(e) => setForm((s) => ({ ...s, [key]: e.target.value }))}
        disabled={disabled}
        required={opts.required}
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
      />
    </label>
  )

  const photoBox = (kind: 'husband' | 'wife', label: string, stored: string | null) => {
    const src = previews[kind] ?? photoUrl(stored)
    return (
      <div className="mb-3 text-center">
        <span className="block text-xs font-bold uppercase tracking-wide text-slate-500">
          {label}
        </span>
        <div className="mx-auto my-2 flex h-32 w-32 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={label} className="h-full w-full object-cover" />
          ) : (
            <span className="px-2 text-center text-xs text-slate-400">
              {isView ? 'No Photo' : 'No photo selected'}
            </span>
          )}
        </div>
        {!isView && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5" />
            {previews[kind] || stored ? 'Replace' : 'Select'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handlePickPhoto(kind)}
            />
          </label>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* header */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-violet-50/20 to-fuchsia-50/30 p-5 shadow-sm">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-violet-100 opacity-30 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-lg">
              <Dna className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900">IVF Biodata Master</h1>
              <p className="text-sm text-slate-500">
                Outdoor — IVF, surrogacy and donor records • {total} total
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              <SlidersHorizontal className="h-4 w-4" />
              {showAdvanced ? 'Hide' : 'Show'} Advanced Search
            </button>
            {!showAdvanced && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearch()
                  }}
                  placeholder="Search IVF No or Name..."
                  className="w-56 rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
                />
              </div>
            )}
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Add New
            </button>
          </div>
        </div>
      </div>

      {/* advanced search */}
      {showAdvanced && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ['ivfNo', 'IVF No'],
                ['name', 'Name'],
                ['phoneNo', 'Phone No'],
                ['bloodGroup', 'Blood Group'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  {label}
                </span>
                <input
                  value={filters[key]}
                  onChange={(e) => setFilters((f) => ({ ...f, [key]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearch()
                  }}
                  placeholder={`Enter ${label}`}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
                />
              </label>
            ))}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              onClick={handleSearch}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700"
            >
              Search
            </button>
            <button
              onClick={handleClearSearch}
              className="rounded-xl border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-violet-50/20 text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">
                  <input
                    type="checkbox"
                    disabled
                    title="Bulk selection is not available"
                    className="h-4 w-4 cursor-not-allowed"
                  />
                </th>
                <th className="px-4 py-3 text-center">Action</th>
                <th className="px-4 py-3">IVF No</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Name (Wife/Donor)</th>
                <th className="px-4 py-3">Age (Wife/Donor)</th>
                <th className="px-4 py-3">Husband Name</th>
                <th className="px-4 py-3">Phone No</th>
                <th className="px-4 py-3">Blood Group</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                    No IVF Biodata records found.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.IVFId} className="border-b border-slate-100 hover:bg-violet-50/30">
                    <td className="px-4 py-2">
                      <input type="checkbox" disabled className="h-4 w-4 cursor-not-allowed" />
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => openRow(row, 'view')}
                          title="View"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-600"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => openRow(row, 'edit')}
                          title="Edit"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <PencilLine className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(row)}
                          title="Delete"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-2 font-mono text-xs font-bold text-slate-900">
                      {row.IVFNo || '—'}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                          row.Type === 'PATIENT'
                            ? 'bg-sky-100 text-sky-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {row.Type || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-2 font-medium text-slate-900">{displayName(row)}</td>
                    <td className="px-4 py-2 text-slate-600">{displayAge(row)}</td>
                    <td className="px-4 py-2 text-slate-600">
                      {row.HusbandName || (row.Type === 'PATIENT' ? row.Name : 'N/A') || '—'}
                    </td>
                    <td className="px-4 py-2 text-slate-600">{displayPhone(row)}</td>
                    <td className="px-4 py-2 text-slate-600">{displayBloodGroup(row)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
            <span className="text-xs text-slate-500">
              Page {page} of {totalPages} • {total} record{total === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-1">
              {(
                [
                  ['«', 1, page === 1],
                  ['‹', page - 1, page === 1],
                ] as const
              ).map(([label, target, off]) => (
                <button
                  key={label}
                  onClick={() => void load(target, applied)}
                  disabled={off}
                  aria-label={label === '«' ? 'First page' : 'Previous page'}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-600 disabled:opacity-40"
                >
                  {label === '«' ? <ChevronsLeft className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                </button>
              ))}
              {pageNumbers.map((n) => (
                <button
                  key={n}
                  onClick={() => void load(n, applied)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold ${
                    n === page ? 'bg-violet-600 text-white' : 'border border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {n}
                </button>
              ))}
              {(
                [
                  ['›', page + 1, page === totalPages],
                  ['»', totalPages, page === totalPages],
                ] as const
              ).map(([label, target, off]) => (
                <button
                  key={label}
                  onClick={() => void load(target, applied)}
                  disabled={off}
                  aria-label={label === '»' ? 'Last page' : 'Next page'}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-600 disabled:opacity-40"
                >
                  {label === '»' ? <ChevronsRight className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* right-side modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-violet-900 to-fuchsia-800 px-6 py-4 text-white">
              <h3 className="text-lg font-black">
                {modalType === 'add'
                  ? 'Add New Biodata'
                  : `${modalType === 'edit' ? 'Edit' : 'View'} Biodata (${selected?.IVFNo || selected?.IVFId})`}
              </h3>
              {saving && <Loader2 className="h-5 w-5 animate-spin" />}
            </div>

            <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
              {/* category + registration + date */}
              <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Category
                  </span>
                  <select
                    value={form.Type}
                    onChange={(e) => setForm((s) => ({ ...s, Type: e.target.value }))}
                    disabled={disabled}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                {field('Registration No', 'IVFNo', { required: true })}
                <div className="sm:col-span-2">{field('Date', 'IVFDate', { type: 'date' })}</div>
              </div>

              {isPatient ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200">
                    <div className="rounded-t-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2.5 text-center text-sm font-black text-white">
                      HUSBAND
                    </div>
                    <div className="space-y-3 p-4">
                      {photoBox('husband', 'Husband Photo', selected?.HusbandPhoto ?? null)}
                      {field('Husband Name', 'Name', { required: true })}
                      {field('Husband Age', 'Age', { type: 'number' })}
                      {field('Husband Address', 'Add1')}
                      {field('Complexion', 'Complexion')}
                      {field('Eye Colour', 'EyeColour')}
                      {field('Blood Group', 'BloodGroup')}
                      {field('Height', 'Height')}
                      {field('Weight', 'Weight')}
                      {field('Occupation', 'Occupation')}
                      {field('Phone No', 'PhoneNo')}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200">
                    <div className="rounded-t-xl bg-gradient-to-r from-pink-500 to-rose-600 px-4 py-2.5 text-center text-sm font-black text-white">
                      WIFE
                    </div>
                    <div className="space-y-3 p-4">
                      {photoBox('wife', 'Wife Photo', selected?.WifePhoto ?? null)}
                      {field('Wife Name', 'WName', { required: true })}
                      {field('Wife Age', 'WAge', { type: 'number' })}
                      {field('Wife Address', 'WAdd1')}
                      {field('Wife Complexion', 'WComplexion')}
                      {field('Wife Eye Colour', 'WEyeColour')}
                      {field('Wife Blood Group', 'WBloodGroup')}
                      {field('Wife Height', 'WHeight')}
                      {field('Wife Weight', 'WWeight')}
                      {field('Wife Occupation', 'WOccupation')}
                      {field('Wife Phone No', 'WPhoneNo')}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 p-4">
                    <h4 className="mb-3 text-center text-sm font-black text-violet-700">
                      {form.Type} Biodata
                    </h4>
                    {photoBox('husband', `${form.Type} Photo`, selected?.HusbandPhoto ?? null)}
                    <div className="space-y-3">
                      {field(`${form.Type} Name`, 'Name', { required: true })}
                      {field('Age', 'Age', { type: 'number' })}
                      {field('Husband / Partner Name', 'HusbandName')}
                      {field('Address', 'Add1')}
                      {field('Phone No', 'PhoneNo')}
                      {field('Blood Group', 'BloodGroup')}
                      {field('Eye Colour', 'EyeColour')}
                      {field('Height', 'Height')}
                      {field('Weight', 'Weight')}
                      {field('Occupation', 'Occupation')}
                    </div>
                    <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
                      {field('Agent Name', 'AgentName')}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200">
                    <div className="grid grid-cols-2 gap-2 rounded-t-xl bg-gradient-to-r from-cyan-600 to-teal-600 px-4 py-2.5 text-sm font-black text-white">
                      <span>Blood Test Name</span>
                      <span>Result</span>
                    </div>
                    <div className="flex min-h-40 flex-col items-center justify-center gap-2 p-4 text-center text-xs text-slate-400">
                      <FlaskConical className="h-6 w-6" />
                      <span>Blood test results will appear here.</span>
                      <span className="text-slate-300">
                        Not wired up: the blood test tables have no tenant column, so
                        reading them would leak results between hospitals.
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold"
                >
                  Cancel
                </button>
                {!isView && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : modalType === 'edit' ? 'Update' : 'Save'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
