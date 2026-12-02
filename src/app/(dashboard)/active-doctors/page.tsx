'use client'

/**
 * Ported from legacy `templates/DiagnosisMaster/ActiveDoctors.jsx`
 * (route `/active-doctors`, permission `doctor_activeDoctors`).
 *
 * Legacy shape kept: a search box that re-queries the server, an
 * "All Specialities" client-side filter, one table per speciality group
 * (Name, Qualification, Contact, Type, Status, Email, Password) with
 * an `Indoor`/`Outdoor` + `RMO` badge pair, and a right-hand slide-over
 * "Edit Doctor" panel writing back through `PUT /doctormaster/:id`.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy's search was server-side (`GET /doctormaster/active?search=`,
 *    matching `Doctor` OR `Qualification`). Here it is
 *    `GET /api/doctors/active?search=`, same match set, tenant-scoped.
 * 2. Legacy had a `groupBySpeciality` state defaulted to `true` with **no**
 *    control to change it, so grouping was always on; it is dropped here.
 * 3. Legacy built its groups in object-insertion order, which follows the
 *    `ORDER BY DoctorId DESC` list and left the groups effectively unordered.
 *    They are sorted by name here ("Not specified" last).
 * 4. Legacy loaded specialities from `GET /speciality` (active only). A doctor
 *    on an inactive speciality therefore had no matching `<option>`, and saving
 *    the drawer silently blanked that doctor's `SpecialityId`. The master is
 *    loaded with `includeInactive=true` so the current value is always present.
 * 5. Legacy's `Password` column printed the doctor-app login credential in
 *    clear text, because legacy stored it unhashed and compared it with `=`
 *    (`POST /doctormaster/login`). The column is kept — the screen is
 *    authenticated and permission-gated — but each value is masked until its
 *    row's reveal button is pressed.
 * 6. Legacy's toast/stack of local `success`/`error` strings is replaced by
 *    inline banners; the app has no toast dependency.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  PencilLine,
  RefreshCw,
  Search,
  Stethoscope,
  UserRound,
  X,
} from 'lucide-react'

type Doctor = {
  DoctorId: number
  Doctor: string | null
  Qualification: string | null
  Phone: string | null
  SpecialityId: number | null
  Email: string | null
  Password: string | null
  IndoorYN: string | null
  RMO: string | null
  Status: string | null
}

type Speciality = {
  SpecialityId: number
  Speciality: string | null
}

type EditForm = {
  Doctor: string
  Qualification: string
  Phone: string
  Email: string
  Password: string
  SpecialityId: string
  IndoorYN: string
  RMO: string
}

const UNSPECIFIED = 'Not specified'

const EMPTY_FORM: EditForm = {
  Doctor: '',
  Qualification: '',
  Phone: '',
  Email: '',
  Password: '',
  SpecialityId: '',
  IndoorYN: 'N',
  RMO: 'N',
}

/** Legacy used an empty circle for the (never-rendered) photo blob. */
function initials(name: string | null): string {
  return (
    (name ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || '?'
  )
}

export default function ActiveDoctorsPage() {
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [specialities, setSpecialities] = useState<Speciality[]>([])
  const [search, setSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [specialityFilter, setSpecialityFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [revealed, setRevealed] = useState<number[]>([])

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<Doctor | null>(null)
  const [form, setForm] = useState<EditForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const fetchDoctors = useCallback(async (term: string) => {
    const res = await fetch(`/api/doctors/active?search=${encodeURIComponent(term)}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.message || 'Could not load active doctors')
    return (json.data ?? []) as Doctor[]
  }, [])

  /** Spinner-wrapped fetch, used by Search, Reload and the post-save refresh. */
  const loadDoctors = useCallback(
    async (term: string) => {
      setLoading(true)
      setError(null)
      try {
        setDoctors(await fetchDoctors(term))
      } catch (e) {
        console.error('Error fetching active doctors:', e)
        setDoctors([])
        setError('Failed to load active doctors.')
      } finally {
        setLoading(false)
      }
    },
    [fetchDoctors]
  )

  useEffect(() => {
    let cancelled = false
    // The mount fetch resolves through a promise instead of reusing
    // `loadDoctors`, which would setState synchronously inside the effect.
    fetchDoctors('')
      .then((rows) => {
        if (!cancelled) setDoctors(rows)
      })
      .catch((e) => {
        if (cancelled) return
        console.error('Error fetching active doctors:', e)
        setDoctors([])
        setError('Failed to load active doctors.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    fetch('/api/speciality?includeInactive=true')
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && json?.success) setSpecialities(json.data ?? [])
      })
      .catch(() => {
        /* Legacy swallowed this too: the dropdown just stays empty. */
      })

    return () => {
      cancelled = true
    }
  }, [fetchDoctors])

  const specialityName = useCallback(
    (id: number | null) => {
      if (id === null) return UNSPECIFIED
      return specialities.find((s) => s.SpecialityId === id)?.Speciality || UNSPECIFIED
    },
    [specialities]
  )

  const groups = useMemo(() => {
    const list = specialityFilter
      ? doctors.filter((d) => String(d.SpecialityId) === specialityFilter)
      : doctors
    // Legacy bucketed into a plain object, keyed by speciality name.
    const byName: Record<string, Doctor[]> = {}
    for (const doc of list) {
      const key = specialityName(doc.SpecialityId)
      if (byName[key]) byName[key].push(doc)
      else byName[key] = [doc]
    }
    return Object.entries(byName)
      .map(([name, rows]) => ({ name, rows }))
      .sort((a, b) => {
        if (a.name === UNSPECIFIED) return 1
        if (b.name === UNSPECIFIED) return -1
        return a.name.localeCompare(b.name)
      })
  }, [doctors, specialityFilter, specialityName])

  const totalShown = groups.reduce((sum, g) => sum + g.rows.length, 0)

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault()
    const term = search.trim()
    setAppliedSearch(term)
    setNotice(null)
    loadDoctors(term)
  }

  const openDrawer = (doctor: Doctor) => {
    setEditing(doctor)
    setForm({
      Doctor: doctor.Doctor ?? '',
      Qualification: doctor.Qualification ?? '',
      Phone: doctor.Phone ?? '',
      Email: doctor.Email ?? '',
      Password: '',
      SpecialityId: doctor.SpecialityId === null ? '' : String(doctor.SpecialityId),
      IndoorYN: doctor.IndoorYN ?? 'N',
      RMO: doctor.RMO ?? 'N',
    })
    setDrawerOpen(true)
  }

  const closeDrawer = () => {
    setDrawerOpen(false)
    setEditing(null)
    setForm(EMPTY_FORM)
  }

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const payload: Record<string, unknown> = {
        Doctor: form.Doctor,
        Qualification: form.Qualification,
        Phone: form.Phone,
        Email: form.Email,
        SpecialityId: form.SpecialityId,
        IndoorYN: form.IndoorYN,
        RMO: form.RMO,
      }
      // Legacy dropped a blank password so editing a doctor never clears it.
      if (form.Password) payload.Password = form.Password

      const res = await fetch(`/api/doctors/${editing.DoctorId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to save')

      setNotice('Updated successfully!')
      closeDrawer()
      await loadDoctors(appliedSearch)
    } catch (e) {
      console.error('Error updating doctor:', e)
      setError('Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const toggleReveal = (doctorId: number) => {
    setRevealed((prev) => (prev.includes(doctorId) ? prev.filter((x) => x !== doctorId) : [...prev, doctorId]))
  }

  return (
    <div
      className="flex min-h-0 flex-col gap-3"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      {/* ---------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-green-950 via-lime-900 to-lime-800 px-5 py-5 text-white shadow-lg">
        <div className="orb left-[8%] top-[-60%] h-[22rem] w-[22rem] bg-lime-400/25" aria-hidden />
        <div className="orb right-[-4%] bottom-[-80%] h-[24rem] w-[24rem] bg-green-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur">
              <Stethoscope className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-black tracking-wide uppercase">Active Doctors</h1>
              <p className="truncate text-[11px] font-semibold text-green-100">
                Grouped by speciality · click a name to edit the doctor
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">{loading ? '…' : doctors.length}</div>
              <div className="text-[9px] font-bold tracking-widest text-green-200 uppercase">Active</div>
            </div>
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">{loading ? '…' : groups.length}</div>
              <div className="text-[9px] font-bold tracking-widest text-green-200 uppercase">Specialities</div>
            </div>
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">{loading ? '…' : totalShown}</div>
              <div className="text-[9px] font-bold tracking-widest text-green-200 uppercase">Listed</div>
            </div>
            <button
              type="button"
              onClick={() => loadDoctors(appliedSearch)}
              disabled={loading}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 text-[13px] font-black text-green-950 shadow-lg transition hover:bg-green-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Loading…' : 'Reload'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-[11px] font-bold text-red-700">
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {notice && !error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-[11px] font-bold text-emerald-800">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------- filters */}
      <section className="flex shrink-0 flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <form onSubmit={handleSearch} className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-sm">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-green-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-green-100">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doctor..."
              className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setAppliedSearch('')
                  loadDoctors('')
                }}
                title="Clear search"
              >
                <X className="h-4 w-4 text-slate-400 hover:text-slate-600" />
              </button>
            )}
          </label>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-green-700 px-4 text-xs font-black text-white shadow transition hover:bg-green-800 disabled:opacity-60"
          >
            <Search className="h-3.5 w-3.5" />
            Search
          </button>
        </form>

        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-green-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-green-100 sm:max-w-xs">
          <Stethoscope className="h-4 w-4 shrink-0 text-slate-400" />
          <select
            value={specialityFilter}
            onChange={(e) => setSpecialityFilter(e.target.value)}
            className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none"
          >
            <option value="">All Specialities</option>
            {specialities.map((s) => (
              <option key={s.SpecialityId} value={String(s.SpecialityId)}>
                {s.Speciality}
              </option>
            ))}
          </select>
        </label>
      </section>

      {/* ---------------------------------------------------------- groups */}
      {loading ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-slate-400">
          <RefreshCw className="h-6 w-6 animate-spin text-green-600" />
          <p className="text-[12px] font-semibold">Loading...</p>
        </div>
      ) : groups.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-slate-400">
          <UserRound className="h-7 w-7" />
          <p className="text-[12px] font-semibold">No active doctors found</p>
          {appliedSearch && (
            <p className="text-[11px] font-semibold text-slate-400">
              Nothing matches &quot;{appliedSearch}&quot;
            </p>
          )}
        </div>
      ) : (
        groups.map((group) => (
          <section
            key={group.name}
            className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-2.5">
              <h2 className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-green-700 uppercase">
                <Stethoscope className="h-3.5 w-3.5" />
                {group.name}
              </h2>
              <span className="rounded-full bg-green-100 px-2.5 py-1 text-[10.5px] font-black text-green-800 tabular-nums">
                {group.rows.length}
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] tracking-wide text-slate-500 uppercase">
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Qualification</th>
                    <th className="px-4 py-2.5">Contact</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Password</th>
                  </tr>
                </thead>
                <tbody>
                  {group.rows.map((doctor) => {
                    const isRevealed = revealed.includes(doctor.DoctorId)
                    return (
                      <tr key={doctor.DoctorId} className="border-b border-slate-100 align-middle hover:bg-slate-50">
                        <td className="px-4 py-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[9.5px] font-black text-slate-500">
                              {initials(doctor.Doctor)}
                            </span>
                            <span className="min-w-0 font-bold text-slate-800">{doctor.Doctor || '—'}</span>
                            <button
                              type="button"
                              onClick={() => openDrawer(doctor)}
                              title="Edit doctor"
                              className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-green-50 hover:text-green-700"
                            >
                              <PencilLine className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-2 text-slate-600">{doctor.Qualification || '—'}</td>
                        <td className="px-4 py-2 font-mono text-[11px] text-slate-600">{doctor.Phone || '-'}</td>
                        <td className="px-4 py-2">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                                doctor.IndoorYN === 'Y'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {doctor.IndoorYN === 'Y' ? 'Indoor' : 'Outdoor'}
                            </span>
                            {doctor.RMO === 'Y' && (
                              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-black text-sky-800">
                                RMO
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2">
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                            Active
                          </span>
                        </td>
                        <td className="px-4 py-2 text-slate-600">{doctor.Email || '-'}</td>
                        <td className="px-4 py-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] text-slate-600">
                              {doctor.Password
                                ? isRevealed
                                  ? doctor.Password
                                  : '•'.repeat(Math.min(doctor.Password.length, 12))
                                : '-'}
                            </span>
                            {doctor.Password && (
                              <button
                                type="button"
                                onClick={() => toggleReveal(doctor.DoctorId)}
                                title={isRevealed ? 'Hide password' : 'Reveal password'}
                                className="shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                              >
                                {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}

      {/* ---------------------------------------------------------- edit drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Edit Doctor">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={closeDrawer} />
          <div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-green-800 to-lime-600 px-6 py-4 text-white">
              <h3 className="flex items-center gap-2 text-lg font-black">
                <Stethoscope className="h-5 w-5" />
                Edit Doctor
              </h3>
              <button
                type="button"
                onClick={closeDrawer}
                title="Close"
                className="rounded-lg p-1 text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-6">
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-500">
                Editing <strong className="text-slate-800">#{editing?.DoctorId}</strong>
                {editing?.SpecialityId !== null && editing?.SpecialityId !== undefined
                  ? ` · ${specialityName(editing.SpecialityId)}`
                  : ''}
              </p>

              {(
                [
                  { field: 'Doctor', label: 'Name', type: 'text' },
                  { field: 'Qualification', label: 'Qualification', type: 'text' },
                  { field: 'Phone', label: 'Phone', type: 'text' },
                  { field: 'Email', label: 'Email', type: 'email' },
                  { field: 'Password', label: 'Password', type: 'text' },
                ] as const
              ).map(({ field, label, type }) => (
                <label key={field} className="block">
                  <span className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                    {label}
                    {field === 'Password' && (
                      <span className="ml-1 font-semibold normal-case text-slate-400">(leave blank to keep)</span>
                    )}
                  </span>
                  <input
                    type={type}
                    value={form[field]}
                    onChange={(e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
              ))}

              <label className="block">
                <span className="text-xs font-bold tracking-wide text-slate-500 uppercase">Speciality</span>
                <select
                  value={form.SpecialityId}
                  onChange={(e) => setForm((prev) => ({ ...prev, SpecialityId: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Speciality</option>
                  {specialities.map((s) => (
                    <option key={s.SpecialityId} value={String(s.SpecialityId)}>
                      {s.Speciality}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-green-700 py-2.5 text-sm font-bold text-white transition hover:bg-green-800 disabled:opacity-60"
                >
                  {saving ? 'Updating…' : 'Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
