'use client'

/**
 * Ported from legacy `components/DiagnosisBooking/DiagBookingList.jsx`
 * (route `/DiagBookingList`, aliased as `/DiagnosticBookingList`).
 *
 * Legacy shape kept: Phone No. / Patient Name search radio, date range,
 * grid (Action: View/Edit/Delete, Sl No, Booking No, Date, Patient Name,
 * Booking For), Prev/Next pager, delete confirm modal, and the Add button.
 *
 * Legacy differences worth naming:
 *
 * 1. Data comes from the tenant-scoped `/api/bookings/search` and deletes go
 *    through `/api/bookings/[id]` (details + booking, hospital-scoped) instead
 *    of the unscoped legacy endpoints. Bookings without detail lines can be
 *    deleted here - legacy's details call 404'd on those and aborted the
 *    whole delete.
 * 2. Search runs on button/Enter rather than on every keystroke (legacy
 *    re-fetched per character through the `searchValue` effect dependency).
 * 3. A status pill is added from `CancelBookig` (same data, new display).
 * 4. View/Edit/Add navigate to `/DiagBooking/...`, which now hosts the booking
 *    form (`/DiagBooking/add`, `/DiagBooking/<id>/view|edit`) ported from the
 *    legacy `DiagBookingAdd.jsx` / `DiagBooking.jsx` screens.
 * 5. The date range defaults to today, and the whole filter (search text,
 *    search mode, dates, status) is remembered in localStorage so leaving
 *    the page and coming back restores the same view instead of resetting.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Ban,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Inbox,
  Microscope,
  PencilLine,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react'

type Booking = {
  BookingId: string
  BookingNo?: string | null
  BookingDate?: string | null
  BookingFor?: string | null
  PatientName?: string | null
  Phone?: string | null
  CancelBookig?: number | null
}

type SearchMode = 'PatientName' | 'Phone'
type StatusFilter = 'all' | 'booked' | 'cancelled'

/** Local `YYYY-MM-DD` for date inputs (avoids UTC shifting the day). */
function todayStr(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

const FILTER_KEY = 'lords:diag-booking-filter'

type SavedFilter = {
  searchBy: SearchMode
  searchValue: string
  dateFrom: string
  dateTo: string
  statusFilter: StatusFilter
}

function defaultFilter(): SavedFilter {
  const t = todayStr()
  return { searchBy: 'PatientName', searchValue: '', dateFrom: t, dateTo: t, statusFilter: 'all' }
}

/** Last-used filter, so the list reopens exactly where the user left it. */
function loadSavedFilter(): SavedFilter {
  const fallback = defaultFilter()
  try {
    if (typeof window === 'undefined') return fallback
    const raw = window.localStorage.getItem(FILTER_KEY)
    if (!raw) return fallback
    const p = JSON.parse(raw) as Partial<SavedFilter>
    const date = (v: unknown): string =>
      typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''
    return {
      searchBy: p.searchBy === 'Phone' ? 'Phone' : 'PatientName',
      searchValue: typeof p.searchValue === 'string' ? p.searchValue.slice(0, 100) : '',
      dateFrom: date(p.dateFrom) || fallback.dateFrom,
      dateTo: date(p.dateTo) || fallback.dateTo,
      statusFilter:
        p.statusFilter === 'booked' || p.statusFilter === 'cancelled' ? p.statusFilter : 'all',
    }
  } catch {
    return fallback
  }
}

function fmtDate(value: string | null | undefined): string {
  if (!value) return '—'
  const s = String(value).slice(0, 10)
  const [y, m, d] = s.split('-')
  return y && m && d && y.length === 4 ? `${d}-${m}-${y}` : s
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const isCancelled = (row: Booking): boolean => Number(row.CancelBookig ?? 0) === 1

export default function DiagBookingListPage() {
  const [initialFilter] = useState<SavedFilter>(loadSavedFilter)
  const [searchBy, setSearchBy] = useState<SearchMode>(initialFilter.searchBy)
  const [searchValue, setSearchValue] = useState(initialFilter.searchValue)
  const [dateFrom, setDateFrom] = useState(initialFilter.dateFrom)
  const [dateTo, setDateTo] = useState(initialFilter.dateTo)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialFilter.statusFilter)
  const [bookings, setBookings] = useState<Booking[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalRecords, setTotalRecords] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Remember the filter across navigation and refresh — never reset it silently.
  useEffect(() => {
    try {
      window.localStorage.setItem(
        FILTER_KEY,
        JSON.stringify({ searchBy, searchValue, dateFrom, dateTo, statusFilter })
      )
    } catch {
      /* storage unavailable (private mode) — the list still works */
    }
  }, [searchBy, searchValue, dateFrom, dateTo, statusFilter])

  const fetchBookings = useCallback(
    async (p = 1) => {
      setLoading(true)
      setError('')
      try {
        const qs = new URLSearchParams({ page: String(p) })
        if (searchValue.trim()) qs.set(searchBy, searchValue.trim())
        if (dateFrom) qs.set('startDate', dateFrom)
        if (dateTo) qs.set('endDate', dateTo)
        const res = await fetch(`/api/bookings/search?${qs.toString()}`).then((r) => r.json())
        if (!res.success) throw new Error(res.message || 'Request failed')
        setBookings(res.data ?? [])
        setPage(res.pagination?.currentPage ?? p)
        setTotalPages(res.pagination?.totalPages ?? 1)
        setTotalRecords(res.pagination?.totalRecords ?? 0)
      } catch (e) {
        console.error('Error fetching bookings:', e)
        setBookings([])
        setError('Error fetching data from server')
      } finally {
        setLoading(false)
      }
    },
    [searchBy, searchValue, dateFrom, dateTo]
  )

  useEffect(() => {
    // First paint uses the remembered (or today-default) filter above.
    const t = setTimeout(() => fetchBookings(1), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const visible = useMemo(
    () =>
      bookings.filter((row) => {
        if (statusFilter === 'booked' && isCancelled(row)) return false
        if (statusFilter === 'cancelled' && !isCancelled(row)) return false
        return true
      }),
    [bookings, statusFilter]
  )

  const bookedCount = useMemo(() => bookings.filter((r) => !isCancelled(r)).length, [bookings])
  const cancelledCount = useMemo(() => bookings.filter(isCancelled).length, [bookings])

  const handleDelete = async (id: string) => {
    setDeleting(true)
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
        r.json()
      )
      if (!res.success) throw new Error(res.message || 'Delete failed')
      setConfirmId(null)
      await fetchBookings(page > 1 && bookings.length === 1 ? page - 1 : page)
    } catch (e) {
      console.error('Error deleting booking:', e)
      setError(e instanceof Error ? e.message : 'Delete failed')
      setConfirmId(null)
    } finally {
      setDeleting(false)
    }
  }

  const resetFilter = () => {
    const t = todayStr()
    setSearchBy('PatientName')
    setSearchValue('')
    setDateFrom(t)
    setDateTo(t)
    setStatusFilter('all')
    setPage(1)
  }

  const from = (page - 1) * 20
  const showingFrom = totalRecords === 0 ? 0 : from + 1
  const showingTo = Math.min(from + 20, totalRecords)

  return (
    <div className="space-y-5" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
      {/* ---------------------------------------------------------- hero */}
      <div className="relative overflow-hidden rounded-3xl bg-[#170c02] p-6 text-white shadow-xl shadow-amber-950/30 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-amber-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-orange-600/40" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-center gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 via-orange-500 to-yellow-400 shadow-lg shadow-amber-500/40">
              <Microscope className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-amber-300">Diagnosis</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                Diagnostic{' '}
                <span className="bg-gradient-to-r from-amber-300 via-orange-300 to-yellow-300 bg-clip-text text-transparent">
                  Bookings
                </span>
              </h1>
              <p className="mt-1 text-[13px] text-slate-300">
                {loading ? 'Syncing…' : `${totalRecords.toLocaleString('en-IN')} booking(s) · ${bookedCount} booked · ${cancelledCount} cancelled`}
              </p>
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-stretch gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'booked' ? 'all' : 'booked')}
              title="Show only booked"
              className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-left backdrop-blur transition-all active:scale-[0.98] ${
                statusFilter === 'booked'
                  ? 'border-emerald-400/70 bg-emerald-400/15 shadow-lg shadow-emerald-500/20'
                  : 'border-white/10 bg-white/[0.06] hover:bg-white/[0.10]'
              }`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-lg leading-none font-black tabular-nums text-white">
                  {loading ? '…' : bookedCount.toLocaleString('en-IN')}
                </span>
                <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">Booked</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'cancelled' ? 'all' : 'cancelled')}
              title="Show only cancelled"
              className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-left backdrop-blur transition-all active:scale-[0.98] ${
                statusFilter === 'cancelled'
                  ? 'border-red-400/70 bg-red-400/15 shadow-lg shadow-red-500/20'
                  : 'border-white/10 bg-white/[0.06] hover:bg-white/[0.10]'
              }`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-red-300">
                <Ban className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-lg leading-none font-black tabular-nums text-white">
                  {loading ? '…' : cancelledCount.toLocaleString('en-IN')}
                </span>
                <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">Cancelled</span>
              </span>
            </button>
          </div>
        </div>

        <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
            {(
              [
                { id: 'Phone', label: 'Phone No.', Icon: Phone },
                { id: 'PatientName', label: 'Patient Name', Icon: User },
              ] as const
            ).map(({ id, label, Icon }) => (
              <label key={id} className="flex cursor-pointer items-center gap-1.5 text-[12px] font-bold text-slate-200">
                <input
                  type="radio"
                  name="searchBy"
                  checked={searchBy === id}
                  onChange={() => setSearchBy(id)}
                  className="h-4 w-4 accent-amber-500"
                />
                <Icon className="h-3.5 w-3.5 text-slate-400" />
                {label}
              </label>
            ))}
          </div>
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchBookings(1)}
              placeholder={searchBy === 'PatientName' ? 'Search by patient name…' : 'Search by phone no…'}
              className="w-full rounded-xl border border-white/10 bg-white/[0.06] py-2 pl-10 pr-8 text-[13px] font-medium text-white shadow-sm outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-amber-400 focus:ring-4 focus:ring-amber-500/20"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => setSearchValue('')}
                title="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur transition focus-within:border-amber-400 focus-within:ring-4 focus-within:ring-amber-500/20">
            <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="text-[11px] font-black uppercase text-slate-400">From</span>
            <input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent text-[12px] font-bold text-white outline-none [color-scheme:dark]"
            />
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur transition focus-within:border-amber-400 focus-within:ring-4 focus-within:ring-amber-500/20">
            <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="text-[11px] font-black uppercase text-slate-400">To</span>
            <input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent text-[12px] font-bold text-white outline-none [color-scheme:dark]"
            />
          </label>
          <button
            type="button"
            onClick={() => fetchBookings(1)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
          <button
            type="button"
            onClick={resetFilter}
            title="Reset to today and clear search"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-transparent px-3.5 py-2 text-xs font-bold text-slate-200 transition-colors hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
          <Link
            href="/DiagBooking/add"
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-black text-amber-950 shadow-lg transition hover:bg-amber-50 active:scale-[0.97]"
          >
            <Plus className="h-4 w-4" /> Add
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="rounded-lg px-2 hover:bg-red-100">
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------- grid */}
      <section className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-[0.14em] text-slate-400">
                <th className="px-4 py-3.5 font-black">Action</th>
                <th className="px-3 py-3.5 text-center font-black">Sl No.</th>
                <th className="px-4 py-3.5 font-black">Booking No</th>
                <th className="px-4 py-3.5 font-black">Date</th>
                <th className="px-4 py-3.5 font-black">Patient Name</th>
                <th className="px-4 py-3.5 font-black">Booking For</th>
                <th className="px-4 py-3.5 text-center font-black">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3].map((i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td colSpan={7} className="px-4 py-3">
                      <div className="h-12 animate-pulse rounded-2xl bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-14 text-center">
                    <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-500 to-orange-400 text-white shadow-lg shadow-amber-500/30">
                      <Inbox className="h-8 w-8" />
                    </span>
                    <p className="mt-3 text-sm font-black text-slate-800">No bookings found</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {statusFilter !== 'all'
                        ? `No ${statusFilter} bookings in this view — try another status or reset the filter.`
                        : 'Try a different search term or date range.'}
                    </p>
                  </td>
                </tr>
              ) : (
                visible.map((row, idx) => {
                  const cancelled = isCancelled(row)
                  return (
                    <tr key={row.BookingId} className="group border-b border-slate-50 transition-colors last:border-0 hover:bg-amber-50/50">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Link
                            href={`/DiagBooking/${encodeURIComponent(row.BookingId)}/view`}
                            className="rounded-lg bg-gradient-to-r from-sky-500 to-cyan-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                            title="View"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Link>
                          <Link
                            href={`/DiagBooking/${encodeURIComponent(row.BookingId)}/edit`}
                            className="rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                            title="Edit"
                          >
                            <PencilLine className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setConfirmId(row.BookingId)}
                            className="rounded-lg bg-gradient-to-r from-red-500 to-rose-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-xs font-black tabular-nums text-slate-500 transition-colors group-hover:bg-amber-100 group-hover:text-amber-700">
                          {from + idx + 1}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono font-bold whitespace-nowrap text-slate-800">{row.BookingNo ?? '—'}</span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 tabular-nums">{fmtDate(row.BookingDate)}</td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-500 via-orange-500 to-yellow-400 text-[11px] font-black text-white shadow-md">
                            {initialsOf(row.PatientName ?? '')}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-slate-900">{row.PatientName ?? '—'}</span>
                            {row.Phone ? (
                              <span className="block font-mono text-[11px] text-slate-400">{row.Phone}</span>
                            ) : null}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarCheck className="h-3.5 w-3.5 text-amber-500" />
                          {fmtDate(row.BookingFor)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black whitespace-nowrap uppercase ${
                            cancelled
                              ? 'border-red-300 bg-red-50 text-red-700'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          <span className="relative flex h-1.5 w-1.5">
                            {!cancelled ? (
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                            ) : null}
                            <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${cancelled ? 'bg-red-500' : 'bg-emerald-500'}`} />
                          </span>
                          {cancelled ? 'Cancelled' : 'Booked'}
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
          <span className="text-[12px] font-semibold text-slate-500 tabular-nums">
            Showing <span className="font-black text-slate-800">{showingFrom}</span> to{' '}
            <span className="font-black text-slate-800">{showingTo}</span> of{' '}
            <span className="font-black text-slate-800">{totalRecords.toLocaleString('en-IN')}</span> entries
            {statusFilter !== 'all' ? (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-700 capitalize">
                {statusFilter}
                <button type="button" onClick={() => setStatusFilter('all')} className="ml-1 hover:text-amber-900" title="Clear status filter">
                  ✕
                </button>
              </span>
            ) : null}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => fetchBookings(page - 1)}
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-1.5 text-[11px] font-black text-white tabular-nums shadow">
              {page}/{totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => fetchBookings(page + 1)}
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- delete confirm */}
      {confirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setConfirmId(null)} />
          <div className="rise-in relative w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="px-5 pt-5 pb-3 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-500 text-white shadow-lg shadow-red-500/30">
                <Trash2 className="h-5 w-5" />
              </span>
              <h2 className="mt-2 text-[14px] font-black text-slate-800">Delete?</h2>
              <p className="mt-1 text-[12px] font-semibold text-slate-500">
                Permanently delete booking <strong className="font-mono text-slate-800">{confirmId}</strong> and its
                test lines? This cannot be undone.
              </p>
            </div>
            <div className="flex gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                onClick={() => setConfirmId(null)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[12px] font-black text-slate-600 transition hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => confirmId && handleDelete(confirmId)}
                className="flex-1 rounded-xl bg-gradient-to-r from-red-500 to-rose-500 px-4 py-2 text-[12px] font-black text-white shadow transition hover:brightness-110 disabled:opacity-50"
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
