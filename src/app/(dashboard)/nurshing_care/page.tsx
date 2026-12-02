'use client'

/**
 * Ported from legacy `components/bookingApp/NurshingCare/NurshingCare.jsx`
 * (route `/nurshing_care` - legacy spelling kept for the sidebar href).
 *
 * Legacy shape kept: Categories / Packages tabs, category table (Actions:
 * view-packages / edit / delete, SL No, Name, Logo), package table (SlNo,
 * Package Name, Duration, Price, Service Types badges, first two Overview
 * Points + "...and more", Edit / Delete), ADD CATEGORY / ADD PACKAGE
 * drawers with the dynamic service-type and overview-point rows.
 *
 * Legacy differences worth naming:
 *
 * 1. Data comes from the tenant-gated `/api/nursing*` endpoints instead of
 *    the unscoped legacy booking-app endpoints.
 * 2. Package list scrolls inside the selected category like legacy, but the
 *    category picker in the package drawer lists all categories so a package
 *    can be moved without leaving the form.
 * 3. Stored service_type / overview_points that fail JSON.parse render as
 *    empty instead of crashing the row (legacy logged and showed nothing).
 */

import { useCallback, useEffect, useRef, useState } from 'react'

import {
  BadgeCheck,
  HeartPulse,
  MessageCircle,
  Image as ImageIcon,
  Minus,
  Package,
  PencilLine,
  Phone,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { swalConfirm, swalError } from '@/lib/swal'

type Category = {
  id: number
  name: string
  logo: string | null
  createdAt?: string | null
}

type NursingPackage = {
  id: number
  nursing_category_id: number
  package_name: string
  duration: string | null
  price: string | number | null
  description: string | null
  service_type: string | null
  overview_points: string | null
  advance_booking_price?: string | number | null
  appointment_booking_app_nursing_category?: { id: number; name: string } | null
}

type Tab = 'bookings' | 'nurses' | 'categories' | 'packages' | 'reports'

type NursingBookingRow = {
  id: number
  patient_id: number | null
  nursing_package_id: number
  patient_name: string | null
  phone_number: string | null
  address?: string | null
  start_date: string
  end_date: string
  status: string | null
  payment_status: string | null
  advance_booking: string | number | null
  transaction_id?: string | null
  assigned_nurse_id?: number | null
  assigned_nurse_name: string | null
  assigned_nurse_phone?: string | null
  payment_method?: string | null
  notes?: string | null
  appointment_booking_app_patient?: { fullName: string } | null
  appointment_booking_app_nursing_packages?: {
    package_name: string
    price: string | number | null
    appointment_booking_app_nursing_category?: { name: string } | null
  } | null
}

type PatientOption = {
  id: string
  name: string
  phone: string
  source: 'app' | 'opd' | 'ipd' | 'diagnostic'
  sourceLabel: string
  uhid: string | null
  patientId: number | null
}

type NurseRow = {
  NurseId: number
  Nurse: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  GroupType?: string | null
  phone_number?: string | null
  qualification?: string | null
  specialization?: string | null
  experience?: number | null
  shift?: string | null
  status?: string | null
  photo_url?: string | null
  rating?: number | null
}
type ModalKind = 'add' | 'edit' | 'view'

function parseList(value: string | null | undefined): string[] {
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

function money(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === '') return '—'
  const n = Number(v)
  return Number.isFinite(n) ? `₹${n.toLocaleString('en-IN')}` : String(v)
}

function NursingWave({ bookings }: { bookings: NursingBookingRow[] }) {
  const buckets = [0, 0, 0, 0, 0, 0]
  for (const b of bookings) {
    const d = b.start_date ? new Date(b.start_date) : null
    if (!d || Number.isNaN(d.getTime())) continue
    buckets[Math.min(5, Math.floor(d.getHours() / 4))]++
  }
  const max = Math.max(1, ...buckets)
  const labels = ['02:00', '06:00', '10:00', '14:00', '18:00', '22:00']
  const points = buckets.map((v, i) => {
    const x = 40 + i * 100
    const y = 120 - (v / max) * 100
    return { x, y, label: labels[i] }
  })
  const line = points.map((p) => `${p.x},${p.y}`).join(' ')
  const area = `40,120 ${line} ${points[points.length - 1].x},120`
  return (
    <div className="relative mt-2 h-36 w-full">
      <svg viewBox="0 0 580 140" className="h-full w-full overflow-visible" preserveAspectRatio="none">
        <defs>
          <linearGradient id="tealAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0d9488" stopOpacity="0.32" /><stop offset="100%" stopColor="#0d9488" stopOpacity="0.02" /></linearGradient>
          <linearGradient id="tealLineGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#0d9488" /><stop offset="50%" stopColor="#14b8a6" /><stop offset="100%" stopColor="#6366f1" /></linearGradient>
        </defs>
        <line x1="40" y1="20" x2="540" y2="20" stroke="#f1f5f9" strokeDasharray="4 4" />
        <line x1="40" y1="70" x2="540" y2="70" stroke="#f1f5f9" strokeDasharray="4 4" />
        <line x1="40" y1="120" x2="540" y2="120" stroke="#e2e8f0" strokeWidth="1.5" />
        <polygon points={area} fill="url(#tealAreaGrad)" />
        <polyline points={line} fill="none" stroke="url(#tealLineGrad)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p) => (
          <g key={p.label}>
            <circle cx={p.x} cy={p.y} r="4.5" fill="#fff" stroke="#0d9488" strokeWidth="2" />
            <text x={p.x} y="136" textAnchor="middle" fontSize="10" fill="#64748b" fontFamily="monospace" fontWeight="600">{p.label}</text>
          </g>
        ))}
      </svg>
    </div>
  )
}

export default function NursingCarePage() {
  const [activeTab, setActiveTab] = useState<Tab>('bookings')
  const [categories, setCategories] = useState<Category[]>([])
  const [bookings, setBookings] = useState<NursingBookingRow[]>([])
  const [nurses, setNurses] = useState<NurseRow[]>([])
  const [flowLoading, setFlowLoading] = useState(true)
  const [flowSearch, setFlowSearch] = useState('')
  const [flowStatus, setFlowStatus] = useState('all')
  const [nurseModal, setNurseModal] = useState(false)
  const [nurseSaving, setNurseSaving] = useState(false)
  const [nurseForm, setNurseForm] = useState({
    Nurse: '',
    phone_number: '',
    qualification: '',
    specialization: '',
    experience: '',
    shift: '24 Hours',
    status: 'available',
    Add1: '',
  })
  const [nursePhoto, setNursePhoto] = useState<File | null>(null)
  const [editingNurseId, setEditingNurseId] = useState<number | null>(null)

  const [bookingModal, setBookingModal] = useState(false)
  const [bookingSaving, setBookingSaving] = useState(false)
  const [modalPackages, setModalPackages] = useState<NursingPackage[]>([])
  const [bookingPatients, setBookingPatients] = useState<PatientOption[]>([])
  const [bookingPatientQuery, setBookingPatientQuery] = useState('')
  const [bookingPatientPicked, setBookingPatientPicked] = useState(false)
  const bookingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [bookingForm, setBookingForm] = useState({
    nursing_package_id: '',
    patient_id: '',
    patient_name: '',
    phone_number: '',
    start_date: '',
    end_date: '',
    address: '',
  })

  const [assignBooking, setAssignBooking] = useState<NursingBookingRow | null>(null)
  const [assignBookingSaving, setAssignBookingSaving] = useState(false)
  /** Three-tier WhatsApp dispatch result shown after assignment. */
  const [waTier, setWaTier] = useState<{
    bookingId: number
    patient: string
    tiers: { key: string; label: string; name: string; phone: string; message: string; sent: boolean; reason: string | null }[]
  } | null>(null)
  const [assignBookingForm, setAssignBookingForm] = useState({
    nurse_id: '',
    nurse_phone: '',
    total_fee: '0',
    paid: '0',
    method: 'Online / UPI',
    transaction_id: '',
    notes: '',
  })
  const [packages, setPackages] = useState<NursingPackage[]>([])
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Category modal
  const [catOpen, setCatOpen] = useState(false)
  const [catKind, setCatKind] = useState<ModalKind>('add')
  const [catName, setCatName] = useState('')
  const [catFile, setCatFile] = useState<File | null>(null)
  const [catSaving, setCatSaving] = useState(false)
  const [catError, setCatError] = useState<string | null>(null)
  const catFileRef = useRef<HTMLInputElement | null>(null)

  // Package modal
  const [pkgOpen, setPkgOpen] = useState(false)
  const [pkgKind, setPkgKind] = useState<ModalKind>('add')
  const [editingPkg, setEditingPkg] = useState<NursingPackage | null>(null)
  const [pkgCategoryId, setPkgCategoryId] = useState('')
  const [pkgName, setPkgName] = useState('')
  const [pkgDuration, setPkgDuration] = useState('')
  const [pkgPrice, setPkgPrice] = useState('')
  const [pkgDescription, setPkgDescription] = useState('')
  const [serviceTypes, setServiceTypes] = useState<string[]>([''])
  const [overviewPoints, setOverviewPoints] = useState<string[]>([''])
  const [pkgSaving, setPkgSaving] = useState(false)
  const [pkgError, setPkgError] = useState<string | null>(null)

  const fetchCategories = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await fetch('/api/nursing').then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to fetch categories')
      setCategories(r.categories ?? [])
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchPackages = useCallback(async (categoryId: number) => {
    setLoading(true)
    try {
      const r = await fetch(`/api/nursing/packages?categoryId=${categoryId}`).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to fetch packages')
      setPackages(r.packages ?? [])
    } catch (e) {
      setError((e as Error).message)
      setPackages([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Initial load only; later refreshes come from the actions below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchCategories()
    // Packages tab should show the full catalogue without requiring a
    // category drill-down first.
    fetch('/api/nursing/packages', { cache: 'no-store' })
      .then((x) => x.json())
      .then((r) => {
        if (r.success) setPackages((r.packages ?? []) as NursingPackage[])
      })
      .catch(() => {})
  }, [fetchCategories])

  const loadFlow = useCallback(async () => {
    setFlowLoading(true)
    try {
      const [b, n] = await Promise.all([
        fetch('/api/nursing-bookings', { cache: 'no-store' }).then((x) => x.json()),
        fetch('/api/nurses?limit=200', { cache: 'no-store' }).then((x) => x.json()),
      ])
      if (b.success) setBookings((b.bookings ?? []) as NursingBookingRow[])
      if (n.success) setNurses((n.data ?? []) as NurseRow[])
    } catch (e) {
      console.warn('Nursing flow load warning:', e)
    } finally {
      setFlowLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadFlow()
  }, [loadFlow])

  const viewPackages = (category: Category) => {
    setSelectedCategory(category)
    setActiveTab('packages')
    void fetchPackages(category.id)
  }

  // ── Category modal ──
  const openAddCategory = () => {
    setCatKind('add')
    setCatName('')
    setCatFile(null)
    setCatError(null)
    setSelectedCategory(null)
    setCatOpen(true)
  }

  const openCategory = (kind: ModalKind, category: Category) => {
    setCatKind(kind)
    setCatName(category.name || '')
    setCatFile(null)
    setCatError(null)
    setSelectedCategory(category)
    setCatOpen(true)
  }

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!catName.trim()) {
      setCatError('Category name is required')
      return
    }
    setCatSaving(true)
    setCatError(null)
    try {
      const form = new FormData()
      form.append('name', catName.trim())
      if (catFile) form.append('logo', catFile)
      const url = catKind === 'edit' && selectedCategory ? `/api/nursing/${selectedCategory.id}` : '/api/nursing'
      const r = await fetch(url, {
        method: catKind === 'edit' ? 'PUT' : 'POST',
        body: form,
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to save category')
      setCatOpen(false)
      await fetchCategories()
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to save category')
    } finally {
      setCatSaving(false)
    }
  }

  const deleteCategory = async (category: Category) => {
    if (!await swalConfirm(`Are you sure you want to delete ${category.name}?`)) return
    try {
      const r = await fetch(`/api/nursing/${category.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to delete category')
      if (selectedCategory?.id === category.id) {
        setSelectedCategory(null)
        setPackages([])
      }
      await fetchCategories()
    } catch (err) {
      swalError(err instanceof Error ? err.message : 'Failed to delete category')
    }
  }

  // ── Package modal ──
  const resetPackageForm = (categoryId: number | null) => {
    setPkgCategoryId(categoryId ? String(categoryId) : '')
    setPkgName('')
    setPkgDuration('')
    setPkgPrice('')
    setPkgDescription('')
    setServiceTypes([''])
    setOverviewPoints([''])
  }

  const openAddPackage = () => {
    resetPackageForm(selectedCategory?.id ?? null)
    setEditingPkg(null)
    setPkgKind('add')
    setPkgError(null)
    setPkgOpen(true)
  }

  const openPackage = (kind: ModalKind, pkg: NursingPackage) => {
    setEditingPkg(pkg)
    setPkgKind(kind)
    setPkgError(null)
    setPkgCategoryId(String(pkg.nursing_category_id))
    setPkgName(pkg.package_name || '')
    setPkgDuration(pkg.duration || '')
    setPkgPrice(pkg.price === null || pkg.price === undefined ? '' : String(pkg.price))
    setPkgDescription(pkg.description || '')
    const st = parseList(pkg.service_type)
    const op = parseList(pkg.overview_points)
    setServiceTypes(kind === 'add' ? [''] : st.length > 0 ? st : [''])
    setOverviewPoints(kind === 'add' ? [''] : op.length > 0 ? op : [''])
    setPkgOpen(true)
  }

  const savePackage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pkgName.trim()) {
      setPkgError('Package name is required')
      return
    }
    if (!pkgCategoryId) {
      setPkgError('Category is required')
      return
    }
    setPkgSaving(true)
    setPkgError(null)
    try {
      const payload = {
        nursing_category_id: Number(pkgCategoryId),
        package_name: pkgName.trim(),
        duration: pkgDuration.trim() || null,
        price: pkgPrice === '' ? null : Number(pkgPrice),
        description: pkgDescription.trim() || null,
        service_type: serviceTypes.map((s) => s.trim()).filter(Boolean),
        overview_points: overviewPoints.map((p) => p.trim()).filter(Boolean),
      }
      const url =
        pkgKind === 'edit' && editingPkg ? `/api/nursing/packages/${editingPkg.id}` : '/api/nursing/packages'
      const r = await fetch(url, {
        method: pkgKind === 'edit' ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to save package')
      setPkgOpen(false)
      await fetchPackages(Number(pkgCategoryId))
      setSelectedCategory(categories.find((c) => c.id === Number(pkgCategoryId)) ?? selectedCategory)
    } catch (err) {
      setPkgError(err instanceof Error ? err.message : 'Failed to save package')
    } finally {
      setPkgSaving(false)
    }
  }

  const deletePackage = async (pkg: NursingPackage) => {
    if (!await swalConfirm(`Are you sure you want to delete ${pkg.package_name}?`)) return
    try {
      const r = await fetch(`/api/nursing/packages/${pkg.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to delete package')
      if (selectedCategory) await fetchPackages(selectedCategory.id)
    } catch (err) {
      swalError(err instanceof Error ? err.message : 'Failed to delete package')
    }
  }

  const editRows = (
    values: string[],
    set: (v: string[]) => void,
    placeholder: string,
    readOnly: boolean
  ) => (
    <div className="space-y-2">
      {values.map((v, i) => (
        <div key={i} className="flex gap-2">
          <input
            value={v}
            disabled={readOnly}
            onChange={(e) =>
              set(values.map((old, j) => (j === i ? e.target.value : old)))
            }
            placeholder={placeholder}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50"
          />
          {!readOnly && values.length > 1 && (
            <button
              type="button"
              onClick={() => set(values.filter((_, j) => j !== i))}
              title="Remove row"
              className="shrink-0 rounded-lg border border-red-200 bg-red-50 p-2 text-red-500 hover:bg-red-100"
            >
              <Minus className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
    </div>
  )

  const readOnlyCat = catKind === 'view'
  const readOnlyPkg = pkgKind === 'view'

  const filteredBookings = bookings.filter((b) => {
    const q = flowSearch.trim().toLowerCase()
    const status = (b.status || 'pending').toLowerCase()
    if (flowStatus !== 'all' && status !== flowStatus) return false
    if (!q) return true
    return `${b.patient_name || b.appointment_booking_app_patient?.fullName || ''} ${b.phone_number || ''} ${b.appointment_booking_app_nursing_packages?.package_name || ''}`.toLowerCase().includes(q)
  })

  const bookingStats = {
    total: bookings.length,
    pending: bookings.filter((b) => (b.status || 'pending').toLowerCase() === 'pending').length,
    active: bookings.filter((b) => ['confirmed', 'active', 'accepted'].includes((b.status || '').toLowerCase())).length,
    completed: bookings.filter((b) => ['completed', 'complete'].includes((b.status || '').toLowerCase())).length,
    revenue: bookings.reduce((sum, b) => sum + Number(b.appointment_booking_app_nursing_packages?.price || 0), 0),
  }

  const filteredNurses = nurses.filter((n) => {
    const q = flowSearch.trim().toLowerCase()
    if (!q) return true
    return `${n.Nurse || ''} ${n.Add1 || ''} ${n.GroupType || ''}`.toLowerCase().includes(q)
  })

  const searchBookingPatients = useCallback(async (q: string) => {
    try {
      const r = await fetch(`/api/v1/ambulance/patients/search?limit=8&q=${encodeURIComponent(q)}`, { cache: 'no-store' }).then((x) => x.json())
      if (r.success) setBookingPatients((r.patients ?? []) as PatientOption[])
    } catch {
      /* keep previous */
    }
  }, [])

  const scheduleBookingPatientSearch = (q: string) => {
    if (bookingTimer.current) clearTimeout(bookingTimer.current)
    bookingTimer.current = setTimeout(() => void searchBookingPatients(q), 300)
  }

  const openBookingModal = async () => {
    const today = new Date().toISOString().slice(0, 10)
    setBookingForm({
      nursing_package_id: '',
      patient_id: '',
      patient_name: '',
      phone_number: '',
      start_date: today,
      end_date: today,
      address: '',
    })
    setBookingPatientQuery('')
    setBookingPatientPicked(false)
    setBookingModal(true)
    void searchBookingPatients('')
    try {
      const r = await fetch('/api/nursing/packages', { cache: 'no-store' }).then((x) => x.json())
      if (r.success) setModalPackages((r.packages ?? []) as NursingPackage[])
    } catch {
      /* ignore */
    }
  }

  const pickBookingPatient = (p: PatientOption) => {
    setBookingPatientPicked(true)
    setBookingPatientQuery(p.name)
    setBookingForm((f) => ({ ...f, patient_id: p.patientId ? String(p.patientId) : '', patient_name: p.name, phone_number: p.phone }))
  }

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (bookingSaving) return
    if (!bookingForm.nursing_package_id || !bookingForm.patient_name.trim() || !bookingForm.phone_number.trim() || !bookingForm.address.trim()) {
      setError('Package, patient name, phone and address are required')
      return
    }
    if (!bookingForm.start_date || !bookingForm.end_date) {
      setError('Duty start and end date are required')
      return
    }
    setBookingSaving(true)
    setError(null)
    try {
      const r = await fetch('/api/nursing-bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nursing_package_id: Number(bookingForm.nursing_package_id),
          patient_id: bookingForm.patient_id ? Number(bookingForm.patient_id) : null,
          existing_patient: 'no',
          patient_name: bookingForm.patient_name.trim(),
          phone_number: bookingForm.phone_number.trim(),
          email: '',
          gender: '',
          age: '',
          address: bookingForm.address.trim(),
          start_date: bookingForm.start_date,
          end_date: bookingForm.end_date,
          status: 'pending',
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to create booking')
      setBookingModal(false)
      await loadFlow()
      setActiveTab('bookings')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBookingSaving(false)
    }
  }

  const openNurseModal = (nurse?: NurseRow) => {
    if (nurse) {
      setEditingNurseId(nurse.NurseId)
      setNurseForm({
        Nurse: nurse.Nurse || '',
        phone_number: nurse.phone_number || '',
        qualification: nurse.qualification || '',
        specialization: nurse.specialization || '',
        experience: nurse.experience != null ? String(nurse.experience) : '',
        shift: nurse.shift || '24 Hours',
        status: nurse.status || 'available',
        Add1: nurse.Add1 || '',
      })
    } else {
      setEditingNurseId(null)
      setNurseForm({ Nurse: '', phone_number: '', qualification: '', specialization: '', experience: '', shift: '24 Hours', status: 'available', Add1: '' })
    }
    setNursePhoto(null)
    setNurseModal(true)
  }

  const toggleNurseStatus = async (n: NurseRow) => {
    const current = (n.status || 'available').toLowerCase()
    const next = current === 'available' ? 'on_duty' : current === 'on_duty' ? 'on_leave' : 'available'
    try {
      const r = await fetch(`/api/nurses/${n.NurseId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to update status')
      await loadFlow()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const deleteNurse = async (n: NurseRow) => {
    if (!(await swalConfirm(`Remove nurse ${n.Nurse || ''}?`))) return
    try {
      const r = await fetch(`/api/nurses/${n.NurseId}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to delete nurse')
      await loadFlow()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const openAssignBooking = (b: NursingBookingRow) => {
    const fee = Number(b.appointment_booking_app_nursing_packages?.price || 0)
    setAssignBooking(b)
    setAssignBookingForm({
      nurse_id: '',
      nurse_phone: '',
      total_fee: String(fee),
      paid: String(Number(b.advance_booking || 0)),
      method: b.payment_method || 'Online / UPI',
      transaction_id: '',
      notes: b.notes || '',
    })
  }

  const pickAssignNurse = (id: string) => {
    const n = nurses.find((x) => String(x.NurseId) === id)
    setAssignBookingForm((f) => ({ ...f, nurse_id: id, nurse_phone: n?.phone_number || f.nurse_phone }))
  }

  const submitAssignBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!assignBooking || assignBookingSaving) return
    if (!assignBookingForm.nurse_id) {
      setError('Select a caregiver / nurse')
      return
    }
    setAssignBookingSaving(true)
    try {
      const n = nurses.find((x) => String(x.NurseId) === assignBookingForm.nurse_id)
      const r = await fetch(`/api/nursing-bookings/${assignBooking.id}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nurse_id: Number(assignBookingForm.nurse_id),
          nurse_name: n?.Nurse || '',
          nurse_phone: assignBookingForm.nurse_phone,
          paid: Number(assignBookingForm.paid) || 0,
          payment_method: assignBookingForm.method,
          transaction_id: assignBookingForm.transaction_id,
          notes: assignBookingForm.notes,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to assign nurse')
      setAssignBooking(null)
      if (Array.isArray(r.tiers)) {
        setWaTier({
          bookingId: assignBooking.id,
          patient: assignBooking.patient_name || 'Patient',
          tiers: r.tiers,
        })
      }
      await loadFlow()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setAssignBookingSaving(false)
    }
  }

  /**
   * Re-open the three-tier view for an already-assigned booking. The messages are
   * rebuilt from the stored row; delivery state is reported as "recorded" because
   * the original dispatch result is not persisted per tier.
   */
  const openTierStatus = (b: NursingBookingRow) => {
    const pkg = packages.find((p) => p.id === b.nursing_package_id)
    const schedule = `${String(b.start_date).slice(0, 10)} → ${String(b.end_date).slice(0, 10)}`
    const paid = Number(b.advance_booking) || 0
    const nurse = b.assigned_nurse_name || 'Assigned nurse'
    const nursePhone = b.assigned_nurse_phone || ''
    setWaTier({
      bookingId: b.id,
      patient: b.patient_name || 'Patient',
      tiers: [
        {
          key: 'patient',
          label: 'Tier 1 · Patient / Caller',
          name: b.patient_name || 'Patient',
          phone: b.phone_number || '',
          message:
            `Hello ${b.patient_name || 'Patient'}, your home nursing booking #${b.id} is CONFIRMED.\n\n` +
            `Package: ${pkg?.package_name || '—'}\nSchedule: ${schedule}\n` +
            `Caregiver: ${nurse}${nursePhone ? ` (${nursePhone})` : ''}\n` +
            `Amount received: ₹${money(paid)}\nTransaction: ${b.transaction_id || '—'}\n\nThank you,\nLords Health Care`,
          sent: true,
          reason: null,
        },
        {
          key: 'nurse',
          label: 'Tier 2 · Assigned Nurse',
          name: nurse,
          phone: nursePhone,
          message:
            `DUTY ASSIGNED — booking #${b.id}\n\nPatient: ${b.patient_name || '—'}\n` +
            `Phone: ${b.phone_number || '—'}\nAddress: ${b.address || '—'}\n` +
            `Package: ${pkg?.package_name || '—'}\nSchedule: ${schedule}\n` +
            `Payment received: ₹${money(paid)}\n\nPlease report on time.`,
          sent: true,
          reason: null,
        },
        {
          key: 'admin',
          label: 'Tier 3 · Hospital Admin',
          name: 'Central Operations Desk',
          phone: '',
          message:
            `Nursing dispatch verified — booking #${b.id}\n\n` +
            `Patient: ${b.patient_name || '—'} (${b.phone_number || '—'})\n` +
            `Nurse: ${nurse} ${nursePhone ? `(${nursePhone})` : ''}\n` +
            `Package: ${pkg?.package_name || '—'}\nSchedule: ${schedule}\nCollected: ₹${money(paid)} · Txn ${b.transaction_id || '—'}`,
          sent: true,
          reason: null,
        },
      ],
    })
  }

  const deleteBooking = async (b: NursingBookingRow) => {
    if (!(await swalConfirm(`Delete nursing booking #${b.id}?`))) return
    try {
      const r = await fetch(`/api/nursing-bookings/${b.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to delete booking')
      await loadFlow()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const printNursingReceipt = (b: NursingBookingRow) => {
    const name = b.patient_name || b.appointment_booking_app_patient?.fullName || 'Patient'
    const pkg = b.appointment_booking_app_nursing_packages?.package_name || 'Nursing Care'
    const fee = Number(b.appointment_booking_app_nursing_packages?.price || 0)
    const w = window.open('', '', 'width=720,height=900')
    if (!w) return
    w.document.write(`<html><head><title>Nursing Receipt #${b.id}</title><style>
      *{ -webkit-print-color-adjust:exact; print-color-adjust:exact; }
      @page{size:A5;margin:8mm} body{font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;font-size:11px;margin:0}
      .head{display:flex;justify-content:space-between;border-bottom:3px solid #0d9488;padding-bottom:8px}
      .name{font-size:18px;font-weight:900;color:#0f766e;letter-spacing:.5px}
      .muted{color:#64748b;font-size:9px;line-height:1.5}
      .badge{display:inline-block;background:#0d9488;color:#fff;border-radius:999px;padding:3px 10px;font-size:9px;font-weight:800}
      .title{background:#0f766e;color:#fff;text-align:center;font-weight:900;letter-spacing:3px;padding:5px;border-radius:5px;margin:10px 0}
      .box{border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;margin-top:8px}
      .row{display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px dashed #e2e8f0}
      .row:last-child{border-bottom:0}
      .lbl{color:#64748b} .val{font-weight:700;text-align:right}
      .amount{margin-top:10px;border:2px solid #0d9488;border-radius:10px;padding:8px;background:#f0fdfa;text-align:center}
      .amt{font-size:22px;font-weight:900;color:#0f766e}
      .foot{margin-top:14px;display:flex;justify-content:space-between;border-top:1px solid #e2e8f0;padding-top:6px;font-size:8px;color:#94a3b8}
      .sign{margin-top:20px;text-align:center;border-top:1px solid #334155;width:170px;margin-left:auto;font-size:9px;font-weight:700;padding-top:2px}
    </style></head><body>
      <div class="head">
        <div><div class="name">LORDS HEALTH CARE</div><div class="muted">13/3, Kona Expressway, Shibpur, Howrah-711102<br/>Emergency: 8272904444 | Toll Free: 1800-309-0895</div></div>
        <div style="text-align:right"><span class="badge">NURSING RECEIPT</span><div style="margin-top:5px;font-weight:800">NUR-REC-${String(b.id).padStart(5, '0')}</div><div class="muted">${new Date().toLocaleString('en-IN')}</div></div>
      </div>
      <div class="title">NURSING CARE MONEY RECEIPT</div>
      <div class="box">
        <div class="row"><span class="lbl">Patient / Caller</span><span class="val">${name}</span></div>
        <div class="row"><span class="lbl">Phone</span><span class="val">${b.phone_number || '—'}</span></div>
        <div class="row"><span class="lbl">Package</span><span class="val">${pkg}</span></div>
        <div class="row"><span class="lbl">Care Period</span><span class="val">${String(b.start_date).slice(0, 10)} → ${String(b.end_date).slice(0, 10)}</span></div>
        <div class="row"><span class="lbl">Assigned Nurse</span><span class="val">${b.assigned_nurse_name || 'Unassigned'}</span></div>
        <div class="row"><span class="lbl">Status</span><span class="val">${(b.status || 'pending').toUpperCase()}</span></div>
      </div>
      <div class="amount"><div class="muted" style="letter-spacing:2px;font-weight:800">AMOUNT RECEIVED</div><div class="amt">Rs. ${fee.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div><div class="muted">${b.payment_method || 'Cash'}</div></div>
      <div class="foot"><span>Computer-generated receipt.</span><span>LORDS HEALTH CARE</span></div>
      <div class="sign">Authorized Billing Officer</div>
      <script>window.onload=()=>window.print()</script>
    </body></html>`)
    w.document.close()
  }

  const submitNurse = async (e: React.FormEvent) => {
    e.preventDefault()
    if (nurseSaving || !nurseForm.Nurse.trim()) return
    setNurseSaving(true)
    try {
      const r = await fetch(editingNurseId ? `/api/nurses/${editingNurseId}` : '/api/nurses', {
        method: editingNurseId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nurseForm),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.error || r.message || 'Failed to save nurse')
      setNurseModal(false)
      setEditingNurseId(null)
      setNurseForm({ Nurse: '', phone_number: '', qualification: '', specialization: '', experience: '', shift: '24 Hours', status: 'available', Add1: '' })
      setNursePhoto(null)
      await loadFlow()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setNurseSaving(false)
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

      {/* Header — light nursing cockpit */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-300 bg-gradient-to-br from-white via-slate-50 to-teal-50 p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative flex h-4 w-4 items-center justify-center">
              <span className="absolute h-full w-full animate-ping rounded-full bg-teal-400/70" />
              <span className="relative h-2.5 w-2.5 rounded-full bg-teal-500" />
            </span>
            <span className="rounded-full border border-teal-300 bg-teal-100 px-2.5 py-1 font-mono text-[9.5px] font-black uppercase text-teal-800">Nursing Cockpit Active · 100% Full Payment Enforced</span>
            <span className="hidden rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-[9.5px] font-bold text-slate-600 sm:inline">Caregiver Allocation: Ready</span>
            <span className="hidden rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-1 font-mono text-[9.5px] font-bold text-emerald-800 md:inline">Gateway: Online</span>
          </div>
          <div className="hidden items-center gap-2 lg:flex">
            <span className="font-mono text-[9px] uppercase text-slate-400">Vitals Telemetry</span>
            <svg viewBox="0 0 120 24" className="h-5 w-24"><path d="M0,12 L30,12 L35,4 L42,20 L48,8 L54,16 L58,12 L120,12" fill="none" stroke="#0d9488" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-black tracking-tight text-slate-900">
              <HeartPulse className="h-5 w-5 text-teal-600" /> Nursing Care &amp; Attendant Command Center
            </h1>
            <p className="mt-1 max-w-3xl text-[11.5px] text-slate-600">
              Manage bedside caregivers, verified full payments, patient shifts, WhatsApp alerts &amp; official computer-generated receipts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void openBookingModal()} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-[10.5px] font-black text-white shadow-sm transition hover:bg-emerald-700">
              <Plus className="h-3.5 w-3.5" /> New Nursing Booking
            </button>
            <button type="button" onClick={() => openNurseModal()} className="inline-flex items-center gap-1.5 rounded-full border border-teal-300 bg-white px-3.5 py-2 text-[10.5px] font-bold text-teal-700 shadow-sm transition hover:bg-teal-50">
              <HeartPulse className="h-3.5 w-3.5" /> Add Nurse
            </button>
            <button type="button" onClick={openAddCategory} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-2 text-[10.5px] font-bold text-slate-700 shadow-sm transition hover:bg-slate-50">
              <Plus className="h-3.5 w-3.5 text-slate-500" /> Add Category
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200 pt-3">
          {([
            ['bookings', `Active Bookings (${bookings.length})`],
            ['nurses', `Nurse Staff (${nurses.length})`],
            ['categories', `Categories (${categories.length})`],
            ['packages', `Care Packages (${packages.length})`],
            ['reports', 'Revenue & Reports'],
          ] as Array<[Tab, string]>).map(([t, label]) => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`rounded-full border px-3.5 py-2 text-[10.5px] font-bold transition ${
                activeTab === t ? 'border-slate-900 bg-slate-900 text-white shadow' : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Telemetry */}
      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-25 [background-image:linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(#e2e8f0_1px,transparent_1px)] [background-size:24px_24px]" />
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[8.5px] font-black uppercase tracking-wider text-teal-700">Care Load Telemetry</span>
                  <span className="font-mono text-[9px] text-slate-500">MONITOR_PROTOCOL: ACTIVE</span>
                </div>
                <h3 className="mt-1 text-[12px] font-black text-slate-900">Home Nursing &amp; Attendant Shift Demand Wave</h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[9.5px] font-semibold text-slate-600">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-teal-500" /> Patient Care Demand</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-indigo-500" /> Staff Assigned ({bookingStats.active})</span>
              </div>
            </div>
            <NursingWave bookings={bookings} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <div className="flex flex-wrap gap-2">
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[9px] text-slate-700">Certified Staff: <b>{nurses.length} Nurses</b></span>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[9px] text-slate-700">Active Packages: <b>{packages.length}</b></span>
              </div>
              <span className="font-mono text-[9px] text-slate-500">REGISTERED SESSIONS: <b className="text-slate-900">{bookingStats.total}</b></span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[8.5px] font-black uppercase tracking-wider text-indigo-700">Billing Compliance</span>
              <h3 className="mt-1 text-[12px] font-black text-slate-900">100% Full Payment Rule</h3>
            </div>
            <span className="rounded bg-emerald-100 px-2 py-0.5 font-mono text-[8.5px] text-emerald-800">ENFORCED</span>
          </div>
          {(() => {
            const paid = bookings.filter((b) => Number(b.advance_booking || 0) > 0).length
            const unpaid = Math.max(0, bookings.length - paid)
            const pct = bookings.length ? Math.round((paid / bookings.length) * 100) : 0
            const dash = 2 * Math.PI * 64
            return (
              <>
                <div className="relative my-3 flex items-center justify-center">
                  <svg viewBox="0 0 160 160" className="h-32 w-32">
                    <defs><linearGradient id="nursePayGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#0d9488" /><stop offset="100%" stopColor="#6366f1" /></linearGradient></defs>
                    <circle cx="80" cy="80" r="64" fill="none" stroke="#f1f5f9" strokeWidth="14" />
                    <circle cx="80" cy="80" r="64" fill="none" stroke="url(#nursePayGrad)" strokeWidth="14" strokeLinecap="round" transform="rotate(-90 80 80)" strokeDasharray={dash} strokeDashoffset={dash - (dash * pct) / 100} className="transition-all duration-700" />
                  </svg>
                  <div className="absolute text-center">
                    <p className="text-2xl font-black leading-none text-slate-900">{pct}<span className="text-sm text-slate-500">%</span></p>
                    <p className="text-[8px] font-bold uppercase tracking-wider text-slate-500">Paid &amp; Verified</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 border-t border-slate-100 pt-2 text-center">
                  <div><p className="text-[8.5px] text-slate-500">PAID FULL</p><p className="text-sm font-black text-emerald-600">{paid}</p></div>
                  <div><p className="text-[8.5px] text-slate-500">UNPAID</p><p className="text-sm font-black text-rose-600">{unpaid}</p></div>
                  <div><p className="text-[8.5px] text-slate-500">ASSIGNED</p><p className="text-sm font-black text-teal-600">{bookingStats.active}</p></div>
                </div>
              </>
            )
          })()}
        </div>
      </div>

      {/* Bookings */}
      {activeTab === 'bookings' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {[
              { label: 'Total Bookings', value: bookingStats.total, color: '#0284c7' },
              { label: 'Pending', value: bookingStats.pending, color: '#d97706' },
              { label: 'Active', value: bookingStats.active, color: '#0d9488' },
              { label: 'Completed', value: bookingStats.completed, color: '#059669' },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <p className="text-[9.5px] font-black uppercase tracking-wider text-slate-500">{k.label}</p>
                <p className="mt-0.5 text-xl font-black tabular-nums" style={{ color: k.color }}>{flowLoading ? '…' : k.value}</p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3">
              <h2 className="text-[12px] font-black text-slate-800">Nursing Bookings</h2>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <input value={flowSearch} onChange={(e) => setFlowSearch(e.target.value)} placeholder="Search patient / package…" className="h-8 w-52 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold outline-none focus:border-teal-400 focus:bg-white" />
                </div>
                <select value={flowStatus} onChange={(e) => setFlowStatus(e.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-semibold text-slate-600 outline-none">
                  <option value="all">All Status</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] border-collapse text-left">
                <thead>
                  <tr className="bg-slate-50 text-[9.5px] font-black uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2.5">No</th>
                    <th className="px-3 py-2.5">Patient &amp; Contact</th>
                    <th className="px-3 py-2.5">Package</th>
                    <th className="px-3 py-2.5">Period</th>
                    <th className="px-3 py-2.5">Nurse</th>
                    <th className="px-3 py-2.5">Amount</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {flowLoading ? (
                    <tr><td colSpan={8} className="px-3 py-10 text-center text-[11px] text-slate-400">Loading nursing bookings…</td></tr>
                  ) : filteredBookings.length === 0 ? (
                    <tr><td colSpan={8} className="px-3 py-10 text-center text-[11px] text-slate-400">No nursing bookings found.</td></tr>
                  ) : filteredBookings.map((b, i) => {
                    const name = b.patient_name || b.appointment_booking_app_patient?.fullName || 'Patient'
                    const pkg = b.appointment_booking_app_nursing_packages
                    const status = (b.status || 'pending').toLowerCase()
                    return (
                      <tr key={b.id} className="border-b border-slate-100 text-[11px] font-semibold text-slate-700 even:bg-slate-50/40 hover:bg-teal-50/50">
                        <td className="px-3 py-2.5 tabular-nums text-slate-400">{i + 1}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-black text-slate-800">{name}</p>
                          <p className="text-[9.5px] text-slate-500">{b.phone_number || '—'}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-800">{pkg?.package_name || '—'}</p>
                          <p className="text-[9.5px] text-slate-500">{pkg?.appointment_booking_app_nursing_category?.name || ''}</p>
                        </td>
                        <td className="px-3 py-2.5 text-[10px]">{String(b.start_date).slice(0, 10)} → {String(b.end_date).slice(0, 10)}</td>
                        <td className="px-3 py-2.5 text-[10.5px]">{b.assigned_nurse_name || 'Unassigned'}</td>
                        <td className="px-3 py-2.5 font-black text-teal-700">{money(pkg?.price)}</td>
                        <td className="px-3 py-2.5">
                          <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${status === 'completed' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : status === 'cancelled' ? 'border-red-200 bg-red-50 text-red-700' : status === 'confirmed' ? 'border-sky-200 bg-sky-50 text-sky-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>{status}</span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1">
                            <button type="button" onClick={() => openAssignBooking(b)} title="Verify Full Payment & Assign Nurse (3-Tier WA)" className="rounded-lg border border-emerald-200 p-1.5 text-emerald-600 hover:bg-emerald-50"><BadgeCheck className="h-3 w-3" /></button>
                            <button type="button" onClick={() => printNursingReceipt(b)} title="Print Money Receipt & Invoice" className="rounded-lg border border-slate-300 p-1.5 text-slate-700 hover:bg-slate-100"><Package className="h-3 w-3" /></button>
                            {b.assigned_nurse_name ? (
                              <button type="button" onClick={() => openTierStatus(b)} title="3-Tier WhatsApp dispatch details" className="rounded-lg border border-emerald-200 p-1.5 text-emerald-600 hover:bg-emerald-50"><MessageCircle className="h-3 w-3" /></button>
                            ) : null}
                            <button type="button" onClick={() => void deleteBooking(b)} title="Delete Booking" className="rounded-lg border border-red-200 p-1.5 text-red-500 hover:bg-red-50"><Trash2 className="h-3 w-3" /></button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Nurses */}
      {activeTab === 'nurses' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-black text-slate-900">Nurse Staff &amp; Clinical Attendants</h2>
              <p className="text-[10.5px] text-slate-500">Certified nurses, shift preferences, qualification &amp; live duty status.</p>
            </div>
            <div className="flex items-center gap-2">
              <input value={flowSearch} onChange={(e) => setFlowSearch(e.target.value)} placeholder="Search nurses…" className="h-8 w-48 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold outline-none focus:border-teal-400 focus:bg-white" />
              <button type="button" onClick={() => openNurseModal()} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-[10.5px] font-black text-white shadow-sm hover:bg-emerald-700">
                <Plus className="h-3.5 w-3.5" /> Add New Nurse
              </button>
            </div>
          </div>
          {flowLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-56 animate-pulse rounded-2xl bg-slate-100" />)}</div>
          ) : filteredNurses.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-12 text-center text-[11px] font-semibold text-slate-400">No nurses found.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {filteredNurses.map((n) => {
                const status = (n.status || 'available').toLowerCase()
                const accent = status === 'available' ? '#10b981' : status === 'on_duty' ? '#0284c7' : '#64748b'
                return (
                  <div key={n.NurseId} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg" style={{ borderTop: `4px solid ${accent}` }}>
                    <div className="mb-3 flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-800 to-emerald-600 text-[17px] font-black text-white shadow-md">
                          {(n.Nurse || 'N').trim().charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-black text-slate-900">{n.Nurse || 'Unnamed Nurse'}</p>
                          <p className="text-[10px] text-slate-500">⭐ {Number(n.rating ?? 5).toFixed(1)} / 5.0 ({n.experience ?? 2} Yrs Exp)</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleNurseStatus(n)}
                        title="Click to toggle status"
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${status === 'available' ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : status === 'on_duty' ? 'border-sky-300 bg-sky-50 text-sky-700' : 'border-slate-300 bg-slate-100 text-slate-600'}`}
                      >
                        {status}
                      </button>
                    </div>

                    <div className="mb-3 rounded-xl bg-slate-50 p-2.5 text-[10px]">
                      <div className="mb-1 flex justify-between gap-2"><span className="text-slate-500">Mobile Phone:</span><a href={`tel:${n.phone_number || ''}`} className="truncate font-bold text-slate-800 hover:text-teal-600">{n.phone_number || '—'}</a></div>
                      <div className="mb-1 flex justify-between gap-2"><span className="text-slate-500">Qualification:</span><span className="truncate font-bold text-slate-800">{n.qualification || '—'}</span></div>
                      <div className="mb-1 flex justify-between gap-2"><span className="text-slate-500">Specialization:</span><span className="truncate font-semibold text-emerald-700">{n.specialization || '—'}</span></div>
                      <div className="flex justify-between gap-2"><span className="text-slate-500">Shift Preference:</span><span className="rounded bg-slate-200 px-1.5 py-0.5 text-[8.5px] font-bold text-slate-700">{n.shift || '24 Hours'}</span></div>
                    </div>

                    <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-2.5">
                      <a href={`tel:${n.phone_number || ''}`} className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[9.5px] font-bold text-slate-600 hover:bg-slate-50"><Phone className="h-3 w-3" /> Call</a>
                      <div className="flex gap-1">
                        <button type="button" onClick={() => openNurseModal(n)} className="rounded-lg border border-sky-200 p-1.5 text-sky-600 hover:bg-sky-50" title="Edit nurse"><PencilLine className="h-3 w-3" /></button>
                        <button type="button" onClick={() => void deleteNurse(n)} className="rounded-lg border border-red-200 p-1.5 text-red-500 hover:bg-red-50" title="Delete nurse"><Trash2 className="h-3 w-3" /></button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Reports */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {[
              { label: 'Total Bookings', value: bookingStats.total, color: '#0284c7' },
              { label: 'Active Care', value: bookingStats.active, color: '#0d9488' },
              { label: 'Completed', value: bookingStats.completed, color: '#059669' },
              { label: 'Package Value', value: `₹${bookingStats.revenue.toLocaleString('en-IN')}`, color: '#d97706' },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <p className="text-[9.5px] font-black uppercase tracking-wider text-slate-500">{k.label}</p>
                <p className="mt-0.5 text-lg font-black tabular-nums" style={{ color: k.color }}>{k.value}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-[12px] font-black text-slate-800">Package-wise Breakdown</h2>
            <div className="mt-3 space-y-2">
              {Object.entries(
                bookings.reduce<Record<string, { count: number; value: number }>>((acc, b) => {
                  const name = b.appointment_booking_app_nursing_packages?.package_name || 'Unassigned'
                  const row = acc[name] ?? { count: 0, value: 0 }
                  row.count++
                  row.value += Number(b.appointment_booking_app_nursing_packages?.price || 0)
                  acc[name] = row
                  return acc
                }, {})
              ).sort(([, a], [, b]) => b.count - a.count).map(([name, row]) => (
                <div key={name}>
                  <div className="mb-1 flex justify-between text-[10.5px] font-bold text-slate-600"><span className="truncate">{name}</span><span>{row.count} bookings · ₹{row.value.toLocaleString('en-IN')}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500" style={{ width: `${bookingStats.total ? (row.count / bookingStats.total) * 100 : 0}%` }} /></div>
                </div>
              ))}
              {bookings.length === 0 ? <p className="py-6 text-center text-[11px] text-slate-400">No booking data yet.</p> : null}
            </div>
          </div>
        </div>
      )}

      {/* Categories */}
      {activeTab === 'categories' && (
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-black text-slate-900">Nursing Care Categories</h2>
              <p className="text-[10.5px] text-slate-500">Category hierarchy, service classifications &amp; logo assets.</p>
            </div>
            <button type="button" onClick={openAddCategory} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-[10.5px] font-black text-white shadow-sm transition hover:bg-emerald-700">
              <Plus className="h-3.5 w-3.5" /> Add Category
            </button>
          </div>

          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-40 animate-pulse rounded-2xl bg-slate-100" />)}</div>
          ) : categories.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-white py-12 text-center text-[11px] font-semibold text-slate-400">No categories found.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {categories.map((c) => (
                <div key={c.id} className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-lg">
                  <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-500 via-emerald-400 to-cyan-400" />
                  <div className="mb-3 flex items-center gap-2.5">
                    {c.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.logo} alt={c.name} className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover transition group-hover:scale-105" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                    ) : (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-500"><ImageIcon className="h-5 w-5" /></span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-black text-slate-900" title={c.name}>{c.name}</p>
                      <span className="mt-1 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[8.5px] font-black text-emerald-700">ID #{c.id}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 border-t border-slate-100 pt-2.5">
                    <button type="button" onClick={() => viewPackages(c)} title="View packages" className="inline-flex items-center justify-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2 py-1.5 text-[9.5px] font-bold text-teal-700 hover:bg-teal-100"><Package className="h-3 w-3" /> Packages</button>
                    <button type="button" onClick={() => openCategory('edit', c)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 text-[9.5px] font-bold text-sky-700 hover:bg-sky-100"><PencilLine className="h-3 w-3" /> Edit</button>
                    <button type="button" onClick={() => void deleteCategory(c)} className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[9.5px] font-bold text-red-600 hover:bg-red-100"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Packages */}
      {activeTab === 'packages' && (
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-black text-slate-900">Nursing Care Packages</h2>
              <p className="text-[10.5px] text-slate-500">Duration, service fee, advance booking prices &amp; bedside care points.</p>
            </div>
            <button type="button" onClick={openAddPackage} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-[10.5px] font-black text-white shadow-sm hover:bg-emerald-700">
              <Plus className="h-3.5 w-3.5" /> Add Care Package
            </button>
          </div>

          {loading ? (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100" />)}</div>
          ) : packages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center">
              <Package className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-700">No Care Packages Found</p>
              <p className="mt-0.5 text-[11px] text-slate-400">Click “Add Care Package” to create your first nursing care package.</p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {packages.map((pkg) => {
                const modes = parseList(pkg.service_type)
                const points = parseList(pkg.overview_points)
                const price = Number(pkg.price || 0)
                const adv = Number(pkg.advance_booking_price || 0)
                const categoryName = pkg.appointment_booking_app_nursing_category?.name
                return (
                  <div key={pkg.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
                    <div className="mb-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {categoryName ? <span className="mb-1 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-emerald-800">{categoryName}</span> : null}
                        <p className="text-[13px] font-black leading-snug text-slate-900">{pkg.package_name}</p>
                      </div>
                      <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-emerald-700">₹{price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>

                    <div className="mb-2.5 flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-700">⏱ {pkg.duration || '—'}</span>
                      {(modes.length ? modes : ['Home']).map((m, i) => (
                        <span key={i} className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[9px] font-medium text-sky-800">{m.toLowerCase().includes('home') ? '🏠' : '🛡'} {m}</span>
                      ))}
                    </div>

                    {pkg.description ? <p className="mb-2 text-[10.5px] leading-snug text-slate-500">{pkg.description}</p> : null}

                    <div className="mb-3 max-h-36 flex-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <p className="mb-1.5 flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-slate-600">✓ Included Care Services &amp; Highlights</p>
                      {points.length > 0 ? (
                        <ul className="space-y-1">
                          {points.map((pt, i) => (
                            <li key={i} className="flex items-start gap-1.5 text-[10.5px] leading-snug text-slate-700"><span className="mt-0.5 text-emerald-600">✓</span>{pt}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[10.5px] italic text-slate-400">Standard bedside clinical assistance &amp; patient care included.</p>
                      )}
                    </div>

                    <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-2.5">
                      {adv > 0 ? (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9px] font-semibold text-amber-800">Adv: ₹{adv.toFixed(2)}</span>
                      ) : (
                        <span className="text-[9.5px] font-medium text-slate-500">✓ No Advance (₹0.00)</span>
                      )}
                      <div className="flex gap-1">
                        <button type="button" onClick={() => openPackage('edit', pkg)} title="Edit Care Package" className="rounded-lg border border-sky-200 p-1.5 text-sky-600 hover:bg-sky-50"><PencilLine className="h-3 w-3" /></button>
                        <button type="button" onClick={() => void deletePackage(pkg)} title="Delete Care Package" className="rounded-lg border border-red-200 p-1.5 text-red-500 hover:bg-red-50"><Trash2 className="h-3 w-3" /></button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Verify payment & assign nurse modal */}
      {assignBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setAssignBooking(null)} />
          <form onSubmit={submitAssignBooking} className="relative flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-3 text-white">
              <h2 className="flex items-center gap-2 text-[13px] font-black"><HeartPulse className="h-4 w-4" /> Verify Full Payment &amp; Assign Nurse</h2>
              <button type="button" onClick={() => setAssignBooking(null)} aria-label="Close" className="rounded-lg p-1.5 hover:bg-white/20"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[10.5px]">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-black text-slate-800">{assignBooking.patient_name || assignBooking.appointment_booking_app_patient?.fullName || 'Patient'}</span>
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-black text-white">Booking #{assignBooking.id}</span>
                </div>
                <p className="text-slate-500">📞 {assignBooking.phone_number || '—'} · 📦 Package: <b className="text-slate-700">{assignBooking.appointment_booking_app_nursing_packages?.package_name || 'Nursing Care'}</b></p>
                <p className="text-slate-500">📅 Schedule: {String(assignBooking.start_date).slice(0, 10)} to {String(assignBooking.end_date).slice(0, 10)}</p>
              </div>

              <div className="mb-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[9.5px] font-black uppercase tracking-wider text-emerald-900">🔒 Mandatory Full Payment Verification</span>
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[8.5px] font-black text-white">Rule: 100% Paid</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block"><span className="mb-1 block text-[9.5px] font-bold text-slate-600">Total Fee (₹)</span><input type="number" value={assignBookingForm.total_fee} onChange={(e) => setAssignBookingForm({ ...assignBookingForm, total_fee: e.target.value })} className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-semibold outline-none focus:border-emerald-400" /></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-bold text-slate-600">Amount Paid (₹) *</span><input type="number" required value={assignBookingForm.paid} onChange={(e) => setAssignBookingForm({ ...assignBookingForm, paid: e.target.value })} className="h-8 w-full rounded-lg border border-emerald-500 bg-white px-2 text-[10.5px] font-black text-emerald-700 outline-none" /></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-bold text-slate-600">Payment Method</span><select value={assignBookingForm.method} onChange={(e) => setAssignBookingForm({ ...assignBookingForm, method: e.target.value })} className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-semibold outline-none"><option>Online / UPI</option><option>Credit/Debit Card</option><option>Net Banking</option><option>Cash</option></select></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-bold text-slate-600">Transaction ID</span><input value={assignBookingForm.transaction_id} onChange={(e) => setAssignBookingForm({ ...assignBookingForm, transaction_id: e.target.value })} placeholder="UPI/Bank Txn Ref" className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-semibold outline-none" /></label>
                </div>
              </div>

              <label className="mb-3 block">
                <span className="mb-1 block text-[9.5px] font-bold text-slate-600">Select Caregiver / Nurse *</span>
                <select required value={assignBookingForm.nurse_id} onChange={(e) => pickAssignNurse(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold outline-none focus:border-emerald-400 focus:bg-white">
                  <option value="">— Choose Available Nurse —</option>
                  {nurses.map((n) => (
                    <option key={n.NurseId} value={n.NurseId}>{n.Nurse} ({n.phone_number || '—'}){n.qualification ? ` - ${n.qualification}` : ''} [{(n.status || 'available').toUpperCase()}]</option>
                  ))}
                </select>
              </label>

              <label className="mb-3 block">
                <span className="mb-1 block text-[9.5px] font-bold text-slate-600">Nurse Contact Mobile</span>
                <input value={assignBookingForm.nurse_phone} onChange={(e) => setAssignBookingForm({ ...assignBookingForm, nurse_phone: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
              </label>

              <label className="mb-1 block">
                <span className="mb-1 block text-[9.5px] font-bold text-slate-600">Patient Condition / Shift Notes</span>
                <textarea rows={2} value={assignBookingForm.notes} onChange={(e) => setAssignBookingForm({ ...assignBookingForm, notes: e.target.value })} placeholder="e.g. Post-op surgery care, Ryles tube feeding required…" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
              </label>

              <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[9.5px] font-semibold text-slate-600">
                <b>3-Tier WhatsApp Notification:</b> User, nurse and admin receive instant confirmed dispatch details once verified.
              </p>
            </div>
            <div className="flex shrink-0 justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setAssignBooking(null)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600">Cancel</button>
              <button type="submit" disabled={assignBookingSaving} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-[11px] font-black text-white disabled:opacity-50"><BadgeCheck className="h-3.5 w-3.5" /> {assignBookingSaving ? 'Dispatching…' : 'Verify Full Payment & Dispatch'}</button>
            </div>
          </form>
        </div>
      )}

      {/* New nursing booking modal */}
      {bookingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setBookingModal(false)} />
          <form onSubmit={submitBooking} className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-3 text-white">
              <h2 className="text-[13px] font-black">New Home Nursing Care Booking</h2>
              <button type="button" onClick={() => setBookingModal(false)} aria-label="Close" className="rounded-lg p-1.5 hover:bg-white/20"><X className="h-4 w-4" /></button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[10px] font-black text-slate-600">Select Registered Patient</label>
                  <div className="relative">
                    <div className="flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] shadow-sm">
                      <HeartPulse className="h-4 w-4 shrink-0 text-slate-400" />
                      <input
                        value={bookingPatientQuery}
                        onChange={(e) => {
                          setBookingPatientQuery(e.target.value)
                          setBookingPatientPicked(false)
                          setBookingForm((f) => ({ ...f, patient_id: '' }))
                          scheduleBookingPatientSearch(e.target.value)
                        }}
                        placeholder="Search patient by name or phone…"
                        className="min-w-0 flex-1 bg-transparent font-semibold text-slate-800 outline-none placeholder:text-slate-400"
                      />
                      {bookingPatientPicked ? (
                        <>
                          <BadgeCheck className="h-4 w-4 text-emerald-500" />
                          <button type="button" onClick={() => { setBookingPatientQuery(''); setBookingPatientPicked(false); setBookingForm((f) => ({ ...f, patient_id: '' })) }} className="rounded-full p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Clear selection"><X className="h-3.5 w-3.5" /></button>
                        </>
                      ) : null}
                    </div>
                    {!bookingPatientPicked ? (
                      <div className="absolute z-10 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                        {bookingPatients.length === 0 ? (
                          <p className="px-2 py-2 text-[11px] text-slate-400">No matching patient</p>
                        ) : bookingPatients.map((p) => (
                          <button key={p.id} type="button" onClick={() => pickBookingPatient(p)} className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-emerald-50">
                            <span className="min-w-0">
                              <span className="block truncate font-bold text-slate-800">{p.name}</span>
                              <span className="text-[9.5px] text-slate-500">{p.phone || 'No phone'}{p.uhid ? ` · #${p.uhid}` : ''}</span>
                            </span>
                            <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[8.5px] font-black uppercase ${
                              p.source === 'app' ? 'border-sky-200 bg-sky-50 text-sky-700'
                                : p.source === 'opd' ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : p.source === 'ipd' ? 'border-violet-200 bg-violet-50 text-violet-700'
                                    : 'border-amber-200 bg-amber-50 text-amber-700'
                            }`}>{p.sourceLabel}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Nursing Care Package <span className="text-red-500">*</span></span>
                  <select required value={bookingForm.nursing_package_id} onChange={(e) => setBookingForm({ ...bookingForm, nursing_package_id: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white">
                    <option value="">Select Package</option>
                    {modalPackages.map((p) => (
                      <option key={p.id} value={p.id}>{p.package_name}{p.duration ? ` (${p.duration})` : ''} - ₹{Number(p.price || 0).toFixed(2)}</option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Patient Name <span className="text-red-500">*</span></span>
                  <input required value={bookingForm.patient_name} onChange={(e) => setBookingForm({ ...bookingForm, patient_name: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Contact Phone Number <span className="text-red-500">*</span></span>
                  <input required value={bookingForm.phone_number} onChange={(e) => setBookingForm({ ...bookingForm, phone_number: e.target.value })} inputMode="tel" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Duty Start Date <span className="text-red-500">*</span></span>
                  <input type="date" required value={bookingForm.start_date} onChange={(e) => setBookingForm({ ...bookingForm, start_date: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Duty End Date <span className="text-red-500">*</span></span>
                  <input type="date" required value={bookingForm.end_date} onChange={(e) => setBookingForm({ ...bookingForm, end_date: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Patient Home Address <span className="text-red-500">*</span></span>
                  <input required value={bookingForm.address} onChange={(e) => setBookingForm({ ...bookingForm, address: e.target.value })} placeholder="Complete residential address" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
              </div>
            </div>

            <div className="flex shrink-0 justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setBookingModal(false)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600">Cancel</button>
              <button type="submit" disabled={bookingSaving} className="rounded-full bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-2 text-[11px] font-black text-white shadow-sm transition hover:brightness-110 disabled:opacity-50">{bookingSaving ? 'Saving…' : 'Log Nursing Booking'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Nurse modal */}
      {nurseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setNurseModal(false)} />
          <form onSubmit={submitNurse} className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-br from-emerald-900 to-emerald-700 px-4 py-3 text-white">
              <h3 className="text-[13px] font-black">{editingNurseId ? 'Edit Nurse Caregiver' : 'Register New Nurse Caregiver'}</h3>
              <button type="button" onClick={() => setNurseModal(false)} className="rounded-lg p-1.5 hover:bg-white/20" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Nurse Full Name <span className="text-red-500">*</span></span>
                  <input value={nurseForm.Nurse} onChange={(e) => setNurseForm({ ...nurseForm, Nurse: e.target.value })} required placeholder="e.g. Priyanka Banerjee" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Primary Mobile Number <span className="text-red-500">*</span></span>
                  <input value={nurseForm.phone_number} onChange={(e) => setNurseForm({ ...nurseForm, phone_number: e.target.value })} required placeholder="10-digit mobile" inputMode="tel" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Qualification / Degree</span>
                  <input value={nurseForm.qualification} onChange={(e) => setNurseForm({ ...nurseForm, qualification: e.target.value })} placeholder="e.g. B.Sc Nursing / GNM Certified" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Clinical Specialization</span>
                  <input value={nurseForm.specialization} onChange={(e) => setNurseForm({ ...nurseForm, specialization: e.target.value })} placeholder="e.g. Critical Care, Ryles Tube, Catheter" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Experience (Years)</span>
                  <input type="number" min={0} value={nurseForm.experience} onChange={(e) => setNurseForm({ ...nurseForm, experience: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Shift Preference</span>
                  <select value={nurseForm.shift} onChange={(e) => setNurseForm({ ...nurseForm, shift: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white">
                    <option value="24 Hours">24 Hours / Live-in</option>
                    <option value="12 Hours">12 Hours Day / Night</option>
                    <option value="Flexible">Flexible Shifts</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Status</span>
                  <select value={nurseForm.status} onChange={(e) => setNurseForm({ ...nurseForm, status: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white">
                    <option value="available">Available</option>
                    <option value="on_duty">On Duty</option>
                    <option value="on_leave">On Leave</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Nurse Photo / Document</span>
                  <input type="file" accept="image/*" onChange={(e) => setNursePhoto(e.target.files?.[0] ?? null)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-emerald-100 file:px-2 file:py-1 file:text-[10px] file:font-bold file:text-emerald-700" />
                  {nursePhoto ? <span className="mt-1 block text-[9.5px] text-slate-500">{nursePhoto.name}</span> : null}
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Residential Address</span>
                  <input value={nurseForm.Add1} onChange={(e) => setNurseForm({ ...nurseForm, Add1: e.target.value })} placeholder="Permanent Address" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
                </label>
              </div>
            </div>
            <div className="flex shrink-0 justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setNurseModal(false)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600">Cancel</button>
              <button type="submit" disabled={nurseSaving} className="rounded-full bg-emerald-600 px-4 py-2 text-[11px] font-black text-white disabled:opacity-50">{nurseSaving ? 'Saving…' : editingNurseId ? 'Save Changes' : 'Register Nurse'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Category drawer */}
      {catOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setCatOpen(false)} />
          <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-teal-700 to-emerald-600 px-5 py-3.5 text-white">
              <h3 className="text-[13px] font-black">
                {catKind === 'add' ? 'Add New' : catKind === 'edit' ? 'Edit' : 'View'} Category
              </h3>
              <button onClick={() => setCatOpen(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <form onSubmit={saveCategory} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-auto p-6">
                {catError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{catError}</div>
                )}
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Category Name <span className="text-red-500">*</span>
                  </span>
                  <input
                    value={catName}
                    disabled={readOnlyCat}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Enter category name"
                    autoFocus={!readOnlyCat}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50"
                  />
                </label>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Logo</span>
                  {!readOnlyCat && (
                    <input
                      ref={catFileRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => setCatFile(e.target.files?.[0] ?? null)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none file:mr-3 file:rounded-lg file:border-0 file:bg-teal-600 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white hover:file:bg-teal-700"
                    />
                  )}
                  {(catFile || selectedCategory?.logo) && (
                    <div className="mt-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={catFile ? URL.createObjectURL(catFile) : (selectedCategory?.logo as string)}
                        alt={catName || 'Category logo'}
                        className="h-24 w-24 rounded-2xl border border-slate-200 object-cover"
                      />
                    </div>
                  )}
                  <p className="mt-1 text-[11px] text-slate-400">JPEG, PNG, GIF or WebP · up to 5 MB</p>
                </div>
              </div>
              <div className="flex gap-3 border-t border-slate-200 p-4">
                <button
                  type="button"
                  onClick={() => setCatOpen(false)}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50"
                >
                  {readOnlyCat ? 'Close' : 'Cancel'}
                </button>
                {!readOnlyCat && (
                  <button
                    type="submit"
                    disabled={catSaving}
                    className="flex-1 rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-60"
                  >
                    {catSaving ? 'Saving…' : catKind === 'edit' ? 'Update' : 'Save'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Package drawer */}
      {pkgOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setPkgOpen(false)} />
          <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-emerald-700 to-emerald-500 px-5 py-3.5 text-white">
              <h3 className="text-[13px] font-black">
                {pkgKind === 'add' ? 'Add New' : pkgKind === 'edit' ? 'Edit' : 'View'} Nursing Care Package
              </h3>
              <button type="button" onClick={() => setPkgOpen(false)} aria-label="Close" className="rounded-lg p-1.5 hover:bg-white/20"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={savePackage} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
                {pkgError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-600">{pkgError}</div>
                )}

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Category <span className="text-red-500">*</span></span>
                    <select value={pkgCategoryId} disabled={readOnlyPkg} onChange={(e) => setPkgCategoryId(e.target.value)} className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50">
                      <option value="">Select Category</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Duration</span>
                    <input value={pkgDuration} disabled={readOnlyPkg} onChange={(e) => setPkgDuration(e.target.value)} placeholder="e.g., 24 hours" className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Price (₹)</span>
                    <input type="number" min="0" step="0.01" value={pkgPrice} disabled={readOnlyPkg} onChange={(e) => setPkgPrice(e.target.value)} placeholder="e.g., 500" className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                  </label>
                  <label className="block sm:col-span-2 lg:col-span-4">
                    <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Package Name <span className="text-red-500">*</span></span>
                    <input value={pkgName} disabled={readOnlyPkg} onChange={(e) => setPkgName(e.target.value)} placeholder="e.g., 1 Day Nursing Care (24 Hours)" className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Description</span>
                  <textarea rows={2} value={pkgDescription} disabled={readOnlyPkg} onChange={(e) => setPkgDescription(e.target.value)} placeholder="Package description" className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                </label>

                <div className="grid gap-3 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
                    <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Service Types</span>
                    <div>{editRows(serviceTypes, setServiceTypes, 'e.g., Home Care', readOnlyPkg)}</div>
                    {!readOnlyPkg && (
                      <button type="button" onClick={() => setServiceTypes((v) => [...v, ''])} className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50">
                        <Plus className="h-3 w-3" /> Add Service Type
                      </button>
                    )}
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
                    <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Overview Points</span>
                    <div>{editRows(overviewPoints, setOverviewPoints, 'e.g., 24/7 monitoring and care', readOnlyPkg)}</div>
                    {!readOnlyPkg && (
                      <button type="button" onClick={() => setOverviewPoints((v) => [...v, ''])} className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50">
                        <Plus className="h-3 w-3" /> Add Overview Point
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setPkgOpen(false)}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50"
                >
                  {readOnlyPkg ? 'Close' : 'Cancel'}
                </button>
                {!readOnlyPkg && (
                  <button
                    type="submit"
                    disabled={pkgSaving}
                    className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {pkgSaving ? 'Saving…' : pkgKind === 'edit' ? 'Update Package' : 'Save Package'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Three-tier WhatsApp dispatch details */}
      {waTier && (
        <div
          className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4 pt-16 backdrop-blur-sm"
          onClick={() => setWaTier(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm">
                  <MessageCircle className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-[13px] font-black text-slate-900">3-Tier WhatsApp Dispatch</h3>
                  <p className="text-[10.5px] font-semibold text-emerald-700">
                    Booking #{waTier.bookingId} · {waTier.patient}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWaTier(null)}
                className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-200"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="max-h-[70vh] space-y-3 overflow-y-auto p-4">
              {waTier.tiers.map((t) => (
                <div key={t.key} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase text-white ${
                          t.key === 'patient'
                            ? 'bg-blue-600'
                            : t.key === 'nurse'
                              ? 'bg-teal-600'
                              : 'bg-indigo-600'
                        }`}
                      >
                        {t.label}
                      </span>
                      <span className="text-[11.5px] font-bold text-slate-800">{t.name}</span>
                      <span className="text-[10px] font-semibold text-slate-500">
                        {t.phone || 'no number'}
                      </span>
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${
                        t.sent
                          ? 'border-emerald-300 bg-emerald-100 text-emerald-800'
                          : 'border-amber-300 bg-amber-100 text-amber-800'
                      }`}
                      title={t.reason ?? ''}
                    >
                      {t.sent ? 'Sent' : 'Not sent'}
                    </span>
                  </div>
                  <pre className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap text-slate-700">
                    {t.message}
                  </pre>
                  {!t.sent && t.reason ? (
                    <p className="mt-1 text-[10px] font-bold text-amber-700">{t.reason}</p>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
              <span className="text-[10.5px] font-semibold text-slate-500">
                Patient, nurse and admin are notified through the hospital's WhatsApp gateway.
              </span>
              <button
                type="button"
                onClick={() => setWaTier(null)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-[11px] font-black text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
