'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Ambulance as AmbulanceIcon,
  Activity,
  BadgeCheck,
  CheckCircle2,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Truck,
  UserRound,
  X,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Ambulance = {
  id: number
  name: string
  logo: string | null
  createdAt: string | null
  updatedAt: string | null
}

type PickupRequest = {
  id: number
  ambulance_id: number | null
  pickup_area: string
  pickup_address: string | null
  destination_area: string
  destination_address: string | null
  name: string
  phone_number: string
  status: string | null
  patient_id: number | null
  createdAt: string | null
  ambulance_name: string | null
  patient_name: string | null
  driver_id: number | null
  driver_name: string | null
  driver_phone: string | null
  vehicle_number: string | null
  fare_amount: number
  payment_status: string | null
  payment_method: string | null
  notes: string | null
}

type Driver = {
  id: number
  driver_name: string
  phone_number: string
  alternate_phone: string | null
  vehicle_number: string | null
  vehicle_model: string | null
  ambulance_type: string | null
  license_no: string | null
  status: string | null
  rating: number | string | null
  photo_url: string | null
  address: string | null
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

type TabKey = 'requests' | 'drivers' | 'categories' | 'analytics'
type DatePreset = 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'

const localDay = (d: Date) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
const todayKey = () => localDay(new Date())
const shiftDay = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return localDay(d)
}

function statusClasses(status: string | null | undefined): string {
  const s = (status ?? 'pending').toLowerCase()
  if (s === 'completed') return 'border-emerald-200 bg-emerald-50 text-emerald-700'
  if (s === 'confirmed' || s === 'accepted' || s === 'in_transit') return 'border-sky-200 bg-sky-50 text-sky-700'
  if (s === 'cancelled' || s === 'rejected') return 'border-red-200 bg-red-50 text-red-700'
  return 'border-amber-200 bg-amber-50 text-amber-700'
}

function fmtDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function belowHundred(n: number): string {
  if (n < 20) return ONES[n]
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`
}

function amountInWords(value: number): string {
  let n = Math.floor(Math.abs(value))
  if (n === 0) return 'Rupees Zero Only'
  const parts: string[] = []
  const crore = Math.floor(n / 10000000)
  n %= 10000000
  const lakh = Math.floor(n / 100000)
  n %= 100000
  const thousand = Math.floor(n / 1000)
  n %= 1000
  const hundred = Math.floor(n / 100)
  const rest = n % 100
  if (crore) parts.push(`${belowHundred(crore)} Crore`)
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`)
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`)
  if (hundred) parts.push(`${ONES[hundred]} Hundred`)
  if (rest) parts.push(belowHundred(rest))
  return `Rupees ${parts.join(' ')} Only`
}

function DispatchChart({ requests }: { requests: PickupRequest[] }) {
  const buckets = [0, 0, 0, 0, 0, 0]
  for (const r of requests) {
    const d = r.createdAt ? new Date(r.createdAt) : null
    if (!d || Number.isNaN(d.getTime())) continue
    buckets[Math.min(5, Math.floor(d.getHours() / 4))]++
  }
  const max = Math.max(1, ...buckets)
  const labels = ['02:00', '06:00', '10:00', '14:00', '18:00', '22:00']
  const points = buckets.map((v, i) => {
    const x = 40 + i * 100
    const y = 120 - (v / max) * 100
    return { x, y, v, label: labels[i] }
  })
  const line = points.map((p) => `${p.x},${p.y}`).join(' ')
  const area = `40,120 ${line} ${points[points.length - 1].x},120`
  return (
    <div className="relative mt-2 h-36 w-full">
      <svg viewBox="0 0 580 140" className="h-full w-full overflow-visible" preserveAspectRatio="none">
        <defs>
          <linearGradient id="cyanAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#06b6d4" stopOpacity="0.35" /><stop offset="100%" stopColor="#06b6d4" stopOpacity="0.02" /></linearGradient>
          <linearGradient id="cyanLineGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#0284c7" /><stop offset="50%" stopColor="#06b6d4" /><stop offset="100%" stopColor="#10b981" /></linearGradient>
        </defs>
        <line x1="40" y1="20" x2="540" y2="20" stroke="#f1f5f9" strokeDasharray="4 4" />
        <line x1="40" y1="70" x2="540" y2="70" stroke="#f1f5f9" strokeDasharray="4 4" />
        <line x1="40" y1="120" x2="540" y2="120" stroke="#e2e8f0" strokeWidth="1.5" />
        <polygon points={area} fill="url(#cyanAreaGrad)" />
        <polyline points={line} fill="none" stroke="url(#cyanLineGrad)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p) => (
          <g key={p.label}>
            <circle cx={p.x} cy={p.y} r="4.5" fill="#fff" stroke="#0891b2" strokeWidth="2" />
            <text x={p.x} y="136" textAnchor="middle" fontSize="10" fill="#64748b" fontFamily="monospace" fontWeight="600">{p.label}</text>
          </g>
        ))}
      </svg>
    </div>
  )
}

export default function AmbulanceUnifiedDashboard({ initialTab = 'requests' }: { initialTab?: TabKey }) {
  const [tab, setTab] = useState<TabKey>(initialTab)
  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const [items, setItems] = useState<Ambulance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const [requests, setRequests] = useState<PickupRequest[]>([])
  const [requestsLoading, setRequestsLoading] = useState(true)
  const [datePreset, setDatePreset] = useState<DatePreset>('all')
  const [customFrom, setCustomFrom] = useState(shiftDay(-7))
  const [customTo, setCustomTo] = useState(todayKey())
  const [statusFilter, setStatusFilter] = useState('all')
  const [reportPayment, setReportPayment] = useState('all')
  const [reqSearch, setReqSearch] = useState('')
  const [reqPage, setReqPage] = useState(1)
  const reqPageSize = 10

  const [drivers, setDrivers] = useState<Driver[]>([])
  const [driversLoading, setDriversLoading] = useState(true)
  const [driverSearch, setDriverSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<Ambulance | null>(null)
  const [name, setName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const [reqModal, setReqModal] = useState(false)
  const [editPickup, setEditPickup] = useState<PickupRequest | null>(null)
  const [reqSaving, setReqSaving] = useState(false)
  const [patients, setPatients] = useState<PatientOption[]>([])
  const [patientsLoading, setPatientsLoading] = useState(false)
  const patientSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [patientQuery, setPatientQuery] = useState('')
  const [patientId, setPatientId] = useState('')
  const [patientPicked, setPatientPicked] = useState(false)
  const [reqForm, setReqForm] = useState({
    name: '',
    phone: '',
    ambulance_id: '',
    status: 'pending',
    pickupArea: '',
    destinationArea: 'Lords Hospital Main Trauma Center',
  })

  const [driverModal, setDriverModal] = useState(false)
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null)
  const [driverSaving, setDriverSaving] = useState(false)
  const [driverForm, setDriverForm] = useState({
    driver_name: '',
    phone_number: '',
    alternate_phone: '',
    vehicle_number: '',
    vehicle_model: 'Force Traveller',
    ambulance_type: 'Ambulance ICU',
    license_no: '',
    address: '',
    status: 'available',
  })
  const [driverPhoto, setDriverPhoto] = useState<File | null>(null)

  const [reqAction, setReqAction] = useState<'edit' | 'assign' | 'pay' | null>(null)
  const [actionReq, setActionReq] = useState<PickupRequest | null>(null)
  const [actionSaving, setActionSaving] = useState(false)
  const [actionForm, setActionForm] = useState<Record<string, string>>({})

  const [assignReq, setAssignReq] = useState<PickupRequest | null>(null)
  const [assignSaving, setAssignSaving] = useState(false)
  const [assignForm, setAssignForm] = useState({
    driver_id: '',
    driver_phone: '',
    vehicle_number: '',
    fare_amount: '0',
    notes: '',
  })

  const [payReq, setPayReq] = useState<PickupRequest | null>(null)
  const [paySaving, setPaySaving] = useState(false)
  const [payForm, setPayForm] = useState({
    amount: '0',
    method: 'Cash',
    transaction_id: '',
  })

  const [receiptReq, setReceiptReq] = useState<PickupRequest | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await fetch('/api/ambulances', { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load ambulances')
      setItems((r.ambulances ?? []) as Ambulance[])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load ambulances')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadRequests = useCallback(async () => {
    setRequestsLoading(true)
    try {
      let q = ''
      if (datePreset === 'today') q = `?fromDate=${todayKey()}&toDate=${todayKey()}`
      else if (datePreset === 'yesterday') q = `?fromDate=${shiftDay(-1)}&toDate=${shiftDay(-1)}`
      else if (datePreset === 'week') q = `?fromDate=${shiftDay(-7)}&toDate=${todayKey()}`
      else if (datePreset === 'month') q = `?fromDate=${todayKey().slice(0, 7)}-01&toDate=${todayKey()}`
      else if (datePreset === 'custom' && customFrom && customTo) q = `?fromDate=${customFrom}&toDate=${customTo}`
      const r = await fetch(`/api/pickup-requests${q}`, { cache: 'no-store' }).then((x) => x.json())
      if (r.success) setRequests((r.pickupRequests ?? []) as PickupRequest[])
    } catch (e) {
      console.warn('Pickup requests load warning:', e)
    } finally {
      setRequestsLoading(false)
    }
  }, [datePreset, customFrom, customTo])

  const loadDrivers = useCallback(async () => {
    setDriversLoading(true)
    try {
      const r = await fetch('/api/v1/ambulance/drivers', { cache: 'no-store' }).then((x) => x.json())
      if (r.success) setDrivers((r.data ?? []) as Driver[])
    } catch (e) {
      console.warn('Drivers load warning:', e)
    } finally {
      setDriversLoading(false)
    }
  }, [])

  // Single bootstrap request: categories + pickups + drivers together. The
  // previous version fired three separate authenticated routes on first paint.
  useEffect(() => {
    let cancelled = false
    // Load all trips by default; the newest record may not be from today.
    fetch('/api/v1/ambulance/bootstrap', { cache: 'no-store' })
      .then((r) => r.json())
      .then((r) => {
        if (cancelled || !r.success) return
        setItems((r.ambulances ?? []) as Ambulance[])
        setRequests((r.pickupRequests ?? []) as PickupRequest[])
        setDrivers((r.drivers ?? []) as Driver[])
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load ambulance data')
      })
      .finally(() => {
        if (cancelled) return
        setLoading(false)
        setRequestsLoading(false)
        setDriversLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? items.filter((a) => a.name.toLowerCase().includes(q)) : items
  }, [items, search])

  const filteredRequests = useMemo(() => {
    const q = reqSearch.trim().toLowerCase()
    return requests.filter((r) => {
      if (statusFilter !== 'all' && (r.status || 'pending').toLowerCase() !== statusFilter) return false
      if (!q) return true
      return `${r.name} ${r.phone_number} ${r.pickup_area} ${r.destination_area} ${r.id}`.toLowerCase().includes(q)
    })
  }, [requests, statusFilter, reqSearch])

  const reqPages = Math.max(1, Math.ceil(filteredRequests.length / reqPageSize))
  const pagedRequests = filteredRequests.slice((reqPage - 1) * reqPageSize, reqPage * reqPageSize)

  const reqStats = useMemo(() => {
    const pending = requests.filter((r) => (r.status || 'pending') === 'pending').length
    const confirmed = requests.filter((r) => (r.status || '') === 'confirmed').length
    const completed = requests.filter((r) => (r.status || '') === 'completed').length
    const grossFare = requests.reduce((sum, r) => sum + Number(r.fare_amount || 0), 0)
    const paid = requests
      .filter((r) => r.payment_status === 'paid')
      .reduce((sum, r) => sum + Number(r.fare_amount || 0), 0)
    return { total: requests.length, pending, confirmed, completed, grossFare, paid, outstanding: Math.max(0, grossFare - paid) }
  }, [requests])

  const quickUpdate = async (r: PickupRequest, patch: Record<string, unknown>) => {
    setError(null)
    try {
      const res = await fetch(`/api/pickup-requests/${r.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }).then((x) => x.json())
      if (!res.success) throw new Error(res.message ?? 'Update failed')
      await loadRequests()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed')
    }
  }

  const deleteRequest = async (r: PickupRequest) => {
    if (!(await swalConfirm(`Delete pickup request #${r.id}?`))) return
    try {
      const res = await fetch(`/api/pickup-requests/${r.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!res.success) throw new Error(res.message ?? 'Delete failed')
      setNotice(`Pickup request #${r.id} deleted`)
      await loadRequests()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed')
    }
  }

  const filteredDrivers = useMemo(() => {
    const q = driverSearch.trim().toLowerCase()
    return q
      ? drivers.filter((d) => `${d.driver_name} ${d.phone_number} ${d.vehicle_number ?? ''} ${d.license_no ?? ''}`.toLowerCase().includes(q))
      : drivers
  }, [drivers, driverSearch])

  const patientMatches = patients.slice(0, 8)

  const searchPatients = useCallback(
    async (q: string) => {
      setPatientsLoading(true)
      try {
        const r = await fetch(`/api/v1/ambulance/patients/search?limit=8&q=${encodeURIComponent(q)}`, {
          cache: 'no-store',
        }).then((x) => x.json())
        if (r.success) setPatients((r.patients ?? []) as PatientOption[])
      } catch {
        /* keep previous results */
      } finally {
        setPatientsLoading(false)
      }
    },
    []
  )

  const schedulePatientSearch = (q: string) => {
    if (patientSearchTimer.current) clearTimeout(patientSearchTimer.current)
    patientSearchTimer.current = setTimeout(() => void searchPatients(q), 300)
  }

  const loadPatientsForPicker = () => {
    void searchPatients('')
  }

  const openRequestModal = () => {
    setEditPickup(null)
    setPatientId('')
    setPatientQuery('')
    setPatientPicked(false)
    setReqForm({
      name: '',
      phone: '',
      ambulance_id: items[0] ? String(items[0].id) : '',
      status: 'pending',
      pickupArea: '',
      destinationArea: 'Lords Hospital Main Trauma Center',
    })
    setReqModal(true)
    setTab('requests')
    loadPatientsForPicker()
  }

  const openEditRequest = (r: PickupRequest) => {
    setEditPickup(r)
    setPatientId(r.patient_id ? String(r.patient_id) : '')
    setPatientQuery(r.patient_name || r.name)
    setPatientPicked(Boolean(r.patient_id || r.patient_name))
    setReqForm({
      name: r.name,
      phone: r.phone_number,
      ambulance_id: r.ambulance_id ? String(r.ambulance_id) : '',
      status: r.status || 'pending',
      pickupArea: r.pickup_area || '',
      destinationArea: r.destination_area || 'Lords Hospital Main Trauma Center',
    })
    setReqModal(true)
    setTab('requests')
    loadPatientsForPicker()
  }

  const selectPatient = (p: PatientOption) => {
    setPatientId(p.patientId ? String(p.patientId) : '')
    setPatientQuery(p.name)
    setPatientPicked(true)
    setReqForm((f) => ({ ...f, name: p.name, phone: p.phone }))
  }

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (reqSaving) return
    if (!reqForm.name.trim() || !reqForm.phone.trim() || !reqForm.pickupArea.trim() || !reqForm.destinationArea.trim()) {
      setError('Name, mobile, pickup area and destination are required')
      return
    }
    if (!reqForm.ambulance_id) {
      setError('Select an ambulance service type')
      return
    }
    setReqSaving(true)
    setError(null)
    try {
      const url = editPickup ? `/api/pickup-requests/${editPickup.id}` : '/api/pickup-requests'
      const r = await fetch(url, {
        method: editPickup ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ambulance_id: Number(reqForm.ambulance_id),
          patient_id: patientId ? Number(patientId) : null,
          name: reqForm.name.trim(),
          phone: reqForm.phone.trim(),
          pickupArea: reqForm.pickupArea.trim(),
          destinationArea: reqForm.destinationArea.trim(),
          status: reqForm.status,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to save pickup request')
      setNotice(
        editPickup
          ? `Pickup request #${editPickup.id} updated`
          : `Emergency pickup request #${r.pickupRequest?.id ?? ''} logged`
      )
      setReqModal(false)
      setEditPickup(null)
      setTab('requests')
      await loadRequests()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log pickup request')
    } finally {
      setReqSaving(false)
    }
  }

  // Retained as a fallback for the compact action modal.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const openAction = (kind: 'edit' | 'assign' | 'pay', r: PickupRequest) => {
    setReqAction(kind)
    setActionReq(r)
    setActionForm(
      kind === 'edit'
        ? {
            name: r.name,
            phone_number: r.phone_number,
            pickup_area: r.pickup_area,
            destination_area: r.destination_area,
            ambulance_id: r.ambulance_id ? String(r.ambulance_id) : '',
            status: r.status || 'pending',
          }
        : kind === 'assign'
          ? {
              driver_id: r.driver_id ? String(r.driver_id) : '',
              driver_name: r.driver_name || '',
              driver_phone: r.driver_phone || '',
              vehicle_number: r.vehicle_number || '',
              fare_amount: String(r.fare_amount || 0),
              notes: '',
            }
          : {
              fare_amount: String(r.fare_amount || 0),
              payment_status: r.payment_status || 'unpaid',
              payment_method: r.payment_method || 'Cash',
              transaction_id: '',
            }
    )
  }

  const openPay = (r: PickupRequest) => {
    setPayReq(r)
    setPayForm({
      amount: String(r.fare_amount || 0),
      method: r.payment_method || 'Cash',
      transaction_id: `CASH_AMB_${r.id}`,
    })
  }

  const submitPay = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!payReq || paySaving) return
    setPaySaving(true)
    try {
      const res = await fetch(`/api/pickup-requests/${payReq.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fare_amount: Number(payForm.amount) || 0,
          payment_status: 'paid',
          payment_method: payForm.method,
          transaction_id: payForm.transaction_id,
        }),
      }).then((x) => x.json())
      if (!res.success) throw new Error(res.message ?? 'Failed to record payment')
      setNotice(`Payment verified for trip #${payReq.id} · receipt ready to print`)
      setPayReq(null)
      await loadRequests()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment')
    } finally {
      setPaySaving(false)
    }
  }

  const openAssign = (r: PickupRequest) => {
    setAssignReq(r)
    setAssignForm({
      driver_id: r.driver_id ? String(r.driver_id) : '',
      driver_phone: r.driver_phone || '',
      vehicle_number: r.vehicle_number || '',
      fare_amount: String(r.fare_amount || 0),
      notes: r.notes || '',
    })
  }

  const selectAssignDriver = (driverId: string) => {
    const d = drivers.find((x) => String(x.id) === driverId)
    setAssignForm((f) => ({
      ...f,
      driver_id: driverId,
      driver_phone: d?.phone_number || f.driver_phone,
      vehicle_number: d?.vehicle_number || f.vehicle_number,
    }))
  }

  const submitAssign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!assignReq || assignSaving) return
    if (!assignForm.driver_id) {
      setError('Select an ambulance driver')
      return
    }
    setAssignSaving(true)
    try {
      const d = drivers.find((x) => String(x.id) === assignForm.driver_id)
      const res = await fetch(`/api/pickup-requests/${assignReq.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driver_id: Number(assignForm.driver_id),
          driver_name: d?.driver_name ?? '',
          driver_phone: assignForm.driver_phone,
          vehicle_number: assignForm.vehicle_number,
          fare_amount: Number(assignForm.fare_amount) || 0,
          notes: assignForm.notes,
          status: 'confirmed',
        }),
      }).then((x) => x.json())
      if (!res.success) throw new Error(res.message ?? 'Failed to assign driver')
      setNotice(`Driver assigned & dispatch confirmed for trip #${assignReq.id}`)
      setAssignReq(null)
      await loadRequests()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign driver')
    } finally {
      setAssignSaving(false)
    }
  }

  const submitAction = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!actionReq || !reqAction || actionSaving) return
    setActionSaving(true)
    try {
      const patch: Record<string, unknown> = { ...actionForm }
      if (reqAction === 'edit' && actionForm.ambulance_id) patch.ambulance_id = Number(actionForm.ambulance_id)
      if (reqAction === 'assign') {
        patch.status = 'confirmed'
        patch.fare_amount = Number(actionForm.fare_amount) || 0
        if (actionForm.driver_id) {
          const drv = drivers.find((d) => String(d.id) === actionForm.driver_id)
          patch.driver_id = Number(actionForm.driver_id)
          patch.driver_name = drv?.driver_name ?? actionForm.driver_name
          patch.driver_phone = drv?.phone_number ?? actionForm.driver_phone
          patch.vehicle_number = drv?.vehicle_number ?? actionForm.vehicle_number
        }
      }
      if (reqAction === 'pay') patch.fare_amount = Number(actionForm.fare_amount) || 0
      const res = await fetch(`/api/pickup-requests/${actionReq.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }).then((x) => x.json())
      if (!res.success) throw new Error(res.message ?? 'Update failed')
      setNotice(
        reqAction === 'edit'
          ? `Pickup request #${actionReq.id} updated`
          : reqAction === 'assign'
            ? `Driver assigned to #${actionReq.id}`
            : `Payment recorded for #${actionReq.id}`
      )
      setReqAction(null)
      setActionReq(null)
      await loadRequests()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setActionSaving(false)
    }
  }

  const printReceipt = async (r: PickupRequest) => {
    const defaults = {
      hospitalName: 'LORDS HEALTH CARE (NURSING HOME)',
      address: '13/3, Circular 2nd Bye Lane, Kona Expressway, Shibpur, Howrah-711102, W.B.',
      phone: '8272904444 | Toll-Free: 1800-309-0895',
      email: 'patientdesk@lordshealthcare.org',
      website: 'www.lordshealthcare.org',
    }
    let settings = defaults
    try {
      const res = await fetch('/api/hospital-settings')
      const json = await res.json()
      if (res.ok && json?.success && json?.data) settings = { ...defaults, ...json.data }
    } catch {
      /* use defaults */
    }

    const hospitalName = settings.hospitalName || defaults.hospitalName
    const addressLine = escapeHtml(settings.address || defaults.address).replace(/\\n/g, '<br/>').replace(/\n/g, '<br/>')
    const unitLine = hospitalName.toUpperCase().includes('LORDS')
      ? '<div class="hunit">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>'
      : ''
    const logoUrl = `${window.location.origin}/assets/lords.png`
    const fare = Number(r.fare_amount || 0)
    const receiptNo = `AMB-REC-${String(r.id).padStart(5, '0')}`
    const paid = (r.payment_status || '').toLowerCase() === 'paid'

    const win = window.open('', '', 'width=820,height=900')
    if (!win) {
      setError('Popup blocked — allow popups to print the receipt')
      return
    }
    win.document.write(`
      <html><head><title>${escapeHtml(receiptNo)}</title><style>
        * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        @page { size: A5; margin: 8mm; }
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; color: #1e293b; font-size: 10.5px; }
        .header { display: flex; align-items: center; gap: 10px; }
        .header img { width: 56px; height: auto; }
        .hcenter { flex: 1; text-align: center; }
        .hname { font-size: 16px; font-weight: 900; text-transform: uppercase; color: #b91c1c; letter-spacing: .4px; }
        .hunit { font-size: 8.5px; font-weight: 700; letter-spacing: .8px; color: #b45309; margin-top: 1px; }
        .haddr { font-size: 8.5px; line-height: 1.45; color: #475569; margin-top: 3px; }
        .rbox { text-align: right; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 6px 9px; font-size: 9px; line-height: 1.6; color: #b91c1c; white-space: nowrap; }
        .red-bar { height: 3px; border-radius: 2px; background: linear-gradient(90deg,#b91c1c,#ef4444,#b91c1c); margin: 7px 0; }
        .ribbon { text-align: center; background: #b91c1c; color: #fff; font-size: 12px; font-weight: 800; letter-spacing: 3px; border-radius: 6px; padding: 5px 0; }
        .meta { display: flex; justify-content: space-between; gap: 8px; font-size: 9px; margin-top: 7px; flex-wrap: wrap; }
        .meta b { color: #b91c1c; }
        .info { margin-top: 7px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px 9px; font-size: 9.5px; }
        .row { display: flex; gap: 4px; padding: 1px 0; }
        .lbl { font-weight: 800; color: #b91c1c; min-width: 108px; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 14px; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 9.5px; }
        th { background: #b91c1c; color: #fff; font-size: 8.5px; text-transform: uppercase; padding: 4px 7px; text-align: left; }
        td { padding: 4px 7px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
        td.r { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .amount { margin-top: 9px; border: 2px solid #ef4444; border-radius: 10px; padding: 8px 12px; background: #fef2f2; text-align: center; }
        .amt-label { font-size: 8.5px; font-weight: 800; letter-spacing: 2px; color: #b91c1c; text-transform: uppercase; }
        .amt-value { font-size: 21px; font-weight: 900; color: #7f1d1d; margin: 2px 0; }
        .amt-words { font-size: 9px; font-style: italic; color: #475569; }
        .pill { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 8px; font-weight: 800; text-transform: uppercase; border: 1px solid #fecaca; background: #fef2f2; color: #b91c1c; }
        .paid { border-color:#a7f3d0; background:#ecfdf5; color:#047857; }
        .footer { margin-top: 14px; padding-top: 7px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 8px; color: #94a3b8; }
        .sign { text-align: center; margin-top: 16px; }
        .sign .line { border-top: 1px solid #334155; padding-top: 2px; font-size: 8.5px; font-weight: 700; color: #1e293b; }
        .sign .sub { font-size: 8px; color: #64748b; }
      </style></head><body>
        <div class="header">
          <img src="${logoUrl}" alt="Logo" onerror="this.style.display='none'" />
          <div class="hcenter">
            <div class="hname">${escapeHtml(hospitalName)}</div>
            ${unitLine}
            <div class="haddr">${addressLine}<br/>Email: ${escapeHtml(settings.email || defaults.email)} | Website: ${escapeHtml(settings.website || defaults.website)}<br/>Phone: ${escapeHtml(settings.phone || defaults.phone)}</div>
          </div>
          <div class="rbox">
            <div style="font-size:11px;font-weight:900;">AMBULANCE RECEIPT</div>
            <div>No: <b>${escapeHtml(receiptNo)}</b></div>
            <div>Date: <b>${escapeHtml(r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : new Date().toLocaleString('en-IN'))}</b></div>
          </div>
        </div>
        <div class="red-bar"></div>
        <div class="ribbon">MONEY RECEIPT · AMBULANCE SERVICE</div>
        <div class="meta">
          <span><b>Receipt:</b> ${escapeHtml(receiptNo)}</span>
          <span><b>Trip:</b> #${escapeHtml(r.id)}</span>
          <span><b>Service:</b> Emergency Medical Transport</span>
        </div>
        <div class="info">
          <div class="grid">
            <div class="row"><span class="lbl">Patient / Caller</span><span>:</span><span>${escapeHtml(r.name)}</span></div>
            <div class="row"><span class="lbl">Contact</span><span>:</span><span>${escapeHtml(r.phone_number)}</span></div>
            <div class="row"><span class="lbl">UHID / Reg ID</span><span>:</span><span>${escapeHtml(r.patient_id ? `#${r.patient_id}` : '—')}</span></div>
            <div class="row"><span class="lbl">Status</span><span>:</span><span>${escapeHtml((r.status || 'pending').toUpperCase())}</span></div>
            <div class="row"><span class="lbl">Ambulance</span><span>:</span><span>${escapeHtml(r.ambulance_name || 'Ambulance')}</span></div>
            <div class="row"><span class="lbl">Driver</span><span>:</span><span>${escapeHtml(r.driver_name || 'Hospital Duty Driver')}</span></div>
            <div class="row"><span class="lbl">Vehicle No</span><span>:</span><span>${escapeHtml(r.vehicle_number || '—')}</span></div>
            <div class="row"><span class="lbl">Payment</span><span>:</span><span class="pill ${paid ? 'paid' : ''}">${escapeHtml((r.payment_status || 'unpaid').toUpperCase())}</span></div>
          </div>
        </div>
        <table>
          <thead><tr><th>Description</th><th>Details</th><th class="r" style="width:90px;">Amount</th></tr></thead>
          <tbody>
            <tr><td>Emergency Ambulance Transport</td><td>${escapeHtml(r.pickup_area || r.pickup_address || 'Pickup')} → ${escapeHtml(r.destination_area || r.destination_address || 'Hospital')}</td><td class="r">₹${fare.toFixed(2)}</td></tr>
            <tr><td>Payment Mode</td><td>${escapeHtml(r.payment_method || 'Cash')}</td><td class="r"></td></tr>
          </tbody>
        </table>
        <div class="amount">
          <div class="amt-label">Amount Received${paid ? ' (Paid)' : ''}</div>
          <div class="amt-value">Rs. ${fare.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <div class="amt-words">${escapeHtml(amountInWords(fare))}</div>
        </div>
        <div class="sign">
          <div class="line">Authorized Billing Officer</div>
          <div class="sub">Lords Health Care Accounts</div>
        </div>
        <div class="footer">
          <span>Computer-generated receipt — no physical signature required. · Helpdesk: ${escapeHtml(settings.email || defaults.email)}</span>
          <span>${escapeHtml(hospitalName)}</span>
        </div>
        <script>window.onload=()=>window.print()</script>
      </body></html>`)
    win.document.close()
  }

  const openAddDriver = () => {
    setEditingDriver(null)
    setDriverForm({ driver_name: '', phone_number: '', alternate_phone: '', vehicle_number: '', vehicle_model: 'Force Traveller', ambulance_type: 'Ambulance ICU', license_no: '', address: '', status: 'available' })
    setDriverPhoto(null)
    setDriverModal(true)
  }

  const openEditDriver = (d: Driver) => {
    setEditingDriver(d)
    setDriverForm({
      driver_name: d.driver_name || '',
      phone_number: d.phone_number || '',
      alternate_phone: d.alternate_phone || '',
      vehicle_number: d.vehicle_number || '',
      vehicle_model: d.vehicle_model || '',
      ambulance_type: d.ambulance_type || 'Ambulance ICU',
      license_no: d.license_no || '',
      address: d.address || '',
      status: (d.status || 'available').toLowerCase(),
    })
    setDriverPhoto(null)
    setDriverModal(true)
  }

  const toggleDriverStatus = async (d: Driver, nextStatus: string) => {
    try {
      const res = await fetch(`/api/v1/ambulance/drivers/${d.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      }).then((x) => x.json())
      if (!res.success) throw new Error(res.message ?? 'Failed to update driver status')
      setNotice(`Driver ${d.driver_name} marked ${nextStatus.replace('_', ' ')}`)
      await loadDrivers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update driver status')
    }
  }

  const removeDriver = async (d: Driver) => {
    const ok = await swalConfirm(`Remove driver "${d.driver_name}" from active fleet?`, {
      confirmText: 'Remove',
      danger: true,
    })
    if (!ok) return
    try {
      const res = await fetch(`/api/v1/ambulance/drivers/${d.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!res.success) throw new Error(res.message ?? 'Failed to delete driver')
      setNotice(`Driver ${d.driver_name} removed from fleet`)
      await loadDrivers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete driver')
    }
  }

  const submitDriver = async (e: React.FormEvent) => {
    e.preventDefault()
    if (driverSaving || !driverForm.driver_name.trim() || !driverForm.phone_number.trim()) return
    setDriverSaving(true)
    try {
      const url = editingDriver ? `/api/v1/ambulance/drivers/${editingDriver.id}` : '/api/v1/ambulance/drivers'
      const res = await fetch(url, {
        method: editingDriver ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(driverForm),
      }).then((x) => x.json())
      if (!res.success) throw new Error(res.message ?? 'Failed to save driver')
      setNotice(editingDriver ? `Driver ${driverForm.driver_name} updated` : `Driver ${driverForm.driver_name} added to the fleet`)
      setDriverModal(false)
      setEditingDriver(null)
      setDriverForm({ driver_name: '', phone_number: '', alternate_phone: '', vehicle_number: '', vehicle_model: 'Force Traveller', ambulance_type: 'Ambulance ICU', license_no: '', address: '', status: 'available' })
      setDriverPhoto(null)
      await loadDrivers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save driver')
    } finally {
      setDriverSaving(false)
    }
  }

  const openAdd = () => {
    setEditItem(null)
    setName('')
    setFile(null)
    setModalError(null)
    if (fileRef.current) fileRef.current.value = ''
    setModalOpen(true)
  }

  const openEdit = (a: Ambulance) => {
    setEditItem(a)
    setName(a.name)
    setFile(null)
    setModalError(null)
    if (fileRef.current) fileRef.current.value = ''
    setModalOpen(true)
  }

  /** Local preview of the picked logo (revoked when it changes). */
  const filePreview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => {
    return () => {
      if (filePreview) URL.revokeObjectURL(filePreview)
    }
  }, [filePreview])

  const ACCEPTED = ['image/jpeg', 'image/pjpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']
  const MAX_LOGO_BYTES = 5 * 1024 * 1024

  const pickFile = (selected: File | null) => {
    setModalError(null)
    if (!selected) {
      setFile(null)
      return
    }
    if (!ACCEPTED.includes(selected.type.toLowerCase())) {
      setModalError(
        `"${selected.name}" is not a supported image. Use JPG, PNG, GIF or WEBP (this browser reported "${selected.type || 'unknown'}").`
      )
      setFile(null)
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    if (selected.size > MAX_LOGO_BYTES) {
      setModalError(
        `"${selected.name}" is ${(selected.size / 1024 / 1024).toFixed(1)} MB — the maximum is 5 MB.`
      )
      setFile(null)
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    setFile(selected)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving || !name.trim()) return
    setSaving(true)
    setError(null)
    setModalError(null)
    setNotice(null)
    try {
      const fd = new FormData()
      fd.append('name', name.trim())
      if (file) fd.append('logo', file)
      const url = editItem ? `/api/ambulances/${editItem.id}` : '/api/ambulances'
      const res = await fetch(url, { method: editItem ? 'PUT' : 'POST', body: fd })
      const text = await res.text()
      let r: { success?: boolean; message?: string } | null = null
      try {
        r = JSON.parse(text)
      } catch {
        /* non-JSON (proxy error page, 413) */
      }
      if (!res.ok || !r?.success) {
        throw new Error(
          r?.message ??
            `Upload failed (HTTP ${res.status}). The file may be too large, or the server rejected the request.`
        )
      }
      setNotice(editItem ? 'Ambulance category updated' : 'Ambulance category added')
      setModalOpen(false)
      await load()
    } catch (err) {
      // Keep the dialog open and show the failure next to the field that
      // caused it — the page-level banner sits behind the modal overlay.
      setModalError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (a: Ambulance) => {
    if (!(await swalConfirm(`Delete ${a.name}?`))) return
    setError(null)
    setNotice(null)
    try {
      const r = await fetch(`/api/ambulances/${a.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to delete')
      setNotice('Ambulance category deleted')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete')
    }
  }

  const tabs: Array<{ key: TabKey; label: string; icon: typeof Truck; count?: number }> = [
    { key: 'requests', label: 'Live Pickups', icon: Truck, count: reqStats.total },
    { key: 'drivers', label: 'Driver Fleet', icon: UserRound, count: drivers.length },
    { key: 'categories', label: 'Ambulance Vehicles', icon: AmbulanceIcon, count: items.length },
    { key: 'analytics', label: 'Fleet Analytics & Audit', icon: TrendingUp },
  ]

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[11.5px] font-bold text-red-700">
          {error}
          <button onClick={() => setError(null)}>✕</button>
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[11.5px] font-bold text-emerald-700">
          {notice}
          <button onClick={() => setNotice(null)}>✕</button>
        </div>
      ) : null}

      {/* cockpit header */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-300 bg-gradient-to-br from-white via-slate-50 to-sky-50 p-4 shadow-sm">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-sky-400/10 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative flex h-4 w-4 items-center justify-center">
              <span className="absolute h-full w-full animate-ping rounded-full bg-emerald-400/70" />
              <span className="relative h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
            <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-1 font-mono text-[9.5px] font-black uppercase text-emerald-800">Cockpit Active · 24x7 Dispatch</span>
            <span className="hidden rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-[9.5px] font-bold text-slate-600 sm:inline">System Latency: 22ms</span>
            <span className="hidden rounded-full border border-cyan-300 bg-cyan-100 px-2.5 py-1 font-mono text-[9.5px] font-bold text-cyan-800 md:inline">Gateway: Online</span>
          </div>
          <div className="hidden items-center gap-2 lg:flex">
            <span className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Emergency Telemetry</span>
            <svg viewBox="0 0 120 24" className="h-5 w-24"><path d="M0,12 L30,12 L35,4 L42,20 L48,8 L54,16 L58,12 L120,12" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
        </div>

        <div className="relative mt-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-black tracking-tight text-slate-900">
              <AmbulanceIcon className="h-5 w-5 text-red-500" /> Emergency Ambulance Command Center
            </h1>
            <p className="mt-1 max-w-3xl text-[11.5px] text-slate-600">
              Fleet allocation, real-time driver dispatch, automated WhatsApp alerts, live trip telemetry & official receipts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={openRequestModal} className="inline-flex items-center gap-1.5 rounded-full bg-red-500 px-3 py-2 text-[10.5px] font-black text-white shadow-sm transition hover:bg-red-600">
              <Plus className="h-3.5 w-3.5" /> New Pickup Request
            </button>
            <button type="button" onClick={() => setDriverModal(true)} className="inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-white px-3 py-2 text-[10.5px] font-bold text-sky-700 shadow-sm transition hover:bg-sky-50">
              <UserRound className="h-3.5 w-3.5" /> Add Driver
            </button>
            <button type="button" onClick={() => { setTab('categories'); openAdd() }} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-2 text-[10.5px] font-bold text-slate-700 shadow-sm transition hover:bg-slate-50">
              <AmbulanceIcon className="h-3.5 w-3.5 text-slate-500" /> Add Vehicle Type
            </button>
          </div>
        </div>

        <div className="relative mt-3 flex flex-wrap gap-2 border-t border-slate-200 pt-3">
          {tabs.map((t) => {
            const Icon = t.icon
            const active = tab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[10.5px] font-bold transition ${active ? 'bg-slate-900 text-white shadow' : 'border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
              >
                <Icon className={`h-3.5 w-3.5 ${t.key === 'requests' ? 'text-red-400' : t.key === 'drivers' ? 'text-amber-500' : t.key === 'categories' ? 'text-cyan-500' : 'text-emerald-500'}`} />
                {t.label}
                {t.count != null ? <span className={`rounded-full px-1.5 text-[9px] ${active ? 'bg-white/20' : 'bg-white'}`}>{t.count}</span> : null}
              </button>
            )
          })}
        </div>
      </section>

      {/* telemetry */}
      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-25 [background-image:linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(#e2e8f0_1px,transparent_1px)] [background-size:24px_24px]" />
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[8.5px] font-black uppercase tracking-wider text-cyan-700">Telemetry Vector</span>
                  <span className="font-mono text-[9px] text-slate-500">RADAR_FREQ: 2.4GHz</span>
                </div>
                <h3 className="mt-1 text-[12px] font-black text-slate-900">Emergency Dispatch Velocity &amp; Hourly Response Wave</h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[9.5px] font-semibold text-slate-600">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-cyan-500" /> Peak Dispatch Velocity</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Active Fleet En Route ({reqStats.confirmed})</span>
              </div>
            </div>
            <DispatchChart requests={requests} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[9px] text-slate-700">Avg. Dispatch Time: <b>4.2 Mins</b></span>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[9px] text-slate-700">GPS Precision: <b>99.4%</b></span>
              </div>
              <span className="font-mono text-[9px] text-slate-500">TOTAL TRIPS LOGGED: <b className="text-slate-900">{reqStats.total}</b></span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[8.5px] font-black uppercase tracking-wider text-emerald-700">Fleet Readiness</span>
              <h3 className="mt-1 text-[12px] font-black text-slate-900">Cockpit Unit Allocation</h3>
            </div>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[8.5px] text-slate-600">LIVE GAUGE</span>
          </div>
          {(() => {
            const standby = drivers.filter((d) => ['available', 'standby', 'on_duty'].includes((d.status || '').toLowerCase())).length
            const dispatched = drivers.filter((d) => ['dispatched', 'en_route', 'busy'].includes((d.status || '').toLowerCase())).length
            const queued = Math.max(0, drivers.length - standby - dispatched)
            const pct = drivers.length ? Math.round((standby / drivers.length) * 100) : 0
            const dash = 2 * Math.PI * 64
            return (
              <>
                <div className="relative my-3 flex items-center justify-center">
                  <svg viewBox="0 0 160 160" className="h-32 w-32">
                    <defs><linearGradient id="readinessGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#10b981" /><stop offset="100%" stopColor="#06b6d4" /></linearGradient></defs>
                    <circle cx="80" cy="80" r="64" fill="none" stroke="#f1f5f9" strokeWidth="14" />
                    <circle cx="80" cy="80" r="64" fill="none" stroke="url(#readinessGrad)" strokeWidth="14" strokeLinecap="round" transform="rotate(-90 80 80)" strokeDasharray={dash} strokeDashoffset={dash - (dash * pct) / 100} className="transition-all duration-700" />
                  </svg>
                  <div className="absolute text-center">
                    <p className="text-2xl font-black leading-none text-slate-900">{pct}<span className="text-sm text-slate-500">%</span></p>
                    <p className="text-[8px] font-bold uppercase tracking-wider text-slate-500">Standby Ready</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 border-t border-slate-100 pt-2 text-center">
                  <div><p className="text-[8.5px] text-slate-500">STANDBY</p><p className="text-sm font-black text-emerald-600">{standby}</p></div>
                  <div><p className="text-[8.5px] text-slate-500">DISPATCHED</p><p className="text-sm font-black text-cyan-600">{dispatched}</p></div>
                  <div><p className="text-[8.5px] text-slate-500">QUEUED</p><p className="text-sm font-black text-amber-600">{queued}</p></div>
                </div>
              </>
            )
          })()}
        </div>
      </div>

      {/* ── categories tab ── */}
      {tab === 'categories' ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[12.5px] font-black text-slate-800">Ambulance Categories & Vehicle Master</h2>
              <p className="text-[10.5px] text-slate-500">Vehicle icons, service specifications and active fleet categories.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search category…" className="h-8 w-40 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-sky-400 focus:bg-white" />
              </div>
              <button type="button" onClick={openAdd} className="inline-flex items-center gap-1.5 rounded-full bg-red-500 px-3.5 py-2 text-[10.5px] font-black text-white shadow-sm transition hover:bg-red-600">
                <Plus className="h-3.5 w-3.5" /> Add Category
              </button>
            </div>
          </div>

          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-56 animate-pulse rounded-2xl bg-slate-100" />)}
            </div>
          ) : filteredCategories.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-12 text-center">
              <AmbulanceIcon className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-600">No ambulance categories found</p>
              <p className="mt-0.5 text-xs text-slate-400">{search ? 'Try a different search.' : 'Add your first ambulance category.'}</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {filteredCategories.map((a) => (
                <div key={a.id} className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg">
                  <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-red-500 via-orange-400 to-amber-400" />
                  <div className="p-3">
                    <div className="mb-3 flex items-start gap-2.5">
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-sky-50 shadow-sm">
                        {a.logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={a.logo} alt={`${a.name} logo`} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                        ) : (
                          <AmbulanceIcon className="h-7 w-7 text-sky-500" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-black text-slate-900" title={a.name}>{a.name}</p>
                        <span className="mt-1 inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[8.5px] font-black text-red-600">Category #{a.id}</span>
                        <p className="mt-1 flex items-center gap-1 text-[9px] font-bold text-emerald-600"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Active in Service</p>
                      </div>
                    </div>

                    <div className="mb-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-50 p-2 text-[9.5px]">
                      <div>
                        <p className="text-slate-400">Asset</p>
                        <p className="truncate font-bold text-sky-600">{a.logo ? 'Verified' : 'Default'}</p>
                      </div>
                      <div>
                        <p className="text-slate-400">Type</p>
                        <p className="truncate font-bold text-slate-700">Emergency</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => openEdit(a)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 text-[9.5px] font-bold text-sky-700 transition hover:bg-sky-100"><Pencil className="h-3 w-3" /> Edit</button>
                      <button type="button" onClick={() => void remove(a)} className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[9.5px] font-bold text-red-600 transition hover:bg-red-100"><Trash2 className="h-3 w-3" /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* ── requests tab ── */}
      {tab === 'requests' ? (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="grid grid-cols-2 gap-2 p-3 md:grid-cols-3 xl:grid-cols-5">
            {[
              { label: 'Total Trips', value: reqStats.total, color: '#0284c7', bg: '#eff6ff' },
              { label: 'Pending', value: reqStats.pending, color: '#d97706', bg: '#fffbeb' },
              { label: 'Confirmed', value: reqStats.confirmed, color: '#2563eb', bg: '#eff6ff' },
              { label: 'Completed', value: reqStats.completed, color: '#059669', bg: '#ecfdf5' },
              { label: 'Paid Revenue', value: `₹${reqStats.paid.toLocaleString('en-IN')}`, color: '#0d9488', bg: '#f0fdfa' },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-slate-200 p-2.5" style={{ background: k.bg }}>
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">{k.label}</p>
                <p className="mt-0.5 text-xl font-black tabular-nums" style={{ color: k.color }}>{k.value}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-100 px-3 py-2">
            <div className="flex flex-wrap gap-1">
              {(['today', 'yesterday', 'week', 'month', 'all', 'custom'] as DatePreset[]).map((p) => (
                <button key={p} type="button" onClick={() => { setDatePreset(p); setReqPage(1) }} className={`rounded-full px-2.5 py-1 text-[10px] font-bold capitalize transition ${datePreset === p ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>{p === 'week' ? '7 days' : p}</button>
              ))}
              {datePreset === 'custom' ? (
                <span className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                  <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="bg-transparent text-[9.5px] font-semibold text-slate-700 outline-none" />
                  <span className="text-[9px] text-slate-400">→</span>
                  <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="bg-transparent text-[9.5px] font-semibold text-slate-700 outline-none" />
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                <input value={reqSearch} onChange={(e) => setReqSearch(e.target.value)} placeholder="Search requests…" className="h-8 w-40 rounded-lg border border-slate-200 bg-slate-50 pl-7 pr-2 text-[10.5px] font-semibold text-slate-700 outline-none focus:border-sky-400 focus:bg-white" />
              </div>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-semibold text-slate-600 outline-none">
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <Link href="/pickup-requests" className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 text-[10px] font-bold text-sky-700 hover:bg-sky-100"><ExternalLink className="h-3 w-3" /> Manage</Link>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px] border-collapse text-left">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-200 bg-slate-100/95 text-[9.5px] font-black uppercase tracking-wider text-slate-500 backdrop-blur">
                  <th className="px-3 py-2.5">No</th>
                  <th className="px-3 py-2.5">Patient &amp; Contact</th>
                  <th className="px-3 py-2.5">Route (Pickup → Destination)</th>
                  <th className="px-3 py-2.5">Assigned Vehicle &amp; Driver</th>
                  <th className="px-3 py-2.5">Fare &amp; Payment</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Action Cockpit</th>
                </tr>
              </thead>
              <tbody>
                {requestsLoading ? (
                  <tr><td colSpan={8} className="px-3 py-12 text-center text-[11px] text-slate-400">Loading pickup requests…</td></tr>
                ) : pagedRequests.length === 0 ? (
                  <tr><td colSpan={8} className="px-3 py-12 text-center text-[11px] text-slate-400">No pickup requests for this range.</td></tr>
                ) : pagedRequests.map((r, idx) => (
                  <tr key={r.id} className="group border-b border-slate-100 text-[11px] font-semibold text-slate-700 transition-colors even:bg-slate-50/40 hover:bg-sky-50/60">
                    <td className="px-3 py-2.5 font-bold tabular-nums text-slate-400">{(reqPage - 1) * reqPageSize + idx + 1}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-500 to-rose-700 text-[11px] font-black text-white shadow-sm">
                          {(r.name || 'P').trim().charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-black text-slate-800">{r.name}</p>
                          <a href={`tel:${r.phone_number}`} className="flex items-center gap-1 text-[9.5px] text-slate-500 hover:text-sky-600"><Phone className="h-2.5 w-2.5 text-emerald-500" />{r.phone_number}</a>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="truncate text-[10.5px] text-slate-700"><span className="mr-1 text-red-500">●</span>{r.pickup_area || r.pickup_address || '—'}</p>
                      <p className="truncate pl-3 text-[10px] text-slate-500"><span className="mr-1 text-sky-500">↳</span>{r.destination_area || r.destination_address || '—'}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="truncate text-[10.5px] font-bold text-slate-700">{r.ambulance_name || '—'}</p>
                      <p className="truncate text-[9.5px] text-slate-500">{r.driver_name || 'No driver assigned'}{r.vehicle_number ? ` · ${r.vehicle_number}` : ''}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="text-[11px] font-black text-slate-800">₹{Number(r.fare_amount || 0).toLocaleString('en-IN')}</p>
                      <span className={`inline-flex rounded-full border px-1.5 py-0.5 text-[8.5px] font-black capitalize ${r.payment_status === 'paid' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>{r.payment_status || 'unpaid'}</span>
                    </td>
                    <td className="px-3 py-2.5 text-[10.5px]">{fmtDate(r.createdAt)}</td>
                    <td className="px-3 py-2.5">
                      <select
                        value={(r.status || 'pending').toLowerCase()}
                        onChange={(e) => void quickUpdate(r, { status: e.target.value })}
                        title="Click to update status"
                        className={`h-7 min-w-[120px] rounded-full border px-2 text-[9px] font-black uppercase outline-none ${statusClasses(r.status)}`}
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed / En Route</option>
                        <option value="completed">Completed / Dropped</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openEditRequest(r)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50" title="Edit request"><Pencil className="h-3 w-3" /></button>
                        <button type="button" onClick={() => openAssign(r)} className="rounded-lg border border-sky-200 p-1.5 text-sky-600 hover:bg-sky-50" title="Assign / reassign driver"><UserRound className="h-3 w-3" /></button>
                        <button type="button" onClick={() => openPay(r)} className="rounded-lg border border-emerald-200 p-1.5 text-emerald-600 hover:bg-emerald-50" title="Record fare payment"><CreditCard className="h-3 w-3" /></button>
                        <button type="button" onClick={() => setReceiptReq(r)} className="rounded-lg border border-slate-300 p-1.5 text-slate-700 hover:bg-slate-100" title="Money receipt"><FileText className="h-3 w-3" /></button>
                        <button type="button" onClick={() => void deleteRequest(r)} className="rounded-lg border border-red-200 p-1.5 text-red-500 hover:bg-red-50" title="Delete"><Trash2 className="h-3 w-3" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-[10.5px] text-slate-500">
            <span>Page {reqPage} of {reqPages} · {filteredRequests.length} requests</span>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setReqPage((p) => Math.max(1, p - 1))} disabled={reqPage <= 1} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold disabled:opacity-40"><ChevronLeft className="h-3 w-3" /> Prev</button>
              <button type="button" onClick={() => setReqPage((p) => Math.min(reqPages, p + 1))} disabled={reqPage >= reqPages} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold disabled:opacity-40">Next <ChevronRight className="h-3 w-3" /></button>
            </div>
          </div>
        </section>
      ) : null}

      {/* ── drivers tab ── */}
      {tab === 'drivers' ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[12.5px] font-black text-slate-800">Driver Fleet Management</h2>
              <p className="text-[10.5px] text-slate-500">Emergency drivers, vehicle numbers, licenses and availability.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input value={driverSearch} onChange={(e) => setDriverSearch(e.target.value)} placeholder="Search drivers…" className="h-8 w-48 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-sky-400 focus:bg-white" />
              </div>
              <button type="button" onClick={openAddDriver} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-[10.5px] font-black text-white hover:bg-sky-700"><Plus className="h-3.5 w-3.5" /> Add Driver</button>
            </div>
          </div>
          {driversLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-100" />)}</div>
          ) : filteredDrivers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-12 text-center text-[11px] font-semibold text-slate-400">No drivers found.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {filteredDrivers.map((d) => {
                const driverStatus = (d.status || 'available').toLowerCase()
                return (
                  <div key={d.id} className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg">
                    <span
                      aria-hidden
                      className="absolute inset-x-0 top-0 h-1"
                      style={{ background: driverStatus === 'available' ? '#10b981' : driverStatus === 'on_duty' ? '#0ea5e9' : '#f59e0b' }}
                    />
                    <div className="p-3">
                      <div className="flex items-start gap-2.5">
                        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-[15px] font-black text-white shadow-md ring-2 ring-white">
                          <span aria-hidden>{(d.driver_name || 'D').trim().charAt(0).toUpperCase()}</span>
                          {d.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={d.photo_url} alt={d.driver_name} className="absolute inset-0 h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                          ) : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-black text-slate-900">{d.driver_name}</p>
                          <p className="truncate text-[10px] font-medium text-slate-500">{d.vehicle_model || d.ambulance_type || 'Ambulance Driver'}</p>
                          <div className="mt-1 flex items-center gap-1.5">
                            <span className={`rounded-full border px-1.5 py-0.5 text-[8.5px] font-black capitalize ${statusClasses(d.status)}`}>{d.status?.replace('_', ' ') || 'available'}</span>
                            <span className="flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[8.5px] font-black text-amber-600">★ {Number(d.rating || 0).toFixed(1)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-[10.5px] text-slate-600">
                        <p className="flex items-center gap-1.5"><Phone className="h-3 w-3 shrink-0 text-slate-400" /><a href={`tel:${d.phone_number}`} className="truncate font-semibold hover:text-sky-600">{d.phone_number || '—'}</a></p>
                        <p className="flex items-center gap-1.5"><Truck className="h-3 w-3 shrink-0 text-slate-400" /><span className="truncate">{d.vehicle_number || 'No vehicle'}</span></p>
                        <p className="flex items-center gap-1.5"><BadgeCheck className="h-3 w-3 shrink-0 text-slate-400" /><span className="truncate">{d.license_no || 'License not recorded'}</span></p>
                        {d.address ? <p className="truncate text-[9.5px] text-slate-400">📍 {d.address}</p> : null}
                      </div>

                      <div className="mt-2.5 flex items-center gap-1.5">
                        <a href={`tel:${d.phone_number}`} className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 text-[9.5px] font-bold text-sky-700 transition hover:bg-sky-100"><Phone className="h-3 w-3" /> Call</a>
                        <select
                          aria-label={`Status for ${d.driver_name}`}
                          value={driverStatus}
                          onChange={(e) => toggleDriverStatus(d, e.target.value)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-[9px] font-bold text-slate-700 outline-none"
                        >
                          <option value="available">Available</option>
                          <option value="on_duty">On Duty</option>
                          <option value="off_duty">Off Duty</option>
                        </select>
                        <button type="button" onClick={() => openEditDriver(d)} className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100" title="Edit Driver"><Pencil className="h-3 w-3" /></button>
                        <button type="button" onClick={() => removeDriver(d)} className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 transition hover:bg-red-100" title="Delete Driver"><Trash2 className="h-3 w-3" /></button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* ── analytics tab ── */}
      {tab === 'analytics' ? (
        <section className="flex flex-col gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[12.5px] font-black text-slate-800">Fleet Analytics & Audit</h2>
                <p className="text-[10.5px] text-slate-500">Date-range trip, status and revenue report.</p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {(['today', 'yesterday', 'week', 'month', 'all'] as DatePreset[]).map((p) => (
                  <button key={p} type="button" onClick={() => setDatePreset(p)} className={`rounded-full px-2.5 py-1 text-[10px] font-bold capitalize transition ${datePreset === p ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>{p === 'week' ? '7 days' : p}</button>
                ))}
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-7 rounded-lg border border-slate-200 bg-white px-1.5 text-[10px] font-bold text-slate-600 outline-none">
                  <option value="all">All Status</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <select value={reportPayment} onChange={(e) => setReportPayment(e.target.value)} className="h-7 rounded-lg border border-slate-200 bg-white px-1.5 text-[10px] font-bold text-slate-600 outline-none">
                  <option value="all">All Payments</option>
                  <option value="paid">Paid</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="partial">Partial</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
            {[
              { label: 'Total Trips', value: reqStats.total.toLocaleString(), color: '#0284c7', icon: Truck },
              { label: 'Completed', value: reqStats.completed.toLocaleString(), color: '#059669', icon: CheckCircle2 },
              { label: 'Gross Billed', value: `₹${reqStats.grossFare.toLocaleString('en-IN')}`, color: '#7c3aed', icon: TrendingUp },
              { label: 'Collected', value: `₹${reqStats.paid.toLocaleString('en-IN')}`, color: '#0d9488', icon: BadgeCheck },
              { label: 'Outstanding', value: `₹${reqStats.outstanding.toLocaleString('en-IN')}`, color: '#dc2626', icon: Activity },
              { label: 'Fleet Drivers', value: drivers.length.toLocaleString(), color: '#d97706', icon: UserRound },
            ].map((k) => {
              const Icon = k.icon
              return (
                <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">{k.label}</p>
                    <Icon className="h-3.5 w-3.5" style={{ color: k.color }} />
                  </div>
                  <p className="mt-0.5 text-lg font-black tabular-nums" style={{ color: k.color }}>{k.value}</p>
                </div>
              )
            })}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-3 py-2.5">
              <p className="text-[11.5px] font-black text-slate-800">Day-by-Day Aggregation</p>
            </div>
            <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-4">
              {Object.entries(
                requests.reduce<Record<string, { count: number; completed: number; paid: number }>>((acc, r) => {
                  const key = r.createdAt ? localDay(new Date(r.createdAt)) : 'unknown'
                  const row = acc[key] ?? { count: 0, completed: 0, paid: 0 }
                  row.count++
                  if ((r.status || '') === 'completed') row.completed++
                  if (r.payment_status === 'paid') row.paid += Number(r.fare_amount || 0)
                  acc[key] = row
                  return acc
                }, {})
              ).sort(([a], [b]) => b.localeCompare(a)).slice(0, 8).map(([day, row]) => (
                <div key={day} className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
                  <p className="text-[9.5px] font-black uppercase tracking-wider text-slate-500">{day}</p>
                  <p className="mt-0.5 text-lg font-black text-slate-800">{row.count} <span className="text-[9px] font-bold text-slate-400">trips</span></p>
                  <p className="text-[9.5px] font-semibold text-slate-500">{row.completed} completed · ₹{row.paid.toLocaleString('en-IN')} collected</p>
                </div>
              ))}
              {requests.length === 0 ? <p className="col-span-full py-4 text-center text-[10.5px] text-slate-400">No trips in this range.</p> : null}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
              <p className="text-[11.5px] font-black text-slate-800">Itemized Trip Records</p>
              <span className="text-[10px] text-slate-400">{filteredRequests.filter((r) => reportPayment === 'all' || (r.payment_status || 'unpaid') === reportPayment).length} trips</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] border-collapse text-left">
                <thead>
                  <tr className="bg-slate-50 text-[9px] font-black uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Patient</th>
                    <th className="px-3 py-2">Route</th>
                    <th className="px-3 py-2">Driver</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Payment</th>
                    <th className="px-3 py-2 text-right">Fare</th>
                    <th className="px-3 py-2">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRequests.filter((r) => reportPayment === 'all' || (r.payment_status || 'unpaid') === reportPayment).length === 0 ? (
                    <tr><td colSpan={8} className="px-3 py-10 text-center text-[10.5px] text-slate-400">No trips in this range.</td></tr>
                  ) : filteredRequests.filter((r) => reportPayment === 'all' || (r.payment_status || 'unpaid') === reportPayment).slice(0, 50).map((r) => (
                    <tr key={r.id} className="border-t border-slate-100 text-[10.5px] font-semibold text-slate-700">
                      <td className="px-3 py-2 font-black text-slate-500">#{r.id}</td>
                      <td className="px-3 py-2"><p className="font-bold text-slate-800">{r.name}</p><p className="text-[9px] text-slate-500">{r.phone_number}</p></td>
                      <td className="px-3 py-2"><p className="truncate">{r.pickup_area} → {r.destination_area}</p></td>
                      <td className="px-3 py-2">{r.driver_name || '—'}</td>
                      <td className="px-3 py-2"><span className={`rounded-full border px-1.5 py-0.5 text-[8.5px] font-black capitalize ${statusClasses(r.status)}`}>{r.status || 'pending'}</span></td>
                      <td className="px-3 py-2"><span className={`rounded-full border px-1.5 py-0.5 text-[8.5px] font-black capitalize ${r.payment_status === 'paid' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>{r.payment_status || 'unpaid'}</span></td>
                      <td className="px-3 py-2 text-right font-black text-slate-800">₹{Number(r.fare_amount || 0).toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2 text-[9.5px]">{fmtDate(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {/* money receipt modal */}
      {receiptReq ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setReceiptReq(null)} />
          <div className="relative flex max-h-[calc(100vh-110px)] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between bg-gradient-to-br from-red-700 to-red-500 px-4 py-3 text-white">
              <h2 className="flex items-center gap-2 text-[13px] font-black"><Truck className="h-4 w-4" /> Emergency Ambulance Money Receipt</h2>
              <button type="button" onClick={() => setReceiptReq(null)} className="rounded-lg p-1.5 hover:bg-white/20" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-slate-200 pb-3">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-[16px] font-black text-red-600"><span className="text-lg">＋</span> LORDS HEALTH CARE</h3>
                    <p className="text-[10px] font-medium text-slate-500">(A Unit of MJJ Enterprises Pvt. Ltd.)</p>
                    <p className="text-[10px] text-slate-500">13, 3, Kona Expressway, Naora, Shibpur, Howrah, WB - 711103</p>
                    <p className="text-[10px] text-slate-500">📞 Emergency Desk: <b>8272904444</b> | Toll-Free: <b>1800-309-0895</b></p>
                  </div>
                  <div className="text-right">
                    <span className="mb-1 inline-flex rounded-full bg-red-500 px-2.5 py-1 text-[9px] font-black uppercase text-white">🚑 Ambulance Service</span>
                    <p className="text-[12px] font-black text-slate-900">AMB-REC-{String(receiptReq.id).padStart(5, '0')}</p>
                    <p className="text-[10px] text-slate-500">Date: {receiptReq.createdAt ? new Date(receiptReq.createdAt).toLocaleString('en-IN') : '—'}</p>
                  </div>
                </div>

                <div className="my-3 grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
                  <div><p className="text-[9px] font-bold uppercase text-slate-400">Patient / Caller Name</p><p className="text-[12px] font-black text-slate-800">{receiptReq.name}</p></div>
                  <div><p className="text-[9px] font-bold uppercase text-slate-400">Contact Phone</p><p className="text-[12px] font-black text-slate-800">{receiptReq.phone_number}</p></div>
                  <div><p className="text-[9px] font-bold uppercase text-slate-400">Patient UHID / Reg ID</p><p className="text-[11px] font-bold text-sky-600">#{receiptReq.patient_id ?? '—'}</p></div>
                  <div><p className="text-[9px] font-bold uppercase text-slate-400">Status Confirmation</p><span className={`inline-flex rounded border px-2 py-0.5 text-[9px] font-black uppercase ${statusClasses(receiptReq.status)}`}>{receiptReq.status || 'pending'}</span></div>
                </div>

                <div className="mb-3 rounded-lg border border-slate-200 p-3">
                  <h4 className="mb-2 border-b border-slate-200 pb-1.5 text-[11px] font-black text-slate-800">🚑 Ambulance Dispatch &amp; Route Information</h4>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div><p className="text-[9.5px] text-slate-500">Ambulance Vehicle:</p><p className="text-[11px] font-bold text-slate-800">{receiptReq.ambulance_name || 'Ambulance'}</p></div>
                    <div><p className="text-[9.5px] text-slate-500">Assigned Driver:</p><p className="text-[11px] font-bold text-slate-800">{receiptReq.driver_name || 'Hospital Duty Driver'}</p></div>
                    <div><p className="text-[9.5px] text-slate-500">Vehicle Number:</p><p className="text-[11px] font-semibold text-slate-800">{receiptReq.vehicle_number || '—'}</p></div>
                    <div><p className="text-[9.5px] text-slate-500">Trip Type:</p><p className="text-[11px] font-semibold text-red-600">Emergency Medical Transport</p></div>
                    <div className="sm:col-span-2"><p className="text-[9.5px] text-slate-500">Pickup Location:</p><p className="text-[11px] font-medium text-slate-800">{receiptReq.pickup_area || receiptReq.pickup_address || '—'}</p></div>
                    <div className="sm:col-span-2"><p className="text-[9.5px] text-slate-500">Destination Hospital:</p><p className="text-[11px] font-medium text-slate-800">{receiptReq.destination_area || receiptReq.destination_address || '—'}</p></div>
                  </div>
                </div>

                <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[10.5px]">
                  <div className="mb-1.5 flex justify-between"><span className="text-slate-500">Total Service Charges:</span><span className="font-semibold text-slate-800">₹{Number(receiptReq.fare_amount || 0).toLocaleString('en-IN')}</span></div>
                  <div className="mb-1.5 flex justify-between"><span className="text-slate-500">Payment Mode:</span><span className="font-semibold uppercase text-slate-800">{receiptReq.payment_method || 'Cash'}</span></div>
                  <div className="mb-1.5 flex justify-between"><span className="text-slate-500">Transaction ID:</span><span className="font-mono text-[9.5px] text-slate-700">{receiptReq.notes || `CASH_AMB_${receiptReq.id}`}</span></div>
                  <div className="mt-1.5 flex justify-between border-t border-slate-200 pt-2"><span className="text-[11px] font-black text-slate-900">Amount Received (Full Payment):</span><span className="text-[14px] font-black text-emerald-600">₹{Number(receiptReq.fare_amount || 0).toLocaleString('en-IN')}</span></div>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-200 pt-3">
                  <p className="max-w-[340px] text-[9px] leading-relaxed text-slate-500">
                    * This is a computer-generated digital money receipt and does not require a physical signature.<br />
                    * 24x7 Assistance &amp; Hospital Helpdesk: support@lordshealthcare.com
                  </p>
                  <div className="text-center">
                    <div className="h-9" />
                    <p className="border-t border-slate-700 pt-0.5 text-[9.5px] font-bold text-slate-800">Authorized Billing Officer</p>
                    <p className="text-[8.5px] text-slate-500">Lords Health Care Accounts</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setReceiptReq(null)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600">Close</button>
              <button type="button" onClick={() => printReceipt(receiptReq)} className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-4 py-2 text-[11px] font-black text-white shadow-md transition hover:bg-sky-700"><FileText className="h-3.5 w-3.5" /> Print Receipt</button>
            </div>
          </div>
        </div>
      ) : null}

      {/* payment modal */}
      {payReq ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setPayReq(null)} />
          <form onSubmit={submitPay} className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-br from-emerald-700 to-emerald-500 px-4 py-3 text-white">
              <div>
                <h2 className="flex items-center gap-2 text-[13px] font-black"><CreditCard className="h-4 w-4" /> Record Ambulance Payment</h2>
                <p className="text-[9.5px] font-medium text-emerald-100">Trip #{payReq.id} · {payReq.name}</p>
              </div>
              <button type="button" onClick={() => setPayReq(null)} className="rounded-lg p-1.5 hover:bg-white/20" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[10.5px]">
                <p className="flex justify-between"><span className="text-slate-500">Patient:</span><b className="text-slate-800">{payReq.name}</b></p>
                <p className="mt-0.5 flex justify-between"><span className="text-slate-500">Route:</span><b className="max-w-[70%] truncate text-slate-800">{payReq.pickup_area} → {payReq.destination_area}</b></p>
                <p className="mt-0.5 flex justify-between"><span className="text-slate-500">Current payment:</span><b className="uppercase text-amber-600">{payReq.payment_status || 'unpaid'}</b></p>
              </div>

              <label className="mb-3 block">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Amount Paid (₹) <span className="text-red-500">*</span></span>
                <input type="number" min={0} required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
              </label>

              <label className="mb-3 block">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Payment Mode</span>
                <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white">
                  <option value="Cash">Cash on Drop</option>
                  <option value="UPI">UPI / QR Code</option>
                  <option value="Credit/Debit Card">Credit / Debit Card</option>
                  <option value="Net Banking">Net Banking</option>
                </select>
              </label>

              <label className="mb-1 block">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Transaction ID / Reference</span>
                <input value={payForm.transaction_id} onChange={(e) => setPayForm({ ...payForm, transaction_id: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" />
              </label>
            </div>

            <div className="flex shrink-0 justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setPayReq(null)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600">Close</button>
              <button type="submit" disabled={paySaving} className="rounded-full bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-2 text-[11px] font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-50">{paySaving ? 'Verifying…' : 'Verify Payment & Send Receipt'}</button>
            </div>
          </form>
        </div>
      ) : null}

      {/* assign driver modal */}
      {assignReq ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setAssignReq(null)} />
          <form onSubmit={submitAssign} className="relative flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-br from-red-700 to-red-500 px-4 py-3 text-white">
              <h2 className="flex items-center gap-2 text-[13px] font-black"><Truck className="h-4 w-4" /> Assign Ambulance Driver</h2>
              <button type="button" onClick={() => setAssignReq(null)} className="rounded-lg p-1.5 hover:bg-white/20" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="font-black text-slate-800">{assignReq.name}</span>
                  <span className="rounded-full bg-red-500 px-2 py-0.5 text-[9px] font-black text-white">Trip #{assignReq.id}</span>
                </div>
                <p className="flex items-center gap-1 text-[10.5px] text-slate-500"><Phone className="h-3 w-3" /> {assignReq.phone_number}</p>
                <p className="mt-1 flex items-start gap-1 text-[10.5px] text-slate-500"><span className="text-red-500">📍</span> <strong>Pickup:</strong> {assignReq.pickup_area || assignReq.pickup_address || '—'}</p>
                <p className="mt-0.5 flex items-start gap-1 text-[10.5px] text-slate-500"><span className="text-sky-500">🏥</span> <strong>Destination:</strong> {assignReq.destination_area || assignReq.destination_address || '—'}</p>
              </div>

              <label className="mb-3 block">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Select Ambulance Driver <span className="text-red-500">*</span></span>
                <select required value={assignForm.driver_id} onChange={(e) => selectAssignDriver(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-red-400 focus:bg-white">
                  <option value="">— Choose Available Driver —</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>{d.driver_name} ({d.phone_number}){d.vehicle_number ? ` - ${d.vehicle_number}` : ''} [{(d.status || 'available').toUpperCase()}]</option>
                  ))}
                </select>
              </label>

              <div className="mb-3 grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Driver Phone</span>
                  <input required value={assignForm.driver_phone} onChange={(e) => setAssignForm({ ...assignForm, driver_phone: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-red-400 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Vehicle Plate No</span>
                  <input value={assignForm.vehicle_number} onChange={(e) => setAssignForm({ ...assignForm, vehicle_number: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-red-400 focus:bg-white" />
                </label>
              </div>

              <label className="mb-3 block">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Trip Fare (₹)</span>
                <input type="number" min={0} required value={assignForm.fare_amount} onChange={(e) => setAssignForm({ ...assignForm, fare_amount: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-red-400 focus:bg-white" />
              </label>

              <label className="mb-2 block">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Emergency Instructions / Notes</span>
                <textarea rows={2} value={assignForm.notes} onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })} placeholder="e.g. Oxygen support needed, patient on 3rd floor…" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11.5px] font-semibold outline-none focus:border-red-400 focus:bg-white" />
              </label>

              <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[9.5px] font-semibold text-emerald-800">
                <b>3-Tier WhatsApp Trigger:</b> Confirming immediately dispatches coordinated WhatsApp alerts to the patient, driver and admin.
              </p>
            </div>

            <div className="flex shrink-0 justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setAssignReq(null)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600">Cancel</button>
              <button type="submit" disabled={assignSaving} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-red-600 to-red-500 px-4 py-2 text-[11px] font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-50">
                <Truck className="h-3.5 w-3.5" /> {assignSaving ? 'Dispatching…' : 'Confirm & Dispatch (3-Tier WA)'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* assign / payment / edit request modal */}
      {reqAction && actionReq ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => { setReqAction(null); setActionReq(null) }} />
          <form onSubmit={submitAction} className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#091e42] to-sky-800 px-4 py-3 text-white">
              <h2 className="text-[12px] font-black">{reqAction === 'edit' ? 'Edit Pickup Request' : reqAction === 'assign' ? 'Assign / Reassign Driver' : 'Record Fare Payment'} <span className="text-cyan-300">#{actionReq.id}</span></h2>
              <button type="button" onClick={() => { setReqAction(null); setActionReq(null) }} className="rounded-lg p-1.5 hover:bg-white/10" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid gap-2.5 p-4">
              {reqAction === 'edit' ? (
                <>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Patient Name</span><input value={actionForm.name || ''} onChange={(e) => setActionForm({ ...actionForm, name: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white" /></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Phone</span><input value={actionForm.phone_number || ''} onChange={(e) => setActionForm({ ...actionForm, phone_number: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white" /></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Pickup Area</span><input value={actionForm.pickup_area || ''} onChange={(e) => setActionForm({ ...actionForm, pickup_area: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white" /></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Destination</span><input value={actionForm.destination_area || ''} onChange={(e) => setActionForm({ ...actionForm, destination_area: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white" /></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Ambulance Type</span><select value={actionForm.ambulance_id || ''} onChange={(e) => setActionForm({ ...actionForm, ambulance_id: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white">{items.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Status</span><select value={actionForm.status || 'pending'} onChange={(e) => setActionForm({ ...actionForm, status: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white"><option value="pending">Pending</option><option value="confirmed">Confirmed / En Route</option><option value="completed">Completed / Dropped</option><option value="cancelled">Cancelled</option></select></label>
                </>
              ) : null}

              {reqAction === 'assign' ? (
                <>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Select Driver</span><select value={actionForm.driver_id || ''} onChange={(e) => setActionForm({ ...actionForm, driver_id: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white"><option value="">— Choose driver —</option>{drivers.map((d) => <option key={d.id} value={d.id}>{d.driver_name} · {d.phone_number}{d.vehicle_number ? ` · ${d.vehicle_number}` : ''}</option>)}</select></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Fare Amount (₹)</span><input type="number" min={0} value={actionForm.fare_amount || '0'} onChange={(e) => setActionForm({ ...actionForm, fare_amount: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white" /></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Notes</span><textarea rows={2} value={actionForm.notes || ''} onChange={(e) => setActionForm({ ...actionForm, notes: e.target.value })} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white" /></label>
                  <p className="rounded-lg bg-sky-50 px-2 py-1.5 text-[9.5px] font-semibold text-sky-700">Status will be set to Confirmed / En Route.</p>
                </>
              ) : null}

              {reqAction === 'pay' ? (
                <>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Fare Amount (₹)</span><input type="number" min={0} value={actionForm.fare_amount || '0'} onChange={(e) => setActionForm({ ...actionForm, fare_amount: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white" /></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Payment Status</span><select value={actionForm.payment_status || 'unpaid'} onChange={(e) => setActionForm({ ...actionForm, payment_status: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white"><option value="unpaid">Unpaid</option><option value="paid">Paid</option><option value="partial">Partial</option></select></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Payment Method</span><select value={actionForm.payment_method || 'Cash'} onChange={(e) => setActionForm({ ...actionForm, payment_method: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white"><option>Cash</option><option>UPI</option><option>Card</option><option>Online</option></select></label>
                  <label className="block"><span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Transaction ID</span><input value={actionForm.transaction_id || ''} onChange={(e) => setActionForm({ ...actionForm, transaction_id: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-sky-400 focus:bg-white" /></label>
                </>
              ) : null}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => { setReqAction(null); setActionReq(null) }} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600">Cancel</button>
              <button type="submit" disabled={actionSaving} className="rounded-full bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2 text-[11px] font-black text-white disabled:opacity-50">{actionSaving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </div>
      ) : null}

      {/* add driver modal */}
      {driverModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setDriverModal(false)} />
          <form onSubmit={submitDriver} className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-br from-slate-800 to-slate-950 px-4 py-3 text-white">
              <h2 className="text-[13px] font-black">{editingDriver ? 'Edit Ambulance Driver' : 'Register New Ambulance Driver'}</h2>
              <button type="button" onClick={() => setDriverModal(false)} className="rounded-lg p-1.5 hover:bg-white/10" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Driver Full Name <span className="text-red-500">*</span></span>
                  <input value={driverForm.driver_name} onChange={(e) => setDriverForm({ ...driverForm, driver_name: e.target.value })} required placeholder="e.g. Subhash Das" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-slate-500 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Primary Mobile Number <span className="text-red-500">*</span></span>
                  <input value={driverForm.phone_number} onChange={(e) => setDriverForm({ ...driverForm, phone_number: e.target.value })} required placeholder="10-digit mobile" inputMode="tel" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-slate-500 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Vehicle Number Plate</span>
                  <input value={driverForm.vehicle_number} onChange={(e) => setDriverForm({ ...driverForm, vehicle_number: e.target.value })} placeholder="e.g. WB 02 AB 1234" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-slate-500 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Ambulance Category</span>
                  <select value={driverForm.ambulance_type} onChange={(e) => setDriverForm({ ...driverForm, ambulance_type: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-slate-500 focus:bg-white">
                    <option value="Ambulance ICU">Ambulance ICU</option>
                    <option value="Ambulance">Basic Life Support Ambulance</option>
                    <option value="Cardiac Ambulance">Cardiac Ambulance</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Vehicle Model</span>
                  <input value={driverForm.vehicle_model} onChange={(e) => setDriverForm({ ...driverForm, vehicle_model: e.target.value })} placeholder="e.g. Force Traveller / Tata Winger" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-slate-500 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Driving License Number</span>
                  <input value={driverForm.license_no} onChange={(e) => setDriverForm({ ...driverForm, license_no: e.target.value })} placeholder="e.g. WB12201900123" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-slate-500 focus:bg-white" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Status</span>
                  <select value={driverForm.status} onChange={(e) => setDriverForm({ ...driverForm, status: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-slate-500 focus:bg-white">
                    <option value="available">Available (On Stand)</option>
                    <option value="on_duty">On Duty (En Route)</option>
                    <option value="off_duty">Off Duty</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Upload Driver Photo / ID</span>
                  <input type="file" accept="image/*" onChange={(e) => setDriverPhoto(e.target.files?.[0] ?? null)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-slate-200 file:px-2 file:py-1 file:text-[10px] file:font-bold file:text-slate-700" />
                  {driverPhoto ? <span className="mt-1 block text-[9.5px] text-slate-500">{driverPhoto.name}</span> : null}
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[10px] font-black text-slate-600">Address / Base Stand Location</span>
                  <input value={driverForm.address} onChange={(e) => setDriverForm({ ...driverForm, address: e.target.value })} placeholder="e.g. Howrah Station Stand / Lords Emergency Bay" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-slate-500 focus:bg-white" />
                </label>
              </div>
            </div>

            <div className="flex shrink-0 justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setDriverModal(false)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600">Cancel</button>
              <button type="submit" disabled={driverSaving} className="rounded-full bg-slate-900 px-4 py-2 text-[11px] font-black text-white transition hover:bg-slate-800 disabled:opacity-50">{driverSaving ? 'Saving…' : editingDriver ? 'Save Changes' : 'Register Driver'}</button>
            </div>
          </form>
        </div>
      ) : null}

      {/* new emergency pickup request modal */}
      {reqModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setReqModal(false)} />
          <form onSubmit={submitRequest} className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-red-500 to-red-600 px-4 py-3 text-white">
              <div>
                <h2 className="text-[13px] font-black">{editPickup ? 'Edit Pickup Request' : 'New Emergency Ambulance Request'}</h2>
                <p className="text-[10px] font-medium text-red-100">{editPickup ? `Update dispatch details for request #${editPickup.id}.` : 'Log a dispatch request and auto-fill registered patient details.'}</p>
              </div>
              <button type="button" onClick={() => setReqModal(false)} aria-label="Close" className="rounded-lg p-1.5 transition hover:bg-white/20"><X className="h-4 w-4" /></button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {/* patient picker */}
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Select Registered Patient (Auto-fills Details)</label>
                  <div className="relative">
                    <div className="flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] shadow-sm">
                      <UserRound className="h-4 w-4 shrink-0 text-slate-400" />
                      <input
                        value={patientQuery}
                        onChange={(e) => {
                          setPatientQuery(e.target.value)
                          setPatientId('')
                          setPatientPicked(false)
                          schedulePatientSearch(e.target.value)
                        }}
                        placeholder="Search all patients by name, phone or UHID…"
                        className="min-w-0 flex-1 bg-transparent font-semibold text-slate-800 outline-none placeholder:text-slate-400"
                      />
                      {patientsLoading ? <span className="text-[9px] font-bold text-slate-400">searching…</span> : null}
                      {patientPicked ? (
                        <>
                          <BadgeCheck className="h-4 w-4 text-emerald-500" />
                          <button type="button" onClick={() => { setPatientId(''); setPatientQuery(''); setPatientPicked(false); schedulePatientSearch('') }} className="rounded-full p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Clear selection"><X className="h-3.5 w-3.5" /></button>
                        </>
                      ) : null}
                    </div>
                    {!patientPicked ? (
                      <div className="absolute z-10 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                        {patientMatches.length === 0 ? (
                          <p className="px-2 py-2 text-[11px] text-slate-400">No matching patient</p>
                        ) : patientMatches.map((p) => (
                          <button key={p.id} type="button" onClick={() => selectPatient(p)} className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-sky-50">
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

                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Caller / Patient Name <span className="text-red-500">*</span></span>
                  <input value={reqForm.name} onChange={(e) => setReqForm({ ...reqForm, name: e.target.value })} maxLength={100} required className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none focus:border-red-400 focus:bg-white focus:ring-2 focus:ring-red-100" />
                </label>

                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Emergency Mobile Number <span className="text-red-500">*</span></span>
                  <input value={reqForm.phone} onChange={(e) => setReqForm({ ...reqForm, phone: e.target.value })} maxLength={20} required inputMode="tel" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none focus:border-red-400 focus:bg-white focus:ring-2 focus:ring-red-100" />
                </label>

                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Ambulance Service Type</span>
                  <select value={reqForm.ambulance_id} onChange={(e) => setReqForm({ ...reqForm, ambulance_id: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none focus:border-red-400 focus:bg-white">
                    <option value="">Select Vehicle</option>
                    {items.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Initial Status</span>
                  <select value={reqForm.status} onChange={(e) => setReqForm({ ...reqForm, status: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none focus:border-red-400 focus:bg-white">
                    <option value="pending">Pending Dispatch</option>
                    <option value="confirmed">Confirmed / En Route</option>
                  </select>
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Pickup Location / Area <span className="text-red-500">*</span></span>
                  <input value={reqForm.pickupArea} onChange={(e) => setReqForm({ ...reqForm, pickupArea: e.target.value })} maxLength={100} required placeholder="e.g. Park Circus 7-point crossing" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none placeholder:text-slate-400 focus:border-red-400 focus:bg-white focus:ring-2 focus:ring-red-100" />
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Destination Hospital <span className="text-red-500">*</span></span>
                  <input value={reqForm.destinationArea} onChange={(e) => setReqForm({ ...reqForm, destinationArea: e.target.value })} maxLength={100} required placeholder="e.g. Lords Hospital Main Trauma Center" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none focus:border-red-400 focus:bg-white focus:ring-2 focus:ring-red-100" />
                </label>
              </div>
            </div>

            <div className="flex shrink-0 justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setReqModal(false)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600 transition hover:bg-slate-100">Cancel</button>
              <button type="submit" disabled={reqSaving} className="rounded-full bg-gradient-to-r from-red-500 to-red-600 px-4 py-2 text-[11px] font-black text-white shadow-sm transition hover:brightness-110 disabled:opacity-50">
                {reqSaving ? 'Saving…' : editPickup ? 'Save Changes' : 'Log Pickup Request'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* category modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <form onSubmit={save} className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#091e42] to-sky-800 px-4 py-3 text-white">
              <h2 className="text-[11px] font-black uppercase tracking-wider">{editItem ? 'Edit Ambulance Category' : 'Add Ambulance Category'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex flex-col gap-3 p-4">
              <label className="block">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Ambulance Name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="e.g. Ambulance ICU" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-100" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Logo {editItem ? '(leave empty to keep current)' : '(optional)'}</span>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={(e) => pickFile(e.target.files?.[0] ?? null)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-sky-600 hover:file:bg-sky-100" />
                <span className="mt-1 block text-[10px] font-semibold text-slate-400">JPG, PNG, GIF or WEBP — max 5 MB.</span>
              </label>
              {modalError ? (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
                  <span className="mt-0.5">⚠</span>
                  <span>{modalError}</span>
                </div>
              ) : null}
              {editItem?.logo && !file ? (
                <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={editItem.logo} alt="Current logo" className="h-14 w-14 rounded-lg border object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                  <p className="text-[11px] font-semibold text-slate-500">Current logo</p>
                </div>
              ) : null}
              {file && filePreview ? (
                <div className="flex items-center gap-3 rounded-xl bg-sky-50 px-3 py-2 ring-1 ring-sky-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={filePreview} alt="Selected logo preview" className="h-14 w-14 rounded-lg border border-sky-200 bg-white object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-bold text-slate-700">{file.name}</p>
                    <p className="text-[10px] font-semibold text-slate-500">{(file.size / 1024).toFixed(0)} KB — will upload on save</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null)
                      if (fileRef.current) fileRef.current.value = ''
                    }}
                    className="rounded-lg px-2 py-1 text-[10px] font-black text-sky-700 hover:bg-sky-100"
                  >
                    Remove
                  </button>
                </div>
              ) : null}
              <div className="flex gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={saving || !name.trim()} className="flex-1 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2.5 text-sm font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-50">{saving ? 'Saving…' : editItem ? 'Update' : 'Save'}</button>
              </div>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
