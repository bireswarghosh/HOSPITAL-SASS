'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertCircle,
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileDiff,
  Download,
  ExternalLink,
  Fingerprint,
  Globe2,
  Info,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogIn,
  MapPin,
  MonitorSmartphone,
  Pencil,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  X,
  Zap,
} from 'lucide-react'

type LogRow = {
  id: number
  userId: number | null
  username: string | null
  action: string | null
  page: string | null
  details: string | null
  ipAddress: string | null
  location: string | null
  userAgent: string | null
  createdAt: string | null
  reason: string | null
  fieldChanges: string | null
  snapshot: string | null
  patientId: string | null
}

type Summary = {
  totalLogs: number
  totalLogins: number
  distinctUsers: number
  actionSummary: { action: string | null; count: number }[]
  todayActive: { username: string; ipAddress: string | null; location: string | null; lastSeen: string }[]
  recentLogins: {
    id: number
    username: string | null
    ipAddress: string | null
    location: string | null
    userAgent: string | null
    createdAt: string | null
  }[]
}

type UserStat = {
  username: string | null
  totalClicks: number
  totalKeyStrokes: number
  totalActiveSeconds: number
  totalIdleSeconds: number
  totalPages: number
  daysWorked: number
}

type Productivity = {
  success: boolean
  data: UserStat[]
  totals: { totalClicks: number; totalKeyStrokes: number; totalActiveSeconds: number }
}

type UserDetail = {
  username: string
  stats: {
    totalActions: number
    totalLogins: number
    totalCreates: number
    totalUpdates: number
    totalDeletes: number
    activeDays: number
    uniquePages: number
    firstSeen: string | null
    lastSeen: string | null
  }
  productivity: {
    sessionDate: string | null
    mouseClicks: number | null
    keyStrokes: number | null
    activeSeconds: number | null
    idleSeconds: number | null
    pagesVisited: number | null
    ipAddress: string | null
  }[]
  sessions: {
    id: number
    ipAddress: string | null
    location: string | null
    userAgent: string | null
    createdAt: string | null
  }[]
  activities: { id: number; action: string | null; page: string | null; details: string | null; createdAt: string | null }[]
}

type Tab = 'dashboard' | 'productivity' | 'activity' | 'security' | 'logins' | 'userDetail'

const EMPTY_FILTERS = { search: '', username: '', action: '', dateFrom: '', dateTo: '' }
const PAGE_SIZE = 50
/** Page size inside the edit / delete review modal. */
const CHANGE_PAGE_SIZE = 25
/** Wider first page scanned for the Security tab, as in the legacy screen. */
const SECURITY_SCAN_LIMIT = 250

const TABS: { id: Tab; label: string; icon: typeof Activity }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'productivity', label: 'Productivity', icon: Zap },
  { id: 'activity', label: 'All Activity', icon: Activity },
  { id: 'security', label: 'Security & Deletions', icon: ShieldAlert },
  { id: 'logins', label: 'Logins', icon: KeyRound },
]

/** Actions the Security tab treats as an audit event, matching the legacy filter. */
const SECURITY_ACTIONS = ['delete', 'login_failed', 'update', 'edit']

/** The two review cards: one slice of the audit trail each. */
type ChangeKind = 'edit' | 'delete'

type ChangeFilters = {
  username: string
  ref: string
  screen: string
  search: string
  dateFrom: string
  dateTo: string
}

const EMPTY_CHANGE_FILTERS: ChangeFilters = {
  username: '',
  ref: '',
  screen: '',
  search: '',
  dateFrom: '',
  dateTo: '',
}

/** Letterhead shown on the exported / printed audit report. */
type HospitalHeader = {
  hospitalName?: string
  address?: string
  phone?: string
  email?: string
  website?: string
  logoDataUrl?: string | null
}

const CHANGE_MODES: Record<
  ChangeKind,
  {
    title: string
    subtitle: string
    cardLabel: string
    gradient: string
    ring: string
    icon: typeof Activity
  }
> = {
  edit: {
    title: 'Edit / Update audit',
    subtitle: 'Every record a user changed, with the old → new values',
    cardLabel: 'Edit / Update',
    gradient: 'from-amber-400 via-orange-500 to-amber-500',
    ring: 'shadow-amber-500/30',
    icon: Pencil,
  },
  delete: {
    title: 'Delete audit',
    subtitle: 'Every record a user removed, with the reason they gave',
    cardLabel: 'Delete',
    gradient: 'from-rose-500 via-red-500 to-rose-600',
    ring: 'shadow-red-500/30',
    icon: Trash2,
  },
}

/**
 * Where the affected record lives. Audit rows store the screen they were
 * written from, which for record-level actions already contains the case /
 * bill id (`/CaseEntry/004864%2F26-27/edit`), so it is the best link back.
 * Rows logged against a patient without a usable path fall back to the patient
 * history search for that reference.
 */
function recordHref(row: LogRow): string | null {
  const page = (row.page ?? '').trim()
  if (page.startsWith('/') && !page.startsWith('//')) return page
  if (row.patientId) return `/patient-history?search=${encodeURIComponent(row.patientId)}`
  return null
}

/** Untrusted DB text goes into the print window's HTML, so escape it first. */
function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-violet-600',
  'from-sky-500 to-cyan-500',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-pink-500 to-rose-600',
  'from-violet-500 to-fuchsia-600',
  'from-cyan-500 to-blue-600',
  'from-teal-500 to-green-600',
]

function initialsOf(name: string | null | undefined) {
  const clean = (name || '').trim()
  if (!clean) return '?'
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function avatarGradient(seed: string | number | null | undefined) {
  const n = typeof seed === 'number' ? seed : String(seed || '?').length * 7 + String(seed || '?').charCodeAt(0)
  return AVATAR_GRADIENTS[Math.abs(n) % AVATAR_GRADIENTS.length]
}

function cleanIp(ip: string | null | undefined): string {
  if (!ip) return '-'
  return ip.split(',')[0].trim()
}

/**
 * All timestamps are stored naive in IST (`@db.Timestamp(0)`), so a value with
 * no zone is read as UTC and then re-rendered in Asia/Kolkata -- the same
 * two-step the legacy formatter used.
 */
function formatDate(value: string | null | undefined): string {
  if (!value) return '-'
  try {
    const raw = String(value)
    const date = new Date(raw.includes('Z') || /[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw.replace(' ', 'T')}+05:30`)
    if (Number.isNaN(date.getTime())) return raw
    return (
      date.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }) + ' IST'
    )
  } catch {
    return String(value)
  }
}

function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return '0m'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

function actionTone(action: string | null | undefined): string {
  const a = (action ?? '').toLowerCase()
  if (a.includes('delete')) return 'bg-gradient-to-r from-rose-500 to-red-600 shadow-red-500/25'
  if (a.includes('edit') || a.includes('update')) return 'bg-gradient-to-r from-amber-400 to-orange-500 shadow-amber-500/25'
  if (a.includes('create')) return 'bg-gradient-to-r from-violet-500 to-purple-600 shadow-violet-500/25'
  if (a.includes('login_failed')) return 'bg-gradient-to-r from-red-700 to-red-900 shadow-red-700/25'
  if (a.includes('logout')) return 'bg-gradient-to-r from-red-500 to-rose-600 shadow-red-500/25'
  if (a.includes('login')) return 'bg-gradient-to-r from-emerald-500 to-teal-600 shadow-emerald-500/25'
  if (a.includes('page')) return 'bg-gradient-to-r from-sky-500 to-blue-600 shadow-sky-500/25'
  return 'bg-gradient-to-r from-slate-400 to-slate-500 shadow-slate-400/25'
}

function isSecurityAction(action: string | null | undefined): boolean {
  const a = (action ?? '').toLowerCase()
  return SECURITY_ACTIONS.some((needle) => a.includes(needle))
}

function score(u: UserStat): number {
  if (!u.totalActiveSeconds) return 0
  const ratio = u.totalActiveSeconds / (u.totalActiveSeconds + (u.totalIdleSeconds || 1))
  return Math.round(ratio * 5 * 10) / 10
}

function StatCard({
  value,
  label,
  gradient,
  icon: Icon,
  sub,
}: {
  value: string | number
  label: string
  gradient: string
  icon: typeof Activity
  sub?: string
}) {
  return (
    <div className={`rise-in relative overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-lg ${gradient}`}>
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/20 blur-2xl" />
      <div className="relative flex items-start justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur">
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <p className="relative mt-4 text-2xl font-black tabular-nums tracking-tight">{value}</p>
      <p className="relative mt-0.5 text-[10px] font-black uppercase tracking-[0.18em] text-white/80">
        {label}
      </p>
      {sub && <p className="relative mt-1 text-[11px] font-medium text-white/70">{sub}</p>}
    </div>
  )
}

function Modal({
  title,
  subtitle,
  icon: Icon,
  onClose,
  children,
  size = 'md',
}: {
  title: string
  subtitle?: string
  icon: typeof Activity
  onClose: () => void
  children: React.ReactNode
  size?: 'md' | 'lg'
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`rise-in relative max-h-[88vh] w-full overflow-hidden rounded-3xl bg-white shadow-2xl ${
          size === 'lg' ? 'max-w-6xl' : 'max-w-2xl'
        }`}
      >
        <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-4 text-white">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-indigo-500/30 blur-3xl" />
            <div className="absolute -left-6 bottom-[-3rem] h-28 w-28 rounded-full bg-cyan-400/20 blur-3xl" />
          </div>
          <div className="relative flex items-center justify-between">
            <h3 className="flex items-center gap-2.5 text-base font-black tracking-tight">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 shadow-md">
                <Icon className="h-4 w-4" />
              </span>
              <span>
                {title}
                {subtitle && <span className="block text-[11px] font-medium text-slate-300">{subtitle}</span>}
              </span>
            </h3>
            <button
              onClick={onClose}
              className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="max-h-[calc(88vh-76px)] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  )
}

export default function ActivityLogPage() {
  const [tab, setTab] = useState<Tab>('activity')
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [applied, setApplied] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(1)

  const [logs, setLogs] = useState<LogRow[]>([])
  const [securityRows, setSecurityRows] = useState<LogRow[]>([])
  const [total, setTotal] = useState(0)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [productivity, setProductivity] = useState<Productivity | null>(null)
  const [userDetail, setUserDetail] = useState<UserDetail | null>(null)

  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportMsg, setExportMsg] = useState('')

  const [viewSnapshot, setViewSnapshot] = useState<string | null>(null)
  const [viewFieldChanges, setViewFieldChanges] = useState<string | null>(null)

  // ── Edit / Delete review cards ──
  // `changeKind` also acts as the modal's open switch; `changeStep` is the
  // "select data" step first and the record table second.
  const [changeKind, setChangeKind] = useState<ChangeKind | null>(null)
  const [changeStep, setChangeStep] = useState<'select' | 'records'>('select')
  const [changeFilters, setChangeFilters] = useState<ChangeFilters>(EMPTY_CHANGE_FILTERS)
  const [changeRows, setChangeRows] = useState<LogRow[]>([])
  const [changeTotal, setChangeTotal] = useState(0)
  const [changePage, setChangePage] = useState(1)
  const [changeFacets, setChangeFacets] = useState<{
    usernames: string[]
    refs: string[]
    screens: string[]
  } | null>(null)
  const [changeCounts, setChangeCounts] = useState<{ edit: number; delete: number } | null>(null)
  const [changeLoading, setChangeLoading] = useState(false)
  const [changeBusy, setChangeBusy] = useState('')

  const queryString = useMemo(() => {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(applied)) {
      if (value) params.set(key, value)
    }
    return params.toString()
  }, [applied])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const dateParams = new URLSearchParams(queryString)
      const listParams = new URLSearchParams(queryString)
      listParams.set('page', String(page))
      listParams.set('limit', String(PAGE_SIZE))
      // The Security tab audits deletions, failed logins and edits. Those are a
      // small slice of a 113k-row table, so it gets its own wider first page
      // (the legacy screen did the same) rather than whatever 50 rows the current
      // page happens to hold -- which made the tab look empty most of the time.
      const securityParams = new URLSearchParams(queryString)
      securityParams.set('page', '1')
      securityParams.set('limit', String(SECURITY_SCAN_LIMIT))

      const [listRes, summaryRes, prodRes, secRes] = await Promise.all([
        fetch(`/api/activity-log?${listParams.toString()}`).then((r) => r.json()),
        fetch(`/api/activity-log/summary?${dateParams.toString()}`).then((r) => r.json()),
        fetch(`/api/productivity-log?${dateParams.toString()}`).then((r) => r.json()),
        fetch(`/api/activity-log?${securityParams.toString()}`).then((r) => r.json()),
      ])

      if (!listRes.success) setError(listRes.message || 'Failed to load activity')
      else {
        setLogs(listRes.data || [])
        setTotal(listRes.total || 0)
      }
      if (summaryRes.success) setSummary(summaryRes)
      if (prodRes.success) setProductivity(prodRes)
      if (secRes.success) setSecurityRows(secRes.data || [])
      else setSecurityRows([])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load activity')
    } finally {
      setLoading(false)
    }
  }, [queryString, page])

  useEffect(() => {
    // Single fetch path: filters and page both feed `loadAll`, so applying a
    // filter and paging can no longer race each other the way the legacy
    // setTimeout-based handler did.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAll()
  }, [loadAll])

  const applyFilters = () => {
    setPage(1)
    setApplied(filters)
    // The legacy screen dropped back to All Activity when a filter was applied
    // from a summary tab, since those tabs answer to the same filters.
    if (tab === 'dashboard' || tab === 'productivity' || tab === 'logins') setTab('activity')
  }

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS)
    setApplied(EMPTY_FILTERS)
    setUserDetail(null)
    setPage(1)
    if (tab === 'userDetail') setTab('activity')
  }

  const changeAction = (value: string) => {
    setFilters((p) => ({ ...p, action: value }))
    setPage(1)
    setApplied((p) => ({ ...p, action: value }))
    // The legacy screen jumped to Security when "Delete" was picked, which hid
    // the other results; it is kept only for the delete case it was written for.
    if (value === 'delete') setTab('security')
    else if (tab === 'dashboard' || tab === 'productivity' || tab === 'logins') setTab('activity')
  }

  const openUser = useCallback(
    async (username: string | null) => {
      if (!username) return
      setDetailLoading(true)
      setError('')
      try {
        const params = new URLSearchParams()
        if (applied.dateFrom) params.set('dateFrom', applied.dateFrom)
        if (applied.dateTo) params.set('dateTo', applied.dateTo)
        if (applied.action) params.set('action', applied.action)
        const res = await fetch(
          `/api/activity-log/user/${encodeURIComponent(username)}?${params.toString()}`
        ).then((r) => r.json())
        if (!res.success) {
          setError(res.message || 'Failed to load user detail')
          return
        }
        setUserDetail(res)
        setTab('userDetail')
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load user detail')
      } finally {
        setDetailLoading(false)
      }
    },
    [applied]
  )

  /**
   * Hospital letterhead for reports: name, address, contact and a decoded logo.
   * Both exports are admin-facing documents, so they carry the hospital's
   * identity rather than a bare title. Any failure falls back to the report's
   * built-in defaults instead of blocking the download.
   */
  const loadHospitalHeader = useCallback(async (): Promise<HospitalHeader> => {
    let header: HospitalHeader = {}
    try {
      const res = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
      if (res?.success && res.data) {
        header = {
          hospitalName: res.data.hospitalName ?? undefined,
          address: res.data.address ?? undefined,
          phone: res.data.phone ?? undefined,
          email: res.data.email ?? undefined,
          website: res.data.website ?? undefined,
        }
      }
    } catch {
      // Keep the defaults.
    }
    try {
      const { loadLogoDataUrl } = await import('@/components/opd-report/print-header')
      header.logoDataUrl = await loadLogoDataUrl()
    } catch {
      header.logoDataUrl = null
    }
    return header
  }, [])

  /**
   * One page of the edit / delete audit feed. `facets=1` also returns the
   * picker options and the card counts, which is why the first open and each
   * filter change ask for it but plain paging does not need to.
   */
  const fetchChanges = useCallback(
    async (kind: ChangeKind, filters: ChangeFilters, requestedPage: number) => {
      setChangeLoading(true)
      setError('')
      try {
        const params = new URLSearchParams()
        params.set('kind', kind)
        params.set('page', String(requestedPage))
        params.set('limit', String(CHANGE_PAGE_SIZE))
        params.set('facets', '1')
        for (const [key, value] of Object.entries(filters)) {
          if (value) params.set(key, value)
        }
        const res = await fetch(`/api/activity-log/changes?${params.toString()}`, {
          cache: 'no-store',
        }).then((r) => r.json())
        if (!res.success) {
          setError(res.message || 'Failed to load audit records')
          return
        }
        setChangeRows(res.data || [])
        setChangeTotal(res.total || 0)
        setChangePage(requestedPage)
        if (res.facets) setChangeFacets(res.facets)
        if (res.counts) setChangeCounts(res.counts)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load audit records')
      } finally {
        setChangeLoading(false)
      }
    },
    []
  )

  // Card counters are independent of the current tab filters: they answer
  // "how much edit/delete history exists", which is what the card promises.
  const loadChangeCounts = useCallback(async () => {
    try {
      const res = await fetch('/api/activity-log/changes?kind=edit&counts=1&limit=1&page=1', {
        cache: 'no-store',
      }).then((r) => r.json())
      if (res.success && res.counts) setChangeCounts(res.counts)
    } catch {
      // The cards keep their placeholder counts if this preload fails.
    }
  }, [])

  useEffect(() => {
    // Card counters are a fetch-on-mount side effect, not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadChangeCounts()
  }, [loadChangeCounts])

  const openChanges = useCallback(
    (kind: ChangeKind) => {
      setChangeKind(kind)
      setChangeStep('select')
      setChangeFilters(EMPTY_CHANGE_FILTERS)
      setChangeRows([])
      setChangeTotal(0)
      setChangePage(1)
      fetchChanges(kind, EMPTY_CHANGE_FILTERS, 1)
    },
    [fetchChanges]
  )

  const closeChanges = useCallback(() => {
    setChangeKind(null)
    setChangeStep('select')
    setChangeBusy('')
  }, [])

  /** Pages through the feed so exports cover every match, not just the view. */
  const collectChanges = useCallback(
    async (kind: ChangeKind, filters: ChangeFilters, maxRows = 2000) => {
      const collected: LogRow[] = []
      const PAGE_LIMIT = 250
      let totalMatching: number | null = null
      let truncated = false
      for (let p = 1; p <= 10; p += 1) {
        const params = new URLSearchParams({ kind, page: String(p), limit: String(PAGE_LIMIT) })
        for (const [key, value] of Object.entries(filters)) {
          if (value) params.set(key, value)
        }
        const res = await fetch(`/api/activity-log/changes?${params.toString()}`, {
          cache: 'no-store',
        }).then((r) => r.json())
        if (!res.success) throw new Error(res.message || 'Failed to fetch audit records')
        if (totalMatching === null) totalMatching = res.total ?? null
        const rows: LogRow[] = res.data || []
        for (const row of rows) {
          collected.push(row)
          if (collected.length >= maxRows) break
        }
        if (collected.length >= maxRows) {
          truncated = (totalMatching ?? 0) > collected.length || rows.length === PAGE_LIMIT
          break
        }
        if (rows.length < PAGE_LIMIT) break
      }
      return { collected, totalMatching, truncated }
    },
    []
  )

  const changeScopeLabel = useCallback(
    (kind: ChangeKind, filters: ChangeFilters) => {
      const base = kind === 'edit' ? 'Edit / update' : 'Delete'
      const bits: string[] = []
      if (filters.username) bits.push(`user: ${filters.username}`)
      if (filters.ref) bits.push(`record: ${filters.ref}`)
      if (filters.screen) bits.push(`screen: ${filters.screen}`)
      if (filters.dateFrom) bits.push(`from ${filters.dateFrom}`)
      if (filters.dateTo) bits.push(`to ${filters.dateTo}`)
      if (filters.search) bits.push(`search: ${filters.search}`)
      return bits.length ? `${base} — ${bits.join(' • ')}` : `${base} — all records`
    },
    []
  )

  const exportChangesPDF = useCallback(async () => {
    if (!changeKind || changeBusy) return
    setChangeBusy('Preparing PDF…')
    setError('')
    try {
      const { collected, totalMatching, truncated } = await collectChanges(
        changeKind,
        changeFilters
      )
      if (!collected.length) {
        setError('Nothing to export — no records match the selected data.')
        return
      }
      setChangeBusy(`Building PDF (${collected.length} records)…`)
      const { generateActivityAuditPDF } = await import(
        '@/components/activity-log/activity-log-pdf'
      )
      let generatedBy: string | null = null
      try {
        const me = await fetch('/api/auth/me').then((r) => r.json())
        generatedBy = me?.user?.userName ?? me?.user?.username ?? me?.user?.name ?? null
      } catch {
        generatedBy = null
      }
      const doc = generateActivityAuditPDF(
        collected,
        {
          filters: {
            search: changeFilters.search,
            username: changeFilters.username,
            action: changeKind,
            dateFrom: changeFilters.dateFrom,
            dateTo: changeFilters.dateTo,
          },
          scope: changeScopeLabel(changeKind, changeFilters),
          generatedBy,
          totalMatching,
          truncated,
          hospital: await loadHospitalHeader(),
        },
        []
      )
      const stamp = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      doc.save(
        `activity-${changeKind}-audit-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}.pdf`
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to build the PDF report')
    } finally {
      setChangeBusy('')
    }
  }, [changeKind, changeBusy, changeFilters, collectChanges, changeScopeLabel, loadHospitalHeader])

  /**
   * Print opens a self-contained document rather than printing the app shell,
   * so the paper copy carries the audit table only. Every value is escaped
   * because audit details are user-controlled text.
   */
  const printChanges = useCallback(async () => {
    if (!changeKind || changeBusy) return
    setChangeBusy('Preparing print view…')
    setError('')
    try {
      const { collected } = await collectChanges(changeKind, changeFilters, 1000)
      if (!collected.length) {
        setError('Nothing to print — no records match the selected data.')
        return
      }
      const hospital = await loadHospitalHeader()
      const hospitalName = hospital.hospitalName || 'LORDS HEALTH CARE (NURSING HOME)'
      const address = (hospital.address || '').replace(/\s*\n\s*/g, ', ').trim()
      const contact = [
        hospital.phone ? `Phone: ${hospital.phone}` : '',
        hospital.email ? `Email: ${hospital.email}` : '',
        hospital.website ? `Website: ${hospital.website}` : '',
      ]
        .filter(Boolean)
        .join('   |   ')
      const logo = hospital.logoDataUrl || '/assets/lords.png'

      const rowsHtml = collected
        .map((row, i) => `<tr>
            <td class="num">${i + 1}</td>
            <td class="nowrap">${escapeHtml(formatDate(row.createdAt))}</td>
            <td>${escapeHtml(row.username || '-')}${row.userId ? ` <span class="muted">(#${row.userId})</span>` : ''}</td>
            <td>${escapeHtml(row.action || '-')}</td>
            <td>${escapeHtml(row.patientId || '-')}</td>
            <td>${escapeHtml(row.page || '-')}</td>
            <td>${escapeHtml(row.details || '-')}</td>
            <td>${escapeHtml(row.reason || '-')}</td>
          </tr>`)
        .join('')

      const win = window.open('', '_blank', 'width=1200,height=820')
      if (!win) {
        setError('The print window was blocked. Allow pop-ups for this site and try again.')
        return
      }
      win.document.write(`<!doctype html><html><head><meta charset="utf-8" />
        <title>${escapeHtml(CHANGE_MODES[changeKind].title)} — ${escapeHtml(hospitalName)}</title>
        <style>
          @page { size: A4 landscape; margin: 11mm; }
          * { box-sizing: border-box; }
          html, body { margin: 0; padding: 0; }
          body {
            font-family: "Segoe UI", Arial, Helvetica, sans-serif;
            color: #0f172a; font-size: 10px; padding: 10mm;
          }
          .head { display: flex; align-items: center; gap: 14px; }
          .logo { height: 54px; width: 54px; object-fit: contain; flex: 0 0 auto; }
          .hosp { flex: 1 1 auto; min-width: 0; }
          .hname { font-size: 17px; font-weight: 800; letter-spacing: -0.2px; color: #0b1735; }
          .haddr { margin-top: 3px; font-size: 9px; color: #475569; line-height: 1.45; }
          .hcontact { margin-top: 2px; font-size: 9px; color: #64748b; }
          .mast { flex: 0 0 auto; text-align: right; padding-left: 16px; border-left: 1px solid #e2e8f0; }
          .mtitle { font-size: 11px; font-weight: 800; letter-spacing: 1.1px; color: #0b1735; }
          .msub { margin-top: 2px; font-size: 8.5px; color: #64748b; }
          .mdate { margin-top: 2px; font-size: 8px; color: #94a3b8; text-transform: uppercase; letter-spacing: .6px; }
          .rule { height: 3px; margin: 10px 0 12px; background: linear-gradient(90deg, #0b1735 0%, #0b1735 70%, #2dd4bf 100%); border-radius: 2px; }
          h1 { font-size: 13px; margin: 0 0 3px; color: #0b1735; letter-spacing: -0.2px; }
          .meta { margin: 0 0 12px; font-size: 9px; color: #64748b; }
          table { width: 100%; border-collapse: collapse; }
          thead { display: table-header-group; }
          th {
            background: #0b1735; color: #fff; text-align: left; padding: 7px 7px;
            font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em;
          }
          td { padding: 5px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; font-size: 9px; line-height: 1.45; }
          tbody tr:nth-child(even) td { background: #f8fafc; }
          td.num { width: 26px; text-align: center; color: #64748b; font-weight: 700; }
          td.nowrap { white-space: nowrap; }
          .muted { color: #94a3b8; }
          .foot { margin-top: 10px; padding-top: 6px; border-top: 1px solid #e2e8f0; font-size: 8px; color: #94a3b8; }
        </style></head><body>
        <div class="head">
          <img class="logo" src="${escapeHtml(logo)}" alt="" />
          <div class="hosp">
            <div class="hname">${escapeHtml(hospitalName)}</div>
            ${address ? `<div class="haddr">${escapeHtml(address)}</div>` : ''}
            ${contact ? `<div class="hcontact">${escapeHtml(contact)}</div>` : ''}
          </div>
          <div class="mast">
            <div class="mtitle">ACTIVITY AUDIT REPORT</div>
            <div class="msub">Edits, updates and deletions</div>
            <div class="mdate">Confidential</div>
          </div>
        </div>
        <div class="rule"></div>
        <h1>${escapeHtml(CHANGE_MODES[changeKind].title)}</h1>
        <p class="meta">${escapeHtml(changeScopeLabel(changeKind, changeFilters))} &bull; Records: ${collected.length} &bull; Generated: ${escapeHtml(formatDate(new Date().toISOString()))}</p>
        <table>
          <colgroup>
            <col style="width:4%" /><col style="width:14%" /><col style="width:14%" /><col style="width:10%" />
            <col style="width:10%" /><col style="width:16%" /><col style="width:24%" /><col style="width:8%" />
          </colgroup>
          <thead><tr>
            <th>#</th><th>Time (IST)</th><th>User</th><th>Action</th><th>Case / Record</th>
            <th>Screen / URL</th><th>What changed</th><th>Reason</th>
          </tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <p class="foot">Confidential — generated from the Activity Log audit trail. Values are as recorded at the time of the action.</p>
        <script>window.onload = function () { window.print(); };</script>
        </body></html>`)
      win.document.close()
      win.focus()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to build the print view')
    } finally {
      setChangeBusy('')
    }
  }, [changeKind, changeBusy, changeFilters, collectChanges, changeScopeLabel, loadHospitalHeader])

  const securityLogs = useMemo(
    () => securityRows.filter((l) => isSecurityAction(l.action)),
    [securityRows]
  )
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))


  /**
   * PDF audit report: who changed what, when, from where.
   *
   * Reuses the list endpoint page by page (250 rows each, the server cap) so
   * the report covers the whole filtered window instead of just the visible
   * page. `scope` decides which rows go in: the current filtered view, only
   * security events (edits/updates, deletes, failed logins), or one user.
   */
  const exportPDF = useCallback(
    async (scope: 'view' | 'security' | 'user') => {
      if (exporting) return
      setExporting(true)
      setExportMsg('Preparing report…')
      setError('')
      try {
        const base = new URLSearchParams(queryString)
        let scopeLabel = 'All activity (current filters)'
        if (scope === 'user') {
          if (!userDetail) return
          base.set('username', userDetail.username)
          scopeLabel = `User: ${userDetail.username}`
        } else if (scope === 'security') {
          scopeLabel = 'Security events only (edits, deletes, failed logins)'
        }

        const PAGE_LIMIT = 250
        const MAX_ROWS = scope === 'security' ? 1000 : 2000
        // Security events are a thin slice, so the scan may need more pages
        // than a straight view export to collect the same number of rows.
        const MAX_PAGES = scope === 'security' ? 16 : 8
        const collected: LogRow[] = []
        let totalMatching: number | null = null
        let truncated = false

        for (let p = 1; p <= MAX_PAGES; p += 1) {
          const params = new URLSearchParams(base)
          params.set('page', String(p))
          params.set('limit', String(PAGE_LIMIT))
          setExportMsg(`Fetching records… page ${p}`)
          const res = await fetch(`/api/activity-log?${params.toString()}`).then((r) => r.json())
          if (!res.success) throw new Error(res.message || 'Failed to fetch records for the report')
          if (totalMatching === null) totalMatching = res.total ?? null
          const rows: LogRow[] = res.data || []
          for (const row of rows) {
            if (scope === 'security' && !isSecurityAction(row.action)) continue
            collected.push(row)
            if (collected.length >= MAX_ROWS) break
          }
          if (collected.length >= MAX_ROWS) {
            truncated = (totalMatching ?? 0) > collected.length || rows.length === PAGE_LIMIT
            break
          }
          if (rows.length < PAGE_LIMIT) break
        }

        if (!collected.length) {
          setError('Nothing to export — no records match the current filters.')
          return
        }

        setExportMsg(`Building PDF (${collected.length} records)…`)
        const { generateActivityAuditPDF } = await import(
          '@/components/activity-log/activity-log-pdf'
        )
        let generatedBy: string | null = null
        try {
          const me = await fetch('/api/auth/me').then((r) => r.json()).catch(() => null)
          generatedBy =
            me?.user?.userName ?? me?.user?.username ?? me?.user?.name ?? null
        } catch {
          generatedBy = null
        }
        const loginsForReport = (summary?.recentLogins ?? []).filter((l) =>
          scope === 'user' && userDetail
            ? (l.username ?? '').toLowerCase() === userDetail.username.toLowerCase()
            : true
        )
        const hospital = await loadHospitalHeader()
        const doc = generateActivityAuditPDF(
          collected,
          {
            filters: { ...applied },
            scope: scopeLabel,
            generatedBy,
            totalMatching,
            truncated,
            hospital,
          },
          loginsForReport
        )
        const stamp = new Date()
        const pad = (n: number) => String(n).padStart(2, '0')
        const tag = scope === 'view' ? 'activity' : scope
        doc.save(
          `activity-audit-${tag}-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}.pdf`
        )
        setExportMsg('')
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to build the PDF report')
        setExportMsg('')
      } finally {
        setExporting(false)
      }
    },
    [exporting, queryString, applied, summary, userDetail, loadHospitalHeader]
  )

  return (
    <div className="space-y-5">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-violet-600/50" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-indigo-500/40" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-fuchsia-500/30" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-fuchsia-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-400 shadow-lg shadow-violet-500/40">
                <Activity className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 ring-4 ring-[#070a16]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-fuchsia-300">
                <Sparkles className="h-3.5 w-3.5" /> Observability and audit
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Activity Log{' '}
                <span className="bg-gradient-to-r from-fuchsia-300 via-violet-300 to-cyan-300 bg-clip-text text-transparent">
                  Observatory
                </span>
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                Page visits, login IP and location, audit edits and deletions — rendered in Indian Standard Time.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur">
              <Globe2 className="h-4 w-4 text-violet-300" />
              <div className="leading-none">
                <p className="text-sm font-black tabular-nums">{(summary?.totalLogs ?? 0).toLocaleString()}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  total events
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur">
              <KeyRound className="h-4 w-4 text-cyan-300" />
              <div className="leading-none">
                <p className="text-sm font-black tabular-nums">{(summary?.totalLogins ?? 0).toLocaleString()}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  logins
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-3.5 py-2.5 backdrop-blur">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </span>
              <div className="leading-none">
                <p className="text-sm font-black tabular-nums text-emerald-200">
                  {summary?.todayActive?.length ?? 0}
                </p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200/60">
                  active today
                </p>
              </div>
            </div>
            <button
              onClick={loadAll}
              title="Refresh all panels"
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-3 text-[13px] font-black text-white shadow-lg shadow-violet-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>
      </div>

      {/* ── Edit / Delete review cards ── */}
      <div className="grid gap-3.5 sm:grid-cols-2">
        {(['edit', 'delete'] as ChangeKind[]).map((kind) => {
          const mode = CHANGE_MODES[kind]
          const Icon = mode.icon
          const count = changeCounts?.[kind]
          return (
            <button
              key={kind}
              type="button"
              onClick={() => openChanges(kind)}
              className={`group relative overflow-hidden rounded-3xl bg-gradient-to-br ${mode.gradient} p-5 text-left text-white shadow-lg ${mode.ring} transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.995]`}
            >
              <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/20 blur-2xl" />
              <span aria-hidden className="pointer-events-none absolute -left-8 bottom-[-4rem] h-28 w-28 rounded-full bg-black/10 blur-2xl" />
              <div className="relative flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/40 backdrop-blur">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-[0.24em] text-white/80">
                      {kind === 'edit' ? '✏️ Edit / Update' : '🗑️ Delete'}
                    </p>
                    <p className="mt-1 text-2xl font-black tabular-nums tracking-tight">
                      {count === undefined ? '…' : count.toLocaleString()}
                    </p>
                    <p className="text-[11px] font-semibold text-white/85">
                      {kind === 'edit' ? 'records changed' : 'records deleted'}
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-[10px] font-black ring-1 ring-white/30 backdrop-blur transition-transform group-hover:translate-x-0.5">
                  Review <ChevronRight className="h-3 w-3" />
                </span>
              </div>
              <p className="relative mt-3 text-[11px] leading-relaxed text-white/85">
                {kind === 'edit'
                  ? 'Pick a user, case id or date to see every edit with old → new values. Open the record, export PDF or print.'
                  : 'Pick a user, case id or date to see every deletion with the reason recorded. Open the record, export PDF or print.'}
              </p>
            </button>
          )
        })}
      </div>

      {/* ── Studio card: tabs + filters + content ── */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        {/* Tabs */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-slate-50 px-4 py-3">
          {TABS.map(({ id, label, icon: Icon }) => {
            const isActive = tab === id
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`relative flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-black transition-all duration-200 ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/20'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-fuchsia-300' : ''}`} /> {label}
                {id === 'security' && securityLogs.length > 0 && (
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${isActive ? 'bg-red-500 text-white' : 'bg-red-100 text-red-700'}`}>
                    {securityLogs.length}
                  </span>
                )}
                {id === 'activity' && total > 0 && (
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${isActive ? 'bg-white/20 text-white' : 'bg-slate-200/70 text-slate-500'}`}>
                    {total > 999 ? `${(total / 1000).toFixed(1)}k` : total}
                  </span>
                )}
              </button>
            )
          })}
          {userDetail && (
            <button
              onClick={() => setTab('userDetail')}
              className={`flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-black transition-all ${
                tab === 'userDetail'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-500/30'
                  : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              <User className="h-3.5 w-3.5" /> {userDetail.username}
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={filters.search}
              onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
              placeholder="Global search (patient no, name, URL, user, details, IP)"
              className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-xs font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
            />
          </div>
          <select
            value={filters.action}
            onChange={(e) => changeAction(e.target.value)}
            className="cursor-pointer rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 shadow-sm outline-none transition-all focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
          >
            <option value="">All Actions</option>
            <option value="edit">Edit / Update</option>
            <option value="delete">Delete</option>
            <option value="create">Create</option>
            <option value="login">Login</option>
            <option value="page_visit">Page Visit</option>
          </select>
          <input
            value={filters.username}
            onChange={(e) => setFilters((p) => ({ ...p, username: e.target.value }))}
            onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
            placeholder="Username"
            className="w-32 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
          />
          <label className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-500 shadow-sm">
            <CalendarDays className="h-3.5 w-3.5 text-violet-400" />
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((p) => ({ ...p, dateFrom: e.target.value }))}
              className="bg-transparent text-xs font-bold text-slate-700 outline-none"
            />
          </label>
          <label className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-500 shadow-sm">
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((p) => ({ ...p, dateTo: e.target.value }))}
              className="bg-transparent text-xs font-bold text-slate-700 outline-none"
            />
          </label>
          <button
            onClick={applyFilters}
            className="rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-black text-white shadow-md transition-all hover:bg-gradient-to-r hover:from-violet-600 hover:to-fuchsia-500 active:scale-[0.97]"
          >
            Apply
          </button>
          <button
            onClick={clearFilters}
            className="rounded-2xl bg-gradient-to-r from-rose-500 to-red-500 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-red-500/25 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            Clear
          </button>
          <button
            onClick={() => exportPDF(tab === 'security' ? 'security' : tab === 'userDetail' ? 'user' : 'view')}
            disabled={exporting || loading}
            title="Download a PDF audit report (login user, time, IP, old vs new changes) for the current filters"
            className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-emerald-500/25 transition-all hover:brightness-110 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            {exporting ? 'Building…' : 'PDF Report'}
          </button>
          {exportMsg && (
            <span className="text-[11px] font-bold tabular-nums text-emerald-600">{exportMsg}</span>
          )}
          <button
            onClick={loadAll}
            title="Refresh"
            className="rounded-2xl border border-slate-200 bg-white p-2.5 text-slate-500 shadow-sm transition-all hover:border-violet-300 hover:text-violet-600"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-3 border-b border-red-100 bg-gradient-to-r from-red-50 to-rose-50 px-5 py-3 text-sm font-medium text-red-700">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white shadow-md shadow-red-500/30">
              <AlertCircle className="h-4 w-4" />
            </span>
            {error}
          </div>
        )}

        {/* DASHBOARD */}
        {tab === 'dashboard' && (
          <div className="p-4 sm:p-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              <StatCard
                value={summary?.todayActive?.length ?? 0}
                label="Active Today"
                gradient="from-indigo-500 to-violet-600 shadow-indigo-500/30"
                icon={User}
              />
              <StatCard
                value={(summary?.totalLogins ?? 0).toLocaleString()}
                label="Logins"
                gradient="from-pink-500 to-rose-500 shadow-pink-500/30"
                icon={KeyRound}
              />
              <StatCard
                value={(productivity?.totals?.totalClicks ?? 0).toLocaleString()}
                label="Clicks"
                gradient="from-sky-400 to-cyan-500 shadow-sky-500/30"
                icon={Zap}
              />
              <StatCard
                value={(productivity?.totals?.totalKeyStrokes ?? 0).toLocaleString()}
                label="Keys"
                gradient="from-emerald-400 to-teal-500 shadow-emerald-500/30"
                icon={Activity}
              />
              <StatCard
                value={formatDuration(productivity?.totals?.totalActiveSeconds ?? 0)}
                label="Active Time"
                gradient="from-amber-400 to-orange-500 shadow-amber-500/30"
                icon={TrendingUp}
              />
              <StatCard
                value={(summary?.totalLogs ?? 0).toLocaleString()}
                label="Total Logs"
                gradient="from-violet-500 to-fuchsia-500 shadow-violet-500/30"
                icon={Globe2}
              />
            </div>

            <div className="mt-5">
              <h3 className="mb-2.5 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                Active Today
              </h3>
              {summary?.todayActive?.length ? (
                <div className="grid gap-2 md:grid-cols-2">
                  {summary.todayActive.map((u) => (
                    <button
                      key={u.username}
                      onClick={() => openUser(u.username)}
                      className="group flex w-full items-center gap-3 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50/70 to-white px-3.5 py-2.5 text-left transition-all hover:-translate-y-px hover:border-emerald-200 hover:shadow-[0_12px_32px_-16px_rgba(16,185,129,0.5)]"
                    >
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-black text-white shadow-md ${avatarGradient(u.username)}`}>
                        {initialsOf(u.username)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-bold text-slate-800">{u.username}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-sky-100 px-1.5 py-px font-mono text-[10px] font-bold text-sky-700">
                            {cleanIp(u.ipAddress)}
                          </span>
                          {u.location && (
                            <span className="flex items-center gap-0.5 text-[10px] font-medium text-slate-500">
                              <MapPin className="h-3 w-3" /> {u.location}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-[10px] font-semibold text-slate-400">
                        {formatDate(u.lastSeen)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
                  <User className="mx-auto h-6 w-6 text-slate-300" />
                  <p className="mt-1.5 text-xs font-bold text-slate-500">No active users in this window</p>
                </div>
              )}
            </div>

            {summary?.actionSummary && summary.actionSummary.length > 0 && (
              <div className="mt-5">
                <h3 className="mb-2.5 text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">
                  Top Actions
                </h3>
                <div className="flex flex-wrap gap-2">
                  {summary.actionSummary.map((row) => (
                    <span
                      key={row.action ?? 'unknown'}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-600"
                    >
                      <span className={`h-2 w-2 rounded-full bg-gradient-to-r ${actionTone(row.action).replace('shadow-red-500/25', '').replace('shadow-amber-500/25', '').replace('shadow-violet-500/25', '').replace('shadow-red-700/25', '').replace('shadow-emerald-500/25', '').replace('shadow-sky-500/25', '').replace('shadow-slate-400/25', '')}`} />
                      {row.action ?? 'unknown'}: <span className="font-black tabular-nums text-slate-900">{row.count.toLocaleString()}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PRODUCTIVITY */}
        {tab === 'productivity' && (
          <div className="p-4 sm:p-5">
            {productivity?.data?.length ? (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {productivity.data.map((u) => {
                  const s = score(u)
                  const totalSecs = (u.totalActiveSeconds || 0) + (u.totalIdleSeconds || 0) + 1
                  const pct = Math.round(((u.totalActiveSeconds || 0) / totalSecs) * 100)
                  const stars = Math.min(5, Math.max(0, Math.round(s)))
                  return (
                    <button
                      key={u.username ?? ''}
                      onClick={() => openUser(u.username)}
                      className="rise-in group rounded-3xl border border-slate-100 bg-white p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-[0_18px_50px_-20px_rgba(139,92,246,0.45)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-[13px] font-black text-white shadow-md ${avatarGradient(u.username)}`}>
                            {initialsOf(u.username)}
                          </span>
                          <span className="truncate text-sm font-black tracking-tight text-slate-900">{u.username}</span>
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black tabular-nums ${
                            s >= 3.5 ? 'bg-emerald-100 text-emerald-700' : s >= 2 ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {s.toFixed(1)}/5
                        </span>
                      </div>
                      <div className="my-2 text-lg leading-none tracking-[0.2em] text-amber-400">
                        {'★'.repeat(stars)}
                        <span className="text-slate-200">{'★'.repeat(5 - stars)}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {[
                          { v: (u.totalClicks || 0).toLocaleString(), l: 'clicks' },
                          { v: (u.totalKeyStrokes || 0).toLocaleString(), l: 'keys' },
                          { v: formatDuration(u.totalActiveSeconds), l: 'active' },
                          { v: formatDuration(u.totalIdleSeconds), l: 'idle' },
                          { v: String(u.totalPages), l: 'pages' },
                          { v: String(u.daysWorked), l: 'days' },
                        ].map((c) => (
                          <span key={c.l} className="rounded-xl bg-slate-50 px-1 py-1.5">
                            <span className="block text-xs font-black tabular-nums text-slate-800">{c.v}</span>
                            <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">{c.l}</span>
                          </span>
                        ))}
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${
                            pct > 70
                              ? 'bg-gradient-to-r from-emerald-400 to-teal-400'
                              : pct > 40
                                ? 'bg-gradient-to-r from-amber-400 to-orange-400'
                                : 'bg-gradient-to-r from-rose-500 to-pink-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-right text-[10px] font-black tabular-nums text-slate-400">{pct}% productive</p>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50 px-6 py-14 text-center">
                <Zap className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-600">No productivity data yet</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Rows appear once users generate activity that is written to the productivity log.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ALL ACTIVITY */}
        {tab === 'activity' && (
          <div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] uppercase tracking-[0.14em] text-slate-400">
                    <th className="px-4 py-3.5 font-black">Time (IST)</th>
                    <th className="px-4 py-3.5 font-black">User</th>
                    <th className="px-4 py-3.5 font-black">Action</th>
                    <th className="px-4 py-3.5 font-black">Page / URL</th>
                    <th className="px-4 py-3.5 font-black">IP and Location</th>
                    <th className="px-4 py-3.5 font-black">Details and Reason</th>
                    <th className="px-4 py-3.5 font-black">Fields / Snapshot</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    [0, 1, 2, 3].map((i) => (
                      <tr key={i} className="border-b border-slate-50">
                        <td className="px-4 py-3"><div className="h-3.5 w-32 animate-pulse rounded bg-slate-100" /></td>
                        <td className="px-4 py-3"><div className="h-3.5 w-20 animate-pulse rounded bg-slate-100" /></td>
                        <td className="px-4 py-3"><div className="h-5 w-16 animate-pulse rounded-full bg-slate-100" /></td>
                        <td className="px-4 py-3"><div className="h-3.5 w-36 animate-pulse rounded bg-slate-100" /></td>
                        <td className="px-4 py-3"><div className="h-5 w-24 animate-pulse rounded bg-slate-100" /></td>
                        <td className="px-4 py-3"><div className="h-3.5 w-44 animate-pulse rounded bg-slate-100" /></td>
                        <td className="px-4 py-3"><div className="h-6 w-20 animate-pulse rounded bg-slate-100" /></td>
                      </tr>
                    ))
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-14 text-center">
                        <Activity className="mx-auto h-8 w-8 text-slate-300" />
                        <p className="mt-2 text-sm font-bold text-slate-600">No activity logs found for current filters</p>
                        <p className="mt-0.5 text-xs text-slate-400">Widen the date range or clear the search.</p>
                      </td>
                    </tr>
                  ) : (
                    logs.map((l) => (
                      <tr key={l.id} className="border-b border-slate-50 transition-colors last:border-0 hover:bg-violet-50/50">
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <span className="flex items-center gap-1.5 font-bold text-slate-700">
                            <Clock3 className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                            {formatDate(l.createdAt)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            onClick={() => openUser(l.username)}
                            className="inline-flex items-center gap-1.5 font-bold text-slate-900 transition-colors hover:text-violet-700"
                          >
                            <span className={`flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br text-[10px] font-black text-white ${avatarGradient(l.username)}`}>
                              {initialsOf(l.username)}
                            </span>
                            {l.username || '-'}
                          </button>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-black text-white shadow-md ${actionTone(l.action)}`}>
                            {l.action}
                          </span>
                        </td>
                        <td className="max-w-[180px] px-4 py-2.5">
                          <span className="block truncate font-medium text-slate-700" title={l.page ?? ''}>
                            {l.page || '-'}
                          </span>
                          {l.patientId && (
                            <span className="mt-0.5 inline-block rounded-md bg-violet-100 px-1.5 py-px text-[10px] font-black text-violet-700">
                              Ref: {l.patientId}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="rounded-lg border border-slate-150 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-700">
                            {cleanIp(l.ipAddress)}
                          </span>
                          {l.location && (
                            <span className="ml-1.5 text-[10px] font-medium text-slate-500">{l.location}</span>
                          )}
                        </td>
                        <td className="max-w-[240px] px-4 py-2.5">
                          <div className="truncate font-medium text-slate-600" title={l.details ?? ''}>{l.details}</div>
                          {l.reason && (
                            <div className="mt-1 inline-block rounded-lg border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                              Reason: {l.reason}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <div className="flex gap-1.5">
                            {l.fieldChanges && (
                              <button
                                onClick={() => setViewFieldChanges(l.fieldChanges)}
                                className="rounded-xl border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-black text-violet-700 transition-all hover:bg-violet-600 hover:text-white"
                              >
                                Diffs
                              </button>
                            )}
                            {l.snapshot && (
                              <button
                                onClick={() => setViewSnapshot(l.snapshot)}
                                className="rounded-xl border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-black text-red-700 transition-all hover:bg-red-500 hover:text-white"
                              >
                                Photo
                              </button>
                            )}
                            {!l.fieldChanges && !l.snapshot && <span className="text-slate-300">-</span>}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
              <span className="text-[11px] font-semibold text-slate-500">
                Page <strong className="font-black text-slate-800">{page}</strong> of{' '}
                <strong className="font-black text-slate-800">{totalPages}</strong>
                <span className="mx-1.5 text-slate-300">•</span>
                {logs.length} of {total.toLocaleString()} records
              </span>
              <div className="flex gap-1.5">
                <button
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => p - 1)}
                  className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-[11px] font-black text-slate-700 shadow-sm transition-all hover:border-violet-300 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <button
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="flex items-center gap-1 rounded-2xl bg-slate-900 px-4 py-2 text-[11px] font-black text-white shadow-md transition-all hover:bg-gradient-to-r hover:from-violet-600 hover:to-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SECURITY */}
        {tab === 'security' && (
          <div className="p-4 sm:p-5">
            <div className="relative mb-4 overflow-hidden rounded-3xl border border-red-100 bg-gradient-to-r from-red-500 via-rose-500 to-red-500 p-5 text-white shadow-lg shadow-red-500/25">
              <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/20 blur-3xl" />
              <div className="relative flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 text-sm font-black tracking-tight">
                    <ShieldAlert className="h-5 w-5" /> Audit trail: critical edits, deletions and security events
                  </h3>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-white/85">
                    Deletions, failed logins and edits from the {SECURITY_SCAN_LIMIT} most recent matching
                    records. Narrow the date range or username to audit a specific window.
                  </p>
                </div>
                <button
                  onClick={() => exportPDF('security')}
                  disabled={exporting || loading}
                  title="Download a PDF of the security events (edits with old vs new, deletes, failed logins)"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-white px-4 py-2.5 text-xs font-black text-red-700 shadow-md transition-all hover:brightness-110 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  {exporting ? 'Building…' : 'Export security PDF'}
                </button>
              </div>
            </div>
            <div className="overflow-hidden rounded-3xl border border-slate-100">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1000px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] uppercase tracking-[0.14em] text-slate-400">
                      <th className="px-4 py-3.5 font-black">Time (IST)</th>
                      <th className="px-4 py-3.5 font-black">User</th>
                      <th className="px-4 py-3.5 font-black">Action</th>
                      <th className="px-4 py-3.5 font-black">Page / URL</th>
                      <th className="px-4 py-3.5 font-black">IP and Location</th>
                      <th className="px-4 py-3.5 font-black">Details and Reason</th>
                      <th className="px-4 py-3.5 font-black">Proof / Diffs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                          Loading...
                        </td>
                      </tr>
                    ) : securityLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-14 text-center">
                          <ShieldCheck className="mx-auto h-8 w-8 text-emerald-300" />
                          <p className="mt-2 text-sm font-bold text-slate-600">All clear — no critical events</p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            Nothing suspicious in the most recent {SECURITY_SCAN_LIMIT} records.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      securityLogs.map((l) => {
                        const isAlert =
                          (l.action ?? '').toLowerCase().includes('delete') ||
                          (l.action ?? '').toLowerCase().includes('login_failed')
                        return (
                          <tr
                            key={l.id}
                            className={`border-b border-slate-50 last:border-0 ${
                              isAlert ? 'bg-red-50/70 hover:bg-red-50' : 'bg-amber-50/50 hover:bg-amber-50'
                            }`}
                          >
                            <td className="whitespace-nowrap px-4 py-2.5 font-bold text-slate-700">
                              {formatDate(l.createdAt)}
                            </td>
                            <td className="px-4 py-2.5">
                              <button
                                onClick={() => openUser(l.username)}
                                className="font-bold text-slate-900 hover:text-red-700 hover:underline"
                              >
                                {l.username || '-'}
                              </button>
                            </td>
                            <td className="px-4 py-2.5">
                              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black text-white shadow-md ${actionTone(l.action)}`}>
                                {isAlert && <ShieldAlert className="h-3 w-3" />}
                                {l.action}
                              </span>
                            </td>
                            <td className="max-w-[160px] truncate px-4 py-2.5 font-semibold text-slate-600" title={l.page ?? ''}>{l.page}</td>
                            <td className="px-4 py-2.5">
                              <span className="rounded-lg border border-slate-150 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-700">
                                {cleanIp(l.ipAddress)}
                              </span>
                              {l.location && <span className="ml-1.5 text-[10px] font-medium text-slate-500">{l.location}</span>}
                            </td>
                            <td className="max-w-[260px] px-4 py-2.5">
                              <div className={isAlert ? 'font-bold text-red-900' : 'font-medium text-slate-600'}>
                                {l.details}
                              </div>
                              {l.reason && (
                                <div className="mt-1 inline-block rounded-lg border border-red-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                  Deletion/Edit Reason: {l.reason}
                                </div>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5">
                              <div className="flex gap-1.5">
                                {l.fieldChanges && (
                                  <button
                                    onClick={() => setViewFieldChanges(l.fieldChanges)}
                                    className="rounded-xl border border-violet-200 bg-white px-2.5 py-1 text-[10px] font-black text-violet-700 transition-all hover:bg-violet-600 hover:text-white"
                                  >
                                    Diffs
                                  </button>
                                )}
                                {l.snapshot && (
                                  <button
                                    onClick={() => setViewSnapshot(l.snapshot)}
                                    className="rounded-xl border border-red-200 bg-white px-2.5 py-1 text-[10px] font-black text-red-700 transition-all hover:bg-red-500 hover:text-white"
                                  >
                                    Photo
                                  </button>
                                )}
                                {!l.fieldChanges && !l.snapshot && <span className="text-slate-300">-</span>}
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* LOGINS */}
        {tab === 'logins' && (
          <div className="p-4 sm:p-5">
            {summary?.recentLogins?.length ? (
              <div className="grid gap-2 md:grid-cols-2">
                {summary.recentLogins.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => openUser(l.username)}
                    className="group flex w-full items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3 text-left shadow-sm transition-all hover:-translate-y-px hover:border-violet-200 hover:shadow-[0_14px_40px_-20px_rgba(139,92,246,0.4)]"
                  >
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-black text-white shadow-md ${avatarGradient(l.username)}`}>
                      {initialsOf(l.username)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[13px] font-black text-slate-900">
                        <LogIn className="h-3.5 w-3.5 text-emerald-500" />
                        <span className="truncate">{l.username}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-medium text-slate-400">
                        <MonitorSmartphone className="h-3 w-3 shrink-0" />
                        <span className="truncate">{l.userAgent?.substring(0, 80) || '-'}</span>
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-sky-100 px-1.5 py-px font-mono text-[10px] font-bold text-sky-700">
                          {cleanIp(l.ipAddress)}
                        </span>
                        {l.location && (
                          <span className="flex items-center gap-0.5 text-[10px] font-medium text-slate-500">
                            <MapPin className="h-3 w-3" /> {l.location}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[10px] font-bold tabular-nums text-slate-400">
                      {formatDate(l.createdAt)}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50 px-6 py-14 text-center">
                <KeyRound className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-600">No logins yet</p>
                <p className="mt-0.5 text-xs text-slate-400">Login events will stream in here.</p>
              </div>
            )}
          </div>
        )}

        {/* USER DETAIL */}
        {tab === 'userDetail' && (
          <div>
            {detailLoading && (
              <div className="space-y-2.5 px-5 py-8">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex animate-pulse items-center gap-3 rounded-2xl bg-slate-50 p-3.5">
                    <div className="h-11 w-11 rounded-2xl bg-slate-200" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-1/3 rounded bg-slate-200" />
                      <div className="h-2 w-2/3 rounded bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!detailLoading && userDetail && (
              <div>
                <div className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-5 py-5 text-white">
                  <div aria-hidden className="pointer-events-none absolute inset-0">
                    <div className="absolute -right-10 -top-14 h-44 w-44 rounded-full bg-violet-500/30 blur-3xl" />
                    <div className="absolute -left-8 bottom-[-3.5rem] h-36 w-36 rounded-full bg-cyan-400/20 blur-3xl" />
                  </div>
                  <div className="relative flex flex-wrap items-center gap-4">
                    <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-lg font-black text-white shadow-lg ring-1 ring-white/30 ${avatarGradient(userDetail.username)}`}>
                      {initialsOf(userDetail.username)}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-black tracking-tight">{userDetail.username}</h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300">
                        <span><strong className="font-black text-white">{userDetail.stats.totalActions.toLocaleString()}</strong> actions</span>
                        <span className="text-slate-500">•</span>
                        <span><strong className="font-black text-white">{userDetail.stats.activeDays}</strong> days</span>
                        <span className="text-slate-500">•</span>
                        <span><strong className="font-black text-white">{userDetail.stats.uniquePages}</strong> pages</span>
                        <span className="text-slate-500">•</span>
                        <span><strong className="font-black text-white">{userDetail.stats.totalLogins}</strong> logins</span>
                        {userDetail.stats.totalCreates > 0 && (
                          <span className="rounded-full bg-violet-500/25 px-2 py-0.5 text-[10px] font-black text-violet-200 ring-1 ring-violet-400/30">
                            {userDetail.stats.totalCreates} creates
                          </span>
                        )}
                        {userDetail.stats.totalUpdates > 0 && (
                          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-200 ring-1 ring-amber-300/30">
                            {userDetail.stats.totalUpdates} updates
                          </span>
                        )}
                        {userDetail.stats.totalDeletes > 0 && (
                          <span className="rounded-full bg-red-500/25 px-2 py-0.5 text-[10px] font-black text-red-200 ring-1 ring-red-400/30">
                            {userDetail.stats.totalDeletes} deletes
                          </span>
                        )}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Fingerprint className="h-3.5 w-3.5" />
                        First: {formatDate(userDetail.stats.firstSeen)}
                        <span className="text-slate-600">•</span>
                        Last: {formatDate(userDetail.stats.lastSeen)}
                      </p>
                    </div>
                    <button
                      onClick={() => exportPDF('user')}
                      disabled={exporting}
                      title="Download a PDF audit report for this user (logins, IPs, old vs new changes)"
                      className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-white/10 px-4 py-2.5 text-xs font-black text-white ring-1 ring-white/25 backdrop-blur transition-all hover:bg-white/20 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                      {exporting ? 'Building…' : `PDF: ${userDetail.username}`}
                    </button>
                  </div>
                </div>

                {userDetail.productivity.length > 0 && (
                  <div className="p-4 sm:p-5">
                    <h3 className="mb-2.5 text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">
                      Daily Productivity
                    </h3>
                    <div className="overflow-hidden rounded-2xl border border-slate-100">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[700px] text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] uppercase tracking-[0.14em] text-slate-400">
                              <th className="px-4 py-3 font-black">Date</th>
                              <th className="px-4 py-3 font-black">Clicks</th>
                              <th className="px-4 py-3 font-black">Keys</th>
                              <th className="px-4 py-3 font-black">Active</th>
                              <th className="px-4 py-3 font-black">Idle</th>
                              <th className="px-4 py-3 font-black">Pages</th>
                              <th className="px-4 py-3 font-black">IP</th>
                            </tr>
                          </thead>
                          <tbody>
                            {userDetail.productivity.map((p, i) => (
                              <tr key={p.sessionDate ?? i} className="border-b border-slate-50 last:border-0 hover:bg-violet-50/40">
                                <td className="px-4 py-2.5 font-bold text-slate-800">
                                  {p.sessionDate ? p.sessionDate.slice(0, 10) : '-'}
                                </td>
                                <td className="px-4 py-2.5 tabular-nums text-slate-600">{(p.mouseClicks ?? 0).toLocaleString()}</td>
                                <td className="px-4 py-2.5 tabular-nums text-slate-600">{(p.keyStrokes ?? 0).toLocaleString()}</td>
                                <td className="px-4 py-2.5 font-black text-emerald-700">
                                  {formatDuration(p.activeSeconds)}
                                </td>
                                <td className="px-4 py-2.5 font-bold text-red-600">{formatDuration(p.idleSeconds)}</td>
                                <td className="px-4 py-2.5 tabular-nums text-slate-600">{p.pagesVisited ?? 0}</td>
                                <td className="px-4 py-2.5">
                                  <span className="rounded-lg border border-slate-150 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-700">
                                    {cleanIp(p.ipAddress)}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {userDetail.sessions.length > 0 && (
                  <div className="px-4 pb-4 sm:px-5">
                    <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">
                      <LogIn className="h-3.5 w-3.5 text-emerald-500" /> Login Sessions
                    </h3>
                    <div className="space-y-1.5">
                      {userDetail.sessions.map((s) => (
                        <div
                          key={s.id}
                          className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-[11px]"
                        >
                          <span className="rounded-lg bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-700">
                            {cleanIp(s.ipAddress)}
                          </span>
                          {s.location && (
                            <span className="flex items-center gap-0.5 text-[10px] font-medium text-slate-500">
                              <MapPin className="h-3 w-3" /> {s.location}
                            </span>
                          )}
                          <span className="min-w-0 flex-1 truncate text-slate-500">
                            {s.userAgent?.substring(0, 70) || '-'}
                          </span>
                          <span className="font-bold text-slate-700">{formatDate(s.createdAt)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="px-4 pb-5 sm:px-5">
                  <h3 className="mb-2.5 text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">
                    Activity Timeline
                  </h3>
                  {userDetail.activities.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
                      <Activity className="mx-auto h-6 w-6 text-slate-300" />
                      <p className="mt-1.5 text-xs font-bold text-slate-500">No activity for this user</p>
                    </div>
                  ) : (
                    <div className="space-y-2.5 border-l-2 border-dashed border-violet-200 pl-4">
                      {userDetail.activities.map((a) => (
                        <div key={a.id} className="relative rounded-2xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 transition-colors hover:border-violet-200 hover:bg-white">
                          <span className="absolute -left-[23px] top-3.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow" />
                          <div className="flex items-center justify-between gap-2">
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-black text-white shadow-md ${actionTone(a.action)}`}>
                              {a.action}
                            </span>
                            <span className="text-[10px] font-semibold tabular-nums text-slate-400">{formatDate(a.createdAt)}</span>
                          </div>
                          <p className="mt-1 text-[11px] font-bold text-slate-700">{a.page}</p>
                          {a.details && <p className="mt-0.5 text-[10px] text-slate-500">{a.details}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {changeKind && (
        <Modal
          size="lg"
          title={CHANGE_MODES[changeKind].title}
          subtitle={CHANGE_MODES[changeKind].subtitle}
          icon={CHANGE_MODES[changeKind].icon}
          onClose={closeChanges}
        >
          {changeStep === 'select' ? (
            <div className="space-y-4">
              <p className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
                Select the data you want to review. Leave a field on{' '}
                <span className="font-black text-slate-800">All</span> to include everything, then
                press <span className="font-black text-slate-800">Show records</span>.
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                    User
                  </span>
                  <select
                    value={changeFilters.username}
                    onChange={(e) => setChangeFilters((p) => ({ ...p, username: e.target.value }))}
                    className="w-full cursor-pointer rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 shadow-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                  >
                    <option value="">All users</option>
                    {(changeFacets?.usernames ?? []).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Case / record id
                  </span>
                  <select
                    value={changeFilters.ref}
                    onChange={(e) => setChangeFilters((p) => ({ ...p, ref: e.target.value }))}
                    className="w-full cursor-pointer rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 shadow-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                  >
                    <option value="">All records</option>
                    {(changeFacets?.refs ?? []).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Screen / module
                  </span>
                  <select
                    value={changeFilters.screen}
                    onChange={(e) => setChangeFilters((p) => ({ ...p, screen: e.target.value }))}
                    className="w-full cursor-pointer rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 shadow-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                  >
                    <option value="">All screens</option>
                    {(changeFacets?.screens ?? []).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                    From date
                  </span>
                  <input
                    type="date"
                    value={changeFilters.dateFrom}
                    onChange={(e) => setChangeFilters((p) => ({ ...p, dateFrom: e.target.value }))}
                    className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 shadow-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                    To date
                  </span>
                  <input
                    type="date"
                    value={changeFilters.dateTo}
                    onChange={(e) => setChangeFilters((p) => ({ ...p, dateTo: e.target.value }))}
                    className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 shadow-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                  />
                </label>

                <div className="relative sm:col-span-2">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={changeFilters.search}
                    onChange={(e) => setChangeFilters((p) => ({ ...p, search: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || changeLoading) return
                      setChangeStep('records')
                      fetchChanges(changeKind, changeFilters, 1)
                    }}
                    placeholder="Search details, reason, old/new value or IP"
                    className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-xs font-medium shadow-sm outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setChangeFilters(EMPTY_CHANGE_FILTERS)}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-black text-slate-600 shadow-sm transition-all hover:border-slate-300 hover:text-slate-800"
                >
                  Reset filters
                </button>
                <button
                  type="button"
                  disabled={changeLoading}
                  onClick={() => {
                    setChangeStep('records')
                    fetchChanges(changeKind, changeFilters, 1)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-500 px-5 py-2.5 text-xs font-black text-white shadow-md shadow-violet-500/30 transition-all hover:brightness-110 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {changeLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  {changeLoading ? 'Loading…' : 'Show records'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-900">
                    {changeTotal.toLocaleString()} record{changeTotal === 1 ? '' : 's'}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                    {changeScopeLabel(changeKind, changeFilters)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setChangeStep('select')}
                    className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-black text-slate-600 shadow-sm transition-all hover:border-violet-300 hover:text-violet-700"
                  >
                    Change data
                  </button>
                  <button
                    type="button"
                    onClick={printChanges}
                    disabled={changeLoading || Boolean(changeBusy)}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-black text-slate-700 shadow-sm transition-all hover:border-slate-300 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print
                  </button>
                  <button
                    type="button"
                    onClick={exportChangesPDF}
                    disabled={changeLoading || Boolean(changeBusy)}
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3 py-2 text-[11px] font-black text-white shadow-md shadow-emerald-500/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {changeBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    PDF
                  </button>
                </div>
              </div>

              {changeBusy && (
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> {changeBusy}
                </p>
              )}

              <div className="overflow-hidden rounded-2xl border border-slate-100">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] uppercase tracking-[0.14em] text-slate-400">
                        <th className="px-3 py-3 font-black">Time (IST)</th>
                        <th className="px-3 py-3 font-black">User</th>
                        <th className="px-3 py-3 font-black">Action</th>
                        <th className="px-3 py-3 font-black">Case / Record</th>
                        <th className="px-3 py-3 font-black">Screen</th>
                        <th className="px-3 py-3 font-black">What changed</th>
                        <th className="px-3 py-3 font-black">Open</th>
                      </tr>
                    </thead>
                    <tbody>
                      {changeLoading ? (
                        [0, 1, 2, 3].map((i) => (
                          <tr key={i} className="border-b border-slate-50">
                            <td className="px-3 py-3"><div className="h-3.5 w-32 animate-pulse rounded bg-slate-100" /></td>
                            <td className="px-3 py-3"><div className="h-3.5 w-24 animate-pulse rounded bg-slate-100" /></td>
                            <td className="px-3 py-3"><div className="h-5 w-16 animate-pulse rounded-full bg-slate-100" /></td>
                            <td className="px-3 py-3"><div className="h-3.5 w-20 animate-pulse rounded bg-slate-100" /></td>
                            <td className="px-3 py-3"><div className="h-3.5 w-36 animate-pulse rounded bg-slate-100" /></td>
                            <td className="px-3 py-3"><div className="h-3.5 w-48 animate-pulse rounded bg-slate-100" /></td>
                            <td className="px-3 py-3"><div className="h-6 w-12 animate-pulse rounded bg-slate-100" /></td>
                          </tr>
                        ))
                      ) : changeRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-12 text-center">
                            <Activity className="mx-auto h-8 w-8 text-slate-300" />
                            <p className="mt-2 text-sm font-bold text-slate-600">
                              No {changeKind === 'edit' ? 'edit / update' : 'delete'} records for this selection
                            </p>
                            <p className="mt-0.5 text-xs text-slate-400">
                              Widen the date range or pick “All users”.
                            </p>
                          </td>
                        </tr>
                      ) : (
                        changeRows.map((row) => {
                          const href = recordHref(row)
                          return (
                            <tr key={row.id} className="border-b border-slate-50 align-top last:border-0 hover:bg-violet-50/40">
                              <td className="whitespace-nowrap px-3 py-2.5 font-bold text-slate-700">
                                {formatDate(row.createdAt)}
                              </td>
                              <td className="px-3 py-2.5 font-bold text-slate-900">{row.username || '-'}</td>
                              <td className="px-3 py-2.5">
                                <span className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-black text-white shadow-md ${actionTone(row.action)}`}>
                                  {row.action}
                                </span>
                              </td>
                              <td className="px-3 py-2.5">
                                {row.patientId ? (
                                  <span className="rounded-md bg-violet-100 px-1.5 py-px text-[10px] font-black text-violet-700">
                                    {row.patientId}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">-</span>
                                )}
                              </td>
                              <td className="max-w-[190px] px-3 py-2.5">
                                <span className="block truncate font-medium text-slate-600" title={row.page ?? ''}>
                                  {row.page || '-'}
                                </span>
                              </td>
                              <td className="max-w-[300px] px-3 py-2.5">
                                <div className="truncate text-[11px] font-medium text-slate-600" title={row.details ?? ''}>
                                  {row.details || '-'}
                                </div>
                                {row.reason && (
                                  <div className="mt-1 inline-block rounded-lg border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                    Reason: {row.reason}
                                  </div>
                                )}
                                {row.fieldChanges && (
                                  <button
                                    type="button"
                                    onClick={() => setViewFieldChanges(row.fieldChanges)}
                                    className="ml-1.5 mt-1 inline-flex items-center gap-0.5 rounded-lg border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-black text-violet-700 transition-colors hover:bg-violet-600 hover:text-white"
                                  >
                                    <FileDiff className="h-3 w-3" /> Diffs
                                  </button>
                                )}
                              </td>
                              <td className="px-3 py-2.5">
                                {href ? (
                                  <a
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2 py-1 text-[10px] font-black text-sky-700 transition-colors hover:bg-sky-600 hover:text-white"
                                    title={href}
                                  >
                                    View <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <span className="text-slate-300">-</span>
                                )}
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500">
                  Page <strong className="font-black text-slate-800">{changePage}</strong> of{' '}
                  <strong className="font-black text-slate-800">
                    {Math.max(1, Math.ceil(changeTotal / CHANGE_PAGE_SIZE))}
                  </strong>
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={changePage <= 1 || changeLoading}
                    onClick={() => fetchChanges(changeKind, changeFilters, changePage - 1)}
                    className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-black text-slate-700 shadow-sm transition-all hover:border-violet-300 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <button
                    type="button"
                    disabled={
                      changeLoading || changePage >= Math.max(1, Math.ceil(changeTotal / CHANGE_PAGE_SIZE))
                    }
                    onClick={() => fetchChanges(changeKind, changeFilters, changePage + 1)}
                    className="flex items-center gap-1 rounded-2xl bg-slate-900 px-3.5 py-2 text-[11px] font-black text-white shadow-md transition-all hover:bg-gradient-to-r hover:from-violet-600 hover:to-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </Modal>
      )}

      {viewSnapshot && (
        <Modal title="Captured Audit Photo" subtitle="Snapshot captured by the audit hook" icon={Camera} onClose={() => setViewSnapshot(null)}>
          <div className="rounded-2xl bg-slate-950 p-3 text-center">
            {/* Snapshot is a data URL or path captured by the audit hook. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={viewSnapshot} alt="Audit snapshot" className="mx-auto max-h-[60vh] rounded-xl" />
          </div>
        </Modal>
      )}

      {viewFieldChanges && (
        <Modal title="Field Changes" subtitle="Detailed diffs for this audit event" icon={FileDiff} onClose={() => setViewFieldChanges(null)}>
          <pre className="max-h-[50vh] overflow-auto rounded-2xl border border-slate-200 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-emerald-300">
            {(() => {
              try {
                return JSON.stringify(JSON.parse(viewFieldChanges), null, 2)
              } catch {
                return viewFieldChanges
              }
            })()}
          </pre>
        </Modal>
      )}

      {loading && tab === 'activity' && (
        <p className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-400">
          <Info className="h-3.5 w-3.5 animate-pulse text-violet-400" /> Loading the latest activity...
        </p>
      )}
    </div>
  )
}
