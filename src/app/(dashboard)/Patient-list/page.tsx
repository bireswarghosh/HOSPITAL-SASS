'use client'

/**
 * Ported from legacy `templates/Booking App/PatientList.jsx`
 * (route `/Patient-list`).
 *
 * Legacy shape kept: patient table (ID, Name, Email, Mobile, Action ->
 * View Details), name/email search, Prev/Next pager, and the centered popup
 * with lazy tabs (Profile, Ambulance, Nursing, Appointments,
 * Prescriptions, Diagnostic, Health Packages, Manage).
 *
 * Legacy differences worth naming:
 *
 * 1. Data comes from the tenant-gated `/api/booking-patients` endpoints
 *    instead of the unscoped legacy booking-app endpoints, and the search
 *    runs server-side (`q`) rather than filtering only the loaded page.
 * 2. Password hashes and FCM tokens are never selected by the list APIs;
 *    login details are only exposed on the admin-gated credentials endpoint
 *    behind the Manage tab's "sign in as user" action.
 * 3. The Manage tab adds admin actions the legacy screen lacked: account
 *    activate/deactivate (`status`), password reset, sign-in-as-user login
 *    details with copy buttons, membership-card issue, and add-new-user.
 * 4. The prescription file-download URL the legacy screen built does not
 *    exist in this app, so prescriptions show the doctor's note text.
 */

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Ambulance,
  Bell,
  CalendarCheck,
  CalendarDays,
  Check,
  Copy,
  CreditCard,
  Droplet,
  Eye,
  FileText,
  HeartPulse,
  KeyRound,
  LogIn,
  Mail,
  Package,
  Pencil,
  Phone,
  Pill,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  UserPlus,
  UserRound,
  Users,
  X,
} from 'lucide-react'

/** Dialling codes offered by the Add-new-user popup (+91 India by default). */
const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)' },
  { code: '+880', label: 'Bangladesh (+880)' },
  { code: '+92', label: 'Pakistan (+92)' },
  { code: '+977', label: 'Nepal (+977)' },
  { code: '+94', label: 'Sri Lanka (+94)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+966', label: 'Saudi Arabia (+966)' },
  { code: '+974', label: 'Qatar (+974)' },
  { code: '+965', label: 'Kuwait (+965)' },
  { code: '+1', label: 'USA / Canada (+1)' },
  { code: '+44', label: 'United Kingdom (+44)' },
  { code: '+61', label: 'Australia (+61)' },
  { code: '+65', label: 'Singapore (+65)' },
  { code: '+60', label: 'Malaysia (+60)' },
] as const

const GENDER_OPTIONS = ['Male', 'Female', 'Others'] as const

type Patient = {
  id: number
  fullName: string
  email: string
  countryCode?: string | null
  mobileNo: string
  gender: string | null
  bloodGroup: string | null
  age: number | null
  weight: number | null
  image: string | null
  status: string | null
  createdAt: string | null
  /** Home-hospital short id (e.g. LORDS). Null = registered before linking. */
  hospitalCode?: string | null
}

type TabKey =
  | 'profile'
  | 'appointments'
  | 'prescriptions'
  | 'medicine'
  | 'healthpackages'
  | 'diagnostic'
  | 'nursing'
  | 'ambulance'
  | 'cards'
  | 'manage'

const TABS: { key: TabKey; label: string; icon: typeof UserRound; accent: string }[] = [
  { key: 'profile', label: 'Profile', icon: UserRound, accent: 'from-sky-500 to-cyan-500' },
  { key: 'appointments', label: 'Appointments', icon: CalendarCheck, accent: 'from-indigo-500 to-violet-500' },
  { key: 'prescriptions', label: 'Prescriptions', icon: Pill, accent: 'from-violet-500 to-purple-500' },
  { key: 'medicine', label: 'Medicine', icon: Bell, accent: 'from-fuchsia-500 to-pink-500' },
  { key: 'healthpackages', label: 'Packages', icon: Package, accent: 'from-cyan-500 to-teal-500' },
  { key: 'diagnostic', label: 'Diagnostic', icon: Stethoscope, accent: 'from-amber-500 to-orange-500' },
  { key: 'nursing', label: 'Nursing', icon: HeartPulse, accent: 'from-emerald-500 to-teal-500' },
  { key: 'ambulance', label: 'Ambulance', icon: Ambulance, accent: 'from-rose-500 to-orange-500' },
  { key: 'cards', label: 'Cards', icon: CreditCard, accent: 'from-fuchsia-500 to-pink-500' },
  { key: 'manage', label: 'Manage', icon: ShieldCheck, accent: 'from-slate-600 to-slate-900' },
]

type HealthCardRow = {
  id: number
  card_number: string
  primary_holder_name: string
  primary_phone_no: string
  expiry_date: string | null
  status: string | null
  plan_name: string | null
  purchase_amount_paid: string | number | null
  enrolled_members_count: number
}

type AmbulanceReq = {
  id: number
  ambulance_name: string
  pickup_address: string
  pickup_area: string
  destination_address: string
  destination_area: string
  status: string | null
}

type NursingBooking = {
  id: number
  package_name: string
  duration: string
  price: string | number | null
  status: string | null
  start_date: string | null
  end_date: string | null
}

type AppointmentRow = {
  id: number
  doctor_name: string
  date: string | null
  time: string | null
  status: string | null
  prescription_by_doctor: string | null
  appointment_type: string | null
}

type DiagnosticRow = {
  id: number
  test_id: number
  status: string | null
  booking_date: string | null
  appointment_date: string | null
  appointment_time: string | null
  diagnostic_prescription: string | null
}

type PackagePurchase = {
  id: number
  package: { packageName: string }
  purchaseAmount: string | number | null
  paymentMethod: string | null
  paymentStatus: string | null
  purchaseDate: string | null
}

type HealthPlan = {
  id: number
  plan_name?: string | null
  name?: string | null
}

type Credentials = {
  id: number
  fullName: string
  mobileNo: string
  hasPassword: boolean
}

type MedicineReminderRow = {
  id: number
  medicine_name: string
  dosage: string
  frequency: string
  days: string[]
  times: string[]
  start_date: string | null
  end_date: string | null
  notes: string
  active: boolean
  created_by: string
}

type TabPayload = {
  patient?: Patient
  pickupRequests?: AmbulanceReq[]
  bookings?: NursingBooking[]
  appointments?: AppointmentRow[]
  data?: DiagnosticRow[]
  purchases?: PackagePurchase[]
  cards?: HealthCardRow[]
  plans?: HealthPlan[]
  reminders?: MedicineReminderRow[]
  error?: string
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function isTodayDate(value: string | null | undefined): boolean {
  const d = parseDate(value)
  if (!d) return false
  const n = new Date()
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
}

function isYesterdayDate(value: string | null | undefined): boolean {
  const d = parseDate(value)
  if (!d) return false
  const y = new Date()
  y.setDate(y.getDate() - 1)
  return d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate()
}

function isWithinDays(value: string | null | undefined, days: number): boolean {
  const d = parseDate(value)
  if (!d) return false
  const past = new Date()
  past.setDate(past.getDate() - days)
  past.setHours(0, 0, 0, 0)
  return d >= past
}

function isThisMonthDate(value: string | null | undefined): boolean {
  const d = parseDate(value)
  if (!d) return false
  const n = new Date()
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth()
}

function isBetweenDates(value: string | null | undefined, start: string, end: string): boolean {
  const d = parseDate(value)
  if (!d) return false
  if (start) {
    const s = new Date(`${start}T00:00:00`)
    if (d < s) return false
  }
  if (end) {
    const e = new Date(`${end}T23:59:59.999`)
    if (d > e) return false
  }
  return true
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function fmtDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function statusPill(status: string | null | undefined): string {
  const s = (status ?? '').toLowerCase()
  if (s === 'completed' || s === 'confirmed' || s === 'success') return 'bg-emerald-100 text-emerald-700'
  if (s === 'cancelled' || s === 'failed') return 'bg-red-100 text-red-700'
  return 'bg-amber-100 text-amber-700'
}

function money(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  const n = Number(v)
  return Number.isFinite(n) ? `₹${n.toLocaleString('en-IN')}` : String(v)
}

export default function PatientListPage() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)
  const [searchInput, setSearchInput] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [activePreset, setActivePreset] = useState('all')
  const [showCharts, setShowCharts] = useState(true)
  const [summary, setSummary] = useState<{ all: number; today: number; inRange: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [autoLoginId, setAutoLoginId] = useState<number | null>(null)
  const [autoLoginError, setAutoLoginError] = useState<string | null>(null)

  const [selected, setSelected] = useState<Patient | null>(null)
  const [activeTab, setActiveTab] = useState<TabKey>('profile')
  const [details, setDetails] = useState<Record<string, TabPayload>>({})
  const [tabLoading, setTabLoading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [form, setForm] = useState({
    fullName: '',
    mobileNo: '',
    gender: '',
    bloodGroup: '',
    age: '',
    weight: '',
  })

  // Manage tab (account status, password, sign-in-as, membership card)
  const [togglingStatus, setTogglingStatus] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordMsg, setPasswordMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [credentials, setCredentials] = useState<Credentials | null>(null)
  const [loadingCreds, setLoadingCreds] = useState(false)
  const [credsError, setCredsError] = useState<string | null>(null)
  const [tempPassword, setTempPassword] = useState<string | null>(null)
  const [issuingTemp, setIssuingTemp] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const [planId, setPlanId] = useState('')
  const [issuingCard, setIssuingCard] = useState(false)
  const [cardMsg, setCardMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Add-new-user popup
  const [showAddUser, setShowAddUser] = useState(false)
  const [addingUser, setAddingUser] = useState(false)
  const [addUserError, setAddUserError] = useState<string | null>(null)
  const [addUserForm, setAddUserForm] = useState({
    fullName: '',
    email: '',
    countryCode: '+91',
    mobileNo: '',
    gender: '',
    password: '',
    confirmPassword: '',
    hospitalId: '',
  })

  /** Opens the popup with Hospital ID prefilled from the admin's own
   * hospital, so the new login is linked without typing (still editable). */
  const openAddUser = async () => {
    setAddUserError(null)
    try {
      const me = await fetch('/api/auth/me', { cache: 'no-store' }).then((x) => x.json())
      const code = (me?.hospital?.code ?? '') as string
      setAddUserForm((prev) => ({ ...prev, hospitalId: code }))
    } catch {
      /* popup still opens; the admin types the ID manually */
    }
    setShowAddUser(true)
  }

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError(null)
    try {
      // The legacy screen loads the newest 100 app patients once and filters
      // them in the browser. Same here: one request, client-side presets and
      // search, so the KPI stats always describe the full loaded registry.
      const r = await fetch('/api/booking-patients?page=1&limit=100', { signal }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to fetch patients')
      setPatients(r.data ?? [])
      setTotal(r.summary?.all ?? r.pagination?.total ?? (r.data?.length ?? 0))
      setSummary(r.summary ?? null)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    void load(ctrl.signal)
    return () => ctrl.abort()
  }, [load])

  const setFromTo = (from: string, to: string) => {
    setDateFrom(from)
    setDateTo(to)
    setPage(1)
  }

  const onDateFrom = (v: string) => {
    setDateFrom(v)
    setActivePreset('custom_range')
    setPage(1)
  }

  const onDateTo = (v: string) => {
    setDateTo(v)
    setActivePreset('custom_range')
    setPage(1)
  }

  const handleManualRefresh = () => {
    setDetails({})
    void load()
  }

  const selectToday = () => {
    setActivePreset('today')
    setFromTo('', '')
  }

  const clearDates = () => {
    setDateFrom('')
    setDateTo('')
    setPage(1)
  }

  const filtering = Boolean(dateFrom || dateTo)

  const filteredPatients = (() => {
    const q = searchInput.trim().toLowerCase()
    return patients.filter((p) => {
      if (q) {
        const hay = `${p.fullName ?? ''} ${p.mobileNo ?? ''} ${p.email ?? ''} ${p.id} ${p.hospitalCode ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (dateFrom || dateTo) return isBetweenDates(p.createdAt, dateFrom, dateTo)
      if (activePreset === 'today') return isTodayDate(p.createdAt)
      if (activePreset === 'yesterday') return isYesterdayDate(p.createdAt)
      if (activePreset === 'week') return isWithinDays(p.createdAt, 7)
      if (activePreset === 'month') return isThisMonthDate(p.createdAt)
      return true
    })
  })()

  const stats = (() => {
    let today = 0
    let yesterday = 0
    let week = 0
    let month = 0
    const byDay = new Map<string, { key: string; label: string; count: number }>()
    let male = 0
    let female = 0
    let unset = 0
    for (const p of patients) {
      if (isTodayDate(p.createdAt)) today++
      if (isYesterdayDate(p.createdAt)) yesterday++
      if (isWithinDays(p.createdAt, 7)) week++
      if (isThisMonthDate(p.createdAt)) month++
      const g = (p.gender ?? '').toLowerCase()
      if (g === 'male' || g === 'm') male++
      else if (g === 'female' || g === 'f') female++
      else unset++
      const d = parseDate(p.createdAt)
      if (d) {
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        const row = byDay.get(key)
        if (row) row.count++
        else byDay.set(key, { key, label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }), count: 1 })
      }
    }
    const trend = [...byDay.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(-12)
    return {
      today,
      yesterday,
      week,
      month,
      total: patients.length,
      trend,
      maxTrend: Math.max(1, ...trend.map((t) => t.count)),
      demographics: [
        { name: 'Male', count: male, color: '#3b82f6' },
        { name: 'Female', count: female, color: '#ec4899' },
        { name: 'Unspecified', count: unset, color: '#94a3b8' },
      ],
      maxDemo: Math.max(1, male, female, unset),
    }
  })()

  const totalPages = Math.max(1, Math.ceil(filteredPatients.length / pageSize))
  const pagedPatients = filteredPatients.slice((page - 1) * pageSize, page * pageSize)

  useEffect(() => {
    setPage(1)
  }, [searchInput, activePreset, dateFrom, dateTo, pageSize])

  const fetchTab = useCallback(async (patientId: number, tab: TabKey) => {
    setTabLoading(true)
    try {
      if (tab === 'cards') {
        const patient = patients.find((p) => p.id === patientId)
        const query = encodeURIComponent(patient?.mobileNo ?? '')
        const r = await fetch(`/api/v1/health-cards/list?query=${query}&limit=5`, { cache: 'no-store' }).then((x) => x.json())
        if (!r.success) throw new Error(r.message || 'Failed to load health cards')
        setDetails((prev) => ({ ...prev, cards: { cards: (r.cards ?? []) as HealthCardRow[] } }))
      } else if (tab === 'medicine') {
        const r = await fetch(`/api/medicine-reminders?patientId=${patientId}&limit=200`, { cache: 'no-store' }).then((x) => x.json())
        if (!r.success) throw new Error(r.message || 'Failed to load medicine reminders')
        setDetails((prev) => ({ ...prev, medicine: { reminders: (r.reminders ?? []) as MedicineReminderRow[] } }))
      } else if (tab === 'manage') {
        const r = await fetch('/api/v1/health-cards/plans', { cache: 'no-store' }).then((x) => x.json())
        if (!r.success) throw new Error(r.message || 'Failed to load membership plans')
        setDetails((prev) => ({ ...prev, manage: { plans: ((r.plans ?? []) as HealthPlan[]) } }))
      } else {
        const r = await fetch(`/api/booking-patients/${patientId}?tab=${tab}`).then((x) => x.json())
        if (!r.success) throw new Error(r.error || r.message || 'Failed to load details')
        setDetails((prev) => ({ ...prev, [tab]: r }))
      }
    } catch (e) {
      setDetails((prev) => ({ ...prev, [tab]: { error: (e as Error).message } }))
    } finally {
      setTabLoading(false)
    }
  }, [patients])

  const openDrawer = (p: Patient) => {
    setSelected(p)
    setActiveTab('profile')
    setDetails({})
    setEditing(false)
    setSaveError(null)
    resetManageState()
    void fetchTab(p.id, 'profile')
  }

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab)
    setEditing(false)
    setSaveError(null)
    if (selected && !details[tab]) void fetchTab(selected.id, tab)
  }

  const resetManageState = () => {
    setStatusError(null)
    setNewPassword('')
    setPasswordMsg(null)
    setCredentials(null)
    setCredsError(null)
    setTempPassword(null)
    setCopied(null)
    setPlanId('')
    setCardMsg(null)
  }

  const toggleStatus = async () => {
    if (!selected || togglingStatus) return
    const current = (selected.status ?? 'ACTIVE').toUpperCase()
    const next = current === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    setTogglingStatus(true)
    setStatusError(null)
    try {
      const r = await fetch(`/api/booking-patients/${selected.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to update status')
      const updated = { ...selected, status: next }
      setSelected(updated)
      setPatients((prev) => prev.map((row) => (row.id === updated.id ? { ...row, status: next } : row)))
      setDetails((prev) => ({ ...prev, profile: { ...prev.profile, patient: { ...prev.profile?.patient, ...updated } as Patient } }))
    } catch (e) {
      setStatusError((e as Error).message)
    } finally {
      setTogglingStatus(false)
    }
  }

  const savePassword = async () => {
    if (!selected || savingPassword) return
    setSavingPassword(true)
    setPasswordMsg(null)
    try {
      if (newPassword.length < 4) throw new Error('Password must be at least 4 characters')
      const r = await fetch(`/api/booking-patients/${selected.id}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to update password')
      setPasswordMsg({ ok: true, text: 'Password updated successfully' })
      setNewPassword('')
      setCredentials(null)
    } catch (e) {
      setPasswordMsg({ ok: false, text: (e as Error).message })
    } finally {
      setSavingPassword(false)
    }
  }

  const loadCredentials = async () => {
    if (!selected || loadingCreds) return
    setLoadingCreds(true)
    setCredsError(null)
    try {
      const r = await fetch(`/api/booking-patients/${selected.id}/credentials`).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to load login details')
      setCredentials(r.data as Credentials)
    } catch (e) {
      setCredsError((e as Error).message)
    } finally {
      setLoadingCreds(false)
    }
  }

  const issueTempPassword = async () => {
    if (!selected || issuingTemp) return
    setIssuingTemp(true)
    setCredsError(null)
    try {
      const r = await fetch(`/api/booking-patients/${selected.id}/credentials`, {
        method: 'POST',
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to issue temporary password')
      setTempPassword(r.data.temporaryPassword as string)
      setCredentials((prev) => (prev ? { ...prev, hasPassword: true } : prev))
    } catch (e) {
      setCredsError((e as Error).message)
    } finally {
      setIssuingTemp(false)
    }
  }

  const autoLoginAsPatient = async (patient: Patient) => {
    if (autoLoginId) return
    setAutoLoginId(patient.id)
    setAutoLoginError(null)
    try {
      const response = await fetch(`/api/booking-patients/${patient.id}/impersonate`, {
        method: 'POST',
      })
      const json = await response.json().catch(() => null)
      if (!response.ok || !json?.success) {
        throw new Error(json?.message ?? 'Could not open the patient panel')
      }
      window.location.href = '/patient'
    } catch (e) {
      setAutoLoginError((e as Error).message)
      setAutoLoginId(null)
    }
  }

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = value
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setCopied(key)
    window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1600)
  }

  const issueCard = async () => {
    if (!selected || issuingCard) return
    setIssuingCard(true)
    setCardMsg(null)
    try {
      if (!planId) throw new Error('Choose a membership plan first')
      const r = await fetch('/api/v1/health-cards/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_id: Number(planId),
          primary_holder_name: selected.fullName,
          primary_phone_no: selected.mobileNo,
          primary_email: selected.email || undefined,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to issue card')
      setCardMsg({ ok: true, text: `Membership card ${r.data?.card_number ?? ''} issued`.trim() })
      setDetails((prev) => {
        const next = { ...prev }
        delete next.cards
        return next
      })
      if (activeTab === 'cards') void fetchTab(selected.id, 'cards')
    } catch (e) {
      setCardMsg({ ok: false, text: (e as Error).message })
    } finally {
      setIssuingCard(false)
    }
  }

  const addUser = async () => {
    if (addingUser) return
    setAddingUser(true)
    setAddUserError(null)
    try {
      const payload = {
        fullName: addUserForm.fullName.trim(),
        email: addUserForm.email.trim(),
        countryCode: addUserForm.countryCode,
        mobileNo: addUserForm.mobileNo.replace(/\D/g, ''),
        gender: addUserForm.gender,
        password: addUserForm.password,
        confirmPassword: addUserForm.confirmPassword,
        hospital_code: addUserForm.hospitalId.trim(),
      }
      if (
        !payload.fullName ||
        !payload.email ||
        !payload.countryCode ||
        !payload.mobileNo ||
        !payload.gender ||
        !payload.password ||
        !payload.confirmPassword
      ) {
        throw new Error('All fields are required')
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
        throw new Error('Enter a valid email address')
      }
      if (payload.mobileNo.length < 6 || payload.mobileNo.length > 15) {
        throw new Error('Enter a valid mobile number')
      }
      if (payload.password.length < 6) {
        throw new Error('Password must be at least 6 characters')
      }
      if (payload.password !== payload.confirmPassword) {
        throw new Error('Passwords do not match')
      }
      const res = await fetch('/api/v1/patient-auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { message?: string } | null
        throw new Error(err?.message || 'Failed to create user')
      }
      const created = (await res.json().catch(() => ({}))) as { patient?: unknown }
      if (!created.patient) throw new Error('Failed to create user')
      setShowAddUser(false)
      setAddUserForm({
        fullName: '',
        email: '',
        countryCode: '+91',
        mobileNo: '',
        gender: '',
        password: '',
        confirmPassword: '',
        hospitalId: '',
      })
      handleManualRefresh()
    } catch (e) {
      setAddUserError((e as Error).message)
    } finally {
      setAddingUser(false)
    }
  }

  const startEditing = (p: Patient) => {
    setForm({
      fullName: p.fullName ?? '',
      mobileNo: p.mobileNo ?? '',
      gender: p.gender ?? '',
      bloodGroup: p.bloodGroup ?? '',
      age: p.age === null || p.age === undefined ? '' : String(p.age),
      weight: p.weight === null || p.weight === undefined ? '' : String(p.weight),
    })
    setSaveError(null)
    setEditing(true)
  }

  const saveProfile = async () => {
    if (!selected || saving) return
    setSaving(true)
    setSaveError(null)
    try {
      const payload = {
        fullName: form.fullName.trim(),
        mobileNo: form.mobileNo.trim(),
        gender: form.gender === '' ? null : form.gender,
        bloodGroup: form.bloodGroup === '' ? null : form.bloodGroup,
        age: form.age === '' ? null : Number(form.age),
        weight: form.weight === '' ? null : Number(form.weight),
      }
      const r = await fetch(`/api/booking-patients/${selected.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to update patient')
      const updated = r.patient as Patient
      setDetails((prev) => ({ ...prev, profile: { ...prev.profile, patient: updated } }))
      setSelected(updated)
      setPatients((prev) => prev.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)))
      setEditing(false)
    } catch (e) {
      setSaveError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const renderTabContent = () => {
    const data = details[activeTab]
    if (tabLoading && !data) {
      return (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-slate-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 rounded bg-slate-100" />
                  <div className="h-3 w-1/3 rounded bg-slate-100" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )
    }
    if (!data) return null
    if (data.error) {
      return (
        <div className="rounded-2xl border border-red-200 bg-gradient-to-br from-red-50 to-rose-50 px-4 py-6 text-center">
          <p className="text-sm font-bold text-red-600">{data.error}</p>
          <button
            onClick={() => selected && void fetchTab(selected.id, activeTab)}
            className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )
    }

    switch (activeTab) {
      case 'profile': {
        const p = data.patient as Patient | undefined
        if (!p) return <p className="text-sm text-slate-500">No profile found.</p>
        if (editing) {
          const inputCls =
            'mt-1.5 w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-500/15'
          return (
            <div>
              {saveError && (
                <p className="mb-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
                  {saveError}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Name *</span>
                  <input
                    value={form.fullName}
                    onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                    maxLength={100}
                    className={inputCls}
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Email (read-only)</span>
                  <input value={p.email || '—'} readOnly className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-500 outline-none" />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Mobile *</span>
                  <input
                    value={form.mobileNo}
                    onChange={(e) => setForm((f) => ({ ...f, mobileNo: e.target.value }))}
                    maxLength={15}
                    className={inputCls}
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Gender</span>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
                    className={inputCls}
                  >
                    <option value="">N/A</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Blood Group</span>
                  <select
                    value={form.bloodGroup}
                    onChange={(e) => setForm((f) => ({ ...f, bloodGroup: e.target.value }))}
                    className={inputCls}
                  >
                    <option value="">N/A</option>
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Age</span>
                  <input
                    type="number"
                    min={0}
                    max={150}
                    value={form.age}
                    onChange={(e) => setForm((f) => ({ ...f, age: e.target.value }))}
                    placeholder="N/A"
                    className={inputCls}
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Weight (kg)</span>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    step="any"
                    value={form.weight}
                    onChange={(e) => setForm((f) => ({ ...f, weight: e.target.value }))}
                    placeholder="N/A"
                    className={inputCls}
                  />
                </label>
                <p className="text-xs text-slate-400 sm:col-span-2">Registered: {fmtDate(p.createdAt)}</p>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => void saveProfile()}
                  disabled={saving}
                  className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white shadow-md shadow-sky-500/25 hover:bg-sky-700 disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
                <button
                  onClick={() => { setEditing(false); setSaveError(null) }}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )
        }
        const tiles: { label: string; value: string; icon: typeof UserRound; accent: string }[] = [
          { label: 'Name', value: p.fullName || '—', icon: UserRound, accent: 'from-sky-500 to-cyan-500' },
          { label: 'Email', value: p.email || '—', icon: Mail, accent: 'from-indigo-500 to-violet-500' },
          { label: 'Mobile', value: p.mobileNo || '—', icon: Phone, accent: 'from-emerald-500 to-teal-500' },
          { label: 'Gender', value: p.gender || 'N/A', icon: Users, accent: 'from-violet-500 to-purple-500' },
          { label: 'Blood Group', value: p.bloodGroup || 'N/A', icon: Droplet, accent: 'from-rose-500 to-red-500' },
          { label: 'Age', value: p.age === null || p.age === undefined ? 'N/A' : `${p.age} yrs`, icon: CalendarDays, accent: 'from-amber-500 to-orange-500' },
          { label: 'Weight', value: p.weight === null || p.weight === undefined ? 'N/A' : `${p.weight} kg`, icon: HeartPulse, accent: 'from-cyan-500 to-teal-500' },
          { label: 'Registered', value: fmtDate(p.createdAt), icon: CalendarCheck, accent: 'from-slate-500 to-slate-700' },
        ]
        return (
          <div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
                Personal Information
              </p>
              <button
                onClick={() => startEditing(p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 px-3.5 py-2 text-xs font-black text-white shadow-md shadow-sky-500/25 transition-all hover:brightness-110 active:scale-[0.97]"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit Profile
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {tiles.map((t) => (
                <div
                  key={t.label}
                  className="group flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow ${t.accent}`}>
                    <t.icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">{t.label}</span>
                    <span className="block truncate text-sm font-bold text-slate-900" title={t.value}>{t.value}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )
      }
      case 'ambulance': {
        const rows = (data.pickupRequests ?? [])
        if (rows.length === 0) return <EmptyState label="No ambulance requests found" hint="Ambulance pickups for this patient will appear here." />
        return (
          <div className="space-y-3">
            <SectionHead count={rows.length} singular="request" plural="requests" />
            {rows.map((req) => (
              <RecordCard
                key={req.id}
                icon={Ambulance}
                accent="from-rose-500 to-orange-500"
                title={req.ambulance_name}
                badge={<StatusBadge status={req.status} />}
              >
                <MetaLine label="From" value={`${req.pickup_address} (${req.pickup_area})`} />
                <MetaLine label="To" value={`${req.destination_address} (${req.destination_area})`} />
              </RecordCard>
            ))}
          </div>
        )
      }
      case 'nursing': {
        const rows = (data.bookings ?? [])
        if (rows.length === 0) return <EmptyState label="No nursing bookings found" hint="Nursing packages booked for this patient will appear here." />
        return (
          <div className="space-y-3">
            <SectionHead count={rows.length} singular="booking" plural="bookings" />
            {rows.map((b) => (
              <RecordCard
                key={b.id}
                icon={HeartPulse}
                accent="from-emerald-500 to-teal-500"
                title={b.package_name}
                badge={<StatusBadge status={b.status} />}
              >
                <MetaLine label="Duration" value={b.duration} />
                <MetaLine label="Price" value={money(b.price)} />
                <MetaLine label="Period" value={`${fmtDate(b.start_date)} → ${fmtDate(b.end_date)}`} />
              </RecordCard>
            ))}
          </div>
        )
      }
      case 'appointments': {
        const rows = (data.appointments ?? [])
        if (rows.length === 0) return <EmptyState label="No appointments found" hint="Doctor appointments for this patient will appear here." />
        return (
          <div className="space-y-3">
            <SectionHead count={rows.length} singular="appointment" plural="appointments" />
            {rows.map((a) => (
              <RecordCard
                key={a.id}
                icon={CalendarCheck}
                accent="from-indigo-500 to-violet-500"
                title={a.doctor_name}
                badge={<StatusBadge status={a.status} />}
              >
                <MetaLine label="Schedule" value={`${fmtDate(a.date)}${a.time ? ` · ${a.time}` : ''}`} />
                <MetaLine label="Type" value={a.appointment_type || '—'} />
              </RecordCard>
            ))}
          </div>
        )
      }
      case 'prescriptions': {
        const rows = (data.appointments ?? [])
        if (rows.length === 0) return <EmptyState label="No prescriptions found" hint="Doctor prescriptions for this patient will appear here." />
        return (
          <div className="space-y-3">
            <SectionHead count={rows.length} singular="prescription" plural="prescriptions" />
            {rows.map((a) => (
              <RecordCard
                key={a.id}
                icon={Pill}
                accent="from-violet-500 to-purple-500"
                title={a.doctor_name}
                subtitle={fmtDate(a.date)}
              >
                <p className="mt-2 flex gap-2 rounded-xl bg-violet-50/70 p-3 text-[13px] leading-relaxed text-slate-700">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                  <span>{a.prescription_by_doctor}</span>
                </p>
              </RecordCard>
            ))}
          </div>
        )
      }
      case 'diagnostic': {
        const rows = (data.data ?? [])
        if (rows.length === 0) return <EmptyState label="No diagnostic bookings found" hint="Lab / diagnostic bookings for this patient will appear here." />
        return (
          <div className="space-y-3">
            <SectionHead count={rows.length} singular="booking" plural="bookings" />
            {rows.map((t) => (
              <RecordCard
                key={t.id}
                icon={Stethoscope}
                accent="from-amber-500 to-orange-500"
                title={`Test #${t.test_id}`}
                badge={<StatusBadge status={t.status} />}
              >
                <MetaLine label="Booked" value={fmtDate(t.booking_date)} />
                <MetaLine label="Appointment" value={`${fmtDate(t.appointment_date)}${t.appointment_time ? ` · ${t.appointment_time}` : ''}`} />
                {t.diagnostic_prescription ? <MetaLine label="Prescription" value={t.diagnostic_prescription} /> : null}
              </RecordCard>
            ))}
          </div>
        )
      }
      case 'healthpackages': {
        const rows = (data.purchases ?? [])
        if (rows.length === 0) return <EmptyState label="No health packages found" hint="Health package purchases for this patient will appear here." />
        return (
          <div className="space-y-3">
            <SectionHead count={rows.length} singular="package" plural="packages" />
            {rows.map((p) => (
              <RecordCard
                key={p.id}
                icon={Package}
                accent="from-cyan-500 to-teal-500"
                title={p.package?.packageName}
                badge={<StatusBadge status={p.paymentStatus} />}
              >
                <MetaLine label="Amount" value={money(p.purchaseAmount)} />
                <MetaLine label="Payment" value={`${p.paymentMethod || '—'} · ${fmtDate(p.purchaseDate)}`} />
              </RecordCard>
            ))}
          </div>
        )
      }
      case 'cards': {
        const rows = (data.cards ?? [])
        if (rows.length === 0) {
          return <EmptyState label="No health card found" hint="Health cards issued to this patient's mobile number will appear here." />
        }
        return (
          <div className="space-y-3">
            <SectionHead count={rows.length} singular="card" plural="cards" />
            {rows.map((card) => (
              <RecordCard
                key={card.id}
                icon={CreditCard}
                accent="from-fuchsia-500 to-pink-500"
                title={card.card_number}
                subtitle={card.plan_name || 'Health Card'}
                badge={<StatusBadge status={card.status} />}
              >
                <MetaLine label="Holder" value={card.primary_holder_name} />
                <MetaLine label="Phone" value={card.primary_phone_no} />
                <MetaLine label="Expiry" value={fmtDate(card.expiry_date)} />
                <MetaLine label="Members" value={card.enrolled_members_count} />
                <MetaLine label="Paid" value={money(card.purchase_amount_paid)} />
              </RecordCard>
            ))}
          </div>
        )
      }
      case 'medicine': {
        const list = (data.reminders ?? []) as MedicineReminderRow[]
        if (list.length === 0) {
          return (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center">
              <p className="text-sm font-bold text-slate-600">No medicine reminders yet.</p>
              <p className="mt-1 text-xs text-slate-400">The patient can add them in the Booking App.</p>
              <Link href="/medicine-reminders" className="mt-3 inline-flex rounded-xl bg-violet-600 px-3 py-1.5 text-[11px] font-black text-white">Manage reminders</Link>
            </div>
          )
        }
        return (
          <div className="overflow-hidden rounded-2xl border border-slate-200">
            <table className="min-w-full text-[12px]">
              <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left">Medicine</th>
                  <th className="px-3 py-2 text-left">Dosage</th>
                  <th className="px-3 py-2 text-left">Schedule</th>
                  <th className="px-3 py-2 text-left">Dates</th>
                  <th className="px-3 py-2 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-bold text-slate-800">{m.medicine_name}</td>
                    <td className="px-3 py-2 text-slate-600">{m.dosage || '—'}</td>
                    <td className="px-3 py-2 text-slate-600">
                      {m.frequency === 'weekly' && m.days.length ? m.days.join(', ') : m.frequency} · {m.times.join(', ')}
                    </td>
                    <td className="px-3 py-2 text-slate-500 tabular-nums">
                      {m.start_date || '—'} → {m.end_date || 'ongoing'}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${m.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                        {m.active ? 'Active' : 'Paused'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
      case 'manage': {
        const active = ((selected?.status ?? 'ACTIVE').toUpperCase() === 'ACTIVE')
        const plans = (data.plans ?? []) as HealthPlan[]
        return (
          <div className="space-y-3">
            {statusError && (
              <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
                {statusError}
              </p>
            )}
            {/* Account status */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow ${active ? 'from-emerald-500 to-teal-500' : 'from-slate-400 to-slate-600'}`}>
                  <Power className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-black text-slate-900">
                    Account {active ? 'Active' : 'Deactivated'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {active ? 'Patient can sign in to the app.' : 'Sign-in is blocked for this patient.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => void toggleStatus()}
                disabled={togglingStatus}
                className={`rounded-xl px-4 py-2 text-xs font-black text-white shadow-md transition-all active:scale-[0.97] disabled:opacity-50 ${active ? 'bg-gradient-to-r from-slate-500 to-slate-700 hover:brightness-110' : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110'}`}
              >
                {togglingStatus ? 'Saving…' : active ? 'Deactivate' : 'Activate'}
              </button>
            </div>

            {/* Change password */}
            <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
              <p className="flex items-center gap-2 text-sm font-black text-slate-900">
                <KeyRound className="h-4 w-4 text-amber-500" /> Change password
              </p>
              {passwordMsg && (
                <p className={`mt-2 rounded-xl border px-3 py-2 text-xs font-bold ${passwordMsg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-600'}`}>
                  {passwordMsg.text}
                </p>
              )}
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 4 chars)"
                  maxLength={100}
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-500/15"
                />
                <button
                  onClick={() => void savePassword()}
                  disabled={savingPassword}
                  className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-black text-white shadow-md shadow-sky-500/25 hover:bg-sky-700 disabled:opacity-50"
                >
                  {savingPassword ? 'Saving…' : 'Set password'}
                </button>
              </div>
            </div>

            {/* Sign in as user */}
            <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-black text-slate-900">
                  <LogIn className="h-4 w-4 text-indigo-500" /> Sign in as user
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => selected && void autoLoginAsPatient(selected)}
                    disabled={!!autoLoginId || ((selected?.status ?? 'ACTIVE').toUpperCase() === 'INACTIVE')}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-black text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <LogIn className="h-3.5 w-3.5" /> {autoLoginId === selected?.id ? 'Opening…' : 'Auto login'}
                  </button>
                  <button
                    onClick={() => void loadCredentials()}
                    disabled={loadingCreds}
                    className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-black text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    {loadingCreds ? 'Loading…' : credentials ? 'Reload details' : 'Show login details'}
                  </button>
                </div>
              </div>
              {credsError && (
                <p className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600">
                  {credsError}
                </p>
              )}
              {credentials && (
                <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Mobile</p>
                      <p className="truncate text-sm font-bold text-slate-900">{credentials.mobileNo || '—'}</p>
                    </div>
                    <button
                      onClick={() => void copyText('mobile', credentials.mobileNo)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-black text-slate-600 hover:bg-slate-100"
                    >
                      {copied === 'mobile' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied === 'mobile' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  {tempPassword ? (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-600">Temporary password — shown once</p>
                        <p className="truncate font-mono text-sm font-black text-slate-900">{tempPassword}</p>
                      </div>
                      <button
                        onClick={() => void copyText('temppass', tempPassword)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-black text-amber-700 hover:bg-amber-100"
                      >
                        {copied === 'temppass' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied === 'temppass' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => void issueTempPassword()}
                      disabled={issuingTemp}
                      className="w-full rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-black text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                    >
                      {issuingTemp ? 'Issuing…' : 'Issue temporary password'}
                    </button>
                  )}
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Passwords are stored hashed and cannot be viewed. Issue a temporary password and share it with {credentials.fullName}; they should change it after signing in.
                  </p>
                </div>
              )}
            </div>

            {/* Assign membership card */}
            <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
              <p className="flex items-center gap-2 text-sm font-black text-slate-900">
                <CreditCard className="h-4 w-4 text-fuchsia-500" /> Assign membership card
              </p>
              {cardMsg && (
                <p className={`mt-2 rounded-xl border px-3 py-2 text-xs font-bold ${cardMsg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-600'}`}>
                  {cardMsg.text}
                </p>
              )}
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <select
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-500/15"
                >
                  <option value="">Choose a plan…</option>
                  {plans.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.plan_name || pl.name || `Plan #${pl.id}`}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => void issueCard()}
                  disabled={issuingCard}
                  className="rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 px-4 py-2 text-xs font-black text-white shadow-md hover:brightness-110 disabled:opacity-50"
                >
                  {issuingCard ? 'Issuing…' : 'Issue card'}
                </button>
              </div>
              {plans.length === 0 && !tabLoading && (
                <p className="mt-2 text-xs text-slate-400">No active membership plans found for this hospital.</p>
              )}
            </div>
          </div>
        )
      }
      default:
        return null
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {autoLoginError && (
        <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">
          {autoLoginError}
          <button onClick={() => setAutoLoginError(null)} className="rounded-lg p-1 hover:bg-amber-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-sky-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-indigo-600/50" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-cyan-400 shadow-lg shadow-sky-500/40">
              <Users className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-cyan-300">Booking App</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                Patient{' '}
                <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
                  Management
                </span>
              </h1>
              <p className="mt-1 text-[13px] text-slate-300">
                {loading ? 'Loading…' : `${total} patient(s) · Page ${page} of ${totalPages}`}
              </p>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-stretch gap-2">
            <HeaderStat
              label="Total"
              value={summary?.all ?? total}
              icon={<Users className="h-4 w-4" />}
              gradient="from-indigo-500 to-violet-500"
              title="All app registrations — click to clear filters"
              onClick={() => { setActivePreset('all'); setFromTo('', ''); setSearchInput('') }}
              active={!filtering && activePreset === 'all'}
            />
            <HeaderStat
              label="Today"
              value={stats.today}
              icon={<CalendarCheck className="h-4 w-4" />}
              gradient="from-emerald-500 to-teal-500"
              title="Registrations dated today — click to select today"
              onClick={selectToday}
              active={activePreset === 'today' && !dateFrom && !dateTo}
            />
            <HeaderStat
              label="Matched"
              value={filteredPatients.length}
              icon={<FileText className="h-4 w-4" />}
              gradient="from-sky-500 to-cyan-500"
              title={filtering ? `Registrations ${dateFrom || '…'} → ${dateTo || '…'}` : 'Records matching the current filter'}
              active={filtering || activePreset !== 'all'}
            />
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, phone, email, ID..."
              className="w-full rounded-xl border border-white/10 bg-white/[0.06] py-2 pl-10 pr-3 text-[13px] font-medium text-white shadow-sm outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-500/20"
            />
          </div>
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white backdrop-blur transition hover:bg-white/20 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Sync Data
          </button>
          <button
            type="button"
            onClick={() => void openAddUser()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-400/25 px-3.5 py-2 text-xs font-bold text-white backdrop-blur transition hover:bg-emerald-400/35"
          >
            <UserPlus className="h-3.5 w-3.5" /> Add User
          </button>
          <button
            type="button"
            onClick={() => setShowCharts((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold backdrop-blur transition ${showCharts ? 'border-cyan-300 bg-cyan-400/25 text-white' : 'border-white/20 bg-white/10 text-slate-200 hover:bg-white/20'}`}
          >
            <TrendingUp className="h-3.5 w-3.5" /> {showCharts ? 'Hide Analytics' : 'Show Analytics'}
          </button>
          <span className="ml-auto text-xs font-semibold text-slate-300">
            {filteredPatients.length} matched · {total} registered
          </span>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {([
          { key: 'today', label: 'Today’s Admissions', icon: CalendarCheck, value: stats.today, sub: stats.today > 0 ? `${stats.today} registered today` : 'None today', color: '#059669', tint: '#ecfdf5' },
          { key: 'yesterday', label: 'Yesterday', icon: CalendarDays, value: stats.yesterday, sub: 'Previous day', color: '#d97706', tint: '#fffbeb' },
          { key: 'week', label: 'Past 7 Days', icon: TrendingUp, value: stats.week, sub: 'Weekly velocity', color: '#2563eb', tint: '#eff6ff' },
          { key: 'all', label: 'Total Registered', icon: Users, value: stats.total, sub: 'Complete registry', color: '#475569', tint: '#f8fafc' },
        ] as const).map((k) => {
          const active = activePreset === k.key && !dateFrom && !dateTo
          const Icon = k.icon
          return (
            <button
              key={k.key}
              type="button"
              onClick={() => { setActivePreset(k.key); setFromTo('', '') }}
              className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-2.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
              style={active ? { borderColor: k.color, boxShadow: `0 6px 16px ${k.color}22` } : undefined}
            >
              <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] transition-opacity duration-300" style={{ background: k.color, opacity: active ? 1 : 0.35 }} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[9px] font-black uppercase tracking-wider text-slate-500">{k.label}</p>
                  <p className="mt-0.5 text-xl font-black leading-none text-slate-900 tabular-nums">{k.value}</p>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition group-hover:scale-110" style={{ background: k.tint, color: k.color }}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-1">
                <p className="truncate text-[9.5px] font-semibold text-slate-400">{k.sub}</p>
                {active ? <span className="shrink-0 rounded px-1 py-0.5 text-[8px] font-black" style={{ background: k.tint, color: k.color }}>ACTIVE</span> : null}
              </div>
            </button>
          )
        })}
      </div>

      {/* Analytics */}
      {showCharts ? (
        <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-black text-slate-800">📊 Admission Volume Trajectory</p>
                <p className="text-[9.5px] text-slate-500">Patient admissions over recent dates</p>
              </div>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">Live Trend</span>
            </div>
            {stats.trend.length === 0 ? (
              <p className="rounded-lg bg-slate-50 py-12 text-center text-[10.5px] font-semibold text-slate-400">No admission dates to chart yet.</p>
            ) : (
              <div className="flex h-36 items-end gap-1">
                {stats.trend.map((t) => (
                  <div key={t.key} className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-[8.5px] font-bold text-slate-500 opacity-0 transition group-hover:opacity-100">{t.count}</span>
                    <div className="w-full rounded-t bg-gradient-to-t from-sky-500 to-cyan-400 transition hover:from-sky-600 hover:to-cyan-300" style={{ height: `${Math.max(4, (t.count / stats.maxTrend) * 112)}px` }} title={`${t.key}: ${t.count} admissions`} />
                    <span className="truncate text-[8px] font-semibold text-slate-400">{t.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <p className="text-[11px] font-black text-slate-800">👥 Patient Demographics</p>
            <p className="text-[9.5px] text-slate-500">Gender distribution</p>
            <div className="mt-3 space-y-2.5">
              {stats.demographics.map((d) => (
                <div key={d.name}>
                  <div className="mb-1 flex justify-between text-[10px] font-bold text-slate-600">
                    <span>{d.name}</span><span>{d.count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(d.count / stats.maxDemo) * 100}%`, background: d.color }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-black uppercase tracking-wider text-slate-400">Presets:</span>
          {[
            ['all', `All Patients (${stats.total})`],
            ['today', `🌟 Today (${stats.today})`],
            ['yesterday', `Yesterday (${stats.yesterday})`],
            ['week', `Last 7 Days (${stats.week})`],
            ['month', `This Month (${stats.month})`],
          ].map(([id, label]) => {
            const active = activePreset === id && !dateFrom && !dateTo
            return (
              <button
                key={id}
                type="button"
                onClick={() => { setActivePreset(id); setFromTo('', '') }}
                className={`rounded-full border px-2.5 py-1 text-[10px] font-bold transition ${active ? 'border-sky-600 bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-md shadow-sky-500/25' : 'border-slate-200 bg-white text-slate-600 hover:border-sky-200 hover:bg-sky-50'}`}
              >
                {label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={`flex items-center gap-1.5 rounded-xl border bg-slate-50 px-2.5 py-1.5 ${dateFrom || dateTo ? 'border-sky-500' : 'border-slate-200'}`}>
            <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-[10px] font-bold text-slate-500">From:</span>
            <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => onDateFrom(e.target.value)} className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-700 outline-none" />
            <span className="text-[10px] font-bold text-slate-500">To:</span>
            <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => onDateTo(e.target.value)} className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-700 outline-none" />
          </div>
          {(activePreset !== 'all' || dateFrom || dateTo || searchInput) ? (
            <button type="button" onClick={() => { setActivePreset('all'); setFromTo('', ''); setSearchInput('') }} className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[10.5px] font-bold text-red-600 hover:bg-red-100">✕ Reset Filters</button>
          ) : null}
        </div>
      </div>

      {(dateFrom || dateTo) ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-[11px] font-bold text-sky-800">
          <span>📅 Custom Date Range Active: {dateFrom ? fmtDate(dateFrom) : 'Start'} ➔ {dateTo ? fmtDate(dateTo) : 'Today'} <span className="ml-2 rounded bg-sky-600 px-1.5 py-0.5 text-[9.5px] text-white">{filteredPatients.length} found</span></span>
          <button type="button" onClick={clearDates} className="text-[10.5px] font-bold text-sky-700 hover:underline">Clear Range ✕</button>
        </div>
      ) : null}

      {/* Table */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
          <div>
            <p className="text-[12px] font-black text-slate-800">📋 Patient Admission Registry</p>
            <p className="text-[10.5px] text-slate-500">Displaying {filteredPatients.length} matched records (Total: {total} patients in database)</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-500">
              Per page:
              <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} className="rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[10.5px] font-bold text-slate-700 outline-none">
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </label>
            <span className="text-[10px] text-slate-400">Sorting: <strong>Newest First</strong></span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-[0.14em] text-slate-400">
                <th className="px-4 py-3.5 font-black">#</th>
                <th className="px-4 py-3.5 font-black">Patient Information</th>
                <th className="px-4 py-3.5 font-black">Contact Channel</th>
                <th className="px-4 py-3.5 font-black">Hospital ID</th>
                <th className="px-4 py-3.5 font-black">Admission Date &amp; Time</th>
                <th className="px-4 py-3.5 font-black">Status / Tag</th>
                <th className="px-4 py-3.5 text-right font-black">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td colSpan={7} className="px-5 py-4"><div className="h-4 animate-pulse rounded bg-slate-100" /></td>
                  </tr>
                ))
              ) : pagedPatients.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-14 text-center">
                    <Users className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-bold text-slate-600">No patients found</p>
                    <p className="mt-0.5 text-xs text-slate-400">Try a different search term or date range.</p>
                    <button type="button" onClick={() => { setActivePreset('all'); setFromTo('', ''); setSearchInput('') }} className="mt-3 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700">Reset and View All Patients</button>
                  </td>
                </tr>
              ) : (
                pagedPatients.map((p, i) => {
                  const today = isTodayDate(p.createdAt)
                  const yesterday = isYesterdayDate(p.createdAt)
                  return (
                    <tr
                      key={p.id}
                      onClick={() => openDrawer(p)}
                      className={`cursor-pointer border-b border-slate-50 transition-colors last:border-0 hover:bg-sky-50/60 ${today ? 'bg-emerald-50/50' : ''}`}
                    >
                      <td className="px-4 py-3 text-[12px] font-bold text-slate-400">{(page - 1) * pageSize + i + 1}</td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-3">
                          <PatientAvatar name={p.fullName} image={p.image} />
                          <span className="min-w-0">
                            <span className="block font-bold text-slate-900">{p.fullName}</span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-500">
                              <span className="rounded bg-sky-100 px-1.5 py-0.5 font-bold text-sky-700">ID #{p.id}</span>
                              {p.gender ? <span>• {p.gender}</span> : null}
                              {p.age ? <span>({p.age}y)</span> : null}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="flex items-center gap-1.5 text-[12px] font-bold text-slate-700"><Phone className="h-3 w-3 text-slate-400" />{p.mobileNo || '—'}</p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-500"><Mail className="h-3 w-3 text-slate-400" />{p.email || '—'}</p>
                      </td>
                      <td className="px-4 py-3">
                        {p.hospitalCode ? (
                          <span className="inline-flex rounded-md bg-violet-50 px-2 py-0.5 font-mono text-[11px] font-black tracking-wider text-violet-700 ring-1 ring-violet-200" title={`Home hospital ${p.hospitalCode}`}>
                            {p.hospitalCode}
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-400" title="Registered before hospital linking">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="text-[12px] font-bold text-slate-700">{fmtDate(p.createdAt)}</p>
                        <p className="text-[10.5px] text-slate-500">{p.createdAt ? new Date(p.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide ${today ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : yesterday ? 'border border-amber-200 bg-amber-50 text-amber-700' : 'border border-slate-200 bg-slate-50 text-slate-500'}`}>
                          {today ? 'Today' : yesterday ? 'Yesterday' : 'Registered'}
                        </span>
                        <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide ${((p.status ?? 'ACTIVE').toUpperCase() === 'ACTIVE') ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : 'border border-red-200 bg-red-50 text-red-600'}`}>
                          {((p.status ?? 'ACTIVE').toUpperCase() === 'ACTIVE') ? '● Active' : '● Deactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={(e) => { e.stopPropagation(); void autoLoginAsPatient(p) }}
                            disabled={autoLoginId === p.id || ((p.status ?? 'ACTIVE').toUpperCase() === 'INACTIVE')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[10.5px] font-bold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                            title="Open the patient portal as this patient"
                          >
                            <LogIn className={`h-3 w-3 ${autoLoginId === p.id ? 'animate-pulse' : ''}`} />
                            {autoLoginId === p.id ? 'Opening…' : 'Auto Login'}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); openDrawer(p) }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-[10.5px] font-bold text-white shadow-sm hover:bg-sky-700"
                          >
                            <Eye className="h-3 w-3" /> View Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-sm">
          <span className="text-slate-500">
            Page <span className="font-bold text-slate-700">{page}</span> of{' '}
            <span className="font-bold text-slate-700">{totalPages}</span> · {filteredPatients.length} matched
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((v) => Math.max(1, v - 1))}
              disabled={page <= 1 || loading}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ← Previous
            </button>
            <button
              onClick={() => setPage((v) => Math.min(totalPages, v + 1))}
              disabled={page >= totalPages || loading}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        </div>
      </div>

      {/* Details popup */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
          <style>{`@keyframes popup-in{from{transform:scale(0.96) translateY(12px);opacity:0}to{transform:scale(1) translateY(0);opacity:1}}@keyframes popup-fade{from{opacity:0}to{opacity:1}}`}</style>
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm [animation:popup-fade_0.2s_ease-out]"
            onClick={() => setSelected(null)}
          />
          <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white shadow-[0_40px_120px_-30px_rgba(2,6,23,0.55)] ring-1 ring-slate-900/10 [animation:popup-in_0.25s_cubic-bezier(0.32,0.72,0,1)]">
            {/* Identity header */}
            <div className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 px-6 pb-4 pt-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_80%_100%_at_50%_0%,#000_40%,transparent_100%)]" />
                <div className="orb right-[-3rem] top-[-5rem] h-56 w-56 bg-sky-500/40" />
                <div className="orb bottom-[-6rem] left-[25%] h-52 w-52 bg-indigo-600/50" style={{ animationDelay: '-3s' }} />
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent" />
              </div>
              <div className="relative flex items-start gap-4">
                <span className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-cyan-400 text-xl font-black shadow-xl shadow-sky-500/30 ring-2 ring-white/25">
                  {initialsOf(selected.fullName)}
                  {selected.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={selected.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  )}
                  <span
                    className={`absolute bottom-1 right-1 h-3 w-3 rounded-full border-2 border-[#0b1226] ${
                      (selected.status ?? 'ACTIVE').toUpperCase() === 'ACTIVE' ? 'bg-emerald-400' : 'bg-red-400'
                    }`}
                    title={(selected.status ?? 'ACTIVE').toUpperCase()}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase tracking-[0.24em] text-cyan-300">
                    <span>Patient · #{selected.id}</span>
                    {selected.hospitalCode ? (
                      <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[9px] tracking-wider text-slate-200">
                        {selected.hospitalCode}
                      </span>
                    ) : null}
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] tracking-wide ${((selected.status ?? 'ACTIVE').toUpperCase() === 'ACTIVE') ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-200' : 'border-red-300/40 bg-red-400/15 text-red-200'}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {(selected.status ?? 'ACTIVE').toUpperCase()}
                    </span>
                  </p>
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1.5">
                    <h3 className="truncate text-2xl font-black tracking-tight">
                      {selected.fullName}
                    </h3>
                    {/* Compact facts, inline with the name */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: 'Age', value: selected.age != null ? `${selected.age}` : '—' },
                        { label: 'Gender', value: selected.gender || '—' },
                        { label: 'Blood', value: selected.bloodGroup || '—' },
                        {
                          label: 'Joined',
                          value: (() => {
                            const d = parseDate(selected.createdAt)
                            return d
                              ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                              : '—'
                          })(),
                        },
                      ].map((fact) => (
                        <span
                          key={fact.label}
                          className="inline-flex items-baseline gap-1 rounded-full border border-white/12 bg-white/[0.07] px-2 py-[3px] text-[9.5px] font-semibold text-slate-300 backdrop-blur"
                        >
                          <span className="font-black uppercase tracking-wider text-slate-500">{fact.label}</span>
                          <span className="font-bold text-slate-100">{fact.value}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-[12px] font-medium text-slate-300">
                    <a href={`mailto:${selected.email}`} className="inline-flex min-w-0 items-center gap-1.5 underline-offset-2 transition hover:text-cyan-200 hover:underline">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{selected.email || '—'}</span>
                    </a>
                    <a href={`tel:${selected.mobileNo}`} className="inline-flex items-center gap-1.5 underline-offset-2 transition hover:text-cyan-200 hover:underline">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      {selected.mobileNo || '—'}
                    </a>
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <a
                    href={`tel:${selected.mobileNo}`}
                    title="Call patient"
                    className="rounded-xl border border-white/15 bg-white/10 p-2 text-white/80 backdrop-blur transition-all hover:bg-emerald-500/25 hover:text-emerald-200 active:scale-95"
                  >
                    <Phone className="h-4 w-4" />
                  </a>
                  <a
                    href={`mailto:${selected.email}`}
                    title="Email patient"
                    className="rounded-xl border border-white/15 bg-white/10 p-2 text-white/80 backdrop-blur transition-all hover:bg-sky-500/25 hover:text-sky-200 active:scale-95"
                  >
                    <Mail className="h-4 w-4" />
                  </a>
                  <button
                    onClick={() => setSelected(null)}
                    aria-label="Close details"
                    className="rounded-xl border border-white/15 bg-white/10 p-2 text-white/80 backdrop-blur transition-all hover:bg-white/20 hover:text-white active:scale-95"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* 3D tab bar - lives in the header so the identity and navigation
                  are one unit, with the tabs raised off the panel. */}
              <div className="relative mt-[26px] flex gap-2 overflow-x-auto px-0.5 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {TABS.map((t) => {
                  const active = activeTab === t.key
                  return (
                    <button
                      key={t.key}
                      onClick={() => switchTab(t.key)}
                      className={`group relative inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-black transition-all duration-150 active:translate-y-[2px] ${
                        active
                          ? `bg-gradient-to-b ${t.accent} text-white -translate-y-0.5 shadow-[0_5px_0_-1px_rgba(2,6,23,0.85),0_12px_22px_-10px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.45)] active:shadow-[0_2px_0_-1px_rgba(2,6,23,0.85)]`
                          : 'bg-white/[0.07] text-slate-300 shadow-[0_4px_0_-1px_rgba(2,6,23,0.8),0_8px_16px_-12px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.14)] hover:-translate-y-0.5 hover:bg-white/15 hover:text-white active:shadow-[0_1px_0_-1px_rgba(2,6,23,0.8)]'
                      }`}
                    >
                      <t.icon className={`h-4 w-4 ${active ? 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]' : ''}`} />
                      <span className="hidden sm:inline">{t.label}</span>
                      <span className="sm:hidden">{t.label.split(' ')[0]}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto bg-white px-4 py-5 sm:px-6">{renderTabContent()}</div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
              <p className="text-[11px] font-semibold text-slate-400">
                Booking App patient{selected.hospitalCode ? ` · ${selected.hospitalCode}` : ''}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => switchTab('manage')}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[12px] font-bold text-slate-600 transition hover:bg-slate-50"
                >
                  Manage account
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-[12px] font-black text-white shadow-sm transition hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add-new-user popup */}
      {showAddUser && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setShowAddUser(false)}
          />
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl [animation:popup-in_0.25s_cubic-bezier(0.32,0.72,0,1)]">
            <div className="relative overflow-hidden bg-[#070d24] px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="orb right-[-3rem] top-[-5rem] h-48 w-48 bg-emerald-500/40" />
              </div>
              <div className="relative flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 shadow-lg">
                  <UserPlus className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-lg font-black tracking-tight">Add new user</h3>
                  <p className="text-xs text-slate-300">Creates a Booking App login instantly.</p>
                </div>
                <button
                  onClick={() => setShowAddUser(false)}
                  aria-label="Close"
                  className="shrink-0 rounded-xl border border-white/15 bg-white/10 p-2 text-white/80 hover:bg-white/20 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="max-h-[72vh] space-y-3 overflow-y-auto p-6">
              {addUserError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600">
                  {addUserError}
                </p>
              )}
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Full Name *</span>
                <input
                  type="text"
                  value={addUserForm.fullName}
                  onChange={(e) => setAddUserForm((prev) => ({ ...prev, fullName: e.target.value }))}
                  placeholder="Patient's full name"
                  maxLength={100}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Email Address *</span>
                <input
                  type="email"
                  value={addUserForm.email}
                  onChange={(e) => setAddUserForm((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="user@example.com"
                  maxLength={100}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15"
                />
              </label>
              <div>
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Phone Number *</span>
                <div className="mt-1.5 flex gap-2">
                  <select
                    value={addUserForm.countryCode}
                    onChange={(e) => setAddUserForm((prev) => ({ ...prev, countryCode: e.target.value }))}
                    aria-label="Country code"
                    className="w-40 shrink-0 rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={addUserForm.mobileNo}
                    onChange={(e) =>
                      setAddUserForm((prev) => ({ ...prev, mobileNo: e.target.value.replace(/\D/g, '') }))
                    }
                    placeholder="9876543210"
                    maxLength={15}
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15"
                  />
                </div>
              </div>
              <div>
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Gender *</span>
                <div className="mt-1.5 flex gap-2">
                  {GENDER_OPTIONS.map((g) => {
                    const active = addUserForm.gender === g
                    return (
                      <label
                        key={g}
                        className={`flex-1 cursor-pointer rounded-xl border px-2 py-2 text-center text-sm font-bold transition ${
                          active
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="addUserGender"
                          value={g}
                          checked={active}
                          onChange={() => setAddUserForm((prev) => ({ ...prev, gender: g }))}
                          className="sr-only"
                        />
                        {g}
                      </label>
                    )
                  })}
                </div>
              </div>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                  Hospital ID <span className="font-semibold normal-case text-slate-400">(locked to your hospital)</span>
                </span>
                <input
                  type="text"
                  value={addUserForm.hospitalId}
                  readOnly
                  placeholder="e.g. LORDS"
                  maxLength={10}
                  title="Hospital ID is fixed to your logged-in hospital"
                  className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-black tracking-wider text-slate-700 uppercase outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Password *</span>
                <input
                  type="password"
                  value={addUserForm.password}
                  onChange={(e) => setAddUserForm((prev) => ({ ...prev, password: e.target.value }))}
                  placeholder="Account login password"
                  maxLength={100}
                  autoComplete="new-password"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                  Confirm Password *
                </span>
                <input
                  type="password"
                  value={addUserForm.confirmPassword}
                  onChange={(e) => setAddUserForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                  placeholder="Re-enter password"
                  maxLength={100}
                  autoComplete="new-password"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15"
                />
              </label>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => void addUser()}
                  disabled={addingUser}
                  className="flex-1 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-sm font-black text-white shadow-md hover:brightness-110 disabled:opacity-50"
                >
                  {addingUser ? 'Creating…' : 'Create user'}
                </button>
                <button
                  onClick={() => setShowAddUser(false)}
                  disabled={addingUser}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Compact report chip for the dark header card (same line as the title). */
function HeaderStat({
  label,
  value,
  icon,
  gradient,
  onClick,
  active,
  title,
}: {
  label: string
  value: number | undefined
  icon: React.ReactNode
  gradient: string
  onClick?: () => void
  active?: boolean
  title?: string
}) {
  const clickable = typeof onClick === 'function'
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!clickable}
      title={title ?? label}
      className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-left backdrop-blur transition-all ${
        active
          ? 'border-sky-400/60 bg-white/[0.10] shadow-lg shadow-sky-500/20'
          : 'border-white/10 bg-white/[0.06] hover:bg-white/[0.10]'
      } ${clickable ? 'cursor-pointer active:scale-[0.98]' : 'cursor-default'}`}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow ${gradient}`}>
        {icon}
      </span>
      <span>
        <span className="block text-lg leading-none font-black tabular-nums text-white">
          {value === undefined ? '…' : value.toLocaleString('en-IN')}
        </span>
        <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">{label}</span>
      </span>
    </button>
  )
}

function PatientAvatar({ name, image }: { name: string; image: string | null }) {
  const [imgOk, setImgOk] = useState(true)
  return (
    <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-sky-500 via-blue-500 to-cyan-400 text-xs font-black text-white shadow-md">
      {initialsOf(name)}
      {image && imgOk && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" onError={() => setImgOk(false)} className="absolute inset-0 h-full w-full object-cover" />
      )}
    </span>
  )
}

function StatusBadge({ status }: { status: string | null | undefined }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black capitalize ${statusPill(status)}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status || '—'}
    </span>
  )
}

function EmptyState({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-white px-4 py-12 text-center shadow-sm">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 shadow-inner">
        <Plus className="h-6 w-6 rotate-45 text-slate-400" />
      </span>
      <p className="mt-3 text-sm font-black text-slate-700">{label}</p>
      {hint && <p className="mx-auto mt-1 max-w-[280px] text-xs leading-relaxed text-slate-400">{hint}</p>}
    </div>
  )
}

/** Small "N records" caption above a tab's card list. */
function SectionHead({ count, singular, plural }: { count: number; singular: string; plural: string }) {
  return (
    <p className="px-1 text-[11px] font-black uppercase tracking-[0.18em] text-slate-400">
      {count} {count === 1 ? singular : plural}
    </p>
  )
}

/** Uniform history card: gradient icon chip + title + status, meta rows below. */
function RecordCard({
  icon: Icon,
  accent,
  title,
  subtitle,
  badge,
  children,
}: {
  icon: typeof UserRound
  accent: string
  title: string
  subtitle?: string
  badge?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-slate-200 hover:shadow-md">
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow ${accent}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-black text-slate-900" title={title}>{title}</p>
          {subtitle && <p className="mt-0.5 text-xs font-semibold text-slate-400">{subtitle}</p>}
        </div>
        {badge && <span className="shrink-0">{badge}</span>}
      </div>
      {children && <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2.5 text-[13px]">{children}</div>}
    </div>
  )
}

/** One `Label — value` line inside a record card. */
function MetaLine({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <p className="flex gap-1.5 leading-relaxed">
      <span className="shrink-0 font-bold text-slate-500">{label}:</span>
      <span className="min-w-0 font-medium text-slate-800">{value}</span>
    </p>
  )
}
