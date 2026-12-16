'use client'

/**
 * Ported from legacy `templates/DiagnosisMaster/report/DoctorList.jsx`
 * (route `/DoctorList`, permission `diagReport_doctorList`).
 *
 * Legacy shape kept: Filter Options (All Doctors / Marketing Executive Wise /
 * Category Wise), Selection Options (All / Selective), checkbox pickers for
 * executives or categories, and a Print action rendering one table per group
 * (#, Doctor Name, Phone) under the group title.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy's "All Doctors" mode printed an empty document (neither grouping
 *    branch matched). Here it prints every doctor under a single "All
 *    Doctors" group, which is the obvious intent.
 * 2. Doctors come from the tenant-scoped `/api/doctors` (now also selecting
 *    `MExecutiveId` for the executive-wise grouping). Speciality and
 *    marketing-executive masters are global tables with no `hospital_id`, so
 *    `/api/speciality` and `/api/mexecutives` serve them shared, like legacy.
 * 3. Legacy's print window pulled Bootstrap from a CDN (unstyled when
 *    offline). The print document is fully inline-styled with no external
 *    requests, and the letterhead comes from `/api/hospital-settings`.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Briefcase,
  CalendarDays,
  Inbox,
  ListChecks,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Stethoscope,
  Tags,
  Users,
  X,
} from 'lucide-react'

type Doctor = {
  DoctorId: number
  Doctor: string | null
  SpecialityId: number | null
  MExecutiveId: number | null
  Phone: string | null
  Qualification: string | null
  Status: string | null
}

type Speciality = {
  SpecialityId: number
  Speciality: string | null
}

type Executive = {
  MExecutiveId: number | null
  MExecutive: string | null
}

type FilterMode = 'allDoctors' | 'marketingExecutive' | 'categoryWise'

const DEFAULT_HOSPITAL_NAME = 'LORDS HEALTH CARE (NURSING HOME)'

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Normalised name key for duplicate detection. */
function normName(name: string | null): string {
  return (name ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
}

export default function DoctorListPage() {
  const [filterMode, setFilterMode] = useState<FilterMode>('allDoctors')
  const [selectionFilter, setSelectionFilter] = useState<'all' | 'selective'>('selective')
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [specialities, setSpecialities] = useState<Speciality[]>([])
  const [executives, setExecutives] = useState<Executive[]>([])
  const [selectedExecutives, setSelectedExecutives] = useState<number[]>([])
  const [selectedDepartments, setSelectedDepartments] = useState<number[]>([])
  const [query, setQuery] = useState('')
  const [dupOnly, setDupOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [printing, setPrinting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [docRes, spRes, exRes] = await Promise.all([
        fetch('/api/doctors?includeInactive=true'),
        fetch('/api/speciality?includeInactive=true'),
        fetch('/api/mexecutives'),
      ])
      const [docJson, spJson, exJson] = await Promise.all([docRes.json(), spRes.json(), exRes.json()])
      if (!docRes.ok || !docJson.success) throw new Error(docJson.message || 'Could not load doctors')
      if (!spRes.ok || !spJson.success) throw new Error(spJson.message || 'Could not load categories')
      if (!exRes.ok || !exJson.success) throw new Error(exJson.message || 'Could not load executives')
      setDoctors(docJson.data ?? [])
      setSpecialities(spJson.data ?? [])
      setExecutives((exJson.data ?? []).filter((e: Executive) => e.MExecutiveId !== null))
    } catch (e) {
      console.error('Error fetching doctor list:', e)
      setDoctors([])
      setError('Error fetching data from server')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const execCount = useCallback(
    (id: number) => doctors.filter((d) => d.MExecutiveId === id).length,
    [doctors]
  )
  const deptCount = useCallback(
    (id: number) => doctors.filter((d) => d.SpecialityId === id).length,
    [doctors]
  )

  const handleSelection = (type: 'all' | 'selective') => {
    setSelectionFilter(type)
    if (type === 'all') {
      setSelectedExecutives(executives.map((x) => x.MExecutiveId as number))
      setSelectedDepartments(specialities.map((x) => x.SpecialityId))
    } else {
      setSelectedExecutives([])
      setSelectedDepartments([])
    }
  }

  const toggleExecutive = (id: number) => {
    setSelectedExecutives((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }
  const toggleDepartment = (id: number) => {
    setSelectedDepartments((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const filteredExecutives = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return executives
    return executives.filter((e) => (e.MExecutive ?? '').toLowerCase().includes(q))
  }, [executives, query])

  const filteredDepartments = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return specialities
    return specialities.filter((s) => (s.Speciality ?? '').toLowerCase().includes(q))
  }, [specialities, query])

  const filteredDoctors = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return doctors
    return doctors.filter(
      (d) =>
        (d.Doctor ?? '').toLowerCase().includes(q) || (d.Phone ?? '').toLowerCase().includes(q)
    )
  }, [doctors, query])

  /** Names entered more than once (case/space-insensitive). */
  const dupGroups = useMemo(() => {
    const byName = new Map<string, Doctor[]>()
    for (const d of doctors) {
      const key = normName(d.Doctor)
      if (!key) continue
      const list = byName.get(key) ?? []
      list.push(d)
      byName.set(key, list)
    }
    return [...byName.entries()]
      .filter(([, list]) => list.length > 1)
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
  }, [doctors])

  const dupIds = useMemo(
    () => new Set(dupGroups.flatMap(([, list]) => list.map((d) => d.DoctorId))),
    [dupGroups]
  )

  const dupCountById = useMemo(() => {
    const m = new Map<number, number>()
    for (const [, list] of dupGroups) {
      for (const d of list) m.set(d.DoctorId, list.length)
    }
    return m
  }, [dupGroups])

  const displayedDoctors = dupOnly ? filteredDoctors.filter((d) => dupIds.has(d.DoctorId)) : filteredDoctors

  const groups = useMemo(() => {
    if (filterMode === 'marketingExecutive') {
      return executives
        .filter((ex) => selectedExecutives.includes(ex.MExecutiveId as number))
        .map((ex) => ({
          title: ex.MExecutive ?? '—',
          doctors: doctors.filter((d) => d.MExecutiveId === ex.MExecutiveId),
        }))
    }
    if (filterMode === 'categoryWise') {
      return specialities
        .filter((sp) => selectedDepartments.includes(sp.SpecialityId))
        .map((sp) => ({
          title: sp.Speciality ?? '—',
          doctors: doctors.filter((d) => d.SpecialityId === sp.SpecialityId),
        }))
    }
    return [{ title: 'All Doctors', doctors }]
  }, [filterMode, executives, specialities, doctors, selectedExecutives, selectedDepartments])

  const groupCount = groups.length
  const doctorCount = groups.reduce((s, g) => s + g.doctors.length, 0)
  const titleText =
    filterMode === 'marketingExecutive'
      ? 'Executive Wise Doctor List'
      : filterMode === 'categoryWise'
        ? 'Category Wise Doctor List'
        : 'All Doctors List'

  const handlePrint = async () => {
    if (groupCount === 0) {
      setError('Please select at least one group!')
      return
    }
    setPrinting(true)
    setError(null)
    try {
      let settings = {
        hospitalName: DEFAULT_HOSPITAL_NAME,
        address:
          '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.',
        phone: '8272904444 | Helpline: 7003378414 | Toll Free: 1800-309-0895',
        email: 'patientdesk@lordshealthcare.org',
        website: 'www.lordshealthcare.org',
        logoTimestamp: Date.now(),
      }
      try {
        const res = await fetch('/api/hospital-settings')
        const json = await res.json()
        if (res.ok && json?.success && json?.data) {
          settings = { ...settings, ...json.data }
        }
      } catch {
        // Fall through to the default letterhead details.
      }

      const hospitalName = settings.hospitalName || DEFAULT_HOSPITAL_NAME
      const addressHtml = escapeHtml(settings.address).replace(/\\n/g, '<br/>').replace(/\n/g, '<br/>')
      const unitLine = hospitalName.toUpperCase().includes('LORDS')
        ? '<div style="font-size: 10px; font-weight: 700; letter-spacing: 1px; margin-top: 2px; color: #64748b;">(A UNIT OF MJJ ENTERPRISES PVT. LTD.)</div>'
        : ''
      const logoUrl = `${window.location.origin}/assets/lords.png?t=${settings.logoTimestamp}`
      const headerHtml = `
          <table style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 0; font-family: 'Segoe UI', Arial, sans-serif;">
            <tr>
              <td style="width: 84px; text-align: left; vertical-align: middle; border: none; padding: 0;">
                <img src="${logoUrl}" style="width: 76px; height: auto; display: block;" alt="Logo"/>
              </td>
              <td style="text-align: center; padding: 0 12px; vertical-align: middle; border: none;">
                <div style="font-size: 22px; font-weight: 800; margin: 0; text-transform: uppercase; color: #166534; letter-spacing: 0.5px; line-height: 1.15;">${escapeHtml(hospitalName)}</div>
                ${unitLine}
                <div style="font-size: 10.5px; line-height: 1.5; margin-top: 5px; color: #475569;">
                  ${addressHtml}<br/>
                  <span>Email: ${escapeHtml(settings.email)} &nbsp;|&nbsp; Website: ${escapeHtml(settings.website)}</span><br/>
                  <span>Phone: ${escapeHtml(settings.phone)}</span>
                </div>
              </td>
              <td style="width: 200px; text-align: right; vertical-align: middle; border: none; padding: 0;">
                <div style="display: inline-block; text-align: right; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 8px 12px; font-size: 10.5px; line-height: 1.6; color: #166534;">
                  <div style="font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #16a34a; margin-bottom: 2px;">${escapeHtml(titleText)}</div>
                  <div>Generated List Based on Selection</div>
                  <div>Groups: <b>${groups.length}</b> · Doctors: <b>${doctorCount}</b></div>
                </div>
              </td>
            </tr>
          </table>
          <div style="height: 3px; border-radius: 2px; background: #16a34a; margin: 10px 0 14px 0;"></div>`

      const body = groups
        .map(
          (g) => `
          <h3>${escapeHtml(g.title)} <span class="count">${g.doctors.length}</span></h3>
          <table class="report">
            <thead>
              <tr>
                <th style="width:44px; text-align:center;">#</th>
                <th>Doctor Name</th>
                <th style="width:160px;">Phone</th>
              </tr>
            </thead>
            <tbody>
              ${
                g.doctors.length === 0
                  ? `<tr><td colspan="3" style="text-align:center; color:#94a3b8;">No doctors in this group</td></tr>`
                  : g.doctors
                      .map(
                        (d, i) => `
              <tr>
                <td style="text-align:center;">${i + 1}</td>
                <td><span class="dname">${escapeHtml(d.Doctor ?? '-')}</span></td>
                <td>${escapeHtml(d.Phone ?? '-')}</td>
              </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>`
        )
        .join('')

      const printWindow = window.open('', '', 'width=900,height=700')
      if (!printWindow) {
        setError('Popup blocked - allow popups to print')
        return
      }
      printWindow.document.write(`
      <html>
        <head>
          <title>${escapeHtml(titleText)}</title>
          <style>
            * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            @page { size: A4; margin: 11mm 10mm 14mm 10mm; }
            body { font-family: 'Segoe UI', Arial, sans-serif; padding: 0; margin: 0; color: #1e293b; font-size: 11px; }
            thead { display: table-header-group; }
            tr { break-inside: avoid; }
            h3 { font-size: 14px; font-weight: 800; color: #166534; margin: 14px 0 6px 0; text-transform: uppercase; letter-spacing: 0.4px; }
            h3 .count { display: inline-block; font-size: 10px; background: #dcfce7; border-radius: 999px; padding: 1px 8px; margin-left: 6px; vertical-align: middle; }
            table.report { width: 100%; border-collapse: separate; border-spacing: 0; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; }
            table.report thead th { background: #166534; color: #fff; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; padding: 7px 8px; text-align: left; }
            table.report tbody td { padding: 6px 8px; font-size: 11px; border-top: 1px solid #e2e8f0; }
            table.report tbody tr:nth-child(even) td { background: #f0fdf4; }
            .dname { font-weight: 600; color: #0f172a; }
            .footer { margin-top: 18px; padding-top: 8px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
            .pageno::after { content: 'Page ' counter(page) ' of ' counter(pages); }
          </style>
        </head>
        <body>
          ${headerHtml}
          ${body}
          <div class="footer">
            <span>Generated on: ${escapeHtml(new Date().toLocaleString('en-IN'))}</span>
            <span>${escapeHtml(hospitalName)}</span>
            <span class="pageno"></span>
          </div>
        </body>
      </html>`)
      printWindow.document.close()
      setTimeout(() => printWindow.print(), 400)
    } finally {
      setPrinting(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-col gap-3 min-h-[calc(100dvh-32px)] lg:min-h-0" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}>
      {/* ---------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-green-950 via-lime-900 to-lime-800 px-5 py-5 text-white shadow-lg">
        <div className="orb left-[8%] top-[-60%] h-[22rem] w-[22rem] bg-lime-400/25" aria-hidden />
        <div className="orb right-[-4%] bottom-[-80%] h-[24rem] w-[24rem] bg-green-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur">
                <Stethoscope className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-black tracking-wide uppercase">
                  Doctor List
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-bold">
                  <p className="truncate text-[11px] font-semibold text-green-100">
                    Group by executive or category · pick groups and print
                  </p>
                  <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap tabular-nums backdrop-blur">
                    {loading ? 'Syncing…' : `${doctors.length} doctors`}
                  </span>
                  {!loading && dupGroups.length > 0 && (
                    <button
                      type="button"
                      title={dupOnly ? 'Show all doctors' : 'Show only duplicate names'}
                      onClick={() => {
                        setFilterMode('allDoctors')
                        setDupOnly((v) => !v)
                      }}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-1 whitespace-nowrap tabular-nums backdrop-blur transition ${
                        dupOnly
                          ? 'bg-red-500 font-black text-white shadow'
                          : 'bg-amber-400 font-black text-amber-950 hover:bg-amber-300'
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {dupGroups.length} duplicate name{dupGroups.length === 1 ? '' : 's'}
                      {dupOnly ? ' ×' : ''}
                    </button>
                  )}
                  {groupCount > 0 && (
                    <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap tabular-nums backdrop-blur">
                      {groupCount} group{groupCount === 1 ? '' : 's'} · {doctorCount} listed
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">
                {loading ? '…' : executives.length}
              </div>
              <div className="text-[9px] font-bold tracking-widest text-green-200 uppercase">Executives</div>
            </div>
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">
                {loading ? '…' : specialities.length}
              </div>
              <div className="text-[9px] font-bold tracking-widest text-green-200 uppercase">Categories</div>
            </div>
            <button
              type="button"
              onClick={handlePrint}
              disabled={printing || groupCount === 0}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 text-[13px] font-black text-green-950 shadow-lg transition hover:bg-green-50 disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              {printing ? 'Preparing…' : `Print${doctorCount ? ` (${doctorCount})` : ''}`}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------- filter mode */}
      <section className="shrink-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-[11px] font-black tracking-wider text-green-700 uppercase">Filter Options</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(
            [
              { id: 'allDoctors', label: 'All Doctors', Icon: Users },
              { id: 'marketingExecutive', label: 'Marketing Executive Wise', Icon: Briefcase },
              { id: 'categoryWise', label: 'Category Wise', Icon: Tags },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterMode(id)}
              className={`flex items-center gap-2 rounded-xl border p-2.5 text-[12px] font-bold transition ${
                filterMode === id
                  ? 'border-green-500 bg-green-50 text-green-800 shadow-sm'
                  : 'border-slate-200 text-slate-600 hover:border-green-300'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------- selection */}
      <section className="shrink-0 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl bg-slate-100 p-0.5">
            {(
              [
                { id: 'all', label: 'All', Icon: ListChecks },
                { id: 'selective', label: 'Selective', Icon: Sparkles },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSelection(id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-black whitespace-nowrap transition ${
                  selectionFilter === id
                    ? 'bg-white text-green-800 shadow'
                    : 'text-slate-500 hover:text-green-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-green-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-green-100 sm:max-w-xs">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                filterMode === 'marketingExecutive'
                  ? 'Search executives…'
                  : filterMode === 'categoryWise'
                    ? 'Search categories…'
                    : 'Search doctors…'
              }
              className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} title="Clear search">
                <X className="h-4 w-4 text-slate-400 hover:text-slate-600" />
              </button>
            )}
          </label>

          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-green-700 px-4 text-xs font-black text-white shadow transition hover:bg-green-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Loading…' : 'Reload'}
          </button>
        </div>
      </section>

      {/* ---------------------------------------------------------- pickers */}
      {filterMode === 'marketingExecutive' && (
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-2.5">
            <h2 className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-500 uppercase">
              <Briefcase className="h-3.5 w-3.5" />
              Select Marketing Executives
            </h2>
            <span className="text-[11px] font-bold text-slate-400 tabular-nums">
              {selectedExecutives.length}/{executives.length} selected
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" style={{ maxHeight: 340 }}>
            {loading ? (
              <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">Loading…</p>
            ) : filteredExecutives.length === 0 ? (
              <div className="flex flex-col items-center gap-1 px-4 py-8 text-slate-400">
                <Inbox className="h-6 w-6" />
                <p className="text-[12px] font-semibold">No executives found</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredExecutives.map((ex) => {
                  const id = ex.MExecutiveId as number
                  const checked = selectedExecutives.includes(id)
                  return (
                    <li key={id}>
                      <label
                        className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 transition ${
                          checked ? 'bg-green-50/70 hover:bg-green-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleExecutive(id)}
                          className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-green-700"
                        />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-slate-800">
                          {ex.MExecutive ?? '—'}
                        </span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[10.5px] font-black text-slate-500 tabular-nums">
                          {execCount(id)} doctors
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>
      )}

      {filterMode === 'categoryWise' && (
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-2.5">
            <h2 className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-500 uppercase">
              <Tags className="h-3.5 w-3.5" />
              Select Categories
            </h2>
            <span className="text-[11px] font-bold text-slate-400 tabular-nums">
              {selectedDepartments.length}/{specialities.length} selected
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" style={{ maxHeight: 340 }}>
            {loading ? (
              <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">Loading…</p>
            ) : filteredDepartments.length === 0 ? (
              <div className="flex flex-col items-center gap-1 px-4 py-8 text-slate-400">
                <Inbox className="h-6 w-6" />
                <p className="text-[12px] font-semibold">No categories found</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredDepartments.map((sp) => {
                  const checked = selectedDepartments.includes(sp.SpecialityId)
                  return (
                    <li key={sp.SpecialityId}>
                      <label
                        className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 transition ${
                          checked ? 'bg-green-50/70 hover:bg-green-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDepartment(sp.SpecialityId)}
                          className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-green-700"
                        />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-slate-800">
                          {sp.Speciality ?? '—'}
                        </span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[10.5px] font-black text-slate-500 tabular-nums">
                          {deptCount(sp.SpecialityId)} doctors
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>
      )}

      {filterMode === 'allDoctors' && (
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-2.5">
            <h2 className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-500 uppercase">
              <CalendarDays className="h-3.5 w-3.5" />
              {dupOnly ? 'Duplicate Doctors Only' : 'All Doctors Preview'}
            </h2>
            <span className="text-[11px] font-bold text-slate-400 tabular-nums">
              {displayedDoctors.length} doctors
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" style={{ maxHeight: 340 }}>
            {loading ? (
              <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">Loading…</p>
            ) : displayedDoctors.length === 0 ? (
              <div className="flex flex-col items-center gap-1 px-4 py-8 text-slate-400">
                <Inbox className="h-6 w-6" />
                <p className="text-[12px] font-semibold">No doctors found</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {displayedDoctors.map((d) => (
                  <li key={d.DoctorId} className="flex items-center gap-3 px-4 py-2 transition hover:bg-slate-50">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-green-500 to-lime-500 text-[10px] font-black text-white shadow">
                      {(d.Doctor ?? '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[13px] font-bold text-slate-800">
                        <span className="truncate">{d.Doctor ?? '—'}</span>
                        {(dupCountById.get(d.DoctorId) ?? 0) > 1 && (
                          <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-black text-amber-800 tabular-nums">
                            ×{dupCountById.get(d.DoctorId)}
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-[10.5px] font-semibold text-slate-400">
                        {d.Qualification ?? '—'}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 font-mono text-[10.5px] font-bold text-slate-600">
                      {d.Phone ?? '—'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------- action bar */}
      <div className="sticky bottom-3 z-10 flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-green-100 bg-white/90 px-4 py-3 shadow-[0_12px_32px_-12px_rgba(22,163,74,0.45)] backdrop-blur">
        <div className="min-w-0 text-[11px] font-bold text-slate-500">
          {groupCount === 0 ? (
            <>Select at least one group above to enable printing</>
          ) : (
            <>
              <strong className="text-green-800">{groupCount} group{groupCount === 1 ? '' : 's'}</strong>
              {' '}ready · {doctorCount} doctor{doctorCount === 1 ? '' : 's'} listed
            </>
          )}
        </div>
        <button
          type="button"
          onClick={handlePrint}
          disabled={printing || groupCount === 0}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-green-700 to-lime-600 px-6 py-2.5 text-[13px] font-black text-white shadow-lg shadow-green-600/30 transition hover:brightness-110 disabled:opacity-50"
        >
          <Printer className="h-4 w-4" />
          {printing ? 'Preparing…' : `Print Report${doctorCount ? ` (${doctorCount})` : ''}`}
        </button>
      </div>
    </div>
  )
}
