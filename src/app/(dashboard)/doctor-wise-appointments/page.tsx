'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowLeftRight,
  Ban,
  Building2,
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  Eye,
  FileText,
  History,
  Hourglass,
  ListFilter,
  LogIn,
  Pencil,
  Phone,
  Power,
  RefreshCw,
  Search,
  Stethoscope,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react'

/**
 * Doctor-Wise Appointments — parity port of the legacy Vite screen
 * (`components/outdoor/DoctorWiseAppointments.jsx`) with the same logical
 * sections:
 *
 *   hero + live badges → 6 KPI cards → status distribution bar →
 *   pending action banner → perspective switcher + workflow tabs →
 *   unified date/source/doctor filter bar → search/department/status/type
 *   toolbar → doctor-wise department groups OR patient-wise flat list →
 *   pending queue / cancellation report / rescheduled audit tabs → drawers.
 *
 * Doctors come from the same source as the Vite screen: the
 * `telemedicine_doctors` table (mirrored into PostgreSQL and served by
 * `/api/telemedicine/doctors/active`). Appointments come from
 * `/api/appointments`. The legacy extra modals (booking, doctor editor,
 * CSV import) are intentionally not wired here.
 */

type StatusFilter = 'all' | 'pending' | 'accepted' | 'cancelled' | 'complete'
type TypeFilter = 'all' | 'video' | 'clinic'
type DateFilterType = 'visit' | 'created'
type SourceFilter = 'all' | 'online_app' | 'hospital_opd'
type DoctorFilterMode = 'with_bookings' | 'has_pending' | 'all' | 'online_video'
type ViewPerspective = 'doctor' | 'patient'
type TabKey = 'schedules' | 'pending_queue' | 'cancellations_report' | 'rescheduled_audit'
type DrawerType = 'view' | 'cancel' | 'reschedule'

type Appointment = {
  id: number
  patient_id: number
  doctor_id: number
  doctor_name: string | null
  doctor_qualification: string | null
  doctor_status: string | null
  patient_name: string | null
  patient_phone: string | null
  appointment_type: string | null
  date: string
  time: string | null
  problem: string | null
  status: string | null
  cancel_reason: string | null
  Reschedule_date: string | null
  Reschedule_time: string | null
  createdAt: string | null
  video_provider: string | null
  video_call_link: string | null
  video_join_payload: { url?: string; provider?: string; mode?: string } | null
}

type ScheduleSlot = { startTime: string; endTime: string }
type ScheduleDay = { day: string; dayName?: string; slots: ScheduleSlot[] }
type Schedule = { online: ScheduleDay[]; offline: ScheduleDay[] }
type QuotaConfig = {
  mode?: string
  daily_limit?: number | null
  specific_date?: string | null
  start_date?: string | null
  end_date?: string | null
}
type DepartmentOption = { id: number; department_name: string; doctor_count?: number }

type Doctor = {
  DoctorId: number
  Doctor: string | null
  doctor_name?: string | null
  Qualification: string | null
  qualification?: string | null
  SpecialityId: number | null
  department_id?: number | null
  department_name: string | null
  Phone: string | null
  Email: string | null
  Status: string | null
  TelemedicineYN?: string | null
  OnCall?: string | null
  on_call?: string | null
  OnlineTeleRate: number | null
  OfflineTeleRate: number | null
  legacy_doctor_id: number | null
  max_daily_bookings?: number | null
  experience?: string | null
  area_of_expertise?: string | null
  hasPhoto?: boolean
  photoUrl?: string
  telemedicine_schedule?: Schedule | null
  booking_quota_config?: QuotaConfig | null
}

type EditForm = {
  doctor_name: string
  qualification: string
  department_id: string
  department_name: string
  online_rate: string
  offline_rate: string
  phone: string
  email: string
  password: string
  on_call: string
  status: string
  experience: string
  area_of_expertise: string
  max_daily_bookings: string
  quota_mode: string
  quota_daily_limit: string
  quota_specific_date: string
  quota_start_date: string
  quota_end_date: string
}

type DoctorGroup = {
  doctor: Doctor
  department: string
  dateAppointments: Appointment[]
  matched: Appointment[]
  pendingCount: number
  totalCount: number
}

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Status: All Bookings' },
  { value: 'pending', label: '⏳ Pending Review Only' },
  { value: 'accepted', label: '✅ Accepted Only' },
  { value: 'complete', label: '🏁 Completed' },
  { value: 'cancelled', label: '❌ Cancelled' },
]

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'Type: Online & Offline' },
  { value: 'video', label: '🌐 Video / Online' },
  { value: 'clinic', label: '🏥 In-Clinic / OPD' },
]

// ── date helpers (IST, matching the legacy screen) ─────────────────

function istDayKey(d: Date): string {
  const utc = d.getTime() + d.getTimezoneOffset() * 60000
  const ist = new Date(utc + 3600000 * 5.5)
  const y = ist.getFullYear()
  const m = String(ist.getMonth() + 1).padStart(2, '0')
  const day = String(ist.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function todayKey(): string {
  return istDayKey(new Date())
}

function shiftDay(key: string, delta: number): string {
  const base = key ? new Date(`${key}T00:00:00`) : new Date()
  base.setDate(base.getDate() + delta)
  const y = base.getFullYear()
  const m = String(base.getMonth() + 1).padStart(2, '0')
  const d = String(base.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Date columns arrive as `YYYY-MM-DDT00:00:00.000Z` — keep the calendar day. */
function dayOf(value: string | null | undefined): string {
  if (!value) return ''
  const text = value.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10)
  const d = new Date(text)
  return Number.isNaN(d.getTime()) ? '' : istDayKey(d)
}

/** Timestamps (createdAt) need the IST calendar day, not the UTC one. */
function istDayOf(value: string | null | undefined): string {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : istDayKey(d)
}

function formatDisplayDate(value: string | null | undefined): string {
  const key = dayOf(value)
  if (!key) return ''
  const d = new Date(`${key}T00:00:00`)
  if (Number.isNaN(d.getTime())) return key
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function formatFullDateTime(value: string | null | undefined): string {
  if (!value) return 'N/A'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatTime(value: string | null | undefined): string {
  if (!value) return 'N/A'
  const text = value.trim()
  const twelve = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(text)
  if (twelve) {
    const h = Number(twelve[1]) % 12 || 12
    return `${h}:${twelve[2]} ${twelve[3].toUpperCase()}`
  }
  if (text.includes('T')) {
    const d = new Date(text)
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleTimeString('en-US', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
      })
    }
  }
  const parts = text.split(':')
  if (parts.length >= 2) {
    let h = parseInt(parts[0], 10)
    const m = parts[1]
    const ampm = h >= 12 ? 'PM' : 'AM'
    h = h % 12 || 12
    return `${String(h).padStart(2, '0')}:${m} ${ampm}`
  }
  return text
}

function toDateInput(value: string | null): string {
  return dayOf(value)
}

function toTimeInput(value: string | null): string {
  if (!value) return ''
  const text = value.trim()
  const ampm = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(text)
  if (ampm) {
    const h12 = Number(ampm[1]) % 12
    const h = ampm[3].toUpperCase() === 'PM' ? h12 + 12 : h12
    return `${String(h).padStart(2, '0')}:${ampm[2]}`
  }
  if (text.includes('T')) {
    const d = new Date(text)
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(11, 16)
  }
  const plain = /^(\d{1,2}):(\d{2})/.exec(text)
  return plain ? `${String(plain[1]).padStart(2, '0')}:${plain[2]}` : ''
}

function normalizeStatus(status: string | null | undefined): string {
  const s = (status ?? '').trim().toLowerCase()
  return s === '' ? 'pending' : s
}

function statusStyle(status: string | null | undefined): { label: string; className: string } {
  switch (normalizeStatus(status)) {
    case 'accepted':
      return { label: 'accepted', className: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200' }
    case 'cancelled':
      return { label: 'cancelled', className: 'bg-red-100 text-red-700 ring-1 ring-red-200' }
    case 'complete':
    case 'completed':
      return { label: 'completed', className: 'bg-sky-100 text-sky-800 ring-1 ring-sky-200' }
    default:
      return { label: 'pending', className: 'bg-amber-100 text-amber-800 ring-1 ring-amber-200' }
  }
}

function effectiveDate(apt: Appointment): string {
  return apt.Reschedule_date ? dayOf(apt.Reschedule_date) : dayOf(apt.date)
}

function effectiveTime(apt: Appointment): string {
  return apt.Reschedule_time ? apt.Reschedule_time : apt.time ?? ''
}

function isVideoType(type: string | null): boolean {
  const t = (type ?? '').toLowerCase()
  return t.includes('video') || t.includes('online')
}

function sourceOf(apt: Appointment): SourceFilter {
  return isVideoType(apt.appointment_type) ? 'online_app' : 'hospital_opd'
}

const ICON_BUTTON =
  'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-black text-white shadow-sm transition disabled:opacity-50'
const GHOST_BUTTON =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-40'

const CARD = 'rounded-2xl border border-slate-200 bg-white shadow-sm'

const FIELD =
  'h-8 w-full rounded-lg border border-slate-200/90 bg-slate-50 px-2 text-[11px] font-semibold text-slate-800 outline-none transition hover:border-slate-300 focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100'
const FIELD_LABEL =
  'mb-0.5 block text-[9px] font-black uppercase tracking-wider text-slate-500'
const MODAL_CARD =
  'rounded-xl border border-slate-200/80 bg-gradient-to-br from-white to-slate-50/60 p-2.5 shadow-sm transition hover:border-sky-200/80'

const WEEK_DAYS = [
  { code: 'SUN', name: 'Sunday' },
  { code: 'MON', name: 'Monday' },
  { code: 'TUE', name: 'Tuesday' },
  { code: 'WED', name: 'Wednesday' },
  { code: 'THU', name: 'Thursday' },
  { code: 'FRI', name: 'Friday' },
  { code: 'SAT', name: 'Saturday' },
]

const EMPTY_SCHEDULE: Schedule = { online: [], offline: [] }

/** Sensible starting availability for a new doctor (all 7 days, two windows). */
const NEW_DOCTOR_SCHEDULE: Schedule = {
  online: WEEK_DAYS.map((day) => ({
    day: day.code,
    dayName: day.name,
    slots: [{ startTime: '09:00 AM', endTime: '11:00 AM' }],
  })),
  offline: WEEK_DAYS.map((day) => ({
    day: day.code,
    dayName: day.name,
    slots: [{ startTime: '05:00 PM', endTime: '08:00 PM' }],
  })),
}

/** `09:00` → `09:00 AM` for the stored weekly schedule format. */
function toAmPm(value: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(value)
  if (!m) return value
  let h = Number(m[1])
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${String(h).padStart(2, '0')}:${m[2]} ${ampm}`
}

function quotaModeOf(config: QuotaConfig | null | undefined, maxDaily?: number | null): string {
  if (config?.mode) return config.mode
  return maxDaily && Number(maxDaily) > 0 ? 'daily_fixed' : 'unlimited'
}

export default function DoctorWiseAppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [departments, setDepartments] = useState<DepartmentOption[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const dayToday = useMemo(() => todayKey(), [])
  const [selectedDate, setSelectedDate] = useState(dayToday)
  const [dateInput, setDateInput] = useState(dayToday)
  const [dateFilterType, setDateFilterType] = useState<DateFilterType>('visit')
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all')

  const [viewPerspective, setViewPerspective] = useState<ViewPerspective>('doctor')
  const [activeTab, setActiveTab] = useState<TabKey>('schedules')
  const [doctorFilterMode, setDoctorFilterMode] = useState<DoctorFilterMode>('with_bookings')

  const [searchTerm, setSearchTerm] = useState('')
  const [selectedDepartment, setSelectedDepartment] = useState('')
  const [filterStatus, setFilterStatus] = useState<StatusFilter>('all')
  const [filterType, setFilterType] = useState<TypeFilter>('all')
  const [expandedDoctorIds, setExpandedDoctorIds] = useState<Set<number>>(new Set())

  const [drawerType, setDrawerType] = useState<DrawerType>('view')
  const [selected, setSelected] = useState<Appointment | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [reschedule, setReschedule] = useState({ date: '', time: '' })
  const [busyId, setBusyId] = useState<number | null>(null)
  const [joinBusyId, setJoinBusyId] = useState<number | null>(null)
  const [showAddDept, setShowAddDept] = useState(false)
  const [newDeptName, setNewDeptName] = useState('')
  const [addingDept, setAddingDept] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [showBookModal, setShowBookModal] = useState(false)
  const [bookingPatients, setBookingPatients] = useState<Array<{ id: number; fullName: string; mobileNo: string | null }>>([])
  const [bookForm, setBookForm] = useState({
    doctor_id: '',
    patient_mode: 'existing' as 'existing' | 'new',
    patient_id: '',
    patient_name: '',
    patient_phone: '',
    appointment_type: 'Video Consultation',
    date: '',
    time: '10:00 AM',
    problem: '',
    payment_method: 'Cash',
    status: 'confirmed',
  })
  const [bookSaving, setBookSaving] = useState(false)
  const [bookError, setBookError] = useState<string | null>(null)
  const [importRows, setImportRows] = useState<Array<Record<string, string>>>([])
  const [importFileName, setImportFileName] = useState('')
  const [importingDoctors, setImportingDoctors] = useState(false)
  const [statusBusyId, setStatusBusyId] = useState<number | null>(null)

  // Doctor profile editor (same logical fields as the Vite "Edit Telemedicine
  // Doctor Details" modal).
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null)
  const [creatingDoctor, setCreatingDoctor] = useState(false)
  const [editForm, setEditForm] = useState<EditForm | null>(null)
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [loginAsBusyId, setLoginAsBusyId] = useState<number | null>(null)
  const [emailCheck, setEmailCheck] = useState<{
    checking: boolean
    available: boolean | null
    message: string | null
  }>({ checking: false, available: null, message: null })
  const [editSchedule, setEditSchedule] = useState<Schedule>(EMPTY_SCHEDULE)
  const [scheduleTab, setScheduleTab] = useState<'online' | 'offline'>('online')
  const [slotInput, setSlotInput] = useState({ day: 'SUN', startTime: '09:00', endTime: '12:00' })
  const [editPhoto, setEditPhoto] = useState<File | null>(null)
  const [editPhotoPreview, setEditPhotoPreview] = useState<string | null>(null)

  // ── loading ───────────────────────────────────────────────────────

  const load = useCallback(async (opts: { silent?: boolean } = {}) => {
    if (opts.silent) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const safeJson = async (r: Response) => {
        const text = await r.text()
        if (!text) return { success: false, message: `Server returned empty response (HTTP ${r.status})` }
        try { return JSON.parse(text) } catch { return { success: false, message: `Invalid JSON (HTTP ${r.status})` } }
      }
      const [aptRes, docRes] = await Promise.all([
        fetch('/api/appointments', { cache: 'no-store' }).then(safeJson),
        fetch('/api/telemedicine/doctors/active', { cache: 'no-store' }).then(safeJson).catch(() => null),
      ])
      if (!aptRes.success) throw new Error(aptRes.message || 'Failed to load appointments')
      setAppointments((aptRes.appointments ?? []) as Appointment[])
      if (docRes?.success) {
        setDoctors((docRes.data ?? []) as Doctor[])
        setDepartments((docRes.departments ?? []) as DepartmentOption[])
      } else if (docRes?.message) {
        setError(docRes.message)
      }
    } catch (e) {
      console.error('Error loading doctor-wise appointments:', e)
      setAppointments([])
      setError(e instanceof Error ? e.message : 'Failed to load appointments. Please try again.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const refresh = async () => {
    await load({ silent: true })
    setNotice('Appointments & doctors refreshed')
  }

  const addDepartment = async () => {
    const trimmed = newDeptName.trim()
    if (!trimmed || addingDept) return
    setAddingDept(true)
    setEditError(null)
    try {
      const res = await fetch('/api/telemedicine/departments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ department_name: trimmed }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean
        department?: { id: number; department_name: string }
        message?: string
      }
      if (!res.ok || !json.success || !json.department) {
        throw new Error(json.message || 'Could not add speciality')
      }
      const createdDept = json.department
      setDepartments((prev) =>
        prev.some((d) => d.id === createdDept.id)
          ? prev
          : [...prev, { id: createdDept.id, department_name: createdDept.department_name }].sort((a, b) =>
              a.department_name.localeCompare(b.department_name)
            )
      )
      setEditForm((prev) =>
        prev
          ? {
              ...prev,
              department_id: String(createdDept.id),
              department_name: createdDept.department_name,
            }
          : prev
      )
      setNewDeptName('')
      setShowAddDept(false)
      setNotice(`Speciality "${createdDept.department_name}" added`)
    } catch (e) {
      setEditError(e instanceof Error ? e.message : 'Failed to add speciality')
    } finally {
      setAddingDept(false)
    }
  }

  const downloadSampleDoctorCsv = () => {
    const csv = [
      'doctor_name,department_name,qualification,online_rate,offline_rate,on_call,phone,email,experience,status',
      'Dr. Anirban Sen,Cardiology,"MBBS, MD, DM",800,700,Yes,9876543210,anirban@hospital.com,12 Years,on',
      'Dr. Priya Chatterjee,Gynecology,"MBBS, MS",600,500,No,9876543211,priya@hospital.com,8 Years,on',
    ].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'doctors-import-template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const parseCsvFile = async (file: File) => {
    setImportFileName(file.name)
    const text = await file.text()
    const lines = text.split(/\r?\n/).filter((l) => l.trim())
    if (lines.length < 2) {
      setImportRows([])
      return
    }
    const splitLine = (line: string) => {
      const out: string[] = []
      let cur = ''
      let inQuotes = false
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (ch === '"') inQuotes = !inQuotes
        else if (ch === ',' && !inQuotes) {
          out.push(cur.trim())
          cur = ''
        } else cur += ch
      }
      out.push(cur.trim())
      return out
    }
    const headers = splitLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'))
    const parsed = lines.slice(1).map((line) => {
      const cols = splitLine(line)
      const obj: Record<string, string> = {}
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] ?? ''
      })
      return obj
    })
    setImportRows(parsed)
  }

  const handleImportDoctors = async () => {
    if (importRows.length === 0 || importingDoctors) return
    setImportingDoctors(true)
    setError(null)
    try {
      const res = await fetch('/api/telemedicine/doctors/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doctors: importRows }),
      })
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string }
      if (!res.ok || !json.success) throw new Error(json.message || 'Import failed')
      setShowImportModal(false)
      setImportRows([])
      setImportFileName('')
      await load({ silent: true })
      setNotice(json.message || 'Doctors imported successfully')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bulk import failed')
    } finally {
      setImportingDoctors(false)
    }
  }

  // ── derived data ──────────────────────────────────────────────────

  const doctorDepartment = useCallback(
    (doctor?: Doctor | null) =>
      doctor?.department_name?.trim() ||
      (doctor?.SpecialityId ? `Department #${doctor.SpecialityId}` : 'GENERAL / OTHER SPECIALITY'),
    []
  )

  /** Same rule as the legacy "Online Video" quick filter. */
  const isOnlineVideoDoctor = useCallback(
    (doctor: Doctor) =>
      Number(doctor.OnlineTeleRate ?? 0) > 0 ||
      doctor.TelemedicineYN === 'Y' ||
      doctor.on_call === 'On Call' ||
      doctor.on_call === 'Yes' ||
      [2742, 252, 7448, 8477].includes(Number(doctor.legacy_doctor_id)) ||
      [1, 37, 60, 68].includes(Number(doctor.DoctorId)),
    []
  )

  /** Telemedicine rows keep `DoctorId`; appointments point at `legacy_doctor_id`. */
  const doctorOwnsAppointment = useCallback(
    (doctor: Doctor, apt: Appointment) =>
      Number(apt.doctor_id) === Number(doctor.DoctorId) ||
      (doctor.legacy_doctor_id != null &&
        Number(apt.doctor_id) === Number(doctor.legacy_doctor_id)),
    []
  )

  const dayMatches = useCallback(
    (apt: Appointment) =>
      !selectedDate ||
      (dateFilterType === 'created' ? istDayOf(apt.createdAt) : effectiveDate(apt)) === selectedDate,
    [selectedDate, dateFilterType]
  )

  const sourceMatches = useCallback(
    (apt: Appointment) => sourceFilter === 'all' || sourceOf(apt) === sourceFilter,
    [sourceFilter]
  )

  const matchesFilters = useCallback(
    (apt: Appointment, doctor?: Doctor) => {
      if (!dayMatches(apt) || !sourceMatches(apt)) return false

      const status = normalizeStatus(apt.status)
      if (filterStatus !== 'all' && status !== filterStatus) {
        if (!(filterStatus === 'complete' && status === 'completed')) return false
      }

      if (filterType === 'video' && !isVideoType(apt.appointment_type)) return false
      if (filterType === 'clinic' && isVideoType(apt.appointment_type)) return false

      const q = searchTerm.trim().toLowerCase()
      if (q) {
        const docName = (doctor?.Doctor ?? apt.doctor_name ?? '').toLowerCase()
        const dept = doctor ? doctorDepartment(doctor).toLowerCase() : ''
        const qual = (doctor?.Qualification ?? apt.doctor_qualification ?? '').toLowerCase()
        const matches =
          docName.includes(q) ||
          dept.includes(q) ||
          qual.includes(q) ||
          (apt.patient_name ?? '').toLowerCase().includes(q) ||
          (apt.problem ?? '').toLowerCase().includes(q) ||
          (apt.patient_phone ?? '').toLowerCase().includes(q) ||
          String(apt.id).includes(q)
        if (!matches) return false
      }
      return true
    },
    [dayMatches, sourceMatches, filterStatus, filterType, searchTerm, doctorDepartment]
  )

  const relevantAppointments = useMemo(
    () => appointments.filter((a) => dayMatches(a) && sourceMatches(a)),
    [appointments, dayMatches, sourceMatches]
  )

  const metrics = useMemo(() => {
    const total = relevantAppointments.length
    const pendingList = relevantAppointments.filter((a) => normalizeStatus(a.status) === 'pending')
    const accepted = relevantAppointments.filter((a) => normalizeStatus(a.status) === 'accepted').length
    const completed = relevantAppointments.filter((a) => {
      const s = normalizeStatus(a.status)
      return s === 'complete' || s === 'completed'
    }).length
    const cancelled = relevantAppointments.filter((a) => normalizeStatus(a.status) === 'cancelled').length
    return {
      totalDoctors: doctors.length,
      doctorsWithBookings: new Set(relevantAppointments.map((a) => a.doctor_id)).size,
      doctorsWithPending: new Set(pendingList.map((a) => a.doctor_id)).size,
      totalAppointments: total,
      pending: pendingList.length,
      accepted,
      completed,
      cancelled,
      rescheduledCount: relevantAppointments.filter((a) => Boolean(a.Reschedule_date)).length,
    }
  }, [relevantAppointments, doctors.length])

  const availableDepartments = useMemo(() => {
    const counts = new Map<string, { id: string; name: string; count: number }>()
    for (const doc of doctors) {
      const id = String(doc.SpecialityId ?? '')
      if (!id) continue
      const name = doctorDepartment(doc)
      const row = counts.get(id)
      if (row) row.count += 1
      else counts.set(id, { id, name, count: 1 })
    }
    return [...counts.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [doctors, doctorDepartment])

  /** Full telemedicine department list for the edit modal (all 37 rows). */
  const departmentOptions = useMemo(
    () =>
      departments.length > 0
        ? departments.map((d) => ({ id: String(d.id), name: d.department_name }))
        : availableDepartments.map((d) => ({ id: d.id, name: d.name })),
    [departments, availableDepartments]
  )

  const doctorGroups = useMemo(() => {
    const list: DoctorGroup[] = doctors.map((doctor) => {
      const all = appointments.filter((a) => doctorOwnsAppointment(doctor, a))
      const dateAppointments = all.filter((a) => dayMatches(a) && sourceMatches(a))
      const matched = dateAppointments.filter((a) => matchesFilters(a, doctor))
      return {
        doctor,
        department: doctorDepartment(doctor),
        dateAppointments,
        matched,
        pendingCount: dateAppointments.filter((a) => normalizeStatus(a.status) === 'pending').length,
        totalCount: all.length,
      }
    })

    let filtered = list

    if (doctorFilterMode === 'with_bookings') {
      filtered = filtered.filter((g) => g.dateAppointments.length > 0)
    } else if (doctorFilterMode === 'has_pending') {
      filtered = filtered.filter((g) => g.pendingCount > 0)
    } else if (doctorFilterMode === 'online_video') {
      filtered = filtered.filter((g) => isOnlineVideoDoctor(g.doctor))
    }

    if (selectedDepartment) {
      filtered = filtered.filter((g) => String(g.doctor.SpecialityId ?? '') === selectedDepartment)
    }

    const q = searchTerm.trim().toLowerCase()
    if (q) {
      filtered = filtered.filter((g) => {
        const docName = (g.doctor.Doctor ?? '').toLowerCase()
        const qual = (g.doctor.Qualification ?? '').toLowerCase()
        return (
          docName.includes(q) ||
          g.department.toLowerCase().includes(q) ||
          qual.includes(q) ||
          g.matched.length > 0
        )
      })
    }

    return filtered.sort((a, b) => {
      if (b.pendingCount !== a.pendingCount) return b.pendingCount - a.pendingCount
      if (b.dateAppointments.length !== a.dateAppointments.length) {
        return b.dateAppointments.length - a.dateAppointments.length
      }
      return (a.doctor.Doctor ?? '').localeCompare(b.doctor.Doctor ?? '')
    })
  }, [
    doctors,
    appointments,
    dayMatches,
    sourceMatches,
    matchesFilters,
    doctorDepartment,
    doctorOwnsAppointment,
    isOnlineVideoDoctor,
    doctorFilterMode,
    selectedDepartment,
    searchTerm,
  ])

  const groupedByDepartment = useMemo(() => {
    const groups = new Map<string, DoctorGroup[]>()
    for (const group of doctorGroups) {
      const list = groups.get(group.department)
      if (list) list.push(group)
      else groups.set(group.department, [group])
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [doctorGroups])

  const flatPatientAppointments = useMemo(() => {
    return appointments
      .filter((a) => matchesFilters(a, doctors.find((d) => doctorOwnsAppointment(d, a))))
      .sort((a, b) => {
        const ap = normalizeStatus(a.status) === 'pending'
        const bp = normalizeStatus(b.status) === 'pending'
        if (ap && !bp) return -1
        if (!ap && bp) return 1
        const da = effectiveDate(a)
        const db = effectiveDate(b)
        if (da !== db) return db.localeCompare(da)
        return b.id - a.id
      })
  }, [appointments, matchesFilters, doctors, doctorOwnsAppointment])

  const pendingQueueAppointments = useMemo(
    () =>
      appointments
        .filter((a) => {
          if (normalizeStatus(a.status) !== 'pending') return false
          if (!dayMatches(a) || !sourceMatches(a)) return false
          const q = searchTerm.trim().toLowerCase()
          if (!q) return true
          return (
            (a.patient_name ?? '').toLowerCase().includes(q) ||
            (a.doctor_name ?? '').toLowerCase().includes(q) ||
            (a.problem ?? '').toLowerCase().includes(q) ||
            (a.patient_phone ?? '').toLowerCase().includes(q) ||
            String(a.id).includes(q)
          )
        })
        .sort((a, b) => b.id - a.id),
    [appointments, dayMatches, sourceMatches, searchTerm]
  )

  const cancelledAppointments = useMemo(
    () =>
      appointments
        .filter((a) => {
          if (normalizeStatus(a.status) !== 'cancelled') return false
          if (!dayMatches(a) || !sourceMatches(a)) return false
          const q = searchTerm.trim().toLowerCase()
          if (!q) return true
          return (
            (a.patient_name ?? '').toLowerCase().includes(q) ||
            (a.doctor_name ?? '').toLowerCase().includes(q) ||
            (a.cancel_reason ?? '').toLowerCase().includes(q) ||
            String(a.id).includes(q)
          )
        })
        .sort((a, b) => b.id - a.id),
    [appointments, dayMatches, sourceMatches, searchTerm]
  )

  const rescheduledAppointments = useMemo(
    () =>
      appointments
        .filter((a) => {
          if (!a.Reschedule_date) return false
          if (!dayMatches(a) || !sourceMatches(a)) return false
          const q = searchTerm.trim().toLowerCase()
          if (!q) return true
          return (
            (a.patient_name ?? '').toLowerCase().includes(q) ||
            (a.doctor_name ?? '').toLowerCase().includes(q) ||
            String(a.id).includes(q)
          )
        })
        .sort((a, b) => b.id - a.id),
    [appointments, dayMatches, sourceMatches, searchTerm]
  )

  const onlineVideoCount = useMemo(
    () => doctors.filter(isOnlineVideoDoctor).length,
    [doctors, isOnlineVideoDoctor]
  )

  const isToday = selectedDate === dayToday
  const isYesterday = selectedDate === shiftDay(dayToday, -1)
  const isTomorrow = selectedDate === shiftDay(dayToday, 1)

  const pendingPct = Math.round((metrics.pending / Math.max(1, metrics.totalAppointments)) * 100)
  const acceptedPct = Math.round((metrics.accepted / Math.max(1, metrics.totalAppointments)) * 100)
  const completedPct = Math.round((metrics.completed / Math.max(1, metrics.totalAppointments)) * 100)
  const cancelledPct = Math.round((metrics.cancelled / Math.max(1, metrics.totalAppointments)) * 100)

  // ── actions ───────────────────────────────────────────────────────

  const applyDate = (value: string) => {
    setSelectedDate(value)
    setDateInput(value)
    setDoctorFilterMode(value ? 'with_bookings' : 'all')
    setNotice(
      !value
        ? 'Showing appointments across all dates'
        : value === dayToday
          ? "Showing today's appointments"
          : `Filtered for ${formatDisplayDate(value)}`
    )
  }

  const toggleDoctor = (doctorId: number) => {
    setExpandedDoctorIds((prev) => {
      const next = new Set(prev)
      if (next.has(doctorId)) next.delete(doctorId)
      else next.add(doctorId)
      return next
    })
  }

  const toggleExpandAll = () => {
    if (expandedDoctorIds.size > 0) setExpandedDoctorIds(new Set())
    else setExpandedDoctorIds(new Set(doctorGroups.map((g) => Number(g.doctor.DoctorId))))
  }

  const openDoctorEditor = (doctor: Doctor) => {
    const quota = doctor.booking_quota_config ?? null
    const mode = quotaModeOf(quota, doctor.max_daily_bookings)
    setCreatingDoctor(false)
    setEditingDoctor(doctor)
    setEditError(null)
    setEditForm({
      doctor_name: doctor.Doctor ?? doctor.doctor_name ?? '',
      qualification: doctor.Qualification ?? doctor.qualification ?? '',
      department_id: doctor.SpecialityId != null ? String(doctor.SpecialityId) : '',
      department_name: doctor.department_name ?? '',
      online_rate: String(Number(doctor.OnlineTeleRate ?? 0)),
      offline_rate: String(Number(doctor.OfflineTeleRate ?? 0)),
      phone: doctor.Phone ?? '',
      email: doctor.Email ?? '',
      password: '',
      on_call: doctor.on_call ?? 'No',
      status: (doctor.Status ?? 'on') === 'off' ? 'off' : 'on',
      experience: doctor.experience ?? '',
      area_of_expertise: doctor.area_of_expertise ?? '',
      max_daily_bookings:
        doctor.max_daily_bookings != null ? String(doctor.max_daily_bookings) : '',
      quota_mode: mode,
      quota_daily_limit:
        quota?.daily_limit != null
          ? String(quota.daily_limit)
          : doctor.max_daily_bookings != null
            ? String(doctor.max_daily_bookings)
            : '',
      quota_specific_date: quota?.specific_date ?? '',
      quota_start_date: quota?.start_date ?? '',
      quota_end_date: quota?.end_date ?? '',
    })
    setEditSchedule(doctor.telemedicine_schedule ?? EMPTY_SCHEDULE)
    setScheduleTab('online')
    setSlotInput({ day: 'SUN', startTime: '09:00', endTime: '12:00' })
    setEditPhoto(null)
    setEditPhotoPreview(
      doctor.hasPhoto
        ? doctor.photoUrl ?? `/api/telemedicine/doctors/${doctor.DoctorId}/photo`
        : null
    )
  }

  /**
   * Blank editor for a brand-new telemedicine doctor. Uses the same modal as
   * the edit flow so both paths share validation, quota and schedule widgets.
   */
  const openBookModal = () => {
    setBookError(null)
    setBookForm({
      doctor_id: doctors[0] ? String(doctors[0].DoctorId) : '',
      patient_mode: bookingPatients.length > 0 ? 'existing' : 'new',
      patient_id: bookingPatients[0] ? String(bookingPatients[0].id) : '',
      patient_name: '',
      patient_phone: '',
      appointment_type: 'Video Consultation',
      date: selectedDate || dayToday,
      time: '10:00 AM',
      problem: '',
      payment_method: 'Cash',
      status: 'confirmed',
    })
    setShowBookModal(true)
    if (bookingPatients.length === 0) {
      fetch('/api/booking-patients?limit=200', { cache: 'no-store' })
        .then((r) => r.json())
        .then((j) => {
          const list = Array.isArray(j?.patients) ? j.patients : Array.isArray(j?.data) ? j.data : []
          setBookingPatients(list)
          if (list.length > 0) {
            setBookForm((f) => ({ ...f, patient_mode: 'existing', patient_id: String(list[0].id) }))
          }
        })
        .catch(() => {})
    }
  }

  const submitBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (bookSaving) return
    setBookSaving(true)
    setBookError(null)
    try {
      const payload: Record<string, unknown> = {
        doctor_id: Number(bookForm.doctor_id),
        appointment_type: bookForm.appointment_type,
        date: bookForm.date,
        time: bookForm.time,
        problem: bookForm.problem,
        payment_method: bookForm.payment_method,
        status: bookForm.status,
      }
      if (bookForm.patient_mode === 'existing' && bookForm.patient_id) {
        payload.patient_id = Number(bookForm.patient_id)
      } else {
        payload.patient_name = bookForm.patient_name
        payload.patient_phone = bookForm.patient_phone
      }
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Booking failed')
      setShowBookModal(false)
      setNotice(json.message || 'Appointment booked')
      await refresh()
    } catch (err) {
      setBookError(err instanceof Error ? err.message : 'Booking failed')
    } finally {
      setBookSaving(false)
    }
  }

  const openCreateDoctor = () => {
    setEditingDoctor(null)
    setCreatingDoctor(true)
    setEditError(null)
    setEmailCheck({ checking: false, available: null, message: null })
    setEditForm({
      doctor_name: '',
      qualification: '',
      department_id: '',
      department_name: '',
      online_rate: '0',
      offline_rate: '0',
      phone: '',
      email: '',
      password: '',
      on_call: 'No',
      status: 'on',
      experience: '',
      area_of_expertise: '',
      max_daily_bookings: '',
      quota_mode: 'unlimited',
      quota_daily_limit: '',
      quota_specific_date: '',
      quota_start_date: '',
      quota_end_date: '',
    })
    setEditSchedule(NEW_DOCTOR_SCHEDULE)
    setScheduleTab('online')
    setSlotInput({ day: 'SUN', startTime: '09:00', endTime: '12:00' })
    setEditPhoto(null)
    setEditPhotoPreview((url) => {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
      return null
    })
  }

  const closeDoctorEditor = () => {
    if (editSaving) return
    setEditingDoctor(null)
    setCreatingDoctor(false)
    setEditForm(null)
    setEditError(null)
    setEditPhoto(null)
    setEditPhotoPreview((url) => {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
      return null
    })
  }

  const changeQuotaMode = (mode: string) => {
    setEditForm((f) => {
      if (!f) return f
      return {
        ...f,
        quota_mode: mode,
        quota_daily_limit: mode === 'unlimited' ? '' : f.quota_daily_limit || '3',
        quota_specific_date:
          mode === 'specific_date'
            ? f.quota_specific_date || new Date().toISOString().slice(0, 10)
            : f.quota_specific_date,
        quota_start_date:
          mode === 'date_range'
            ? f.quota_start_date || new Date().toISOString().slice(0, 10)
            : f.quota_start_date,
        quota_end_date:
          mode === 'date_range'
            ? f.quota_end_date ||
              new Date(new Date().setMonth(new Date().getMonth() + 1)).toISOString().slice(0, 10)
            : f.quota_end_date,
      }
    })
  }

  const toggleScheduleDay = (type: 'online' | 'offline', code: string, name: string) => {
    setEditSchedule((prev) => {
      const list = Array.isArray(prev[type]) ? [...prev[type]] : []
      const exists = list.some((item) => item.day === code)
      const next = exists
        ? list.filter((item) => item.day !== code)
        : [
            ...list,
            {
              day: code,
              dayName: name,
              slots:
                type === 'online'
                  ? [{ startTime: '09:00 AM', endTime: '11:00 AM' }]
                  : [{ startTime: '05:00 PM', endTime: '08:00 PM' }],
            },
          ]
      return { ...prev, [type]: next }
    })
  }

  const addScheduleSlot = (type: 'online' | 'offline') => {
    if (!slotInput.startTime || !slotInput.endTime) return
    setEditSchedule((prev) => {
      const list = Array.isArray(prev[type]) ? [...prev[type]] : []
      const index = list.findIndex((item) => item.day === slotInput.day)
      if (index === -1) return prev
      const updated = list.map((item, i) =>
        i === index
          ? {
              ...item,
              slots: [
                ...(item.slots ?? []),
                { startTime: toAmPm(slotInput.startTime), endTime: toAmPm(slotInput.endTime) },
              ],
            }
          : item
      )
      return { ...prev, [type]: updated }
    })
  }

  const removeScheduleSlot = (type: 'online' | 'offline', day: string, slotIndex: number) => {
    setEditSchedule((prev) => {
      const list = Array.isArray(prev[type]) ? [...prev[type]] : []
      return {
        ...prev,
        [type]: list.map((item) =>
          item.day === day
            ? { ...item, slots: (item.slots ?? []).filter((_, i) => i !== slotIndex) }
            : item
        ),
      }
    })
  }

  const pickDoctorPhoto = (file: File | undefined) => {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setEditError('Photo must be under 5 MB')
      return
    }
    setEditPhoto(file)
    setEditPhotoPreview((old) => {
      if (old?.startsWith('blob:')) URL.revokeObjectURL(old)
      return URL.createObjectURL(file)
    })
  }

  const checkTeleDoctorEmail = useCallback(async (rawEmail: string, excludeId?: number | null) => {
    const clean = rawEmail.trim().toLowerCase()
    if (!clean) {
      setEmailCheck({ checking: false, available: false, message: 'Email is required (must be unique)' })
      return false
    }
    setEmailCheck({ checking: true, available: null, message: 'Checking email uniqueness…' })
    try {
      const qs = new URLSearchParams({ email: clean })
      if (excludeId) qs.set('excludeId', String(excludeId))
      const res = await fetch(`/api/telemedicine/doctors/check-email?${qs.toString()}`, { cache: 'no-store' })
      const data = await res.json()
      setEmailCheck({
        checking: false,
        available: Boolean(data?.available),
        message: data?.message ?? null,
      })
      return Boolean(data?.available)
    } catch {
      setEmailCheck({ checking: false, available: null, message: null })
      return true
    }
  }, [])

  const loginAsDoctor = async (doctor: Doctor) => {
    setLoginAsBusyId(doctor.DoctorId)
    setError(null)
    try {
      const res = await fetch(`/api/telemedicine/doctors/${doctor.DoctorId}/login-as`, {
        method: 'POST',
      })
      const json = await res.json()
      if (!res.ok || !json.success || !json.token) {
        throw new Error(json.message || 'Could not sign in as doctor')
      }
      window.localStorage.setItem('appstromed_doctor_token', json.token)
      window.localStorage.setItem(
        'appstromed_doctor_profile',
        JSON.stringify({ doctor: json.doctor, hospital: json.hospital })
      )
      const win = window.open('/doctor-portal', '_blank', 'noopener,noreferrer')
      if (!win) {
        window.location.href = '/doctor-portal'
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Login As failed')
    } finally {
      setLoginAsBusyId(null)
    }
  }

  const updateEditForm = <K extends keyof EditForm>(key: K, value: EditForm[K]) =>
    setEditForm((f) => (f ? { ...f, [key]: value } : f))

  const saveDoctorEdit = async () => {
    if (!editForm || editSaving) return
    if (!editingDoctor && !creatingDoctor) return
    if (!editForm.doctor_name.trim()) {
      setEditError('Doctor name is required')
      return
    }
    const cleanEmail = editForm.email.trim().toLowerCase()
    if (!cleanEmail) {
      setEditError('Doctor email is required (must be unique)')
      return
    }
    if (creatingDoctor && editForm.password.trim().length < 6) {
      setEditError('Doctor portal password must be at least 6 characters')
      return
    }
    if (!creatingDoctor && editForm.password.trim() && editForm.password.trim().length < 6) {
      setEditError('New password must be at least 6 characters')
      return
    }
    const emailOk = await checkTeleDoctorEmail(
      cleanEmail,
      creatingDoctor ? null : editingDoctor?.DoctorId ?? null
    )
    if (!emailOk) {
      setEditError('Email must be unique. Another doctor already uses this email.')
      return
    }
    setEditSaving(true)
    setEditError(null)
    try {
      const quotaConfig = {
        mode: editForm.quota_mode || 'unlimited',
        daily_limit:
          editForm.quota_mode === 'unlimited'
            ? null
            : editForm.quota_daily_limit
              ? parseInt(editForm.quota_daily_limit, 10)
              : null,
        specific_date:
          editForm.quota_mode === 'specific_date' ? editForm.quota_specific_date || null : null,
        start_date:
          editForm.quota_mode === 'date_range' ? editForm.quota_start_date || null : null,
        end_date: editForm.quota_mode === 'date_range' ? editForm.quota_end_date || null : null,
      }
      const maxDaily =
        editForm.quota_mode === 'unlimited'
          ? null
          : quotaConfig.daily_limit != null
            ? quotaConfig.daily_limit
            : editForm.max_daily_bookings
              ? Number(editForm.max_daily_bookings)
              : null

      const payload: Record<string, unknown> = {
        doctor_name: editForm.doctor_name,
        qualification: editForm.qualification,
        department_id: editForm.department_id || null,
        department_name: editForm.department_name,
        online_rate: Number(editForm.online_rate) || 0,
        offline_rate: Number(editForm.offline_rate) || 0,
        phone: editForm.phone,
        email: editForm.email,
        ...(editForm.password.trim() ? { password: editForm.password.trim() } : {}),
        on_call: editForm.on_call,
        status: editForm.status,
        experience: editForm.experience,
        area_of_expertise: editForm.area_of_expertise,
        max_daily_bookings: maxDaily,
        booking_quota_config: quotaConfig,
        telemedicine_schedule: editSchedule,
      }

      let res: Response
      const endpoint = creatingDoctor
        ? '/api/telemedicine/doctors'
        : `/api/telemedicine/doctors/${editingDoctor?.DoctorId}`
      const method = creatingDoctor ? 'POST' : 'PUT'
      if (editPhoto) {
        const fd = new FormData()
        for (const [key, value] of Object.entries(payload)) {
          fd.append(key, typeof value === 'string' ? value : JSON.stringify(value))
        }
        fd.append('Photo', editPhoto)
        res = await fetch(endpoint, {
          method,
          body: fd,
        })
      } else {
        res = await fetch(endpoint, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      }
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || (creatingDoctor ? 'Failed to add doctor' : 'Failed to update doctor'))
      setNotice(
        creatingDoctor
          ? json.warning
            ? `Doctor added. ${json.warning}`
            : 'Doctor added to telemedicine'
          : json.warning
            ? `Doctor profile saved. ${json.warning}`
            : 'Doctor profile updated'
      )
      setEditingDoctor(null)
      setCreatingDoctor(false)
      setEditForm(null)
      setEditPhoto(null)
      setEditPhotoPreview((url) => {
        if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
        return null
      })
      await load({ silent: true })
      // A newly added doctor has no bookings yet, so make sure the doctor-wise
      // view is not hiding it behind the "with bookings" filter.
      if (creatingDoctor) setDoctorFilterMode('all')
    } catch (e) {
      console.error(creatingDoctor ? 'Error adding doctor:' : 'Error updating doctor:', e)
      setEditError(e instanceof Error ? e.message : creatingDoctor ? 'Failed to add doctor' : 'Failed to update doctor')
    } finally {
      setEditSaving(false)
    }
  }

  const toggleDoctorStatus = async (doctor: Doctor) => {
    if (statusBusyId != null) return
    const next = (doctor.Status ?? 'on') === 'off' ? 'on' : 'off'
    setStatusBusyId(doctor.DoctorId)
    setError(null)
    try {
      const res = await fetch(`/api/telemedicine/doctors/${doctor.DoctorId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to update doctor status')
      setNotice(json.warning ? `${json.message}. ${json.warning}` : json.message)
      await load({ silent: true })
    } catch (e) {
      console.error('Error toggling doctor status:', e)
      setError(e instanceof Error ? e.message : 'Failed to update doctor status')
    } finally {
      setStatusBusyId(null)
    }
  }

  const openDrawer = (type: DrawerType, appointment: Appointment) => {
    setDrawerType(type)
    setSelected(appointment)
    if (type === 'reschedule') {
      setReschedule({
        date: toDateInput(appointment.Reschedule_date ?? appointment.date),
        time: toTimeInput(appointment.Reschedule_time ?? appointment.time),
      })
    }
    if (type === 'cancel') setCancelReason('')
    setError(null)
  }

  const closeDrawer = () => {
    setDrawerType('view')
    setSelected(null)
    setCancelReason('')
    setReschedule({ date: '', time: '' })
  }

  const setStatus = async (appointment: Appointment, status: 'accepted' | 'completed') => {
    setBusyId(appointment.id)
    setError(null)
    try {
      const res = await fetch(`/api/appointments/${appointment.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to update status')
      setNotice(status === 'completed' ? 'Appointment marked completed' : 'Appointment accepted')
      await load({ silent: true })
    } catch (e) {
      console.error('Error updating appointment status:', e)
      setError(e instanceof Error ? e.message : 'Failed to update status.')
    } finally {
      setBusyId(null)
    }
  }

  const submitCancel = async () => {
    if (!selected) return
    if (cancelReason.trim().length < 10) {
      setError('Reason must be at least 10 characters')
      return
    }
    setBusyId(selected.id)
    setError(null)
    try {
      const res = await fetch(`/api/appointments/${selected.id}/cancel`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to cancel appointment')
      setNotice('Appointment cancelled')
      closeDrawer()
      await load({ silent: true })
    } catch (e) {
      console.error('Error cancelling appointment:', e)
      setError(e instanceof Error ? e.message : 'Failed to cancel appointment.')
    } finally {
      setBusyId(null)
    }
  }

  const submitReschedule = async () => {
    if (!selected) return
    if (!reschedule.date || !reschedule.time) {
      setError('Date & time required')
      return
    }
    setBusyId(selected.id)
    setError(null)
    try {
      const res = await fetch(`/api/appointments/${selected.id}/reschedule`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reschedule),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to reschedule')
      setNotice('Appointment rescheduled')
      closeDrawer()
      await load({ silent: true })
    } catch (e) {
      console.error('Error rescheduling appointment:', e)
      setError(e instanceof Error ? e.message : 'Failed to reschedule.')
    } finally {
      setBusyId(null)
    }
  }

  const exportCancellationCsv = () => {
    const header = ['ID', 'Patient', 'Phone', 'Doctor', 'Date', 'Time', 'Reason']
    const rows = cancelledAppointments.map((a) => [
      a.id,
      a.patient_name ?? '',
      a.patient_phone ?? '',
      a.doctor_name ?? '',
      dayOf(a.date),
      formatTime(a.time),
      (a.cancel_reason ?? '').replace(/"/g, '""'),
    ])
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v)}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `cancellation-report-${selectedDate || 'all'}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }

/**
 * Adds the "Dr." honorific only when the stored name does not already carry one
 * ("Dr.Abhra Mukhopadhyay" used to render as "Dr. Dr.Abhra Mukhopadhyay").
 */
function withDr(name: string | null | undefined): string {
  const value = (name ?? '').trim()
  if (!value) return 'Unknown doctor'
  return /^(dr|doctor|prof)\.?\s*/i.test(value) ? value : `Dr. ${value}`
}

  const doctorName = (a: Appointment) => a.doctor_name ?? 'Unknown doctor'

  // ── shared row actions ────────────────────────────────────────────

  const joinVideo = async (apt: Appointment) => {
    if (joinBusyId != null) return
    setJoinBusyId(apt.id)
    setError(null)
    // Open the tab during the click, then point it at the room once the
    // server has created/reused the meeting. Browsers block window.open()
    // after an await, so opening early is deliberate.
    const tab = window.open('about:blank', '_blank')
    if (tab) tab.opener = null
    try {
      const res = await fetch(`/api/appointments/${apt.id}/meeting`, { method: 'POST' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Could not create video room')
      const url =
        (json.meeting?.url as string | undefined) ||
        apt.video_join_payload?.url ||
        apt.video_call_link
      if (!url) throw new Error('No video link was returned')

      if (tab) {
        tab.location.href = url
      } else {
        window.location.assign(url)
      }
      setNotice(`Video consultation ready · ${json.meeting?.provider ?? apt.video_provider ?? 'video'}`)
    } catch (e) {
      if (tab) tab.close()
      setError(e instanceof Error ? e.message : 'Could not open video consultation')
    } finally {
      setJoinBusyId(null)
    }
  }

  const joinVideoButton = (apt: Appointment) =>
    isVideoType(apt.appointment_type) ? (
      <button
        type="button"
        disabled={joinBusyId === apt.id}
        onClick={() => void joinVideo(apt)}
        className={`${ICON_BUTTON} bg-violet-600 hover:bg-violet-700`}
      >
        {joinBusyId === apt.id ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Video className="h-3 w-3" />}
        Join Video
      </button>
    ) : null

  const renderActions = (apt: Appointment) => {
    const status = normalizeStatus(apt.status)
    const busy = busyId === apt.id
    if (status === 'accepted') {
      return (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {joinVideoButton(apt)}
          <button type="button" disabled={busy} onClick={() => void setStatus(apt, 'completed')} className={`${ICON_BUTTON} bg-sky-600 hover:bg-sky-700`}>
            <Check className="h-3 w-3" /> Complete
          </button>
          <button type="button" disabled={busy} onClick={() => openDrawer('view', apt)} className={GHOST_BUTTON}>
            <Eye className="h-3 w-3" /> Details
          </button>
        </div>
      )
    }
    if (status === 'cancelled') {
      return (
        <button type="button" disabled={busy} onClick={() => openDrawer('view', apt)} className={GHOST_BUTTON}>
          <Eye className="h-3 w-3" /> Reason
        </button>
      )
    }
    if (status === 'complete' || status === 'completed') {
      return <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[10.5px] font-black text-emerald-800">Done</span>
    }
    return (
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {joinVideoButton(apt)}
        <button type="button" disabled={busy} onClick={() => void setStatus(apt, 'accepted')} className={`${ICON_BUTTON} bg-emerald-600 hover:bg-emerald-700`}>
          <Check className="h-3 w-3" /> Accept
        </button>
        <button type="button" disabled={busy} onClick={() => openDrawer('reschedule', apt)} className={`${ICON_BUTTON} bg-amber-500 hover:bg-amber-600`}>
          Reschedule
        </button>
        <button type="button" disabled={busy} onClick={() => openDrawer('cancel', apt)} className={`${ICON_BUTTON} bg-red-500 hover:bg-red-600`}>
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="flex min-h-full flex-col gap-4">
      {/* ── HERO / COMMAND CENTER ─────────────────────────────────── */}
      <section
        className="relative overflow-hidden rounded-3xl px-5 py-4 text-white shadow-xl"
        style={{ background: 'linear-gradient(135deg, #091e42 0%, #1e3a8a 55%, #0284c7 100%)' }}
      >
        <div className="pointer-events-none absolute -top-20 -right-14 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-cyan-300 px-3 py-1 text-[10.5px] font-black text-slate-900">🌐 Telemedicine Portal</span>
              <span className="rounded-full bg-white/20 px-2.5 py-1 text-[10.5px] font-bold text-white backdrop-blur">Live Sync Active</span>
              <span className={`rounded-full px-3 py-1 text-[10.5px] font-black ${isToday ? 'bg-emerald-500 text-white' : isYesterday ? 'bg-amber-400 text-slate-900' : selectedDate ? 'bg-sky-400 text-slate-900' : 'bg-slate-500 text-white'}`}>
                {selectedDate ? (isToday ? "🟢 TODAY'S SCHEDULE" : isYesterday ? '🟡 YESTERDAY' : `📅 ${formatDisplayDate(selectedDate)}`) : '📋 ALL DATES'}
              </span>
              {selectedDate ? (
                <span className="rounded-full bg-white/90 px-2.5 py-1 text-[10.5px] font-bold text-slate-800">
                  {dateFilterType === 'created' ? '🕒 Booking Request Date' : '📅 Scheduled Visit Date'}
                </span>
              ) : null}
            </div>
            <h1 className="mt-2 flex items-center gap-2 text-lg font-black tracking-wide uppercase">
              <CalendarCheck className="h-5 w-5 text-cyan-300" /> Doctor Wise Appointments &amp; Schedule Control
            </h1>
            <p className="mt-1 text-[11.5px] font-semibold text-sky-100">
              Real-time schedule monitoring, multi-slot bookings &amp; video consultation suite
              <strong className="ml-1 text-cyan-200">
                — {selectedDate ? `Viewing ${isToday ? `Today (${formatDisplayDate(selectedDate)})` : formatDisplayDate(selectedDate)} (${dateFilterType === 'created' ? 'Booking Requests Created' : 'Scheduled Visits'})` : 'Viewing All Dates'}
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-full border border-white/40 bg-white/20 px-3 py-2 text-[11.5px] font-black backdrop-blur">
              <Video className="mr-1 inline h-3.5 w-3.5 text-cyan-300" /> Telemedicine Portal ({doctors.length} Doctors)
            </div>
            <button type="button" onClick={openBookModal} className={`${GHOST_BUTTON} h-9 rounded-full border-amber-200/60 bg-amber-300 px-3 text-slate-900 hover:bg-amber-200`}>
              <CalendarCheck className="h-3.5 w-3.5" /> Book Appointment
            </button>
            <button type="button" onClick={openCreateDoctor} className={`${GHOST_BUTTON} h-9 rounded-full border-cyan-200/60 bg-cyan-300 px-3 text-slate-900 hover:bg-cyan-200`}>
              <UserPlus className="h-3.5 w-3.5" /> Add Doctor
            </button>
            <a
              href="/doctor-login"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-indigo-300/60 bg-indigo-600 px-3 text-[11.5px] font-black text-white shadow transition hover:bg-indigo-500"
            >
              <LogIn className="h-3.5 w-3.5" /> Doctor Login
            </a>
            <button type="button" onClick={() => setShowImportModal(true)} className={`${GHOST_BUTTON} h-9 rounded-full border-emerald-200/60 bg-emerald-400/90 px-3 text-slate-900 hover:bg-emerald-300`}>
              <Download className="h-3.5 w-3.5" /> Import CSV
            </button>
            <button type="button" onClick={() => void refresh()} disabled={refreshing} className={`${GHOST_BUTTON} h-9 rounded-full border-white/40 bg-white/15 px-3 text-white hover:bg-white/25`}>
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* KPI cards */}
        <div className="relative mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-6">
          <div className="rounded-xl bg-white/10 p-3 text-center backdrop-blur">
            <p className="text-[10px] font-bold text-sky-100">{selectedDate ? 'Doctors with Bookings' : 'Active Doctors'}</p>
            <p className="mt-1 text-lg font-black tabular-nums">{selectedDate ? `${metrics.doctorsWithBookings} / ${metrics.totalDoctors}` : metrics.totalDoctors}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3 text-center backdrop-blur">
            <p className="text-[10px] font-bold text-sky-100">Total Bookings {selectedDate ? (isToday ? '(Today)' : isYesterday ? '(Yesterday)' : '') : ''}</p>
            <p className="mt-1 text-lg font-black text-cyan-300 tabular-nums">{metrics.totalAppointments}</p>
          </div>
          <div className="rounded-xl border border-amber-400/40 bg-amber-400/20 p-3 text-center">
            <p className="text-[10px] font-bold text-amber-200">Pending Review</p>
            <p className="mt-1 text-lg font-black text-amber-300 tabular-nums">{metrics.pending}</p>
          </div>
          <div className="rounded-xl border border-emerald-400/40 bg-emerald-400/20 p-3 text-center">
            <p className="text-[10px] font-bold text-emerald-200">Accepted</p>
            <p className="mt-1 text-lg font-black text-emerald-300 tabular-nums">{metrics.accepted}</p>
          </div>
          <div className="rounded-xl border border-sky-400/40 bg-sky-400/20 p-3 text-center">
            <p className="text-[10px] font-bold text-sky-200">Completed</p>
            <p className="mt-1 text-lg font-black text-sky-300 tabular-nums">{metrics.completed}</p>
          </div>
          <div className="rounded-xl border border-red-400/40 bg-red-400/20 p-3 text-center">
            <p className="text-[10px] font-bold text-red-200">Cancelled</p>
            <p className="mt-1 text-lg font-black text-red-300 tabular-nums">{metrics.cancelled}</p>
          </div>
        </div>

        {metrics.totalAppointments > 0 ? (
          <div className="relative mt-3 rounded-xl bg-white/10 p-2 backdrop-blur">
            <div className="mb-1 flex flex-wrap justify-between gap-1 text-[10px] font-semibold text-sky-100">
              <span>Status Telemetry Breakdown:</span>
              <span>
                {metrics.pending} Pending ({pendingPct}%) • {metrics.accepted} Accepted ({acceptedPct}%) • {metrics.completed} Completed ({completedPct}%) • {metrics.cancelled} Cancelled ({cancelledPct}%)
              </span>
            </div>
            <div className="flex h-1.5 overflow-hidden rounded-full bg-white/20">
              <div className="bg-amber-400" style={{ width: `${pendingPct}%` }} title={`Pending: ${metrics.pending}`} />
              <div className="bg-emerald-400" style={{ width: `${acceptedPct}%` }} title={`Accepted: ${metrics.accepted}`} />
              <div className="bg-sky-400" style={{ width: `${completedPct}%` }} title={`Completed: ${metrics.completed}`} />
              <div className="bg-red-400" style={{ width: `${cancelledPct}%` }} title={`Cancelled: ${metrics.cancelled}`} />
            </div>
          </div>
        ) : null}
      </section>

      {/* ── ALERTS ─────────────────────────────────────────────────── */}
      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[11.5px] font-bold text-red-700">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
        </div>
      ) : null}
      {notice && !error ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[11.5px] font-bold text-emerald-700">
          <span className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0" />{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
        </div>
      ) : null}

      {metrics.pending > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-400 text-slate-900"><Hourglass className="h-4 w-4" /></span>
            <div>
              <p className="text-[12px] font-black text-slate-800">
                Action Required: {metrics.pending} Pending Case{metrics.pending === 1 ? '' : 's'} on {isToday ? 'Today' : isYesterday ? 'Yesterday' : formatDisplayDate(selectedDate) || 'Active Filter'}!
              </p>
              <p className="text-[11px] font-semibold text-slate-500">
                {metrics.doctorsWithPending} doctor{metrics.doctorsWithPending === 1 ? ' has' : 's have'} unconfirmed bookings awaiting review.
              </p>
            </div>
          </div>
          <button type="button" onClick={() => { setActiveTab('pending_queue'); setDoctorFilterMode('has_pending') }} className="rounded-full bg-amber-400 px-3.5 py-2 text-[11px] font-black text-slate-900 shadow-sm transition hover:bg-amber-300">
            Review Pending Queue ({metrics.pending}) →
          </button>
        </div>
      ) : null}

      {/* ── PERSPECTIVE + WORKFLOW TABS ────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-full border border-slate-200 bg-white p-1 shadow-sm">
          <button type="button" onClick={() => { setViewPerspective('doctor'); setActiveTab('schedules') }} className={`flex items-center gap-2 rounded-full px-3 py-2 text-[11.5px] font-black transition ${viewPerspective === 'doctor' ? 'bg-sky-600 text-white shadow' : 'text-slate-500 hover:text-slate-800'}`}>
            <Stethoscope className="h-3.5 w-3.5" /> Doctor-Wise View
          </button>
          <button type="button" onClick={() => { setViewPerspective('patient'); setActiveTab('schedules') }} className={`flex items-center gap-2 rounded-full px-3 py-2 text-[11.5px] font-black transition ${viewPerspective === 'patient' ? 'bg-sky-600 text-white shadow' : 'text-slate-500 hover:text-slate-800'}`}>
            <Users className="h-3.5 w-3.5" /> Patient-Wise View
            <span className="rounded-full bg-cyan-200 px-1.5 text-[10px] text-slate-900">{flatPatientAppointments.length}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
            <button type="button" onClick={() => setActiveTab('schedules')} className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${activeTab === 'schedules' ? 'bg-sky-600 text-white shadow' : 'text-slate-500 hover:text-slate-800'}`}>
              {viewPerspective === 'doctor' ? `Active Schedules (${metrics.doctorsWithBookings})` : `All Bookings (${flatPatientAppointments.length})`}
            </button>
            <button type="button" onClick={() => setActiveTab('pending_queue')} className={`relative rounded-full px-3 py-1.5 text-[11px] font-bold transition ${activeTab === 'pending_queue' ? 'bg-amber-400 text-slate-900 shadow' : 'text-slate-500 hover:text-slate-800'}`}>
              Pending Queue
              {metrics.pending > 0 ? <span className="ml-1 rounded-full bg-red-500 px-1.5 text-[9px] text-white">{metrics.pending}</span> : null}
            </button>
            <button type="button" onClick={() => setActiveTab('cancellations_report')} className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${activeTab === 'cancellations_report' ? 'bg-red-500 text-white shadow' : 'text-slate-500 hover:text-slate-800'}`}>
              Cancellation Report ({metrics.cancelled})
            </button>
            <button type="button" onClick={() => setActiveTab('rescheduled_audit')} className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${activeTab === 'rescheduled_audit' ? 'bg-cyan-500 text-slate-900 shadow' : 'text-slate-500 hover:text-slate-800'}`}>
              Rescheduled Log ({metrics.rescheduledCount})
            </button>
          </div>
          {activeTab === 'cancellations_report' ? (
            <button type="button" onClick={exportCancellationCsv} className="inline-flex items-center gap-1.5 rounded-full border border-red-300 px-3 py-2 text-[11px] font-black text-red-600 transition hover:bg-red-50">
              <FileText className="h-3.5 w-3.5" /> Export CSV
            </button>
          ) : null}
        </div>
      </div>

      {/* ── UNIFIED FILTER & DATE BAR ─────────────────────────────── */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[10.5px] font-black tracking-wider text-slate-600 uppercase">
                  <CalendarDays className="h-3.5 w-3.5 text-sky-600" /> Select Filter Date:
                </span>
                <span className="flex rounded-full border border-slate-200 bg-white p-0.5">
                  <button type="button" onClick={() => { setDateFilterType('visit'); setNotice('Filtering by Scheduled Visit Date') }} className={`rounded-full px-2 py-1 text-[10px] font-black transition ${dateFilterType === 'visit' ? 'bg-sky-600 text-white' : 'text-slate-500'}`}>📅 Visit Date</button>
                  <button type="button" onClick={() => { setDateFilterType('created'); setNotice('Filtering by Booking Request Date') }} className={`rounded-full px-2 py-1 text-[10px] font-black transition ${dateFilterType === 'created' ? 'bg-sky-600 text-white' : 'text-slate-500'}`}>🕒 Request Date</button>
                </span>
              </div>
              <div className="flex">
                <button type="button" onClick={() => applyDate(shiftDay(selectedDate || dayToday, -1))} className="flex h-9 w-9 items-center justify-center rounded-l-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50" title="Previous Day"><ChevronLeft className="h-3.5 w-3.5" /></button>
                <input
                  type="date"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') applyDate(dateInput) }}
                  className="h-9 min-w-0 flex-1 border-y border-slate-200 bg-white px-2 text-center text-[12px] font-bold text-slate-800 outline-none focus:border-sky-500"
                />
                <button type="button" onClick={() => applyDate(shiftDay(selectedDate || dayToday, 1))} className="flex h-9 w-9 items-center justify-center border-y border-slate-200 bg-white text-slate-500 hover:bg-slate-50" title="Next Day"><ChevronRight className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => applyDate(dateInput)} className="flex h-9 items-center gap-1 rounded-r-lg bg-sky-600 px-3 text-[11px] font-black text-white hover:bg-sky-700"><Search className="h-3 w-3" /> Search</button>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-1">
              <button type="button" onClick={() => applyDate(shiftDay(dayToday, -1))} className={`rounded-full px-2.5 py-2 text-[11px] font-bold transition ${isYesterday ? 'bg-amber-400 text-slate-900 shadow' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>Yesterday</button>
              <button type="button" onClick={() => applyDate(dayToday)} className={`rounded-full px-3 py-2 text-[11px] font-black transition ${isToday ? 'bg-emerald-600 text-white shadow' : 'border border-sky-300 text-sky-700 hover:bg-sky-50'}`}>Today</button>
              <button type="button" onClick={() => applyDate(shiftDay(dayToday, 1))} className={`rounded-full px-2.5 py-2 text-[11px] font-bold transition ${isTomorrow ? 'bg-cyan-400 text-slate-900 shadow' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>Tomorrow</button>
              <button type="button" onClick={() => applyDate('')} className={`rounded-full px-2.5 py-2 text-[11px] font-bold transition ${!selectedDate ? 'bg-slate-800 text-white shadow' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>All Dates</button>
            </div>

            <div className="flex rounded-full border border-slate-200 bg-white p-1">
              {([
                ['all', 'All Sources'],
                ['online_app', 'App Online'],
                ['hospital_opd', 'Hospital OPD'],
              ] as Array<[SourceFilter, string]>).map(([key, label]) => (
                <button key={key} type="button" onClick={() => setSourceFilter(key)} className={`rounded-full px-2.5 py-1.5 text-[10.5px] font-bold transition ${sourceFilter === key ? (key === 'online_app' ? 'bg-cyan-400 text-slate-900' : key === 'hospital_opd' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-white') : 'text-slate-500 hover:text-slate-800'}`}>{label}</button>
              ))}
            </div>

            {viewPerspective === 'doctor' ? (
              <div className="ms-auto flex flex-wrap rounded-full border border-slate-200 bg-white p-1">
                {([
                  ['with_bookings', `🩺 With Bookings (${metrics.doctorsWithBookings})`],
                  ['has_pending', `🔥 Has Pending (${metrics.doctorsWithPending})`],
                  ['all', `All Doctors (${doctors.length})`],
                  ['online_video', `⚡ Online Video (${onlineVideoCount})`],
                ] as Array<[DoctorFilterMode, string]>).map(([key, label]) => (
                  <button key={key} type="button" onClick={() => setDoctorFilterMode(key)} className={`rounded-full px-2.5 py-1.5 text-[10.5px] font-bold transition ${doctorFilterMode === key ? (key === 'has_pending' ? 'bg-amber-400 text-slate-900' : key === 'online_video' ? 'bg-emerald-600 text-white' : 'bg-sky-600 text-white') : 'text-slate-500 hover:text-slate-800'}`}>{label}</button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-[220px] flex-1 items-center rounded-lg border border-slate-200 bg-white">
            <Search className="ml-2.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="🔍 Search Doctor, Department, Patient…" className="h-9 min-w-0 flex-1 bg-transparent px-2 text-[12px] font-semibold text-slate-800 outline-none" />
            {searchTerm ? <button type="button" onClick={() => setSearchTerm('')} className="px-2 text-slate-400 hover:text-slate-700" title="Clear search"><X className="h-3.5 w-3.5" /></button> : null}
          </div>

          <div className="flex items-center rounded-lg border border-sky-300 bg-sky-50">
            <Stethoscope className="ml-2 h-3.5 w-3.5 text-sky-600" />
            <select value={selectedDepartment} onChange={(e) => setSelectedDepartment(e.target.value)} className="h-9 max-w-56 bg-transparent px-2 text-[11.5px] font-bold text-slate-700 outline-none">
              <option value="">🏥 All Departments ({availableDepartments.length})</option>
              {availableDepartments.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.count})</option>)}
            </select>
            {selectedDepartment ? <button type="button" onClick={() => setSelectedDepartment('')} className="px-2 text-red-500" title="Clear Department"><X className="h-3.5 w-3.5" /></button> : null}
          </div>

          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as StatusFilter)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-[11.5px] font-bold text-slate-700 outline-none">
            {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>

          <select value={filterType} onChange={(e) => setFilterType(e.target.value as TypeFilter)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-[11.5px] font-bold text-slate-700 outline-none">
            {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>

          {viewPerspective === 'doctor' ? (
            <button type="button" onClick={toggleExpandAll} className="h-9 rounded-full border border-sky-300 px-3 text-[11px] font-black text-sky-700 transition hover:bg-sky-50">
              {expandedDoctorIds.size > 0 ? 'Collapse' : 'Expand'}
            </button>
          ) : null}
        </div>

        {(selectedDepartment || searchTerm) ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-[11px]">
            <span className="font-bold text-slate-500">Active Filter:</span>
            {selectedDepartment ? (
              <span className="flex items-center gap-1 rounded-full bg-sky-600 px-2.5 py-1 font-bold text-white">
                <Stethoscope className="h-3 w-3" /> Dept: {availableDepartments.find((d) => d.id === selectedDepartment)?.name ?? selectedDepartment}
                <button type="button" onClick={() => setSelectedDepartment('')} className="ml-1 font-black">✕</button>
              </span>
            ) : null}
            {searchTerm ? (
              <span className="flex items-center gap-1 rounded-full bg-slate-600 px-2.5 py-1 font-bold text-white">
                <Search className="h-3 w-3" /> Search: “{searchTerm}”
                <button type="button" onClick={() => setSearchTerm('')} className="ml-1 font-black">✕</button>
              </span>
            ) : null}
            <button type="button" onClick={() => { setSelectedDepartment(''); setSearchTerm('') }} className="ml-auto font-bold text-red-500 hover:underline">Reset Filters</button>
          </div>
        ) : null}
      </section>

      {/* ── MAIN CONTENT ───────────────────────────────────────────── */}
      {loading ? (
        <div className={`${CARD} flex flex-1 flex-col items-center justify-center py-16`}>
          <RefreshCw className="h-7 w-7 animate-spin text-sky-600" />
          <p className="mt-3 text-[12px] font-bold text-slate-500">Loading schedules, doctors &amp; appointments…</p>
        </div>
      ) : activeTab === 'schedules' ? (
        viewPerspective === 'patient' ? (
          <section className={`${CARD} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3">
              <div>
                <h2 className="flex items-center gap-2 text-[12px] font-black uppercase tracking-wider text-slate-700">
                  <ListFilter className="h-4 w-4 text-sky-600" /> Patient Bookings List ({flatPatientAppointments.length} matching)
                </h2>
                <p className="mt-0.5 text-[10.5px] font-semibold text-slate-400">
                  {selectedDate ? `Viewing ${isToday ? 'Today' : isYesterday ? 'Yesterday' : formatDisplayDate(selectedDate)} • Filter Criteria: ${dateFilterType === 'created' ? 'Booking Request Date (Created)' : 'Scheduled Visit Date'}` : 'Viewing Across All Dates'}
                </p>
              </div>
              <span className="rounded-full bg-sky-600 px-3 py-1.5 text-[10.5px] font-black text-white">{flatPatientAppointments.length} Total Patients</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] border-collapse text-left">
                <thead>
                  <tr className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2.5">ID &amp; Source</th>
                    <th className="px-3 py-2.5">Patient Name &amp; Contact</th>
                    <th className="px-3 py-2.5">Assigned Doctor</th>
                    <th className="px-3 py-2.5">Scheduled Visit</th>
                    <th className="px-3 py-2.5">Booking Request</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Problem / Complaint</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {flatPatientAppointments.length === 0 ? (
                    <tr><td colSpan={9} className="px-3 py-14 text-center text-[12px] font-semibold text-slate-400">No Patient Bookings Match This Criteria</td></tr>
                  ) : flatPatientAppointments.map((apt) => {
                    const badge = statusStyle(apt.status)
                    return (
                      <tr key={apt.id} className="border-t border-slate-100 text-[11.5px] font-semibold text-slate-700">
                        <td className="px-3 py-2.5">
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-black text-slate-600">#{apt.id}</span>
                          <div className="mt-1 text-[9.5px] font-bold uppercase text-slate-400">{sourceOf(apt) === 'online_app' ? 'App Online' : 'Hospital OPD'}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-black text-slate-800">{apt.patient_name ?? 'Patient'}</p>
                          {apt.patient_phone ? <a href={`tel:${apt.patient_phone}`} className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-500"><Phone className="h-3 w-3" />{apt.patient_phone}</a> : null}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-sky-700">{withDr(doctorName(apt))}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-800">{formatDisplayDate(effectiveDate(apt)) || 'N/A'}</p>
                          <p className="flex items-center gap-1 text-[10.5px] text-sky-600"><Clock className="h-3 w-3" />{formatTime(effectiveTime(apt))}</p>
                          {apt.Reschedule_date ? <span className="mt-0.5 inline-block rounded-full border border-cyan-200 bg-cyan-50 px-1.5 py-0.5 text-[9.5px] font-black text-cyan-800">🔄 Rescheduled</span> : null}
                        </td>
                        <td className="px-3 py-2.5 text-[10.5px] text-slate-500">{formatFullDateTime(apt.createdAt)}</td>
                        <td className="px-3 py-2.5">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${isVideoType(apt.appointment_type) ? 'border border-cyan-200 bg-cyan-50 text-cyan-800' : 'border border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                            {isVideoType(apt.appointment_type) ? <Video className="h-3 w-3" /> : <Building2 className="h-3 w-3" />}
                            {isVideoType(apt.appointment_type) ? 'Video Call' : 'In-Clinic'}
                          </span>
                        </td>
                        <td className="max-w-56 px-3 py-2.5"><span className="line-clamp-2">{apt.problem || 'None'}</span></td>
                        <td className="px-3 py-2.5"><span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${badge.className}`}>{badge.label}</span></td>
                        <td className="px-3 py-2.5">{renderActions(apt)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <div className="flex flex-col gap-4">
            {groupedByDepartment.length === 0 ? (
              <div className={`${CARD} flex flex-col items-center justify-center gap-2 px-6 py-16 text-center`}>
                <CalendarCheck className="h-9 w-9 text-slate-300" />
                <p className="text-[13px] font-black text-slate-700">No appointments found</p>
                <p className="text-[11.5px] font-semibold text-slate-500">
                  {searchTerm || selectedDepartment || filterStatus !== 'all' ? 'for the current search or filters.' : 'for the selected date and doctor filter.'}
                </p>
              </div>
            ) : groupedByDepartment.map(([department, groups]) => (
              <section key={department} className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2">
                  <h2 className="flex items-center gap-2 text-[11.5px] font-black uppercase tracking-wider text-sky-900">
                    <Stethoscope className="h-4 w-4 text-sky-600" /> {department}
                  </h2>
                  <span className="rounded-full bg-sky-600 px-2.5 py-0.5 text-[10px] font-black text-white">{groups.length} Doctor{groups.length === 1 ? '' : 's'}</span>
                </div>

                {groups.map((group) => {
                  const { doctor, matched, dateAppointments, pendingCount, totalCount } = group
                  const expanded = expandedDoctorIds.has(Number(doctor.DoctorId))
                  const inactive = (doctor.Status ?? '').toLowerCase() !== 'on'
                  return (
                    <section key={doctor.DoctorId} className={`${CARD} overflow-hidden`}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleDoctor(Number(doctor.DoctorId))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            toggleDoctor(Number(doctor.DoctorId))
                          }
                        }}
                        className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="relative shrink-0">
                            <span
                              className={`relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-[14px] font-black text-white shadow-md ring-2 ring-white ${
                                inactive ? 'opacity-70 grayscale' : ''
                              }`}
                            >
                              <span aria-hidden>{(doctor.Doctor ?? 'D').trim().charAt(0).toUpperCase()}</span>
                              {doctor.hasPhoto && doctor.photoUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={doctor.photoUrl}
                                  alt={withDr(doctor.Doctor)}
                                  loading="lazy"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none'
                                  }}
                                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 hover:scale-110"
                                />
                              ) : null}
                            </span>
                            <span
                              className={`absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-2 border-white shadow-sm ${
                                inactive ? 'bg-red-500' : 'bg-emerald-500'
                              }`}
                              title={inactive ? 'Inactive' : 'Active'}
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-[13px] font-black text-slate-800">{withDr(doctor.Doctor)}</span>
                              <span className={`rounded-md px-2 py-0.5 text-[9.5px] font-black ${inactive ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>{inactive ? 'Inactive' : 'Active'}</span>
                            </span>
                            {doctor.Qualification ? <span className="block truncate text-[10.5px] font-semibold text-slate-500">{doctor.Qualification}</span> : null}
                          </span>
                        </span>

                        <span className="flex flex-wrap items-center gap-2">
                          {Number(doctor.OnlineTeleRate ?? 0) > 0 ? (
                            <span className="rounded-lg border border-cyan-200 bg-cyan-50 px-2 py-1 text-[10px] font-black text-cyan-800">🌐 ₹{doctor.OnlineTeleRate}</span>
                          ) : null}
                          {Number(doctor.OfflineTeleRate ?? 0) > 0 ? (
                            <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-black text-emerald-800">🏥 ₹{doctor.OfflineTeleRate}</span>
                          ) : null}
                          {pendingCount > 0 ? <span className="rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-black text-amber-800">🔥 {pendingCount} Pending</span> : null}
                          <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-[10.5px] font-black text-white tabular-nums">
                            {dateAppointments.length} Booking{dateAppointments.length === 1 ? '' : 's'}
                          </span>
                          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-500 tabular-nums">{totalCount} All-time</span>
                          <button
                            type="button"
                            disabled={loginAsBusyId === doctor.DoctorId}
                            onClick={(e) => {
                              e.stopPropagation()
                              void loginAsDoctor(doctor)
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-[10.5px] font-black text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                            title="Login directly into this doctor's Telemedicine Portal"
                          >
                            {loginAsBusyId === doctor.DoctorId ? (
                              <RefreshCw className="h-3 w-3 animate-spin" />
                            ) : (
                              <LogIn className="h-3 w-3" />
                            )}
                            Login As
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              openDoctorEditor(doctor)
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 text-[10.5px] font-black text-sky-700 transition hover:bg-sky-100"
                            title="Edit doctor profile"
                          >
                            <Pencil className="h-3 w-3" /> Edit
                          </button>
                          <button
                            type="button"
                            disabled={statusBusyId === doctor.DoctorId}
                            onClick={(e) => {
                              e.stopPropagation()
                              void toggleDoctorStatus(doctor)
                            }}
                            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[10.5px] font-black transition disabled:opacity-50 ${
                              inactive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-red-200 bg-red-50 text-red-600 hover:bg-red-100'
                            }`}
                            title={inactive ? 'Activate doctor' : 'Deactivate doctor'}
                          >
                            {statusBusyId === doctor.DoctorId ? (
                              <RefreshCw className="h-3 w-3 animate-spin" />
                            ) : (
                              <Power className="h-3 w-3" />
                            )}
                            {inactive ? 'Activate' : 'Deactivate'}
                          </button>
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sky-600">
                            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </span>
                        </span>
                      </div>

                      {expanded ? (
                        <div className="border-t border-slate-100 bg-slate-50/60 p-3">
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10.5px] font-semibold text-slate-500">
                            <span>Showing <strong className="text-slate-800">{matched.length}</strong> of {dateAppointments.length} bookings{selectedDate ? (isToday ? ' today' : ' on this date') : ''}</span>
                            <span className="text-slate-400">{dateFilterType === 'created' ? 'Booking Request Date' : 'Scheduled Visit Date'}</span>
                          </div>
                          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                            <table className="w-full min-w-[980px] border-collapse text-left">
                              <thead>
                                <tr className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                                  <th className="px-3 py-2.5">ID</th>
                                  <th className="px-3 py-2.5">Patient Name</th>
                                  <th className="px-3 py-2.5">Date &amp; Time</th>
                                  <th className="px-3 py-2.5">Consultation Type</th>
                                  <th className="px-3 py-2.5">Problem / Complaint</th>
                                  <th className="px-3 py-2.5">Status</th>
                                  <th className="px-3 py-2.5 text-right">Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {matched.length === 0 ? (
                                  <tr><td colSpan={7} className="px-3 py-8 text-center text-[11.5px] font-semibold text-slate-400">No appointments match the current filters for this doctor.</td></tr>
                                ) : matched.map((apt) => {
                                  const badge = statusStyle(apt.status)
                                  return (
                                    <tr key={apt.id} className="border-t border-slate-100 text-[11.5px] font-semibold text-slate-700">
                                      <td className="px-3 py-2.5"><span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-black text-slate-600">#{apt.id}</span></td>
                                      <td className="px-3 py-2.5">
                                        <p className="font-black text-slate-800">{apt.patient_name ?? 'Patient'}</p>
                                        {apt.patient_phone ? <a href={`tel:${apt.patient_phone}`} className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-500"><Phone className="h-3 w-3" />{apt.patient_phone}</a> : null}
                                      </td>
                                      <td className="px-3 py-2.5">
                                        <p className="font-bold text-slate-800">{formatDisplayDate(effectiveDate(apt)) || 'N/A'}</p>
                                        <p className="flex items-center gap-1 text-[10.5px] text-sky-600"><Clock className="h-3 w-3" />{formatTime(effectiveTime(apt))}</p>
                                        {apt.Reschedule_date ? <span className="mt-0.5 inline-block rounded-full border border-cyan-200 bg-cyan-50 px-1.5 py-0.5 text-[9.5px] font-black text-cyan-800">🔄 Rescheduled</span> : null}
                                      </td>
                                      <td className="px-3 py-2.5">
                                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${isVideoType(apt.appointment_type) ? 'border border-cyan-200 bg-cyan-50 text-cyan-800' : 'border border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                                          {isVideoType(apt.appointment_type) ? <Video className="h-3 w-3" /> : <Building2 className="h-3 w-3" />}
                                          {isVideoType(apt.appointment_type) ? 'Video Call' : 'In-Clinic'}
                                        </span>
                                      </td>
                                      <td className="max-w-56 px-3 py-2.5"><span className="line-clamp-2">{apt.problem || 'None'}</span></td>
                                      <td className="px-3 py-2.5"><span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${badge.className}`}>{badge.label}</span></td>
                                      <td className="px-3 py-2.5">{renderActions(apt)}</td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}
                    </section>
                  )
                })}
              </section>
            ))}
          </div>
        )
      ) : activeTab === 'pending_queue' ? (
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 p-3">
            <div>
              <h2 className="flex items-center gap-2 text-[12px] font-black uppercase tracking-wider text-slate-800"><Hourglass className="h-4 w-4 text-amber-600" /> Pending Appointments Command Queue ({pendingQueueAppointments.length})</h2>
              <p className="mt-0.5 text-[10.5px] font-semibold text-slate-400">Needs confirmation</p>
            </div>
            <span className="rounded-full bg-amber-400 px-3 py-1 text-[10.5px] font-black text-slate-900">Needs Confirmation</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] border-collapse text-left">
              <thead>
                <tr className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="px-3 py-2.5">ID</th>
                  <th className="px-3 py-2.5">Patient</th>
                  <th className="px-3 py-2.5">Assigned Doctor</th>
                  <th className="px-3 py-2.5">Date &amp; Time</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Problem / Complaint</th>
                  <th className="px-3 py-2.5 text-right">Immediate Actions</th>
                </tr>
              </thead>
              <tbody>
                {pendingQueueAppointments.length === 0 ? (
                  <tr><td colSpan={7} className="px-3 py-14 text-center text-[12px] font-semibold text-slate-400">All Caught Up! There are zero pending appointment requests for this criteria.</td></tr>
                ) : pendingQueueAppointments.map((apt) => (
                  <tr key={apt.id} className="border-t border-slate-100 text-[11.5px] font-semibold text-slate-700">
                    <td className="px-3 py-2.5"><span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-black text-slate-600">#{apt.id}</span></td>
                    <td className="px-3 py-2.5"><p className="font-black text-slate-800">{apt.patient_name ?? 'Patient'}</p>{apt.patient_phone ? <p className="text-[10.5px] text-slate-500">{apt.patient_phone}</p> : null}</td>
                    <td className="px-3 py-2.5 font-bold text-sky-700">{withDr(doctorName(apt))}</td>
                    <td className="px-3 py-2.5"><p className="font-bold text-slate-800">{formatDisplayDate(effectiveDate(apt))}</p><p className="text-[10.5px] text-slate-500">{formatTime(effectiveTime(apt))}</p></td>
                    <td className="px-3 py-2.5"><span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-600">{apt.appointment_type ?? 'Standard'}</span></td>
                    <td className="max-w-56 px-3 py-2.5"><span className="line-clamp-2">{apt.problem || 'No complaint specified'}</span></td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button type="button" disabled={busyId === apt.id} onClick={() => void setStatus(apt, 'accepted')} className={`${ICON_BUTTON} bg-emerald-600 hover:bg-emerald-700`}><Check className="h-3 w-3" /> Accept</button>
                        <button type="button" disabled={busyId === apt.id} onClick={() => openDrawer('reschedule', apt)} className={`${ICON_BUTTON} bg-amber-500 hover:bg-amber-600`}>Reschedule</button>
                        <button type="button" disabled={busyId === apt.id} onClick={() => openDrawer('cancel', apt)} className={`${ICON_BUTTON} bg-red-500 hover:bg-red-600`}>Cancel</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : activeTab === 'cancellations_report' ? (
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 bg-red-50 p-3">
            <div>
              <h2 className="flex items-center gap-2 text-[12px] font-black uppercase tracking-wider text-red-700"><Ban className="h-4 w-4" /> Cancellation Audit &amp; Reasons Log ({cancelledAppointments.length})</h2>
              <p className="mt-0.5 text-[10.5px] font-semibold text-slate-400">Audit trail of cancelled bookings with documented reasons and timestamps</p>
            </div>
            <button type="button" onClick={exportCancellationCsv} className="inline-flex items-center gap-1.5 rounded-full bg-red-500 px-3 py-2 text-[11px] font-black text-white transition hover:bg-red-600"><Download className="h-3.5 w-3.5" /> Export CSV</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] border-collapse text-left">
              <thead>
                <tr className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="px-3 py-2.5">ID</th>
                  <th className="px-3 py-2.5">Patient</th>
                  <th className="px-3 py-2.5">Doctor</th>
                  <th className="px-3 py-2.5">Scheduled Date</th>
                  <th className="px-3 py-2.5">Reason for Cancellation</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {cancelledAppointments.length === 0 ? (
                  <tr><td colSpan={6} className="px-3 py-14 text-center text-[12px] font-semibold text-slate-400">No Cancellations Recorded for the selected date criteria.</td></tr>
                ) : cancelledAppointments.map((apt) => (
                  <tr key={apt.id} className="border-t border-slate-100 text-[11.5px] font-semibold text-slate-700">
                    <td className="px-3 py-2.5"><span className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 font-black text-red-600">#{apt.id}</span></td>
                    <td className="px-3 py-2.5"><p className="font-black text-slate-800">{apt.patient_name ?? 'Patient'}</p>{apt.patient_phone ? <p className="text-[10.5px] text-slate-500">{apt.patient_phone}</p> : null}</td>
                    <td className="px-3 py-2.5 font-bold text-slate-800">{withDr(doctorName(apt))}</td>
                    <td className="px-3 py-2.5"><p className="font-bold text-slate-800">{formatDisplayDate(apt.date)}</p><p className="text-[10.5px] text-slate-500">{formatTime(apt.time)}</p></td>
                    <td className="px-3 py-2.5">
                      <div className="max-w-sm rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[10.5px] text-red-700"><strong>Reason:</strong> {apt.cancel_reason || 'No explicit reason logged.'}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button type="button" onClick={() => openDrawer('view', apt)} className={GHOST_BUTTON}><Eye className="h-3 w-3" /> Full Details</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-200 bg-cyan-50 p-3">
            <div>
              <h2 className="flex items-center gap-2 text-[12px] font-black uppercase tracking-wider text-slate-800"><History className="h-4 w-4 text-cyan-600" /> Rescheduled Bookings Log ({rescheduledAppointments.length})</h2>
              <p className="mt-0.5 text-[10.5px] font-semibold text-slate-400">Chronological audit of appointments shifted to new dates and slot times</p>
            </div>
            <span className="rounded-full bg-cyan-400 px-3 py-1 text-[10.5px] font-black text-slate-900">Schedule Shifts</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] border-collapse text-left">
              <thead>
                <tr className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="px-3 py-2.5">ID</th>
                  <th className="px-3 py-2.5">Patient</th>
                  <th className="px-3 py-2.5">Doctor</th>
                  <th className="px-3 py-2.5">Original Schedule</th>
                  <th className="px-3 py-2.5">New Rescheduled Schedule</th>
                  <th className="px-3 py-2.5">Current Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rescheduledAppointments.length === 0 ? (
                  <tr><td colSpan={7} className="px-3 py-14 text-center text-[12px] font-semibold text-slate-400">No Rescheduled Bookings for this date filter.</td></tr>
                ) : rescheduledAppointments.map((apt) => (
                  <tr key={apt.id} className="border-t border-slate-100 text-[11.5px] font-semibold text-slate-700">
                    <td className="px-3 py-2.5"><span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-black text-slate-600">#{apt.id}</span></td>
                    <td className="px-3 py-2.5"><p className="font-black text-slate-800">{apt.patient_name ?? 'Patient'}</p>{apt.patient_phone ? <p className="text-[10.5px] text-slate-500">{apt.patient_phone}</p> : null}</td>
                    <td className="px-3 py-2.5 font-bold text-sky-700">{withDr(doctorName(apt))}</td>
                    <td className="px-3 py-2.5 text-slate-400 line-through">{formatDisplayDate(apt.date)} • {formatTime(apt.time)}</td>
                    <td className="px-3 py-2.5 font-bold text-emerald-700"><ArrowLeftRight className="mr-1 inline h-3 w-3 text-cyan-500" />{formatDisplayDate(apt.Reschedule_date)} • {formatTime(apt.Reschedule_time)}</td>
                    <td className="px-3 py-2.5"><span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${statusStyle(apt.status).className}`}>{statusStyle(apt.status).label}</span></td>
                    <td className="px-3 py-2.5 text-right"><button type="button" onClick={() => openDrawer('view', apt)} className={GHOST_BUTTON}><Eye className="h-3 w-3" /> View Details</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ── DOCTOR PROFILE (create + edit) ────────────────────────── */}
      {editForm && (editingDoctor || creatingDoctor) ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-md"
          onClick={closeDoctorEditor}
        >
          <div
            className="flex max-h-[97vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/10"
            onClick={(e) => e.stopPropagation()}
          >
            <style>{`
              @keyframes quotaGlow {
                0%, 100% { box-shadow: 0 4px 12px rgba(15, 23, 42, 0.10), 0 1px 2px rgba(15, 23, 42, 0.06); }
                50% { box-shadow: 0 8px 20px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.08); }
              }
              .quota-tab-active { animation: quotaGlow 2.6s ease-in-out infinite; }
              @media (prefers-reduced-motion: reduce) {
                .quota-tab-active { animation: none; }
              }
            `}</style>

            {/* header */}
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-[#091e42] via-sky-800 to-indigo-700 px-4 py-2.5 text-white">
              <div aria-hidden className="pointer-events-none absolute -top-12 right-20 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/15 text-[12px] font-black ring-2 ring-white/40">
                    <span aria-hidden>{(editForm.doctor_name || 'D').trim().charAt(0).toUpperCase()}</span>
                    {editPhotoPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={editPhotoPreview} alt="Doctor" className="absolute inset-0 h-full w-full object-cover" />
                    ) : null}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="flex items-center gap-1.5 text-[13px] font-black tracking-tight">
                        {creatingDoctor ? (
                          <>
                            <UserPlus className="h-3.5 w-3.5 text-cyan-300" /> Add New Doctor
                          </>
                        ) : (
                          <>
                            <Pencil className="h-3.5 w-3.5 text-cyan-300" /> Edit Doctor Details
                          </>
                        )}
                      </h2>
                      <span className="rounded-full bg-cyan-400/20 px-2 py-0.5 text-[8.5px] font-black uppercase tracking-wider text-cyan-200 ring-1 ring-cyan-300/30">Telemedicine</span>
                    </div>
                    <p className="truncate text-[10px] font-semibold text-sky-100">
                      {creatingDoctor
                        ? 'New profile · appears in the doctor-wise list once saved'
                        : `${withDr(editForm.doctor_name)} · ${editForm.department_name || 'Department'}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeDoctorEditor}
                  aria-label="Close"
                  className="rounded-lg p-1.5 transition hover:bg-white/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* body */}
            <div className="min-h-0 flex-1 overflow-y-auto bg-gradient-to-br from-slate-50 to-sky-50/40 p-2.5 sm:p-3">
              {editError ? (
                <p className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[10.5px] font-bold text-red-700">
                  {editError}
                </p>
              ) : null}

              <div className="grid gap-2.5 lg:grid-cols-2">
                {/* ── left column ── */}
                <div className="space-y-2.5">
                  <section className={MODAL_CARD}>
                    <h3 className="mb-1.5 flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider text-slate-700">
                      <Stethoscope className="h-3 w-3 text-sky-600" /> Identity
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <label className="block sm:col-span-3">
                        <span className={FIELD_LABEL}>Doctor Name <span className="text-red-500">*</span></span>
                        <input value={editForm.doctor_name} onChange={(e) => updateEditForm('doctor_name', e.target.value)} maxLength={255} placeholder="e.g. Dr. Abhra Mukhopadhyay" className={FIELD} />
                      </label>
                      <div className="block sm:col-span-2">
                        <div className="mb-0.5 flex items-center justify-between">
                          <span className={FIELD_LABEL}>Department / Speciality</span>
                          <button
                            type="button"
                            onClick={() => setShowAddDept((v) => !v)}
                            title="Add new speciality"
                            className="inline-flex h-5 items-center gap-0.5 rounded bg-sky-600 px-1.5 text-[9.5px] font-black text-white hover:bg-sky-700"
                          >
                            + Add Speciality
                          </button>
                        </div>
                        <select
                          value={editForm.department_id}
                          onChange={(e) => {
                            const dept = departmentOptions.find((d) => d.id === e.target.value)
                            updateEditForm('department_id', e.target.value)
                            updateEditForm('department_name', dept?.name ?? editForm.department_name)
                          }}
                          className={FIELD}
                        >
                          <option value="">Select department</option>
                          {departmentOptions.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                        {showAddDept ? (
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <input
                              value={newDeptName}
                              onChange={(e) => setNewDeptName(e.target.value)}
                              placeholder="New speciality name (e.g. Cardiology)"
                              className={FIELD}
                            />
                            <button
                              type="button"
                              disabled={addingDept || !newDeptName.trim()}
                              onClick={() => void addDepartment()}
                              className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-black text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {addingDept ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        ) : null}
                      </div>
                      <label className="block">
                        <span className={FIELD_LABEL}>On Call</span>
                        <select value={editForm.on_call} onChange={(e) => updateEditForm('on_call', e.target.value)} className={FIELD}>
                          <option value="No">No</option>
                          <option value="Yes">Yes</option>
                          <option value="On Call">On Call</option>
                        </select>
                      </label>
                      <label className="block sm:col-span-2">
                        <span className={FIELD_LABEL}>Qualifications</span>
                        <input value={editForm.qualification} onChange={(e) => updateEditForm('qualification', e.target.value)} maxLength={500} placeholder="e.g. MBBS, MD, DNB" className={FIELD} />
                      </label>
                      <label className="block">
                        <span className={FIELD_LABEL}>Experience</span>
                        <input value={editForm.experience} onChange={(e) => updateEditForm('experience', e.target.value)} maxLength={100} placeholder="e.g. 12 Years" className={FIELD} />
                      </label>
                    </div>
                  </section>

                  <section className={MODAL_CARD}>
                    <h3 className="mb-1.5 flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider text-slate-700">
                      <Phone className="h-3.5 w-3.5 text-sky-600" /> Rates &amp; Contact
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="block">
                        <span className="mb-0.5 block text-[9px] font-black uppercase tracking-wider text-cyan-700">🌐 Online Video Rate (₹)</span>
                        <input type="number" min={0} value={editForm.online_rate} onChange={(e) => updateEditForm('online_rate', e.target.value)} className={FIELD} />
                      </label>
                      <label className="block">
                        <span className="mb-0.5 block text-[9px] font-black uppercase tracking-wider text-emerald-700">🏥 Offline OPD Rate (₹)</span>
                        <input type="number" min={0} value={editForm.offline_rate} onChange={(e) => updateEditForm('offline_rate', e.target.value)} className={FIELD} />
                      </label>
                      <label className="block">
                        <span className={FIELD_LABEL}>Phone / Mobile</span>
                        <input value={editForm.phone} onChange={(e) => updateEditForm('phone', e.target.value)} maxLength={50} placeholder="e.g. 9876543210" className={FIELD} />
                      </label>
                      <label className="block">
                        <span className={FIELD_LABEL}>
                          Email <span className="text-rose-500">*</span>{' '}
                          <span className="font-semibold normal-case text-slate-400">(Email must be unique)</span>
                        </span>
                        <input
                          type="email"
                          required
                          value={editForm.email}
                          onChange={(e) => {
                            updateEditForm('email', e.target.value)
                            setEmailCheck({ checking: false, available: null, message: null })
                          }}
                          onBlur={(e) =>
                            void checkTeleDoctorEmail(
                              e.target.value,
                              creatingDoctor ? null : editingDoctor?.DoctorId ?? null
                            )
                          }
                          maxLength={150}
                          placeholder="unique.doctor@lordshealthcare.com"
                          className={FIELD}
                        />
                        {emailCheck.message && (
                          <span
                            className={`mt-1 block text-[10px] font-bold ${
                              emailCheck.checking
                                ? 'text-slate-500'
                                : emailCheck.available
                                  ? 'text-emerald-600'
                                  : 'text-rose-600'
                            }`}
                          >
                            {emailCheck.message}
                          </span>
                        )}
                      </label>
                      <label className="block sm:col-span-2">
                        <span className={FIELD_LABEL}>
                          Doctor Portal Password{' '}
                          {creatingDoctor ? <span className="text-rose-500">*</span> : null}
                        </span>
                        <input
                          type="password"
                          autoComplete="new-password"
                          value={editForm.password}
                          onChange={(e) => updateEditForm('password', e.target.value)}
                          maxLength={120}
                          placeholder={
                            creatingDoctor
                              ? 'Minimum 6 characters (used for Doctor Portal login)'
                              : 'Leave blank to keep existing password (or enter new password to reset)'
                          }
                          className={FIELD}
                        />
                      </label>
                    </div>
                  </section>

                  <section className={MODAL_CARD}>
                    <h3 className="mb-1.5 flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider text-slate-700">
                      <Users className="h-3.5 w-3.5 text-sky-600" /> Availability &amp; Photo
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="block">
                        <span className={FIELD_LABEL}>Doctor Availability Status</span>
                        <select value={editForm.status} onChange={(e) => updateEditForm('status', e.target.value)} className={FIELD}>
                          <option value="on">🟢 Active (Accepting)</option>
                          <option value="off">🔴 Inactive (Paused)</option>
                        </select>
                        <span className="mt-1 block text-[9.5px] font-semibold text-slate-400">Inactive doctors cannot receive new appointments.</span>
                      </label>

                      <div>
                        <span className={FIELD_LABEL}>Profile Photo</span>
                        <div className="flex items-center gap-2">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-slate-400">
                            {editPhotoPreview ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={editPhotoPreview} alt="Doctor preview" className="h-full w-full object-cover" />
                            ) : (
                              <Stethoscope className="h-4 w-4" />
                            )}
                          </span>
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[9.5px] font-black uppercase tracking-wider text-white transition hover:bg-slate-700">
                            <Pencil className="h-3 w-3" /> {editPhoto ? 'Change' : 'Upload'}
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => { pickDoctorPhoto(e.target.files?.[0]); e.target.value = '' }} />
                          </label>
                        </div>
                        <span className="mt-1 block text-[9.5px] font-semibold text-slate-400">Under 5 MB · saved to the legacy record.</span>
                      </div>

                      <label className="block sm:col-span-2">
                        <span className={FIELD_LABEL}>Area of Expertise</span>
                        <textarea
                          value={editForm.area_of_expertise}
                          onChange={(e) => updateEditForm('area_of_expertise', e.target.value)}
                          rows={2}
                          maxLength={2000}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                        />
                      </label>
                    </div>
                  </section>
                </div>

                {/* ── right column ── */}
                <div className="space-y-2.5">
                  <section className={MODAL_CARD}>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider text-slate-700">
                        <CalendarCheck className="h-3.5 w-3.5 text-sky-600" /> Booking Capacity
                      </h3>
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9px] font-bold text-slate-400">Quota Rule</span>
                    </div>

                    <div className="mb-2 grid grid-cols-4 gap-1.5">
                      {([
                        ['unlimited', '♾️', 'Unlimited'],
                        ['daily_fixed', '🗓️', 'Daily'],
                        ['specific_date', '🎯', 'Specific'],
                        ['date_range', '📆', 'Range'],
                      ] as Array<[string, string, string]>).map(([mode, icon, label]) => {
                        const selected = editForm.quota_mode === mode
                        const activeClass =
                          mode === 'unlimited'
                            ? 'border-emerald-500 bg-white text-emerald-700'
                            : mode === 'daily_fixed'
                              ? 'border-sky-500 bg-white text-sky-700'
                              : mode === 'specific_date'
                                ? 'border-amber-500 bg-white text-amber-700'
                                : 'border-cyan-500 bg-white text-cyan-700'
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => changeQuotaMode(mode)}
                            aria-pressed={selected}
                            className={`group relative overflow-hidden rounded-xl px-1 py-2 text-center transition-all duration-300 ${
                              selected
                                ? `quota-tab-active scale-[1.03] border-2 ${activeClass}`
                                : 'border border-slate-200/90 bg-gradient-to-b from-white to-slate-50 text-slate-500 shadow-sm hover:-translate-y-0.5 hover:border-sky-300 hover:text-slate-700 hover:shadow-md'
                            }`}
                          >
                            <span
                              aria-hidden
                              className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-current transition-opacity duration-300 ${
                                selected ? 'opacity-80' : 'opacity-0'
                              }`}
                            />
                            <span className="relative block text-[13px] leading-none transition-transform duration-300 group-hover:scale-110">{icon}</span>
                            <span className="relative mt-0.5 block text-[8.5px] font-black uppercase leading-tight tracking-wide">{label}</span>
                            <span
                              aria-hidden
                              className={`absolute inset-x-1 bottom-0.5 h-0.5 rounded-full transition-opacity duration-300 ${
                                selected ? 'bg-current opacity-60' : 'bg-sky-400 opacity-0 group-hover:opacity-60'
                              }`}
                            />
                          </button>
                        )
                      })}
                    </div>

                    {editForm.quota_mode === 'unlimited' ? (
                      <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[9.5px] font-semibold text-emerald-700">
                        Unlimited appointments on all dates.
                      </p>
                    ) : null}

                    {editForm.quota_mode === 'daily_fixed' ? (
                      <div className="grid grid-cols-2 items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                        <label className="block">
                          <span className={FIELD_LABEL}>Max / Day</span>
                          <input type="number" min={1} max={500} value={editForm.quota_daily_limit} onChange={(e) => updateEditForm('quota_daily_limit', e.target.value)} className={FIELD} />
                        </label>
                        <p className="pb-1 text-[9.5px] font-semibold text-slate-500">Everyday limit of <strong>{editForm.quota_daily_limit || 'N'}</strong>.</p>
                      </div>
                    ) : null}

                    {editForm.quota_mode === 'specific_date' ? (
                      <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                        <label className="block">
                          <span className={FIELD_LABEL}>Date</span>
                          <input type="date" value={editForm.quota_specific_date} onChange={(e) => updateEditForm('quota_specific_date', e.target.value)} className={FIELD} />
                        </label>
                        <label className="block">
                          <span className={FIELD_LABEL}>Max on Date</span>
                          <input type="number" min={1} max={500} value={editForm.quota_daily_limit} onChange={(e) => updateEditForm('quota_daily_limit', e.target.value)} className={FIELD} />
                        </label>
                        <p className="col-span-2 text-[9.5px] font-semibold text-slate-500">Only that date is limited; other dates stay unlimited.</p>
                      </div>
                    ) : null}

                    {editForm.quota_mode === 'date_range' ? (
                      <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                        <label className="block">
                          <span className={FIELD_LABEL}>Start</span>
                          <input type="date" value={editForm.quota_start_date} onChange={(e) => updateEditForm('quota_start_date', e.target.value)} className={FIELD} />
                        </label>
                        <label className="block">
                          <span className={FIELD_LABEL}>End</span>
                          <input type="date" value={editForm.quota_end_date} onChange={(e) => updateEditForm('quota_end_date', e.target.value)} className={FIELD} />
                        </label>
                        <label className="col-span-2 block">
                          <span className={FIELD_LABEL}>Max Daily Bookings</span>
                          <input type="number" min={1} max={500} value={editForm.quota_daily_limit} onChange={(e) => updateEditForm('quota_daily_limit', e.target.value)} className={FIELD} />
                        </label>
                      </div>
                    ) : null}
                  </section>

                  <section className={MODAL_CARD}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                      <h3 className="flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider text-slate-700">
                        <Clock className="h-3.5 w-3.5 text-sky-600" /> Weekly Schedule
                      </h3>
                      <span className="flex rounded-lg border border-slate-200 bg-white p-0.5">
                        <button type="button" onClick={() => setScheduleTab('online')} className={`rounded-md px-2 py-1 text-[9.5px] font-black transition ${scheduleTab === 'online' ? 'bg-sky-600 text-white' : 'text-slate-500'}`}>Online</button>
                        <button type="button" onClick={() => setScheduleTab('offline')} className={`rounded-md px-2 py-1 text-[9.5px] font-black transition ${scheduleTab === 'offline' ? 'bg-emerald-600 text-white' : 'text-slate-500'}`}>Offline</button>
                      </span>
                    </div>

                    <div className="mb-2 flex flex-wrap gap-1">
                      {WEEK_DAYS.map((d) => {
                        const active = (editSchedule[scheduleTab] ?? []).some((item) => item.day === d.code)
                        return (
                          <button
                            key={d.code}
                            type="button"
                            onClick={() => toggleScheduleDay(scheduleTab, d.code, d.name)}
                            className={`rounded-full px-2 py-0.5 text-[9.5px] font-black transition ${
                              active
                                ? scheduleTab === 'online'
                                  ? 'bg-sky-600 text-white shadow'
                                  : 'bg-emerald-600 text-white shadow'
                                : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
                            }`}
                          >
                            {d.code}
                          </button>
                        )
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1.5">
                      <select value={slotInput.day} onChange={(e) => setSlotInput((s) => ({ ...s, day: e.target.value }))} className="h-8 rounded-lg border border-slate-200 bg-white px-1.5 text-[10px] font-semibold text-slate-700 outline-none">
                        {WEEK_DAYS.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
                      </select>
                      <input type="time" value={slotInput.startTime} onChange={(e) => setSlotInput((s) => ({ ...s, startTime: e.target.value }))} className="h-8 rounded-lg border border-slate-200 bg-white px-1.5 text-[10px] font-semibold text-slate-700 outline-none" />
                      <span className="text-[9px] font-bold text-slate-400">to</span>
                      <input type="time" value={slotInput.endTime} onChange={(e) => setSlotInput((s) => ({ ...s, endTime: e.target.value }))} className="h-8 rounded-lg border border-slate-200 bg-white px-1.5 text-[10px] font-semibold text-slate-700 outline-none" />
                      <button type="button" onClick={() => addScheduleSlot(scheduleTab)} className="inline-flex h-8 items-center rounded-lg bg-sky-600 px-2 text-[9.5px] font-black text-white transition hover:bg-sky-700">+ Add</button>
                    </div>

                    <div className="mt-1.5 grid max-h-24 gap-1 overflow-y-auto pr-0.5 sm:grid-cols-2">
                      {(editSchedule[scheduleTab] ?? []).length === 0 ? (
                        <p className="col-span-2 rounded-lg border border-dashed border-slate-200 bg-white px-3 py-2.5 text-center text-[9.5px] font-semibold text-slate-400">No {scheduleTab} slots — toggle a day or add a slot.</p>
                      ) : (editSchedule[scheduleTab] ?? []).map((item) => (
                        <div key={item.day} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5">
                          <strong className="block text-[9.5px] font-black text-slate-700">{item.dayName || item.day}</strong>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {(item.slots ?? []).map((slot, slotIndex) => (
                              <span key={slotIndex} className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">
                                {slot.startTime}–{slot.endTime}
                                <button type="button" onClick={() => removeScheduleSlot(scheduleTab, item.day, slotIndex)} className="font-black text-red-500 hover:text-red-700" aria-label="Remove slot">×</button>
                              </span>
                            ))}
                            {(item.slots ?? []).length === 0 ? <span className="text-[9px] font-semibold text-slate-400">No slots</span> : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </div>

            {/* footer */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-gradient-to-r from-white to-sky-50/60 px-4 py-2">
              <p className="hidden text-[10px] font-semibold text-slate-400 sm:block">
                {creatingDoctor
                  ? 'Saved to the Vite portal and this database for your hospital.'
                  : 'Changes update both this app and the Vite portal.'}
              </p>
              <div className="flex w-full justify-end gap-2 sm:w-auto">
                <button type="button" onClick={closeDoctorEditor} disabled={editSaving} className="rounded-xl border border-slate-300 px-4 py-2 text-[11.5px] font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-50">
                  Cancel
                </button>
                <button type="button" onClick={() => void saveDoctorEdit()} disabled={editSaving} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2 text-[11.5px] font-black text-white shadow transition hover:brightness-110 disabled:opacity-50">
                  {editSaving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  {editSaving ? 'Saving…' : creatingDoctor ? 'Add Doctor' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ── DRAWERS ────────────────────────────────────────────────── */}
      {selected && drawerType !== 'view' ? (
        <>
          <button type="button" aria-label="Close" onClick={closeDrawer} className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm" />
          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[430px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-sky-800 to-indigo-700 px-4 py-3 text-white">
              <h2 className="text-[13px] font-black uppercase tracking-wide">{drawerType === 'cancel' ? 'Cancel Appointment' : 'Reschedule Appointment'}</h2>
              <button type="button" onClick={closeDrawer} aria-label="Close" className="rounded-lg p-1 transition hover:bg-white/15"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <p className="mb-4 rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] font-semibold text-slate-600">
                <span className="font-black text-slate-800">{selected.patient_name ?? 'N/A'}</span> · {formatDisplayDate(selected.date)} at {formatTime(selected.time)}
              </p>
              {drawerType === 'cancel' ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cancel-reason" className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">Reason for Cancel *</label>
                  <textarea id="cancel-reason" rows={4} maxLength={500} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="At least 10 characters" className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100" />
                  <p className="text-[10.5px] font-semibold text-slate-500 tabular-nums">{cancelReason.trim().length} / 500 · minimum 10</p>
                  <button type="button" disabled={busyId === selected.id} onClick={() => void submitCancel()} className={`${ICON_BUTTON} mt-2 h-10 justify-center bg-red-500 hover:bg-red-600`}>Cancel Appointment</button>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="resched-date" className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">New Date</label>
                  <input id="resched-date" type="date" value={reschedule.date} onChange={(e) => setReschedule({ ...reschedule, date: e.target.value })} className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100" />
                  <label htmlFor="resched-time" className="mt-3 text-[10.5px] font-black uppercase tracking-wider text-slate-500">New Time</label>
                  <input id="resched-time" type="time" value={reschedule.time} onChange={(e) => setReschedule({ ...reschedule, time: e.target.value })} className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100" />
                  <p className="mt-1 text-[10.5px] font-semibold text-slate-500">Status resets to pending, as in the original screen.</p>
                  <button type="button" disabled={busyId === selected.id} onClick={() => void submitReschedule()} className={`${ICON_BUTTON} mt-2 h-10 justify-center bg-amber-500 hover:bg-amber-600`}>Reschedule Appointment</button>
                </div>
              )}
            </div>
          </aside>
        </>
      ) : null}

      {selected && drawerType === 'view' ? (
        <>
          <button type="button" aria-label="Close" onClick={closeDrawer} className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm" />
          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[430px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-sky-800 to-indigo-700 px-4 py-3 text-white">
              <h2 className="text-[13px] font-black uppercase tracking-wide">Appointment Details</h2>
              <button type="button" onClick={closeDrawer} aria-label="Close" className="rounded-lg p-1 transition hover:bg-white/15"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <dl className="flex flex-col gap-2.5 text-[12px] font-semibold text-slate-700">
                <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">Patient</dt><dd className="font-black text-slate-800">{selected.patient_name ?? 'N/A'}</dd></div>
                {selected.patient_phone ? <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">Phone</dt><dd>{selected.patient_phone}</dd></div> : null}
                <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">Doctor</dt><dd>{selected.doctor_name ?? 'N/A'}</dd></div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">Date</dt><dd className="tabular-nums">{dayOf(selected.date)}</dd></div>
                  <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">Time</dt><dd className="tabular-nums">{formatTime(selected.time)}</dd></div>
                </div>
                {selected.Reschedule_date ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-amber-700">Rescheduled to</dt><dd className="tabular-nums">{dayOf(selected.Reschedule_date)}</dd></div>
                    <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-amber-700">New time</dt><dd className="tabular-nums">{formatTime(selected.Reschedule_time)}</dd></div>
                  </div>
                ) : null}
                <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">Type</dt><dd>{selected.appointment_type ?? 'N/A'}</dd></div>
                <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">Booking request</dt><dd className="tabular-nums">{formatFullDateTime(selected.createdAt)}</dd></div>
                <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">Status</dt><dd><span className={`rounded-lg px-2 py-0.5 text-[10.5px] font-black ${statusStyle(selected.status).className}`}>{statusStyle(selected.status).label}</span></dd></div>
                <div><dt className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">Problem</dt><dd>{selected.problem || 'No data'}</dd></div>
                <div>
                  <dt className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">{normalizeStatus(selected.status) === 'cancelled' ? 'Cancellation reason' : 'Cancel reason'}</dt>
                  <dd className={selected.cancel_reason ? 'text-red-700' : 'text-slate-400'}>{selected.cancel_reason || 'No reason recorded'}</dd>
                </div>
              </dl>

              {isVideoType(selected.appointment_type) &&
              !['cancelled', 'canceled', 'completed', 'complete'].includes(normalizeStatus(selected.status)) ? (
                <div className="mt-4 rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50 to-fuchsia-50 p-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-violet-800">
                    <Video className="h-3.5 w-3.5" /> Video consultation
                  </p>
                  <p className="mt-1 text-[10.5px] font-semibold text-slate-500">
                    Opens the auto-generated room in a new tab. The patient joins the same room from the app.
                  </p>
                  <button
                    type="button"
                    disabled={joinBusyId === selected.id}
                    onClick={() => void joinVideo(selected)}
                    className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-2 text-[11px] font-black text-white shadow-sm transition hover:from-violet-700 hover:to-fuchsia-700 disabled:opacity-50"
                  >
                    {joinBusyId === selected.id ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Video className="h-3.5 w-3.5" />}
                    Join Video Call
                  </button>
                  {selected.video_call_link ? (
                    <a
                      href={selected.video_call_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 block truncate text-center text-[9.5px] font-bold text-violet-600 underline decoration-violet-300 underline-offset-2"
                    >
                      {selected.video_call_link}
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          </aside>
        </>
      ) : null}

      {showImportModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-900">Import Doctors from CSV / Excel</h3>
              <button type="button" onClick={() => setShowImportModal(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-[11px]">
                <span className="font-semibold text-sky-900">Download the sample CSV template first (auto-creates missing specialities):</span>
                <button type="button" onClick={downloadSampleDoctorCsv} className="shrink-0 rounded-lg bg-sky-600 px-2.5 py-1 text-[10px] font-black text-white hover:bg-sky-700">
                  Sample CSV
                </button>
              </div>
              <label className="block">
                <span className={FIELD_LABEL}>Select CSV File</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void parseCsvFile(f)
                  }}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
                />
              </label>
              {importFileName ? (
                <p className="text-xs font-bold text-emerald-700">
                  Loaded {importRows.length} doctor row(s) from {importFileName}
                </p>
              ) : null}
            </div>
            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button type="button" onClick={() => setShowImportModal(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button
                type="button"
                disabled={importingDoctors || importRows.length === 0}
                onClick={() => void handleImportDoctors()}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {importingDoctors ? 'Importing...' : `Import ${importRows.length || ''} Doctors`}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showBookModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={submitBookAppointment}
            className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-black text-slate-900">Book Doctor Appointment</h2>
                <p className="text-[11px] font-semibold text-slate-500">
                  Creates an appointment directly in the Telemedicine &amp; OPD schedule
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBookModal(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {bookError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {bookError}
              </div>
            ) : null}

            <label className="block">
              <span className={FIELD_LABEL}>Select Doctor *</span>
              <select
                required
                value={bookForm.doctor_id}
                onChange={(e) => setBookForm({ ...bookForm, doctor_id: e.target.value })}
                className={FIELD}
              >
                <option value="">-- Choose Doctor --</option>
                {doctors.map((d) => (
                  <option key={d.DoctorId} value={String(d.DoctorId)}>
                    {d.Doctor ?? d.doctor_name} (Video ₹{Number(d.OnlineTeleRate ?? 0)} / OPD ₹{Number(d.OfflineTeleRate ?? 0)})
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className={FIELD_LABEL}>Patient</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setBookForm({ ...bookForm, patient_mode: 'existing' })}
                    className={`rounded-lg px-2 py-1 text-[10px] font-black ${
                      bookForm.patient_mode === 'existing'
                        ? 'bg-sky-600 text-white'
                        : 'bg-white text-slate-600'
                    }`}
                  >
                    Existing Patient
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookForm({ ...bookForm, patient_mode: 'new' })}
                    className={`rounded-lg px-2 py-1 text-[10px] font-black ${
                      bookForm.patient_mode === 'new'
                        ? 'bg-sky-600 text-white'
                        : 'bg-white text-slate-600'
                    }`}
                  >
                    New Patient
                  </button>
                </div>
              </div>

              {bookForm.patient_mode === 'existing' ? (
                <select
                  value={bookForm.patient_id}
                  onChange={(e) => setBookForm({ ...bookForm, patient_id: e.target.value })}
                  className={FIELD}
                >
                  <option value="">-- Select Patient --</option>
                  {bookingPatients.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.fullName} {p.mobileNo ? `(${p.mobileNo})` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    required
                    placeholder="Patient Full Name *"
                    value={bookForm.patient_name}
                    onChange={(e) => setBookForm({ ...bookForm, patient_name: e.target.value })}
                    className={FIELD}
                  />
                  <input
                    required
                    placeholder="Mobile Number *"
                    value={bookForm.patient_phone}
                    onChange={(e) => setBookForm({ ...bookForm, patient_phone: e.target.value })}
                    className={FIELD}
                  />
                </div>
              )}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className={FIELD_LABEL}>Consultation Type</span>
                <select
                  value={bookForm.appointment_type}
                  onChange={(e) => setBookForm({ ...bookForm, appointment_type: e.target.value })}
                  className={FIELD}
                >
                  <option value="Video Consultation">Video Consultation</option>
                  <option value="Offline Consultation">Offline Consultation</option>
                </select>
              </label>
              <label className="block">
                <span className={FIELD_LABEL}>Appointment Date *</span>
                <input
                  type="date"
                  required
                  value={bookForm.date}
                  onChange={(e) => setBookForm({ ...bookForm, date: e.target.value })}
                  className={FIELD}
                />
              </label>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <label className="block">
                <span className={FIELD_LABEL}>Time Slot</span>
                <input
                  type="text"
                  value={bookForm.time}
                  onChange={(e) => setBookForm({ ...bookForm, time: e.target.value })}
                  placeholder="10:00 AM"
                  className={FIELD}
                />
              </label>
              <label className="block">
                <span className={FIELD_LABEL}>Payment Method</span>
                <select
                  value={bookForm.payment_method}
                  onChange={(e) => setBookForm({ ...bookForm, payment_method: e.target.value })}
                  className={FIELD}
                >
                  <option value="Cash">Cash</option>
                  <option value="Online">Online / UPI</option>
                </select>
              </label>
              <label className="block">
                <span className={FIELD_LABEL}>Initial Status</span>
                <select
                  value={bookForm.status}
                  onChange={(e) => setBookForm({ ...bookForm, status: e.target.value })}
                  className={FIELD}
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="pending">Pending</option>
                </select>
              </label>
            </div>

            <label className="block">
              <span className={FIELD_LABEL}>Problem / Notes</span>
              <input
                type="text"
                value={bookForm.problem}
                onChange={(e) => setBookForm({ ...bookForm, problem: e.target.value })}
                placeholder="Symptoms or booking note"
                className={FIELD}
              />
            </label>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowBookModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bookSaving}
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-black text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {bookSaving ? 'Booking…' : 'Confirm Booking'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
