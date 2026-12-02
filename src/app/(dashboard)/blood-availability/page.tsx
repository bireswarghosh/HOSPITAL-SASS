'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  ExternalLink,
  FileDown,
  Info,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
} from 'lucide-react'
import {
  bloodGroupLabel,
  downloadBloodStockPdf,
  openBankOnWhatsApp,
  shareBloodStockOnWhatsApp,
} from '@/lib/blood-share'

type BloodBank = {
  id: string
  name: string
  address: string
  phone: string | null
  email: string | null
  type: string
  available: boolean
  availabilityText: string
  counts: Record<string, number>
  updatedAt: string | null
  category: string | null
}

type District = { id: string; name: string }

const ERAKT_URL =
  'https://eraktkosh.mohfw.gov.in/BLDAHIMS/bloodbank/stockAvailability.cnt'

const STATES: { code: string; name: string }[] = [
  { code: '-2', name: 'All States' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '28', name: 'Andhra Pradesh' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '18', name: 'Assam' },
  { code: '10', name: 'Bihar' },
  { code: '94', name: 'Chandigarh' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '25', name: 'Dadra And Nagar Haveli And Daman And Diu' },
  { code: '97', name: 'Delhi' },
  { code: '30', name: 'Goa' },
  { code: '24', name: 'Gujarat' },
  { code: '96', name: 'Haryana' },
  { code: '92', name: 'Himachal Pradesh' },
  { code: '91', name: 'Jammu and Kashmir' },
  { code: '20', name: 'Jharkhand' },
  { code: '29', name: 'Karnataka' },
  { code: '32', name: 'Kerala' },
  { code: '37', name: 'Ladakh' },
  { code: '31', name: 'Lakshadweep' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '27', name: 'Maharashtra' },
  { code: '14', name: 'Manipur' },
  { code: '17', name: 'Meghalaya' },
  { code: '15', name: 'Mizoram' },
  { code: '13', name: 'Nagaland' },
  { code: '21', name: 'Odisha' },
  { code: '34', name: 'Puducherry' },
  { code: '93', name: 'Punjab' },
  { code: '98', name: 'Rajasthan' },
  { code: '11', name: 'Sikkim' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '36', name: 'Telangana' },
  { code: '16', name: 'Tripura' },
  { code: '95', name: 'Uttarakhand' },
  { code: '99', name: 'Uttar Pradesh' },
  { code: '19', name: 'West Bengal' },
]

const BLOOD_GROUPS = [
  { value: 'all', label: 'All Blood Groups' },
  { value: '11', label: 'A+Ve' },
  { value: '12', label: 'A-Ve' },
  { value: '13', label: 'B+Ve' },
  { value: '14', label: 'B-Ve' },
  { value: '15', label: 'O+Ve' },
  { value: '16', label: 'O-Ve' },
  { value: '17', label: 'AB+Ve' },
  { value: '18', label: 'AB-Ve' },
  { value: '22', label: 'Oh+VE' },
  { value: '23', label: 'Oh-VE' },
]

const COMPONENTS = [
  { value: '11', label: 'Whole Blood' },
  { value: '12', label: 'Packed Red Blood Cells' },
  { value: '13', label: 'Fresh Frozen Plasma' },
  { value: '14', label: 'Single Donor Platelet' },
  { value: '16', label: 'Platelet Rich Plasma' },
  { value: '17', label: 'Cryoprecipitate' },
  { value: '18', label: 'Single Donor Plasma' },
  { value: '19', label: 'Plasma' },
  { value: '20', label: 'Platelet Concentrate' },
  { value: '21', label: 'Cryo Poor Plasma' },
  { value: '23', label: 'Random Donor Platelets' },
  { value: '28', label: 'SAGM Packed Red Blood Cells' },
  { value: '29', label: 'Irradiated RBC' },
  { value: '30', label: 'Leukoreduced RBC' },
]

const selectClass =
  'h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100'

export default function BloodAvailabilityPage() {
  const [stateCode, setStateCode] = useState('19')
  const [districtCode, setDistrictCode] = useState('-1')
  const [bloodGroup, setBloodGroup] = useState('all')
  const [bloodComponent, setBloodComponent] = useState('11')

  const [districts, setDistricts] = useState<District[]>([])
  const [districtsLoading, setDistrictsLoading] = useState(false)
  const [rows, setRows] = useState<BloodBank[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [fetchedAt, setFetchedAt] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [shareBusy, setShareBusy] = useState<'pdf' | 'share' | null>(null)
  const [shareNote, setShareNote] = useState('')
  const pageSize = 10

  const loadDistricts = useCallback(async (state: string) => {
    if (state === '-2' || state === '-1') {
      setDistricts([])
      return
    }
    setDistrictsLoading(true)
    try {
      const r = await fetch(`/api/blood-availability/districts?stateCode=${encodeURIComponent(state)}`, {
        cache: 'no-store',
      }).then((x) => x.json())
      if (r.success) setDistricts((r.data ?? []) as District[])
      else setDistricts([])
    } catch {
      setDistricts([])
    } finally {
      setDistrictsLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDistricts(stateCode)
  }, [stateCode, loadDistricts])

  const search = useCallback(async () => {
    setLoading(true)
    setError('')
    setPage(1)
    try {
      const params = new URLSearchParams({
        stateCode,
        districtCode,
        bloodGroup,
        bloodComponent,
      })
      const r = await fetch(`/api/blood-availability?${params.toString()}`, {
        cache: 'no-store',
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load blood availability')
      setRows((r.data ?? []) as BloodBank[])
      setFetchedAt(r.meta?.fetchedAt ?? null)
    } catch (e) {
      setRows([])
      setError(e instanceof Error ? e.message : 'Failed to load blood availability')
    } finally {
      setLoading(false)
    }
  }, [stateCode, districtCode, bloodGroup, bloodComponent])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void search()
  }, [search])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((row) =>
      [row.name, row.address, row.type, row.availabilityText, row.phone ?? '', row.email ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
  }, [rows, query])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const visible = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page]
  )

  const stats = useMemo(() => {
    const available = rows.filter((row) => row.available).length
    const totalUnits = rows.reduce(
      (sum, row) => sum + Object.values(row.counts).reduce((a, b) => a + b, 0),
      0
    )
    return { total: rows.length, available, unavailable: rows.length - available, totalUnits }
  }, [rows])

  const activeComponent = COMPONENTS.find((c) => c.value === bloodComponent)?.label ?? 'Component'
  const activeState = STATES.find((s) => s.code === stateCode)?.name ?? 'State'
  const activeDistrict =
    districtCode === '-1' ? 'All districts' : districts.find((d) => d.id === districtCode)?.name ?? 'District'
  const groupLabel = bloodGroupLabel(bloodGroup)

  const onPdf = async () => {
    if (!filtered.length) return
    setShareBusy('pdf')
    setShareNote('')
    try {
      await downloadBloodStockPdf(filtered, groupLabel)
      setShareNote('PDF downloaded.')
    } catch {
      setShareNote('Could not build the PDF. Try again.')
    } finally {
      setShareBusy(null)
    }
  }

  const onShare = async () => {
    if (!filtered.length) return
    setShareBusy('share')
    setShareNote('')
    try {
      const how = await shareBloodStockOnWhatsApp(filtered, groupLabel)
      setShareNote(
        how === 'shared'
          ? 'Share sheet opened — pick WhatsApp to send the PDF.'
          : 'PDF downloaded — WhatsApp opened with the summary; attach the PDF in chat.'
      )
    } catch {
      setShareNote('Sharing was cancelled.')
    } finally {
      setShareBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-rose-950 via-red-900 to-rose-800 p-6 text-white shadow-xl shadow-rose-950/30">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-rose-400/20 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-orange-300/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur">
              <Droplets className="h-7 w-7 text-rose-200" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-rose-200">
                Booking App · Government of India
              </p>
              <h1 className="mt-1 text-2xl font-black tracking-tight">Blood Availability</h1>
              <p className="mt-1 max-w-2xl text-sm text-rose-100/90">
                Live blood-stock availability from eRaktKosh, the national blood-bank portal of the
                Ministry of Health &amp; Family Welfare. Search nearby blood banks by state, district,
                blood group and component.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> Official eRaktKosh data
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15">
                  <Clock className="h-3.5 w-3.5" /> Updated by blood banks
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15">
                  <MapPin className="h-3.5 w-3.5" /> {activeState} · {activeDistrict}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void search()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-bold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <a
              href={ERAKT_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-black text-rose-800 shadow-lg transition hover:bg-rose-50"
            >
              <ExternalLink className="h-4 w-4" /> Open eRaktKosh
            </a>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500">
              <MapPin className="h-3 w-3" /> State
            </span>
            <select
              value={stateCode}
              onChange={(e) => {
                setStateCode(e.target.value)
                setDistrictCode('-1')
                setPage(1)
              }}
              className={selectClass}
            >
              {STATES.map((s) => (
                <option key={s.code} value={s.code}>{s.name}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500">
              <Building2 className="h-3 w-3" /> District
            </span>
            <select
              value={districtCode}
              onChange={(e) => setDistrictCode(e.target.value)}
              disabled={stateCode === '-2' || stateCode === '-1' || districtsLoading}
              className={`${selectClass} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
            >
              <option value="-1">{districtsLoading ? 'Loading districts…' : 'All districts'}</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500">
              <Droplets className="h-3 w-3" /> Blood Group
            </span>
            <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className={selectClass}>
              {BLOOD_GROUPS.map((g) => (
                <option key={g.value} value={g.value}>{g.label}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500">
              <Droplets className="h-3 w-3" /> Component
            </span>
            <select value={bloodComponent} onChange={(e) => setBloodComponent(e.target.value)} className={selectClass}>
              {COMPONENTS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1) }}
              placeholder="Filter loaded results by blood bank, area, phone or email…"
              className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-rose-400 focus:bg-white focus:ring-2 focus:ring-rose-100"
            />
          </div>
          <button
            type="button"
            onClick={() => void search()}
            disabled={loading}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-5 text-sm font-black text-white shadow-lg shadow-rose-500/25 transition hover:brightness-110 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {loading ? 'Searching…' : 'Search Availability'}
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">Blood Banks</span>
            <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-500"><Building2 className="h-3.5 w-3.5" /></span>
          </div>
          <h3 className="mt-1 text-2xl font-black text-slate-900">{loading ? '…' : stats.total}</h3>
          <span className="text-[10px] text-slate-400">Matching {activeComponent}</span>
        </div>
        <div className="rounded-2xl border border-emerald-200 border-l-4 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">Available</span>
            <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /></span>
          </div>
          <h3 className="mt-1 text-2xl font-black text-emerald-600">{loading ? '…' : stats.available}</h3>
          <span className="text-[10px] text-slate-400">Banks reporting stock</span>
        </div>
        <div className="rounded-2xl border border-rose-200 border-l-4 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">Not Available</span>
            <span className="rounded-full bg-rose-50 px-2 py-1 text-rose-600"><AlertCircle className="h-3.5 w-3.5" /></span>
          </div>
          <h3 className="mt-1 text-2xl font-black text-rose-600">{loading ? '…' : stats.unavailable}</h3>
          <span className="text-[10px] text-slate-400">No stock reported</span>
        </div>
        <div className="rounded-2xl border border-sky-200 border-l-4 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">Units Reported</span>
            <span className="rounded-full bg-sky-50 px-2 py-1 text-sky-600"><Droplets className="h-3.5 w-3.5" /></span>
          </div>
          <h3 className="mt-1 text-2xl font-black text-sky-600">{loading ? '…' : stats.totalUnits}</h3>
          <span className="text-[10px] text-slate-400">Across loaded banks</span>
        </div>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4" /> {error}
          </span>
          <a href={ERAKT_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1.5 text-xs font-black text-white">
            Open eRaktKosh <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      ) : null}

      {/* Results */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
          <div>
            <h2 className="text-sm font-black text-slate-900">Blood bank stock</h2>
            <p className="text-[11px] text-slate-500">
              {activeState} · {activeDistrict} · {BLOOD_GROUPS.find((g) => g.value === bloodGroup)?.label} · {activeComponent}
              {fetchedAt ? ` · fetched ${new Date(fetchedAt).toLocaleTimeString()}` : ''}
            </p>
          </div>
          <span className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-slate-500 ring-1 ring-slate-200">
            {filtered.length} result{filtered.length === 1 ? '' : 's'}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void onPdf()}
              disabled={loading || !filtered.length || shareBusy !== null}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-black text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-50 disabled:opacity-40"
            >
              {shareBusy === 'pdf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
              PDF
            </button>
            <button
              type="button"
              onClick={() => void onShare()}
              disabled={loading || !filtered.length || shareBusy !== null}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 px-3 py-1.5 text-[11px] font-black text-white shadow transition hover:brightness-110 disabled:opacity-40"
            >
              {shareBusy === 'share' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Share2 className="h-3.5 w-3.5" />}
              WhatsApp PDF
            </button>
          </div>
        </div>
        {shareNote ? <p className="border-b border-slate-100 bg-emerald-50 px-4 py-2 text-[11px] font-semibold text-emerald-700">{shareNote}</p> : null}

        {loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-14 text-center">
            <Droplets className="mx-auto h-10 w-10 text-slate-300" />
            <h5 className="mt-2 text-sm font-black text-slate-800">No blood banks found</h5>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
              Try another district, blood group or component. The portal may also be temporarily unavailable — use “Open eRaktKosh” to check directly.
            </p>
          </div>
        ) : (
          <div className="grid auto-rows-fr gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((row) => (
              <article
                key={row.id}
                className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-gradient-to-br p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:ring-2 ${
                  row.available
                    ? 'border-slate-200 from-white via-white to-emerald-50/40 hover:border-emerald-200 hover:shadow-emerald-500/10 hover:ring-emerald-100'
                    : 'border-slate-200 from-white via-white to-slate-50/70 hover:border-slate-300 hover:shadow-slate-400/10 hover:ring-slate-100'
                }`}
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 bg-gradient-to-br from-rose-50/0 via-transparent to-rose-50/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                />
                <div
                  aria-hidden
                  className={`absolute inset-x-0 top-0 h-1 ${
                    row.available
                      ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500'
                      : 'bg-gradient-to-r from-slate-200 via-slate-300 to-slate-200'
                  }`}
                />

                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110 ${
                      row.available
                        ? 'bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-600 ring-1 ring-emerald-100'
                        : 'bg-slate-100 text-slate-400 ring-1 ring-slate-200'
                    }`}
                  >
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="line-clamp-2 min-w-0 text-[13px] font-black leading-snug text-slate-900 transition-colors group-hover:text-rose-700">
                        {row.name}
                      </h3>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[9px] font-black uppercase tracking-wide ${
                          row.available
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {row.available ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                        {row.available ? 'Available' : 'Not available'}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-500">
                        {row.type}
                      </span>
                      {row.category ? (
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-blue-600 ring-1 ring-inset ring-blue-100">
                          {row.category}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-start gap-1.5 rounded-xl bg-slate-50/80 px-3 py-2 text-[11px] text-slate-600 ring-1 ring-inset ring-slate-100">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                  <span className="line-clamp-2">{row.address || 'Address not published'}</span>
                </div>

                <div className="mt-3 flex-1">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                    {activeComponent} stock
                  </p>
                  {Object.keys(row.counts).length ? (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {Object.entries(row.counts).map(([group, count]) => (
                        <span
                          key={group}
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 font-mono text-[10px] font-black text-slate-700 ring-1 ring-slate-200 transition-colors group-hover:bg-rose-50/60 group-hover:ring-rose-200"
                        >
                          <Droplets className="h-3 w-3 text-rose-400" />
                          {group}:{count}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 rounded-lg bg-rose-50/60 px-2.5 py-1.5 text-[10px] font-semibold text-rose-600 ring-1 ring-inset ring-rose-100">
                      {row.availabilityText}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-slate-200 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {row.phone ? (
                      <a
                        href={`tel:${row.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-100"
                      >
                        <Phone className="h-3 w-3" /> {row.phone}
                      </a>
                    ) : null}
                    {row.email ? (
                      <a
                        href={`mailto:${row.email}`}
                        className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-700 ring-1 ring-inset ring-sky-200 transition hover:bg-sky-100"
                      >
                        <Mail className="h-3 w-3" /> Email
                      </a>
                    ) : null}
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${row.name} ${row.address}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50"
                    >
                      <MapPin className="h-3 w-3" /> Map
                    </a>
                    <button
                      type="button"
                      onClick={() => openBankOnWhatsApp(row, groupLabel)}
                      title={`Share ${row.name} on WhatsApp`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-2.5 py-1 text-[10px] font-bold text-white transition hover:brightness-110"
                    >
                      <MessageCircle className="h-3 w-3" /> WhatsApp
                    </button>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                    <Clock className="h-3 w-3" />
                    {row.updatedAt ? new Date(row.updatedAt.replace(' ', 'T')).toLocaleString() : 'No update time'}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}

        {filtered.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500">
            <span>
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}
            </span>
            <div className="flex items-center gap-1">
              <button type="button" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold disabled:opacity-40">
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <span className="px-2 font-bold text-slate-700">{page} / {totalPages}</span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold disabled:opacity-40">
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-[11px] leading-relaxed text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <p>
          Data source: <a href={ERAKT_URL} target="_blank" rel="noreferrer" className="font-bold text-blue-700 underline">eRaktKosh — Stock Availability</a>,
          Ministry of Health &amp; Family Welfare, Government of India. Stock is self-reported by blood banks and can change quickly; always call the
          blood bank before travelling. This screen is an app-side convenience view and does not replace the official portal.
        </p>
      </div>
    </div>
  )
}
