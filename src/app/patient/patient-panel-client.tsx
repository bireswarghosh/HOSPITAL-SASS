'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Activity,
  Ambulance,
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CreditCard,
  Droplet,
  FileText,
  HeartHandshake,
  HeartPulse,
  LogOut,
  Mail,
  Menu,
  Package,
  Pencil,
  Phone,
  Pill,
  RefreshCw,
  Stethoscope,
  UserRound,
  Users,
  Wallet,
  X,
} from 'lucide-react'

type Patient = {
  id: number
  fullName: string
  email: string
  mobileNo: string
  gender: string | null
  bloodGroup: string | null
  age: number | null
  weight: number | null
  image: string | null
  createdAt: string | null
}

type TabKey =
  | 'overview'
  | 'profile'
  | 'appointments'
  | 'prescriptions'
  | 'packages'
  | 'diagnostic'
  | 'nursing'
  | 'ambulance'
  | 'cards'
  | 'book-visit'
  | 'care-packages'

type FeedItem = {
  id: string
  service: string
  title: string
  sub: string
  date: string | null
  status: string | null
  accent: string
  icon: typeof Activity
}

const TABS: { key: TabKey; label: string; icon: typeof UserRound; accent: string }[] = [
  { key: 'overview', label: 'Dashboard', icon: Activity, accent: 'from-sky-500 to-cyan-500' },
  { key: 'profile', label: 'My Profile', icon: UserRound, accent: 'from-sky-500 to-cyan-500' },
  { key: 'appointments', label: 'Appointments', icon: CalendarCheck, accent: 'from-indigo-500 to-violet-500' },
  { key: 'prescriptions', label: 'Prescriptions', icon: Pill, accent: 'from-violet-500 to-purple-500' },
  { key: 'packages', label: 'Packages', icon: Package, accent: 'from-cyan-500 to-teal-500' },
  { key: 'diagnostic', label: 'Lab Tests', icon: Stethoscope, accent: 'from-amber-500 to-orange-500' },
  { key: 'nursing', label: 'Nursing', icon: HeartPulse, accent: 'from-emerald-500 to-teal-500' },
  { key: 'ambulance', label: 'Ambulance', icon: Ambulance, accent: 'from-rose-500 to-orange-500' },
  { key: 'cards', label: 'My Cards', icon: CreditCard, accent: 'from-fuchsia-500 to-pink-500' },
  { key: 'book-visit', label: 'Book Visit', icon: CalendarPlus, accent: 'from-blue-500 to-indigo-500' },
  { key: 'care-packages', label: 'Care Packages', icon: HeartHandshake, accent: 'from-teal-500 to-emerald-500' },
]

const RECORD_TABS: Exclude<TabKey, 'overview' | 'profile'>[] = [
  'appointments',
  'prescriptions',
  'packages',
  'diagnostic',
  'nursing',
  'ambulance',
  'cards',
]

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function fmtDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function statusPill(status: string | null | undefined): string {
  const s = (status ?? '').toLowerCase()
  const base = 'ring-1 ring-inset'
  if (s === 'completed' || s === 'confirmed' || s === 'success' || s === 'active') return `bg-emerald-50 text-emerald-700 ring-emerald-600/20 ${base}`
  if (s === 'cancelled' || s === 'failed') return `bg-red-50 text-red-700 ring-red-600/20 ${base}`
  return `bg-amber-50 text-amber-700 ring-amber-600/20 ${base}`
}

function money(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  const n = Number(v)
  return Number.isFinite(n) ? `₹${n.toLocaleString('en-IN')}` : String(v)
}

function greeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export default function PatientPanelClient({
  initial,
  impersonated = false,
}: {
  initial: Patient
  impersonated?: boolean
}) {
  const router = useRouter()
  const [patient, setPatient] = useState<Patient>(initial)
  const [activeTab, setActiveTab] = useState<TabKey>('overview')
  const [navOpen, setNavOpen] = useState(false)
  const [details, setDetails] = useState<Record<string, any>>({ profile: { patient: initial } })
  const [dashboardLoading, setDashboardLoading] = useState(true)
  const [tabLoading, setTabLoading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [form, setForm] = useState({ fullName: '', mobileNo: '', gender: '', bloodGroup: '', age: '', weight: '' })

  // Book Visit
  const [doctors, setDoctors] = useState<any[]>([])
  const [loadingDoctors, setLoadingDoctors] = useState(false)
  const [visitForm, setVisitForm] = useState({ doctor_id: '', appointment_type: 'Offline', date: '', time: '', problem: '' })
  const [bookingVisit, setBookingVisit] = useState(false)
  const [visitMsg, setVisitMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null)
  const [docFilter, setDocFilter] = useState<'all' | 'online_video'>('all')
  const [docSearch, setDocSearch] = useState('')
  const [docDept, setDocDept] = useState('')

  // Care Packages
  const [carePackages, setCarePackages] = useState<any[]>([])
  const [loadingCare, setLoadingCare] = useState(false)
  const [selectedCare, setSelectedCare] = useState<any | null>(null)
  const [careForm, setCareForm] = useState({ start_date: '', end_date: '', address: '' })
  const [bookingCare, setBookingCare] = useState(false)
  const [careMsg, setCareMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Ambulance booking (vehicles master + pickup request flow)
  const [ambulances, setAmbulances] = useState<any[]>([])
  const [loadingAmb, setLoadingAmb] = useState(false)
  const [selectedAmb, setSelectedAmb] = useState<any | null>(null)
  const [ambForm, setAmbForm] = useState({
    pickup_area: '',
    pickup_address: '',
    destination_area: 'Lords Hospital Main Trauma Center',
    destination_address: '',
    phone_number: '',
    notes: '',
  })
  const [bookingAmb, setBookingAmb] = useState(false)
  const [ambMsg, setAmbMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Health packages booking (PackageManagement master + purchase flow)
  const [healthPackages, setHealthPackages] = useState<any[]>([])
  const [loadingPkg, setLoadingPkg] = useState(false)
  const [selectedPkg, setSelectedPkg] = useState<any | null>(null)
  const [pkgForm, setPkgForm] = useState({ payment_method: 'Cash', notes: '' })
  const [bookingPkg, setBookingPkg] = useState(false)
  const [pkgMsg, setPkgMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Health card plans (cards/health-plans master + card request flow)
  const [cardPlans, setCardPlans] = useState<any[]>([])
  const [loadingPlans, setLoadingPlans] = useState(false)
  const [selectedPlan, setSelectedPlan] = useState<any | null>(null)
  const [planForm, setPlanForm] = useState({ payment_mode: 'CASH', address: '' })
  const [bookingPlan, setBookingPlan] = useState(false)
  const [planMsg, setPlanMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Compact gradient per plan, mirroring /cards/health-plans themes
  const planTheme = (p: any): string => {
    const text = `${p?.plan_name || ''} ${p?.plan_code || ''}`.toLowerCase()
    if (text.includes('platinum')) return 'from-[#1c1204] via-[#78350f] to-[#b45309]'
    if (text.includes('gold')) return 'from-amber-600 via-yellow-500 to-orange-500'
    if (text.includes('silver')) return 'from-slate-700 via-slate-500 to-slate-400'
    if (text.includes('diamond')) return 'from-cyan-700 via-sky-600 to-cyan-400'
    if (text.includes('family')) return 'from-violet-700 via-purple-600 to-fuchsia-500'
    if (text.includes('corporate')) return 'from-blue-800 via-blue-600 to-sky-500'
    if (text.includes('basic') || text.includes('essential')) return 'from-emerald-700 via-emerald-500 to-teal-400'
    return 'from-indigo-700 via-indigo-500 to-cyan-400'
  }

  // Nurse staff booking (nurshing_care roster + nursing booking flow)
  const [nurses, setNurses] = useState<any[]>([])
  const [loadingNurses, setLoadingNurses] = useState(false)
  const [selectedNurse, setSelectedNurse] = useState<any | null>(null)
  const [nurseSearch, setNurseSearch] = useState('')
  const [nurseBookForm, setNurseBookForm] = useState({ package_id: '', start_date: '', end_date: '', address: '' })
  const [bookingNurse, setBookingNurse] = useState(false)
  const [nurseMsg, setNurseMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const RECORD_TABS_SET = useMemo(() => new Set<string>(RECORD_TABS), [])

  const fetchTab = useCallback(async (tab: Exclude<TabKey, 'overview'>, opts?: { silent?: boolean }) => {
    if (!opts?.silent) setTabLoading(true)
    try {
      const r = await fetch(`/api/v1/patient/records?tab=${tab}`, { cache: 'no-store' })
      if (r.status === 401) {
        router.replace('/patient-login')
        return null
      }
      const data = await r.json()
      if (!data.success) throw new Error(data.message || 'Could not load records')
      setDetails((prev) => ({ ...prev, [tab]: data }))
      if (tab === 'profile' && data.patient) setPatient(data.patient)
      return data
    } catch (e) {
      setDetails((prev) => ({ ...prev, [tab]: { error: (e as Error).message } }))
      return null
    } finally {
      if (!opts?.silent) setTabLoading(false)
    }
  }, [router])

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true)
    await Promise.allSettled(RECORD_TABS.map((t) => fetchTab(t, { silent: true })))
    setDashboardLoading(false)
  }, [fetchTab])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  // Lock body scroll while the mobile drawer is open
  useEffect(() => {
    if (!navOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [navOpen])

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab)
    setNavOpen(false)
    setEditing(false)
    setSaveError(null)
    if (tab !== 'overview' && RECORD_TABS_SET.has(tab) && !details[tab]) void fetchTab(tab as Exclude<TabKey, 'overview'>)
    if (tab === 'book-visit' && doctors.length === 0 && !loadingDoctors) void loadDoctors()
    if (tab === 'care-packages' && carePackages.length === 0 && !loadingCare) void loadCarePackages()
    if (tab === 'ambulance' && ambulances.length === 0 && !loadingAmb) void loadAmbulances()
    if (tab === 'packages' && healthPackages.length === 0 && !loadingPkg) void loadHealthPackages()
    if (tab === 'cards' && cardPlans.length === 0 && !loadingPlans) void loadHealthCardPlans()
    if (tab === 'nursing') {
      if (nurses.length === 0 && !loadingNurses) void loadNurses()
      if (carePackages.length === 0 && !loadingCare) void loadCarePackages()
    }
  }

  const loadDoctors = async () => {
    setLoadingDoctors(true)
    try {
      const r = await fetch('/api/v1/patient/doctors', { cache: 'no-store' })
      if (r.status === 401) {
        router.replace('/patient-login')
        return
      }
      const data = await r.json()
      if (!data.success) throw new Error(data.message || 'Could not load doctors')
      setDoctors(data.doctors ?? [])
    } catch {
      setDoctors([])
    } finally {
      setLoadingDoctors(false)
    }
  }

  const loadCarePackages = async () => {
    setLoadingCare(true)
    try {
      const r = await fetch('/api/v1/patient/nursing-packages', { cache: 'no-store' })
      if (r.status === 401) {
        router.replace('/patient-login')
        return
      }
      const data = await r.json()
      if (!data.success) throw new Error(data.message || 'Could not load care packages')
      setCarePackages(data.packages ?? [])
    } catch {
      setCarePackages([])
    } finally {
      setLoadingCare(false)
    }
  }

  const loadAmbulances = async () => {
    setLoadingAmb(true)
    try {
      const r = await fetch('/api/v1/patient/ambulances', { cache: 'no-store' })
      if (r.status === 401) {
        router.replace('/patient-login')
        return
      }
      const data = await r.json()
      if (!data.success) throw new Error(data.message || 'Could not load ambulances')
      setAmbulances(data.ambulances ?? [])
    } catch {
      setAmbulances([])
    } finally {
      setLoadingAmb(false)
    }
  }

  const loadHealthPackages = async () => {
    setLoadingPkg(true)
    try {
      const r = await fetch('/api/v1/patient/health-packages', { cache: 'no-store' })
      if (r.status === 401) {
        router.replace('/patient-login')
        return
      }
      const data = await r.json()
      if (!data.success) throw new Error(data.message || 'Could not load packages')
      setHealthPackages(data.packages ?? [])
    } catch {
      setHealthPackages([])
    } finally {
      setLoadingPkg(false)
    }
  }

  const loadNurses = async () => {
    setLoadingNurses(true)
    try {
      const r = await fetch('/api/v1/patient/nurses', { cache: 'no-store' })
      if (r.status === 401) {
        router.replace('/patient-login')
        return
      }
      const data = await r.json()
      if (!data.success) throw new Error(data.message || 'Could not load nurses')
      setNurses(data.nurses ?? [])
    } catch {
      setNurses([])
    } finally {
      setLoadingNurses(false)
    }
  }

  const loadHealthCardPlans = async () => {
    setLoadingPlans(true)
    try {
      const r = await fetch('/api/v1/patient/health-card-plans', { cache: 'no-store' })
      if (r.status === 401) {
        router.replace('/patient-login')
        return
      }
      const data = await r.json()
      if (!data.success) throw new Error(data.message || 'Could not load health plans')
      setCardPlans(data.plans ?? [])
    } catch {
      setCardPlans([])
    } finally {
      setLoadingPlans(false)
    }
  }

  const bookHealthCard = async () => {
    if (bookingPlan || !selectedPlan) return
    setBookingPlan(true)
    setPlanMsg(null)
    try {
      const r = await fetch('/api/v1/patient/bookings/health-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_id: selectedPlan.id,
          payment_mode: planForm.payment_mode,
          address: planForm.address.trim() || undefined,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Could not request health card')
      setPlanMsg({ ok: true, text: `${selectedPlan.plan_name} requested (Card No ${r.booking?.card_number ?? ''}). Pay & activate at the front desk.` })
      setSelectedPlan(null)
      setPlanForm({ payment_mode: 'CASH', address: '' })
      setDetails((prev) => {
        const next = { ...prev }
        delete next.cards
        return next
      })
      void fetchTab('cards', { silent: true })
    } catch (e) {
      setPlanMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBookingPlan(false)
    }
  }

  const bookNurse = async () => {
    if (bookingNurse || !selectedNurse) return
    setBookingNurse(true)
    setNurseMsg(null)
    try {
      const r = await fetch('/api/v1/patient/bookings/nursing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nursing_package_id: Number(nurseBookForm.package_id),
          start_date: nurseBookForm.start_date,
          end_date: nurseBookForm.end_date,
          address: nurseBookForm.address.trim(),
          preferred_nurse_id: selectedNurse.id,
          preferred_nurse_name: selectedNurse.name,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Could not book nurse')
      setNurseMsg({ ok: true, text: `${selectedNurse.name} requested from ${fmtDate(nurseBookForm.start_date)} to ${fmtDate(nurseBookForm.end_date)}. The hospital will confirm shortly.` })
      setSelectedNurse(null)
      setNurseBookForm({ package_id: '', start_date: '', end_date: '', address: '' })
      setDetails((prev) => {
        const next = { ...prev }
        delete next.nursing
        return next
      })
      void fetchTab('nursing', { silent: true })
    } catch (e) {
      setNurseMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBookingNurse(false)
    }
  }

  const bookPackage = async () => {
    if (bookingPkg || !selectedPkg) return
    setBookingPkg(true)
    setPkgMsg(null)
    try {
      const r = await fetch('/api/v1/patient/bookings/package', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          package_id: selectedPkg.id,
          payment_method: pkgForm.payment_method,
          notes: pkgForm.notes.trim() || undefined,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Could not book package')
      setPkgMsg({ ok: true, text: `${selectedPkg.packageName} booked. The hospital will confirm shortly.` })
      setSelectedPkg(null)
      setPkgForm({ payment_method: 'Cash', notes: '' })
      setDetails((prev) => {
        const next = { ...prev }
        delete next.packages
        return next
      })
      void fetchTab('packages', { silent: true })
    } catch (e) {
      setPkgMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBookingPkg(false)
    }
  }

  const bookAmbulance = async () => {
    if (bookingAmb || !selectedAmb) return
    setBookingAmb(true)
    setAmbMsg(null)
    try {
      const r = await fetch('/api/v1/patient/bookings/ambulance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ambulance_id: selectedAmb.id,
          pickup_area: ambForm.pickup_area.trim(),
          pickup_address: ambForm.pickup_address.trim(),
          destination_area: ambForm.destination_area.trim(),
          destination_address: ambForm.destination_address.trim(),
          phone_number: ambForm.phone_number.trim() || undefined,
          notes: ambForm.notes.trim() || undefined,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Could not book ambulance')
      setAmbMsg({ ok: true, text: `${selectedAmb.name} booked. Pickup ${ambForm.pickup_area.trim()} → ${ambForm.destination_area.trim()}. Dispatch will confirm shortly.` })
      setSelectedAmb(null)
      setAmbForm({ pickup_area: '', pickup_address: '', destination_area: 'Lords Hospital Main Trauma Center', destination_address: '', phone_number: '', notes: '' })
      setDetails((prev) => {
        const next = { ...prev }
        delete next.ambulance
        return next
      })
      void fetchTab('ambulance', { silent: true })
    } catch (e) {
      setAmbMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBookingAmb(false)
    }
  }

  const bookVisit = async () => {
    if (bookingVisit) return
    const doctorId = Number(selectedDoc?.id ?? visitForm.doctor_id)
    if (!Number.isInteger(doctorId) || doctorId <= 0) {
      setVisitMsg({ ok: false, text: 'Please choose a doctor first.' })
      return
    }
    setBookingVisit(true)
    setVisitMsg(null)
    try {
      const r = await fetch('/api/v1/patient/bookings/appointment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctor_id: doctorId,
          appointment_type: visitForm.appointment_type,
          date: visitForm.date,
          time: visitForm.time,
          problem: visitForm.problem.trim() || undefined,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Could not book appointment')
      const docName = selectedDoc?.doctor_name ?? 'Doctor'
      setVisitMsg({ ok: true, text: `Appointment with ${docName} booked for ${fmtDate(visitForm.date)}${visitForm.time ? ` · ${visitForm.time}` : ''}. The hospital will confirm shortly.` })
      setVisitForm({ doctor_id: '', appointment_type: 'Offline', date: '', time: '', problem: '' })
      setSelectedDoc(null)
      setDetails((prev) => {
        const next = { ...prev }
        delete next.appointments
        delete next.prescriptions
        return next
      })
    } catch (e) {
      setVisitMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBookingVisit(false)
    }
  }

  const bookCare = async () => {
    if (bookingCare || !selectedCare) return
    setBookingCare(true)
    setCareMsg(null)
    try {
      const r = await fetch('/api/v1/patient/bookings/nursing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nursing_package_id: selectedCare.id,
          start_date: careForm.start_date,
          end_date: careForm.end_date,
          address: careForm.address.trim(),
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Could not book care package')
      setCareMsg({ ok: true, text: `${selectedCare.package_name} booked from ${fmtDate(careForm.start_date)} to ${fmtDate(careForm.end_date)}. The hospital will confirm shortly.` })
      setSelectedCare(null)
      setCareForm({ start_date: '', end_date: '', address: '' })
      setDetails((prev) => {
        const next = { ...prev }
        delete next.nursing
        return next
      })
    } catch (e) {
      setCareMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBookingCare(false)
    }
  }

  const logout = async () => {
    await fetch('/api/v1/patient/session', { method: 'DELETE' })
    router.replace('/patient-login')
  }

  const backToHospital = async () => {
    try {
      await fetch('/api/v1/patient/session', { method: 'DELETE' })
    } catch {
      // The hospital cookie is separate; navigation still works if cleanup fails.
    }
    router.push('/Patient-list')
    router.refresh()
  }

  const stats = useMemo(() => {
    const appointments: any[] = details.appointments?.appointments ?? []
    const prescriptions: any[] = details.prescriptions?.appointments ?? []
    const diagnostics: any[] = details.diagnostic?.data ?? []
    const cards: any[] = details.cards?.cards ?? []
    const purchases: any[] = details.packages?.purchases ?? []
    const nursing: any[] = details.nursing?.bookings ?? []
    const ambulance: any[] = details.ambulance?.pickupRequests ?? []
    const pending = (rows: any[]) => rows.filter((r) => !['completed', 'cancelled', 'failed'].includes(String(r.status ?? '').toLowerCase())).length
    const now = new Date()
    now.setHours(0, 0, 0, 0)
    const upcoming = appointments.filter((a) => {
      const d = parseDate(a.date)
      return d && d >= now && String(a.status ?? '').toLowerCase() !== 'cancelled'
    }).length
    return { appointments, prescriptions, diagnostics, cards, purchases, nursing, ambulance, pending, upcoming }
  }, [details])

  const feed: FeedItem[] = useMemo(() => {
    const items: FeedItem[] = []
    const push = (rows: any[], service: string, accent: string, icon: typeof Activity, pick: (r: any) => { id: string; title: string; sub: string; date: string | null; status: string | null }) => {
      for (const r of rows.slice(0, 30)) {
        const p = pick(r)
        items.push({ ...p, service, accent, icon })
      }
    }
    push(stats.appointments, 'Appointment', 'from-indigo-500 to-violet-500', CalendarCheck, (a) => ({
      id: `appt-${a.id}`, title: a.doctor_name ?? 'Appointment', sub: `${a.appointment_type ?? 'Visit'}${a.time ? ` · ${a.time}` : ''}`,
      date: a.date ?? null, status: a.status ?? null,
    }))
    push(stats.diagnostics, 'Lab test', 'from-amber-500 to-orange-500', Stethoscope, (t) => ({
      id: `diag-${t.id}`, title: `Test #${t.test_id}`, sub: t.appointment_date ? `Visit ${fmtDate(t.appointment_date)}` : `Booked ${fmtDate(t.booking_date)}`,
      date: (t.appointment_date ?? t.booking_date ?? null), status: t.status ?? null,
    }))
    push(stats.nursing, 'Nursing', 'from-emerald-500 to-teal-500', HeartPulse, (b) => ({
      id: `nur-${b.id}`, title: b.package_name ?? 'Nursing', sub: `${fmtDate(b.start_date)} → ${fmtDate(b.end_date)}`,
      date: b.start_date ?? null, status: b.status ?? null,
    }))
    push(stats.ambulance, 'Ambulance', 'from-rose-500 to-orange-500', Ambulance, (r) => ({
      id: `amb-${r.id}`, title: r.ambulance_name ?? 'Ambulance', sub: `${r.pickup_area ?? ''} → ${r.destination_area ?? ''}`,
      date: r.createdAt ?? null, status: r.status ?? null,
    }))
    push(stats.cards, 'Health card', 'from-fuchsia-500 to-pink-500', CreditCard, (c) => ({
      id: `card-${c.id}`, title: c.card_number ?? 'Card', sub: `Expires ${fmtDate(c.expiry_date)}`,
      date: c.expiry_date ?? null, status: c.status ?? null,
    }))
    push(stats.purchases, 'Package', 'from-cyan-500 to-teal-500', Package, (p) => ({
      id: `pkg-${p.id}`, title: p.package?.packageName ?? 'Package', sub: money(p.purchaseAmount),
      date: p.purchaseDate ?? null, status: p.paymentStatus ?? null,
    }))
    return items
      .sort((x, y) => {
        const dx = parseDate(x.date)?.getTime() ?? 0
        const dy = parseDate(y.date)?.getTime() ?? 0
        return dy - dx
      })
      .slice(0, 6)
  }, [stats])

  const upcomingList = useMemo(() => {
    const now = new Date()
    now.setHours(0, 0, 0, 0)
    return stats.appointments
      .filter((a) => {
        const d = parseDate(a.date)
        return d && d >= now && String(a.status ?? '').toLowerCase() !== 'cancelled'
      })
      .sort((a, b) => (parseDate(a.date)?.getTime() ?? 0) - (parseDate(b.date)?.getTime() ?? 0))
      .slice(0, 3)
  }, [stats])

  const profileComplete = useMemo(() => {
    const fields = [patient.fullName, patient.email, patient.mobileNo, patient.gender, patient.bloodGroup, patient.age, patient.weight]
    const filled = fields.filter((f) => f !== null && f !== undefined && String(f).trim() !== '').length
    return Math.round((filled / fields.length) * 100)
  }, [patient])

  const kpis = [
    { key: 'appointments' as TabKey, label: 'Appointments', value: stats.appointments.length, sub: stats.upcoming > 0 ? `${stats.upcoming} upcoming` : 'No upcoming', icon: CalendarCheck, gradient: 'from-indigo-500 to-violet-500', tint: '#eef2ff', color: '#4f46e5' },
    { key: 'prescriptions' as TabKey, label: 'Prescriptions', value: stats.prescriptions.length, sub: 'Doctor notes', icon: Pill, gradient: 'from-violet-500 to-purple-500', tint: '#f5f3ff', color: '#7c3aed' },
    { key: 'diagnostic' as TabKey, label: 'Lab Tests', value: stats.diagnostics.length, sub: `${stats.pending(stats.diagnostics)} pending`, icon: Stethoscope, gradient: 'from-amber-500 to-orange-500', tint: '#fffbeb', color: '#d97706' },
    { key: 'cards' as TabKey, label: 'Health Cards', value: stats.cards.length, sub: stats.cards.length > 0 ? `${stats.cards.filter((c) => String(c.status ?? '').toLowerCase() === 'active').length} active` : 'No cards yet', icon: CreditCard, gradient: 'from-fuchsia-500 to-pink-500', tint: '#fdf4ff', color: '#c026d3' },
    { key: 'nursing' as TabKey, label: 'Nursing', value: stats.nursing.length, sub: `${stats.pending(stats.nursing)} active`, icon: HeartPulse, gradient: 'from-emerald-500 to-teal-500', tint: '#ecfdf5', color: '#059669' },
    { key: 'ambulance' as TabKey, label: 'Ambulance', value: stats.ambulance.length, sub: 'Total requests', icon: Ambulance, gradient: 'from-rose-500 to-orange-500', tint: '#fff1f2', color: '#e11d48' },
  ]

  const startEditing = () => {
    setForm({
      fullName: patient.fullName ?? '',
      mobileNo: patient.mobileNo ?? '',
      gender: patient.gender ?? '',
      bloodGroup: patient.bloodGroup ?? '',
      age: patient.age === null || patient.age === undefined ? '' : String(patient.age),
      weight: patient.weight === null || patient.weight === undefined ? '' : String(patient.weight),
    })
    setSaveError(null)
    setEditing(true)
  }

  const saveProfile = async () => {
    if (saving) return
    setSaving(true)
    setSaveError(null)
    try {
      const r = await fetch('/api/v1/patient/records', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          mobileNo: form.mobileNo.trim(),
          gender: form.gender === '' ? null : form.gender,
          bloodGroup: form.bloodGroup === '' ? null : form.bloodGroup,
          age: form.age === '' ? null : Number(form.age),
          weight: form.weight === '' ? null : Number(form.weight),
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Could not update profile')
      setPatient(r.patient)
      setDetails((prev) => ({ ...prev, profile: { ...prev.profile, patient: r.patient } }))
      setEditing(false)
    } catch (e) {
      setSaveError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const inputCls =
    'mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[13px] font-medium text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/15'

  const renderRows = (rows: any[], emptyLabel: string, render: (row: any) => React.ReactNode) => {
    if (tabLoading && !rows.length) {
      return (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
              <div className="h-4 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )
    }
    if (!rows.length) {
      return (
        <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50 px-4 py-10 text-center shadow-sm">
          <p className="text-sm font-black text-slate-600">{emptyLabel}</p>
          <p className="mt-1 text-xs text-slate-400">Your records will appear here.</p>
        </div>
      )
    }
    return <div className="space-y-3">{rows.map(render)}</div>
  }

  const renderOverview = () => {
    if (dashboardLoading) {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="animate-pulse rounded-xl border border-slate-200 bg-white p-3">
                <div className="h-6 w-16 rounded bg-slate-100" />
                <div className="mt-2 h-3 w-24 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        </div>
      )
    }
    return (
      <div className="space-y-4">
        {/* KPI cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {kpis.map((k) => {
            const Icon = k.icon
            return (
              <button
                key={k.key}
                type="button"
                onClick={() => switchTab(k.key)}
                className="group relative overflow-hidden rounded-3xl border border-slate-200/70 bg-white p-4 text-left shadow-[0_8px_30px_-12px_rgba(2,132,199,0.25)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_16px_40px_-12px_rgba(2,132,199,0.35)] hover:ring-2 hover:ring-sky-500/20 active:scale-[0.98]"
              >
                <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: k.color, opacity: 0.9 }} />
                <span aria-hidden className="absolute -bottom-6 -right-6 h-20 w-20 rounded-full opacity-[0.08] transition group-hover:scale-125" style={{ background: k.color }} />
                <div className="relative flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-black uppercase tracking-wider text-slate-500">{k.label}</p>
                    <p className="mt-1 text-3xl font-black leading-none tracking-tight text-slate-900 tabular-nums">{k.value}</p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg transition group-hover:rotate-3 group-hover:scale-110" style={{ background: `linear-gradient(135deg, ${k.color}, ${k.color}cc)` }}>
                    <Icon className="h-5 w-5" />
                  </span>
                </div>
                <div className="relative mt-2 flex items-center justify-between gap-1">
                  <p className="truncate text-[11px] font-semibold text-slate-400">{k.sub}</p>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:translate-x-1 group-hover:text-slate-500" />
                </div>
              </button>
            )
          })}
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
          {/* Upcoming appointments */}
          <div className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-[0_8px_30px_-12px_rgba(2,132,199,0.25)]">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/25">📅</span>
                <div>
                  <p className="text-[13px] font-black tracking-tight text-slate-800">Upcoming Appointments</p>
                  <p className="text-[11px] text-slate-500">Your next visits</p>
                </div>
              </div>
              <button onClick={() => switchTab('appointments')} className="rounded-xl bg-indigo-50 px-3 py-1.5 text-[11px] font-black text-indigo-700 transition hover:bg-indigo-100 active:scale-95">
                View all
              </button>
            </div>
            {upcomingList.length === 0 ? (
              <p className="rounded-lg bg-slate-50 py-8 text-center text-xs font-semibold text-slate-400">No upcoming appointments.</p>
            ) : (
              <div className="space-y-2">
                {upcomingList.map((a) => (
                  <div key={a.id} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-gradient-to-r from-slate-50/80 to-white p-3 transition hover:-translate-y-0.5 hover:border-indigo-100 hover:shadow-md">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/25">
                      <CalendarCheck className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black text-slate-900">{a.doctor_name}</p>
                      <p className="text-[11px] font-medium text-slate-500">
                        {fmtDate(a.date)}{a.time ? ` · ${a.time}` : ''}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black capitalize ${statusPill(a.status)}`}>{a.status || '—'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Health snapshot */}
          <div className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-[0_8px_30px_-12px_rgba(2,132,199,0.25)]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-pink-500 text-white shadow-lg shadow-fuchsia-500/25">💳</span>
              <div>
                <p className="text-[13px] font-black tracking-tight text-slate-800">Health Snapshot</p>
                <p className="text-[11px] text-slate-500">Cards &amp; profile</p>
              </div>
            </div>
            <div className="mt-3 space-y-2.5">
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-fuchsia-600 via-pink-500 to-rose-400 p-4 text-white shadow-lg shadow-fuchsia-500/25">
                <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/20 blur-xl" />
                <div className="relative flex items-center justify-between">
                  <p className="text-[11px] font-black uppercase tracking-widest text-white/80">Membership</p>
                  <Wallet className="h-4 w-4 text-white/80" />
                </div>
                <p className="relative mt-1 text-2xl font-black tracking-tight">
                  {stats.cards.length > 0 ? `${stats.cards.filter((c) => String(c.status ?? '').toLowerCase() === 'active').length} active card${stats.cards.length === 1 ? '' : 's'}` : 'No cards yet'}
                </p>
                <button onClick={() => switchTab('cards')} className="relative mt-2.5 rounded-xl bg-white/20 px-3 py-1.5 text-[11px] font-black backdrop-blur transition hover:bg-white/30 active:scale-95">
                  {stats.cards.length > 0 ? 'View my cards' : 'Ask front desk about membership'}
                </button>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
                <div className="mb-1.5 flex justify-between text-[11px] font-black text-slate-600">
                  <span>Profile completeness</span><span className="text-teal-600">{profileComplete}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-200/70">
                  <div className="h-full rounded-full bg-gradient-to-r from-teal-500 via-sky-500 to-indigo-500 transition-all duration-500" style={{ width: `${profileComplete}%` }} />
                </div>
                {profileComplete < 100 && (
                  <button onClick={() => switchTab('profile')} className="mt-1.5 text-[11px] font-black text-teal-600 hover:underline">
                    Complete your profile →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="rounded-2xl border border-amber-100 bg-gradient-to-b from-amber-50 to-white p-3 text-center">
                  <p className="text-xl font-black text-slate-900 tabular-nums">{stats.pending(stats.diagnostics) + stats.pending(stats.nursing)}</p>
                  <p className="text-[10px] font-black uppercase tracking-wide text-amber-600">Pending items</p>
                </div>
                <div className="rounded-2xl border border-violet-100 bg-gradient-to-b from-violet-50 to-white p-3 text-center">
                  <p className="text-xl font-black text-slate-900 tabular-nums">{stats.prescriptions.length}</p>
                  <p className="text-[10px] font-black uppercase tracking-wide text-violet-600">Prescriptions</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Recent activity */}
        <div className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-[0_8px_30px_-12px_rgba(2,132,199,0.25)]">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-orange-500/25">⚡</span>
              <div>
                <p className="text-[13px] font-black tracking-tight text-slate-800">Recent Activity</p>
                <p className="text-[11px] text-slate-500">Latest across all your services</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-black text-emerald-700"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />Live</span>
          </div>
          {feed.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-8 text-center text-xs font-semibold text-slate-400">No activity yet — your visits, tests and cards will appear here.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {feed.map((f) => (
                <div key={f.id} className="group flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-3 transition hover:-translate-y-0.5 hover:border-slate-200 hover:bg-white hover:shadow-md">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg transition group-hover:scale-105 ${f.accent}`}>
                    <f.icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-black text-slate-900">{f.title}</p>
                    <p className="truncate text-[11px] font-medium text-slate-500">{f.service} · {f.sub}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[11px] font-bold text-slate-600">{fmtDate(f.date)}</p>
                    <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-black capitalize ${statusPill(f.status)}`}>{f.status || '—'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    )
  }

  const renderTabContent = () => {
    if (activeTab === 'overview') return renderOverview()
    // `book-visit` and `care-packages` are action tabs (directory + booking
    // form) with no `/api/v1/patient/records` payload — don't gate them on
    // `details` or they skeleton forever.
    const data =
      details[activeTab] ??
      (activeTab === 'book-visit' || activeTab === 'care-packages' ? {} : undefined)
    if (!data) {
      return (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
              <div className="h-4 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )
    }
    if (data.error) {
      return (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{data.error}</p>
          <button
            onClick={() => void fetchTab(activeTab as Exclude<TabKey, 'overview'>)}
            className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )
    }

    switch (activeTab) {
      case 'profile': {
        const p = (data.patient ?? patient) as Patient
        if (editing) {
          return (
            <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm sm:p-5">
              {saveError && (
                <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600">
                  {saveError}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Name *</span>
                  <input value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} maxLength={100} className={inputCls} />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Mobile *</span>
                  <input value={form.mobileNo} onChange={(e) => setForm((f) => ({ ...f, mobileNo: e.target.value }))} maxLength={15} className={inputCls} />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Gender</span>
                  <select value={form.gender} onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))} className={inputCls}>
                    <option value="">N/A</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Blood Group</span>
                  <select value={form.bloodGroup} onChange={(e) => setForm((f) => ({ ...f, bloodGroup: e.target.value }))} className={inputCls}>
                    <option value="">N/A</option>
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Age</span>
                  <input type="number" min={0} max={150} value={form.age} onChange={(e) => setForm((f) => ({ ...f, age: e.target.value }))} className={inputCls} />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Weight (kg)</span>
                  <input type="number" min={0} max={500} step="any" value={form.weight} onChange={(e) => setForm((f) => ({ ...f, weight: e.target.value }))} className={inputCls} />
                </label>
              </div>
              <div className="mt-4 flex gap-2">
                <button onClick={() => void saveProfile()} disabled={saving} className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50">
                  {saving ? 'Saving…' : 'Save'}
                </button>
                <button onClick={() => { setEditing(false); setSaveError(null) }} disabled={saving} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50">
                  Cancel
                </button>
              </div>
            </div>
          )
        }
        const tiles = [
          { label: 'Name', value: p.fullName || '—', icon: UserRound },
          { label: 'Email', value: p.email || '—', icon: Mail },
          { label: 'Mobile', value: p.mobileNo || '—', icon: Phone },
          { label: 'Gender', value: p.gender || 'N/A', icon: Users },
          { label: 'Blood Group', value: p.bloodGroup || 'N/A', icon: Droplet },
          { label: 'Age', value: p.age === null || p.age === undefined ? 'N/A' : `${p.age} yrs`, icon: CalendarDays },
          { label: 'Weight', value: p.weight === null || p.weight === undefined ? 'N/A' : `${p.weight} kg`, icon: HeartPulse },
          { label: 'Member since', value: fmtDate(p.createdAt), icon: CalendarCheck },
        ]
        return (
          <div>
            <div className="mb-3 flex justify-end">
              <button onClick={startEditing} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 px-3.5 py-2 text-xs font-black text-white shadow-md hover:brightness-110">
                <Pencil className="h-3.5 w-3.5" /> Edit Profile
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {tiles.map((t) => (
                <div key={t.label} className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white p-3.5 shadow-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-cyan-500 text-white shadow">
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
      case 'appointments':
      case 'prescriptions': {
        const rows = (data.appointments ?? []) as any[]
        return renderRows(rows, activeTab === 'prescriptions' ? 'No prescriptions found' : 'No appointments found', (a) => (
          <div key={a.id} className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-black text-slate-900">{a.doctor_name}</p>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black capitalize ${statusPill(a.status)}`}>{a.status || '—'}</span>
            </div>
            <p className="mt-1 text-xs font-medium text-slate-500">
              {fmtDate(a.date)}{a.time ? ` · ${a.time}` : ''}{a.appointment_type ? ` · ${a.appointment_type}` : ''}
            </p>
            {activeTab === 'prescriptions' && a.prescription_by_doctor && (
              <p className="mt-2 flex gap-2 rounded-xl bg-violet-50/70 p-3 text-[13px] leading-relaxed text-slate-700">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                <span>{a.prescription_by_doctor}</span>
              </p>
            )}
          </div>
        ))
      }
      case 'packages': {
        const rows = (data.purchases ?? []) as any[]
        return (
          <div className="space-y-4">
            {pkgMsg && (
              <p className={`rounded-xl border px-3 py-2 text-xs font-bold ${pkgMsg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-600'}`}>
                {pkgMsg.text}
              </p>
            )}
            {/* Health packages — same master as /PackageManagement, with booking flow */}
            <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-slate-900">📦 Book a Health Package</p>
                  <p className="text-xs text-slate-500">Choose a package — the hospital confirms your booking.</p>
                </div>
                <button
                  onClick={() => void loadHealthPackages()}
                  disabled={loadingPkg}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  {loadingPkg ? 'Loading…' : 'Refresh packages'}
                </button>
              </div>
              {loadingPkg ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[0, 1].map((i) => (
                    <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-slate-50 p-4">
                      <div className="h-4 rounded bg-slate-200" />
                    </div>
                  ))}
                </div>
              ) : healthPackages.length === 0 ? (
                <div className="mt-3 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
                  <p className="text-sm font-bold text-slate-600">No health packages available</p>
                  <p className="mt-1 text-xs text-slate-400">Please try again or contact the front desk.</p>
                </div>
              ) : (
                <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {healthPackages.map((pkg: any) => {
                    const open = selectedPkg?.id === pkg.id
                    return (
                      <div key={pkg.id} className={`rounded-2xl border bg-white p-4 shadow-sm transition ${open ? 'border-cyan-400 ring-4 ring-cyan-500/10' : 'border-slate-200/70'}`}>
                        <div className="flex items-start gap-3">
                          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-cyan-50 to-teal-50">
                            {pkg.packageImage ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={pkg.packageImage} alt={`${pkg.packageName} image`} className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                            ) : (
                              <Package className="h-6 w-6 text-cyan-600" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-black text-slate-900" title={pkg.packageName}>{pkg.packageName}</p>
                            <p className="text-[11px] font-bold uppercase tracking-wide text-cyan-700">{pkg.packageType === 'diagnostic' ? 'Diagnostic' : 'Health Checkup'}{Array.isArray(pkg.services) && pkg.services.length > 0 ? ` · ${pkg.services.length} tests` : ''}</p>
                          </div>
                          <span className="shrink-0 rounded-xl bg-cyan-50 px-2.5 py-1 text-sm font-black text-cyan-700">{money(pkg.packagePrice)}</span>
                        </div>
                        {pkg.packageDescription && <p className="mt-1 line-clamp-2 text-xs text-slate-400">{pkg.packageDescription}</p>}
                        {Array.isArray(pkg.services) && pkg.services.length > 0 && (
                          <p className="mt-1 line-clamp-1 text-[11px] font-medium text-slate-500" title={pkg.services.map((s: any) => s.serviceName).join(', ')}>
                            Includes: {pkg.services.slice(0, 3).map((s: any) => s.serviceName).join(', ')}{pkg.services.length > 3 ? ` +${pkg.services.length - 3} more` : ''}
                          </p>
                        )}
                        {!open ? (
                          <button
                            onClick={() => { setSelectedPkg(pkg); setPkgMsg(null) }}
                            className="mt-3 w-full rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 py-2 text-xs font-black text-white shadow-md hover:brightness-110"
                          >
                            Book this package
                          </button>
                        ) : (
                          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                            <label className="block">
                              <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Payment mode</span>
                              <select value={pkgForm.payment_method} onChange={(e) => setPkgForm((f) => ({ ...f, payment_method: e.target.value }))} className={inputCls}>
                                <option value="Cash">Cash (pay at hospital)</option>
                                <option value="UPI">UPI</option>
                                <option value="Card">Card</option>
                                <option value="Online">Online</option>
                              </select>
                            </label>
                            <label className="block">
                              <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Notes (optional)</span>
                              <input value={pkgForm.notes} onChange={(e) => setPkgForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Anything the desk should know…" maxLength={200} className={inputCls} />
                            </label>
                            <div className="flex gap-2">
                              <button onClick={() => void bookPackage()} disabled={bookingPkg} className="flex-1 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 py-2 text-xs font-black text-white shadow-md hover:brightness-110 disabled:opacity-50">
                                {bookingPkg ? 'Booking…' : `Confirm booking · ${money(selectedPkg?.packagePrice)}`}
                              </button>
                              <button onClick={() => { setSelectedPkg(null); setPkgMsg(null) }} disabled={bookingPkg} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            {/* History */}
            <div>
              <p className="mb-2 text-xs font-black uppercase tracking-[0.16em] text-slate-400">My package bookings</p>
              {renderRows(rows, 'No health packages found', (p) => (
                <div key={p.id} className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-black text-slate-900">{p.package?.packageName}</p>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black capitalize ${statusPill(p.paymentStatus)}`}>{p.paymentStatus || '—'}</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-500">{money(p.purchaseAmount)} · {p.paymentMethod || '—'} · {fmtDate(p.purchaseDate)}</p>
                </div>
              ))}
            </div>
          </div>
        )
      }
      case 'diagnostic': {
        const rows = (data.data ?? []) as any[]
        return renderRows(rows, 'No lab test bookings found', (t) => (
          <div key={t.id} className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-black text-slate-900">Test #{t.test_id}</p>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black capitalize ${statusPill(t.status)}`}>{t.status || '—'}</span>
            </div>
            <p className="mt-1 text-xs font-medium text-slate-500">
              Booked {fmtDate(t.booking_date)} · Visit {fmtDate(t.appointment_date)}{t.appointment_time ? ` · ${t.appointment_time}` : ''}
            </p>
          </div>
        ))
      }
      case 'nursing': {
        const rows = (data.bookings ?? []) as any[]
        const todayStr = new Date().toISOString().slice(0, 10)
        const nq = nurseSearch.trim().toLowerCase()
        const filteredNurses = nurses.filter((n) => {
          if (!nq) return true
          return `${n.name ?? ''} ${n.qualification ?? ''} ${n.specialization ?? ''}`.toLowerCase().includes(nq)
        })
        return (
          <div className="space-y-4">
            {nurseMsg && (
              <p className={`rounded-xl border px-3 py-2 text-xs font-bold ${nurseMsg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-600'}`}>
                {nurseMsg.text}
              </p>
            )}
            {/* Nurse staff — same roster as /nurshing_care, with booking flow */}
            <div className="rounded-2xl border border-slate-200/70 bg-white p-3 shadow-[0_8px_30px_-12px_rgba(2,132,199,0.25)] sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/25">
                    <HeartPulse className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13px] font-black tracking-tight text-slate-900">Book a Nurse ({nurses.length})</p>
                    <p className="text-[11px] text-slate-500">Choose your caregiver — the hospital confirms your booking.</p>
                  </div>
                </div>
                <button
                  onClick={() => void loadNurses()}
                  disabled={loadingNurses}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  {loadingNurses ? 'Loading…' : 'Refresh staff'}
                </button>
              </div>
              <div className="mt-2.5">
                <input value={nurseSearch} onChange={(e) => setNurseSearch(e.target.value)} placeholder="Search nurses, qualification, specialization…" maxLength={100} className={inputCls} />
              </div>
              {loadingNurses ? (
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="animate-pulse rounded-xl border border-slate-100 bg-slate-50 p-3">
                      <div className="h-4 rounded bg-slate-200" />
                    </div>
                  ))}
                </div>
              ) : filteredNurses.length === 0 ? (
                <div className="mt-2.5 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center">
                  <p className="text-xs font-bold text-slate-600">No nurse staff available</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">Please try again or contact the front desk.</p>
                </div>
              ) : (
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                  {filteredNurses.map((n: any) => {
                    const open = selectedNurse?.id === n.id
                    const status = String(n.status ?? 'available').toLowerCase()
                    const accent = status === 'available' ? '#10b981' : status === 'on_duty' ? '#0284c7' : '#64748b'
                    return (
                      <div key={n.id} className={`flex flex-col overflow-hidden rounded-xl border border-slate-200/70 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${open ? 'ring-4 ring-emerald-500/10' : ''}`} style={{ borderTop: `3px solid ${accent}` }}>
                        <div className="mb-2 flex items-start justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-700 to-teal-500 text-sm font-black text-white shadow">
                              {n.photo_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={n.photo_url} alt={`${n.name} photo`} className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                              ) : (
                                String(n.name ?? 'N').trim().charAt(0).toUpperCase()
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[11.5px] font-black leading-tight text-slate-900" title={n.name}>{n.name}</p>
                              <p className="text-[9px] font-bold text-slate-500">⭐ {Number(n.rating ?? 5).toFixed(1)} · {n.experience ?? 0} Yrs</p>
                            </div>
                          </div>
                          <span className={`shrink-0 rounded-full border px-1.5 py-px text-[8px] font-black uppercase ${status === 'available' ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : status === 'on_duty' ? 'border-sky-300 bg-sky-50 text-sky-700' : 'border-slate-300 bg-slate-100 text-slate-600'}`}>
                            {status === 'available' ? '● Avl' : status === 'on_duty' ? '● Duty' : status}
                          </span>
                        </div>
                        <div className="mb-2 rounded-lg bg-slate-50 px-2 py-1.5 text-[9px] leading-relaxed">
                          <p className="truncate font-bold text-slate-800" title={n.qualification || ''}>{n.qualification || '—'}</p>
                          <p className="truncate font-semibold text-emerald-700" title={n.specialization || ''}>{n.specialization || '—'}</p>
                          <p className="mt-0.5"><span className="rounded bg-slate-200 px-1 py-px text-[8px] font-bold text-slate-700">{n.shift || '24 Hours'}</span></p>
                        </div>
                        {!open ? (
                          <div className="mt-auto flex gap-1.5 border-t border-slate-100 pt-2">
                            {n.phone_number ? (
                              <a href={`tel:${n.phone_number}`} title={n.phone_number} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-bold text-slate-600 hover:bg-slate-50"><Phone className="h-3 w-3" /> Call</a>
                            ) : null}
                            <button
                              onClick={() => { setSelectedNurse(n); setNurseMsg(null) }}
                              className="flex-1 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 px-2 py-1.5 text-[11px] font-black text-white shadow hover:brightness-110"
                            >
                              Book
                            </button>
                          </div>
                        ) : (
                          <div className="mt-auto space-y-1.5 border-t border-slate-100 pt-2">
                            <label className="block">
                              <span className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">Care package *</span>
                              <select value={nurseBookForm.package_id} onChange={(e) => setNurseBookForm((f) => ({ ...f, package_id: e.target.value }))} className={inputCls}>
                                <option value="">{loadingCare ? 'Loading packages…' : 'Choose a package…'}</option>
                                {carePackages.map((pkg: any) => (
                                  <option key={pkg.id} value={pkg.id}>
                                    {pkg.package_name}{pkg.price ? ` — ₹${pkg.price}` : ''}{pkg.duration ? ` · ${pkg.duration}` : ''}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              <label className="block">
                                <span className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">From *</span>
                                <input type="date" value={nurseBookForm.start_date} min={todayStr} onChange={(e) => setNurseBookForm((f) => ({ ...f, start_date: e.target.value }))} className={inputCls} />
                              </label>
                              <label className="block">
                                <span className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">To *</span>
                                <input type="date" value={nurseBookForm.end_date} min={nurseBookForm.start_date || todayStr} onChange={(e) => setNurseBookForm((f) => ({ ...f, end_date: e.target.value }))} className={inputCls} />
                              </label>
                            </div>
                            <label className="block">
                              <span className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">Service address *</span>
                              <textarea value={nurseBookForm.address} onChange={(e) => setNurseBookForm((f) => ({ ...f, address: e.target.value }))} placeholder="Where should the nurse come?" rows={2} maxLength={500} className={`${inputCls} resize-none`} />
                            </label>
                            <div className="flex gap-1.5">
                              <button onClick={() => void bookNurse()} disabled={bookingNurse} className="flex-1 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 px-2 py-1.5 text-[11px] font-black text-white shadow hover:brightness-110 disabled:opacity-50">
                                {bookingNurse ? 'Booking…' : 'Confirm'}
                              </button>
                              <button onClick={() => { setSelectedNurse(null); setNurseMsg(null) }} disabled={bookingNurse} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50">
                                ✕
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            {/* History */}
            <div>
              <p className="mb-2 text-xs font-black uppercase tracking-[0.16em] text-slate-400">My nursing bookings</p>
              {renderRows(rows, 'No nursing bookings found', (b) => (
                <div key={b.id} className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-black text-slate-900">{b.package_name}</p>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black capitalize ${statusPill(b.status)}`}>{b.status || '—'}</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-500">{b.duration} · {money(b.price)} · {fmtDate(b.start_date)} → {fmtDate(b.end_date)}</p>
                </div>
              ))}
            </div>
          </div>
        )
      }
      case 'ambulance': {
        const rows = (data.pickupRequests ?? []) as any[]
        return (
          <div className="space-y-4">
            {ambMsg && (
              <p className={`rounded-xl border px-3 py-2 text-xs font-bold ${ambMsg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-600'}`}>
                {ambMsg.text}
              </p>
            )}
            {/* Ambulance vehicles — same master as /ambulance-list, with booking flow */}
            <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-slate-900">🚑 Book an Ambulance</p>
                  <p className="text-xs text-slate-500">Choose a vehicle — dispatch confirms your pickup request.</p>
                </div>
                <button
                  onClick={() => void loadAmbulances()}
                  disabled={loadingAmb}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  {loadingAmb ? 'Loading…' : 'Refresh vehicles'}
                </button>
              </div>
              {loadingAmb ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[0, 1].map((i) => (
                    <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-slate-50 p-4">
                      <div className="h-4 rounded bg-slate-200" />
                    </div>
                  ))}
                </div>
              ) : ambulances.length === 0 ? (
                <div className="mt-3 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
                  <p className="text-sm font-bold text-slate-600">No ambulance vehicles available</p>
                  <p className="mt-1 text-xs text-slate-400">Please try again or contact the front desk.</p>
                </div>
              ) : (
                <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {ambulances.map((v: any) => {
                    const open = selectedAmb?.id === v.id
                    return (
                      <div key={v.id} className={`rounded-2xl border bg-white p-4 shadow-sm transition ${open ? 'border-rose-400 ring-4 ring-rose-500/10' : 'border-slate-200/70'}`}>
                        <div className="flex items-start gap-3">
                          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-rose-50 to-orange-50">
                            {v.logo ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={v.logo} alt={`${v.name} logo`} className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                            ) : (
                              <Ambulance className="h-6 w-6 text-rose-500" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-black text-slate-900" title={v.name}>{v.name}</p>
                            <p className="text-[11px] font-bold uppercase tracking-wide text-rose-600">Vehicle #{v.id} · Active</p>
                          </div>
                        </div>
                        {!open ? (
                          <button
                            onClick={() => {
                              setSelectedAmb(v)
                              setAmbMsg(null)
                              setAmbForm((f) => ({ ...f, phone_number: f.phone_number || patient.mobileNo || '' }))
                            }}
                            className="mt-3 w-full rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 px-4 py-2 text-xs font-black text-white shadow-md hover:brightness-110"
                          >
                            Book this vehicle
                          </button>
                        ) : (
                          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                            <div className="grid grid-cols-2 gap-2">
                              <label className="block col-span-2 sm:col-span-1">
                                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Pickup area *</span>
                                <input value={ambForm.pickup_area} onChange={(e) => setAmbForm((f) => ({ ...f, pickup_area: e.target.value }))} placeholder="e.g. Shibpur" maxLength={100} className={inputCls} />
                              </label>
                              <label className="block col-span-2 sm:col-span-1">
                                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Destination *</span>
                                <input value={ambForm.destination_area} onChange={(e) => setAmbForm((f) => ({ ...f, destination_area: e.target.value }))} placeholder="Hospital / area" maxLength={100} className={inputCls} />
                              </label>
                            </div>
                            <label className="block">
                              <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Pickup landmark</span>
                              <input value={ambForm.pickup_address} onChange={(e) => setAmbForm((f) => ({ ...f, pickup_address: e.target.value }))} placeholder="House / street / landmark" maxLength={255} className={inputCls} />
                            </label>
                            <label className="block">
                              <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Drop landmark</span>
                              <input value={ambForm.destination_address} onChange={(e) => setAmbForm((f) => ({ ...f, destination_address: e.target.value }))} placeholder="Ward / gate / landmark" maxLength={255} className={inputCls} />
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              <label className="block">
                                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Contact phone</span>
                                <input value={ambForm.phone_number} onChange={(e) => setAmbForm((f) => ({ ...f, phone_number: e.target.value }))} placeholder={patient.mobileNo || '10-digit mobile'} maxLength={20} className={inputCls} />
                              </label>
                              <label className="block">
                                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Notes</span>
                                <input value={ambForm.notes} onChange={(e) => setAmbForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Stretcher / oxygen…" maxLength={200} className={inputCls} />
                              </label>
                            </div>
                            <div className="flex gap-2">
                              <button onClick={() => void bookAmbulance()} disabled={bookingAmb} className="flex-1 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 px-4 py-2 text-xs font-black text-white shadow-md hover:brightness-110 disabled:opacity-50">
                                {bookingAmb ? 'Booking…' : 'Confirm booking'}
                              </button>
                              <button onClick={() => { setSelectedAmb(null); setAmbMsg(null) }} disabled={bookingAmb} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            {/* History */}
            <div>
              <p className="mb-2 text-xs font-black uppercase tracking-[0.16em] text-slate-400">My ambulance requests</p>
              {renderRows(rows, 'No ambulance requests found', (r) => (
                <div key={r.id} className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-black text-slate-900">{r.ambulance_name}</p>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black capitalize ${statusPill(r.status)}`}>{r.status || '—'}</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-500">From {r.pickup_address} ({r.pickup_area}) → {r.destination_address} ({r.destination_area})</p>
                </div>
              ))}
            </div>
          </div>
        )
      }
      case 'cards': {
        const rows = (data.cards ?? []) as any[]
        return (
          <div className="space-y-4">
            {planMsg && (
              <p className={`rounded-xl border px-3 py-2 text-xs font-bold ${planMsg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-600'}`}>
                {planMsg.text}
              </p>
            )}
            {/* Health plans — same master as /cards/health-plans, with get-card flow */}
            <div className="rounded-2xl border border-slate-200/70 bg-white p-3 shadow-[0_8px_30px_-12px_rgba(2,132,199,0.25)] sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-pink-500 text-white shadow-lg shadow-fuchsia-500/25">
                    <CreditCard className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13px] font-black tracking-tight text-slate-900">Get a Health Card ({cardPlans.length})</p>
                    <p className="text-[11px] text-slate-500">Pick a plan — pay &amp; activate at the front desk.</p>
                  </div>
                </div>
                <button
                  onClick={() => void loadHealthCardPlans()}
                  disabled={loadingPlans}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  {loadingPlans ? 'Loading…' : 'Refresh plans'}
                </button>
              </div>
              {loadingPlans ? (
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="animate-pulse rounded-xl border border-slate-100 bg-slate-50 p-3">
                      <div className="h-4 rounded bg-slate-200" />
                    </div>
                  ))}
                </div>
              ) : cardPlans.length === 0 ? (
                <div className="mt-2.5 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center">
                  <p className="text-xs font-bold text-slate-600">No health plans available</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">Please try again or contact the front desk.</p>
                </div>
              ) : (
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                  {cardPlans.map((p: any) => {
                    const open = selectedPlan?.id === p.id
                    const tests: string[] = String(p.free_tests_included ?? '').split(',').map((s: string) => s.trim()).filter(Boolean)
                    return (
                      <div key={p.id} className={`flex flex-col overflow-hidden rounded-xl border border-slate-200/70 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${open ? 'ring-4 ring-fuchsia-500/10' : ''}`}>
                        <div className={`bg-gradient-to-r px-3 py-2.5 text-white ${planTheme(p)}`}>
                          <p className="truncate text-[11.5px] font-black leading-tight" title={p.plan_name}>{p.plan_name}</p>
                          <p className="text-[9px] font-bold text-white/75">{p.plan_code} · {p.validity_months} months · up to {p.max_members_allowed} members</p>
                          <p className="mt-0.5 text-base font-black tracking-tight">{money(p.card_price)}</p>
                        </div>
                        <div className="flex flex-1 flex-col p-2.5">
                          <p className="flex flex-wrap gap-1 text-[8px] font-black">
                            <span className="rounded-full bg-slate-100 px-1.5 py-px text-slate-600">OPD {Number(p.opd_discount_percent ?? 0)}%</span>
                            <span className="rounded-full bg-slate-100 px-1.5 py-px text-slate-600">IPD Bed {Number(p.ipd_bed_discount_percent ?? 0)}%</span>
                            <span className="rounded-full bg-slate-100 px-1.5 py-px text-slate-600">Dx {Number(p.diagnostic_discount_percent ?? 0)}%</span>
                            <span className="rounded-full bg-slate-100 px-1.5 py-px text-slate-600">Rx {Number(p.pharmacy_discount_percent ?? 0)}%</span>
                            {Number(p.free_doctor_visits ?? 0) > 0 && (
                              <span className="rounded-full bg-emerald-50 px-1.5 py-px text-emerald-700 ring-1 ring-inset ring-emerald-600/20">{p.free_doctor_visits} free visits</span>
                            )}
                          </p>
                          {p.description && <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-500">{p.description}</p>}
                          {tests.length > 0 && <p className="mt-0.5 truncate text-[9px] font-medium text-slate-400" title={tests.join(', ')}>Free tests: {tests.slice(0, 3).join(', ')}{tests.length > 3 ? ` +${tests.length - 3}` : ''}</p>}
                          {!open ? (
                            <button
                              onClick={() => { setSelectedPlan(p); setPlanMsg(null) }}
                              className="mt-2 w-full rounded-lg bg-gradient-to-r from-fuchsia-500 to-pink-500 px-2 py-1.5 text-[11px] font-black text-white shadow hover:brightness-110"
                            >
                              Get this card
                            </button>
                          ) : (
                            <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
                              <label className="block">
                                <span className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">Pay at desk via</span>
                                <select value={planForm.payment_mode} onChange={(e) => setPlanForm((f) => ({ ...f, payment_mode: e.target.value }))} className={inputCls}>
                                  <option value="CASH">Cash</option>
                                  <option value="UPI">UPI</option>
                                  <option value="CARD">Card</option>
                                  <option value="ONLINE">Online</option>
                                </select>
                              </label>
                              <label className="block">
                                <span className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">Address (optional)</span>
                                <input value={planForm.address} onChange={(e) => setPlanForm((f) => ({ ...f, address: e.target.value }))} placeholder="City, PIN" maxLength={200} className={inputCls} />
                              </label>
                              <div className="flex gap-1.5">
                                <button onClick={() => void bookHealthCard()} disabled={bookingPlan} className="flex-1 rounded-lg bg-gradient-to-r from-fuchsia-500 to-pink-500 px-2 py-1.5 text-[11px] font-black text-white shadow hover:brightness-110 disabled:opacity-50">
                                  {bookingPlan ? 'Requesting…' : `Confirm · ${money(selectedPlan?.card_price)}`}
                                </button>
                                <button onClick={() => { setSelectedPlan(null); setPlanMsg(null) }} disabled={bookingPlan} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50">
                                  ✕
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            {/* History */}
            <div>
              <p className="mb-2 text-xs font-black uppercase tracking-[0.16em] text-slate-400">My cards</p>
              {renderRows(rows, 'No membership cards found', (c) => (
                <div key={c.id} className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-black text-slate-900">{c.card_number}</p>
                      <p className="text-xs font-medium text-slate-400">{c.primary_holder_name}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black capitalize ${statusPill(c.status)}`}>{c.status || '—'}</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-500">Expires {fmtDate(c.expiry_date)} · Paid {money(c.purchase_amount_paid)}</p>
                </div>
              ))}
            </div>
          </div>
        )
      }
      case 'book-visit': {
        const todayStr = new Date().toISOString().slice(0, 10)
        const onlineVideoCount = doctors.filter((d) => d.isOnlineVideo).length
        const departments = [...new Set(doctors.map((d) => d.speciality).filter(Boolean))].sort() as string[]
        const q = docSearch.trim().toLowerCase()
        const filteredDoctors = doctors.filter((d) => {
          if (docFilter === 'online_video' && !d.isOnlineVideo) return false
          if (docDept && d.speciality !== docDept) return false
          if (!q) return true
          return `${d.doctor_name ?? ''} ${d.qualification ?? ''} ${d.speciality ?? ''}`.toLowerCase().includes(q)
        })
        return (
          <div className="space-y-3">
            {visitMsg && (
              <p className={`rounded-xl border px-3 py-2 text-xs font-bold ${visitMsg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-600'}`}>
                {visitMsg.text}
              </p>
            )}
            {/* Doctor directory — same source as /doctor-wise-appointments, with booking flow */}
            <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-slate-900">Book a doctor visit</p>
                  <p className="text-xs text-slate-500">Choose a doctor and slot — the hospital confirms your booking.</p>
                </div>
                <button
                  onClick={() => void loadDoctors()}
                  disabled={loadingDoctors}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  {loadingDoctors ? 'Loading…' : 'Refresh doctors'}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDocFilter('all')}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-black transition ${docFilter === 'all' ? 'bg-sky-600 text-white shadow' : 'border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  All Doctors ({doctors.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDocFilter('online_video')}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-black transition ${docFilter === 'online_video' ? 'bg-emerald-600 text-white shadow' : 'border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  ⚡ Online Video ({onlineVideoCount})
                </button>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <label className="block sm:col-span-1">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Search</span>
                  <input value={docSearch} onChange={(e) => setDocSearch(e.target.value)} placeholder="Name / speciality…" maxLength={100} className={inputCls} />
                </label>
                <label className="block sm:col-span-1">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Department</span>
                  <select value={docDept} onChange={(e) => setDocDept(e.target.value)} className={inputCls}>
                    <option value="">All departments</option>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </label>
                <label className="block sm:col-span-1">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Visit type *</span>
                  <select value={visitForm.appointment_type} onChange={(e) => setVisitForm((f) => ({ ...f, appointment_type: e.target.value }))} className={inputCls}>
                    <option value="Offline">In-clinic (Offline)</option>
                    <option value="Online">Video (Online)</option>
                  </select>
                </label>
              </div>
              {loadingDoctors ? (
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="animate-pulse rounded-xl border border-slate-100 bg-slate-50 p-3">
                      <div className="h-4 rounded bg-slate-200" />
                    </div>
                  ))}
                </div>
              ) : filteredDoctors.length === 0 ? (
                <div className="mt-2.5 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center">
                  <p className="text-xs font-bold text-slate-600">No doctors found</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">Try a different search or filter.</p>
                </div>
              ) : (
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                  {filteredDoctors.map((d) => {
                    const open = selectedDoc?.id === d.id
                    const accent = d.isOnlineVideo ? '#10b981' : '#6366f1'
                    return (
                      <div key={d.id} className={`flex flex-col overflow-hidden rounded-xl border border-slate-200/70 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${open ? 'ring-4 ring-indigo-500/10' : ''}`} style={{ borderTop: `3px solid ${accent}` }}>
                        <div className="flex items-center gap-2">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-500 text-[11px] font-black text-white shadow">
                            {String(d.doctor_name ?? '?').trim().split(/\s+/).map((w: string) => w[0]).slice(0, 2).join('').toUpperCase() || '?'}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11.5px] font-black leading-tight text-slate-900" title={d.doctor_name}>{d.doctor_name}</p>
                            <p className="truncate text-[9px] font-bold text-slate-500">{d.qualification || '—'}{d.speciality ? ` · ${d.speciality}` : ''}</p>
                          </div>
                        </div>
                        <p className="mt-1.5 flex flex-wrap items-center gap-1">
                          {d.isOnlineVideo && (
                            <span className="rounded-full bg-emerald-50 px-1.5 py-px text-[8px] font-black text-emerald-700 ring-1 ring-inset ring-emerald-600/20">⚡ Video</span>
                          )}
                          {d.online_rate > 0 || d.offline_rate > 0 ? (
                            <span className="rounded-full bg-slate-100 px-1.5 py-px text-[8px] font-black text-slate-600">₹{Math.max(d.online_rate, d.offline_rate)}</span>
                          ) : null}
                          {d.on_call && String(d.on_call).toLowerCase() !== 'no' ? (
                            <span className="rounded-full bg-sky-50 px-1.5 py-px text-[8px] font-black text-sky-700 ring-1 ring-inset ring-sky-600/20">{d.on_call}</span>
                          ) : null}
                        </p>
                        {!open ? (
                          <button
                            onClick={() => { setSelectedDoc(d); setVisitMsg(null) }}
                            className="mt-2 w-full rounded-lg bg-gradient-to-r from-blue-500 to-indigo-500 px-2 py-1.5 text-[11px] font-black text-white shadow hover:brightness-110"
                          >
                            Book
                          </button>
                        ) : (
                          <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
                            <div className="grid grid-cols-2 gap-1.5">
                              <label className="block">
                                <span className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">Date *</span>
                                <input type="date" value={visitForm.date} min={todayStr} onChange={(e) => setVisitForm((f) => ({ ...f, date: e.target.value }))} className={inputCls} />
                              </label>
                              <label className="block">
                                <span className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">Time *</span>
                                <input value={visitForm.time} onChange={(e) => setVisitForm((f) => ({ ...f, time: e.target.value }))} placeholder="10:30 AM" maxLength={10} className={inputCls} />
                              </label>
                            </div>
                            <label className="block">
                              <span className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">Problem (optional)</span>
                              <input value={visitForm.problem} onChange={(e) => setVisitForm((f) => ({ ...f, problem: e.target.value }))} placeholder="Briefly describe…" maxLength={255} className={inputCls} />
                            </label>
                            <div className="flex gap-1.5">
                              <button onClick={() => void bookVisit()} disabled={bookingVisit} className="flex-1 rounded-lg bg-gradient-to-r from-blue-500 to-indigo-500 px-2 py-1.5 text-[11px] font-black text-white shadow hover:brightness-110 disabled:opacity-50">
                                {bookingVisit ? 'Booking…' : `Confirm · ${visitForm.appointment_type}`}
                              </button>
                              <button onClick={() => { setSelectedDoc(null); setVisitMsg(null) }} disabled={bookingVisit} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50">
                                ✕
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )
      }
      case 'care-packages': {
        const todayStr = new Date().toISOString().slice(0, 10)
        return (
          <div className="space-y-3">
            {careMsg && (
              <p className={`rounded-xl border px-3 py-2 text-xs font-bold ${careMsg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-600'}`}>
                {careMsg.text}
              </p>
            )}
            {loadingCare ? (
              <div className="space-y-3">
                {[0, 1].map((i) => (
                  <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
                    <div className="h-4 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : carePackages.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white px-4 py-10 text-center">
                <p className="text-sm font-bold text-slate-600">No care packages available</p>
                <p className="mt-1 text-xs text-slate-400">Please check back later or contact the front desk.</p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {carePackages.map((pkg) => {
                  const open = selectedCare?.id === pkg.id
                  return (
                    <div key={pkg.id} className={`rounded-2xl border bg-white p-4 shadow-sm transition ${open ? 'border-teal-400 ring-4 ring-teal-500/10' : 'border-slate-200/70'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-black text-slate-900" title={pkg.package_name}>{pkg.package_name}</p>
                          <p className="text-[11px] font-bold uppercase tracking-wide text-teal-600">{pkg.category}</p>
                        </div>
                        <span className="shrink-0 rounded-xl bg-teal-50 px-2.5 py-1 text-sm font-black text-teal-700">{money(pkg.price)}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {pkg.duration}{pkg.service_type ? ` · ${pkg.service_type}` : ''}
                      </p>
                      {pkg.description && <p className="mt-1 line-clamp-2 text-xs text-slate-400">{pkg.description}</p>}
                      {!open ? (
                        <button onClick={() => { setSelectedCare(pkg); setCareMsg(null) }} className="mt-3 w-full rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 px-4 py-2 text-xs font-black text-white shadow-md hover:brightness-110">
                          Book this package
                        </button>
                      ) : (
                        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                          <div className="grid grid-cols-2 gap-2">
                            <label className="block">
                              <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">From *</span>
                              <input type="date" value={careForm.start_date} min={todayStr} onChange={(e) => setCareForm((f) => ({ ...f, start_date: e.target.value }))} className={inputCls} />
                            </label>
                            <label className="block">
                              <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">To *</span>
                              <input type="date" value={careForm.end_date} min={careForm.start_date || todayStr} onChange={(e) => setCareForm((f) => ({ ...f, end_date: e.target.value }))} className={inputCls} />
                            </label>
                          </div>
                          <label className="block">
                            <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Service address *</span>
                            <textarea value={careForm.address} onChange={(e) => setCareForm((f) => ({ ...f, address: e.target.value }))} placeholder="Where should the nurse come?" rows={2} maxLength={500} className={`${inputCls} resize-none`} />
                          </label>
                          <div className="flex gap-2">
                            <button onClick={() => void bookCare()} disabled={bookingCare} className="flex-1 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 px-4 py-2 text-xs font-black text-white shadow-md hover:brightness-110 disabled:opacity-50">
                              {bookingCare ? 'Booking…' : 'Confirm booking'}
                            </button>
                            <button onClick={() => { setSelectedCare(null); setCareMsg(null) }} disabled={bookingCare} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      }
      default:
        return null
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 via-sky-50/70 to-slate-100">
      {impersonated ? (
        <div className="border-b border-amber-300 bg-amber-400 px-4 py-2 text-slate-950">
          <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-black">
              Staff preview — you are signed in as {patient.fullName}. The hospital session is still active.
            </p>
            <button
              type="button"
              onClick={() => void backToHospital()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-1.5 text-[10px] font-black text-white shadow-sm transition hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to hospital panel
            </button>
          </div>
        </div>
      ) : null}

      {/* Dashboard hero — premium clinical, compact */}
      <div className="relative overflow-hidden bg-gradient-to-br from-teal-950 via-slate-900 to-sky-950 px-4 py-4 text-white sm:px-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="absolute -right-20 -top-24 h-80 w-80 rounded-full bg-teal-400/25 blur-3xl" />
          <div className="absolute -left-16 bottom-[-8rem] h-72 w-72 rounded-full bg-sky-500/25 blur-3xl" />
          <div className="absolute left-1/2 top-0 h-px w-2/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-teal-300/70 to-transparent" />
        </div>
        <div className="relative mx-auto flex w-full max-w-[1600px] flex-wrap items-center gap-3">
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 via-sky-500 to-indigo-500 text-base font-black shadow-xl shadow-sky-900/40 ring-2 ring-white/25">
            {patient.fullName.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?'}
            <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-slate-900 bg-emerald-400" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.22em] text-teal-200 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Patient Portal
            </p>
            <h1 className="mt-0.5 truncate text-lg font-black tracking-tight sm:text-xl">
              {greeting()}, {patient.fullName.split(' ')[0]}!
            </h1>
            <p className="text-[11px] text-slate-300">
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {patient.mobileNo}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                {stats.upcoming} upcoming
              </span>
              <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                {stats.pending(stats.diagnostics) + stats.pending(stats.nursing)} pending
              </span>
              <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                Profile {profileComplete}%
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-white shadow-lg backdrop-blur transition hover:bg-white/20 active:scale-95 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Body — sidebar nav + full-width content */}
      <div className="mx-auto flex w-full max-w-[1600px] items-start gap-3 px-3 py-3 sm:px-4">
        {/* Sidebar (desktop) */}
        <aside className="sticky top-3 hidden w-60 shrink-0 flex-col gap-0.5 rounded-2xl border border-slate-200/70 bg-white/90 p-2 shadow-[0_8px_30px_-12px_rgba(2,132,199,0.25)] backdrop-blur lg:flex">
          {/* Profile mini card */}
          <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-teal-600 via-sky-600 to-indigo-600 p-2.5 text-white shadow-lg shadow-sky-600/20">
            <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/15 blur-xl" />
            <div className="relative flex items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20 text-xs font-black ring-1 ring-white/40 backdrop-blur">
                {patient.fullName.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?'}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-black leading-tight">{patient.fullName}</p>
                <p className="text-[10px] font-medium text-white/75">{patient.mobileNo}</p>
              </div>
            </div>
            <div className="relative mt-2">
              <div className="mb-1 flex justify-between text-[9px] font-black uppercase tracking-wider text-white/75">
                <span>Profile</span><span>{profileComplete}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/25">
                <div className="h-full rounded-full bg-white transition-all duration-500" style={{ width: `${profileComplete}%` }} />
              </div>
            </div>
          </div>
          {[
            { title: 'Overview', keys: ['overview'] as TabKey[] },
            { title: 'Care', keys: ['appointments', 'prescriptions', 'diagnostic', 'book-visit'] as TabKey[] },
            { title: 'Services', keys: ['packages', 'care-packages', 'nursing', 'ambulance', 'cards'] as TabKey[] },
            { title: 'Account', keys: ['profile'] as TabKey[] },
          ].map((section) => (
            <div key={section.title}>
              <p className="px-2 pb-0.5 pt-2 text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">
                {section.title}
              </p>
              {section.keys.map((key) => {
                const t = TABS.find((x) => x.key === key)!
                const active = activeTab === t.key
                return (
                  <button
                    key={t.key}
                    onClick={() => switchTab(t.key)}
                    className={`group flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-black transition-all active:scale-[0.98] ${
                      active
                        ? `bg-gradient-to-r ${t.accent} text-white shadow-md`
                        : 'text-slate-500 hover:translate-x-0.5 hover:bg-slate-100 hover:text-slate-800'
                    }`}
                  >
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:shadow-sm'
                    }`}>
                      <t.icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{t.label}</span>
                    {active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/90" />}
                  </button>
                )
              })}
            </div>
          ))}
          <div className="mt-2 rounded-xl border border-teal-100 bg-gradient-to-br from-teal-50 to-sky-50 p-2.5">
            <p className="text-[11px] font-black text-teal-900">Need help?</p>
            <p className="text-[10px] font-bold text-teal-700">📞 1800-309-0895</p>
          </div>
          <div className="mt-2 flex gap-1.5">
            <button
              onClick={() => void loadDashboard()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-100 active:scale-95"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${dashboardLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => void logout()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-red-500 to-rose-500 px-2 py-2 text-[11px] font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </aside>
        {/* Content */}
        <div className="min-w-0 flex-1">
          {/* Current section chip (mobile only — nav lives in the hamburger drawer) */}
          <div className="mb-3 flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200/70 bg-white/90 px-3 py-2 text-xs font-black text-slate-700 shadow-sm backdrop-blur transition active:scale-95"
            >
              <Menu className="h-4 w-4" />
              {TABS.find((t) => t.key === activeTab)?.label ?? 'Menu'}
            </button>
          </div>
          {renderTabContent()}
          <p className="mt-6 text-center text-[11px] text-slate-400">
            Need help? Contact the hospital front desk.
          </p>
        </div>
      </div>

      {/* Mobile hamburger drawer */}
      <div className={`fixed inset-0 z-50 lg:hidden ${navOpen ? '' : 'pointer-events-none'}`} aria-hidden={!navOpen}>
        {/* Backdrop */}
        <div
          onClick={() => setNavOpen(false)}
          className={`absolute inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity duration-200 ${navOpen ? 'opacity-100' : 'opacity-0'}`}
        />
        {/* Panel */}
        <aside
          className={`absolute left-0 top-0 flex h-full w-72 max-w-[85vw] flex-col gap-0.5 overflow-y-auto bg-white/95 p-2 shadow-2xl backdrop-blur transition-transform duration-200 ${navOpen ? 'translate-x-0' : '-translate-x-full'}`}
          role="dialog"
          aria-label="Patient navigation"
        >
          <div className="flex items-center justify-between px-1 py-1">
            <p className="px-1 text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
              Patient Portal
            </p>
            <button
              type="button"
              onClick={() => setNavOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 shadow-sm transition hover:bg-slate-50 active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {/* Profile mini card */}
          <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-teal-600 via-sky-600 to-indigo-600 p-2.5 text-white shadow-lg shadow-sky-600/20">
            <div className="relative flex items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20 text-xs font-black ring-1 ring-white/40 backdrop-blur">
                {patient.fullName.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?'}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-black leading-tight">{patient.fullName}</p>
                <p className="text-[10px] font-medium text-white/75">{patient.mobileNo}</p>
              </div>
            </div>
          </div>
          {[
            { title: 'Overview', keys: ['overview'] as TabKey[] },
            { title: 'Care', keys: ['appointments', 'prescriptions', 'diagnostic', 'book-visit'] as TabKey[] },
            { title: 'Services', keys: ['packages', 'care-packages', 'nursing', 'ambulance', 'cards'] as TabKey[] },
            { title: 'Account', keys: ['profile'] as TabKey[] },
          ].map((section) => (
            <div key={section.title}>
              <p className="px-2 pb-0.5 pt-2 text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">
                {section.title}
              </p>
              {section.keys.map((key) => {
                const t = TABS.find((x) => x.key === key)!
                const active = activeTab === t.key
                return (
                  <button
                    key={t.key}
                    onClick={() => switchTab(t.key)}
                    className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs font-black transition-all active:scale-[0.98] ${
                      active
                        ? `bg-gradient-to-r ${t.accent} text-white shadow-md`
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                    }`}
                  >
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}>
                      <t.icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{t.label}</span>
                    {active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/90" />}
                  </button>
                )
              })}
            </div>
          ))}
          <div className="mt-2 rounded-xl border border-teal-100 bg-gradient-to-br from-teal-50 to-sky-50 p-2.5">
            <p className="text-[11px] font-black text-teal-900">Need help?</p>
            <p className="text-[10px] font-bold text-teal-700">📞 1800-309-0895</p>
          </div>
          <div className="mt-2 flex gap-1.5">
            <button
              onClick={() => void loadDashboard()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-100 active:scale-95"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${dashboardLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => void logout()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-red-500 to-rose-500 px-2 py-2 text-[11px] font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </aside>
      </div>
    </div>
  )
}
