'use client'

/**
 * Ported from legacy `pages/Emr dummy/CampingManagement.jsx`
 * (route `/CampingManagement`, sidebar "Camping Management").
 *
 * Legacy shape kept: Camping Events / Lead Management tabs, per-tab search,
 * camping table (Action menu, SL No, name, location, dates, Active badge,
 * organizer, contact, participants), leads table with camping filter, Print
 * Report modal opening a print-ready window, and the wide drawer with the
 * camping form + hospital/external doctors section or the lead form (leads
 * only attachable to still-active campings).
 *
 * Legacy differences worth naming:
 *
 * 1. Data comes from the tenant-gated `/api/camping*` endpoints instead of
 *    the unscoped legacy endpoints; searches are debounced server-side.
 * 2. Doctor specialities resolve server-side from doctormaster so attached
 *    rows stay truthful; the print HTML escapes user content.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Eye,
  PencilLine,
  Plus,
  Printer,
  Search,
  Stethoscope,
  TentTree,
  Trash2,
  X,
} from 'lucide-react'
import { swalAlert, swalConfirm, swalError } from '@/lib/swal'

type Camping = {
  camping_id: number
  camping_name: string
  location: string
  start_date: string | null
  end_date: string | null
  organizer_name: string
  contact_details: string
  participants_count: number | null
  remarks: string | null
  created_at?: string | null
  _count?: { camping_doctors: number; camping_leads: number }
}

type Lead = {
  lead_id: number
  camping_id: number
  camping_name?: string
  lead_name: string
  phone: string
  email: string | null
  age: number | null
  address: string | null
  interest_level: string | null
  source: string | null
  remarks: string | null
  created_at?: string | null
}

type DoctorRow = {
  DoctorId: number
  Doctor: string | null
  Qualification: string | null
}

type CampingDoctor = {
  id: number | string
  doctor_id: number | null
  DoctorName: string
  Speciality: string | null
  hospital: string | null
  is_external: boolean
}

type Tab = 'camping' | 'leads'
type ModalKind = 'add' | 'edit' | 'view'

type FormState = {
  camping_name: string
  location: string
  start_date: string
  end_date: string
  organizer_name: string
  contact_details: string
  participants_count: string
  remarks: string
  camping_id: string
  lead_name: string
  phone: string
  email: string
  age: string
  address: string
  interest_level: string
  source: string
}

const EMPTY_FORM: FormState = {
  camping_name: '',
  location: '',
  start_date: '',
  end_date: '',
  organizer_name: '',
  contact_details: '',
  participants_count: '',
  remarks: '',
  camping_id: '',
  lead_name: '',
  phone: '',
  email: '',
  age: '',
  address: '',
  interest_level: 'High',
  source: 'Website',
}

const INTEREST_LEVELS = ['High', 'Medium', 'Low']
const SOURCES = ['Website', 'Social Media', 'Referral', 'Advertisement', 'Walk-in']

function isCampActive(endDate: string | null | undefined): boolean {
  if (!endDate) return false
  const end = new Date(endDate.length <= 10 ? `${endDate}T00:00:00` : endDate)
  if (Number.isNaN(end.getTime())) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  end.setHours(0, 0, 0, 0)
  return end >= today
}

function fmtDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value.length <= 10 ? `${value}T00:00:00` : value)
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export default function CampingManagementPage() {
  const [activeTab, setActiveTab] = useState<Tab>('camping')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [campings, setCampings] = useState<Camping[]>([])
  const [campingSearch, setCampingSearch] = useState('')
  const [campingPage, setCampingPage] = useState(1)
  const [campingTotalPages, setCampingTotalPages] = useState(1)
  const [campingsAll, setCampingsAll] = useState<Camping[]>([])

  const [leads, setLeads] = useState<Lead[]>([])
  const [leadsSearch, setLeadsSearch] = useState('')
  const [leadsPage, setLeadsPage] = useState(1)
  const [leadsTotalPages, setLeadsTotalPages] = useState(1)
  const [selectedCamping, setSelectedCamping] = useState('')

  const [doctors, setDoctors] = useState<DoctorRow[]>([])
  const [campingDoctors, setCampingDoctors] = useState<CampingDoctor[]>([])
  const [selectedDoctor, setSelectedDoctor] = useState('')
  const [doctorType, setDoctorType] = useState<'hospital' | 'external'>('hospital')
  const [externalDoctor, setExternalDoctor] = useState({ name: '', speciality: '', hospital: '' })

  const [showModal, setShowModal] = useState(false)
  const [modalKind, setModalKind] = useState<ModalKind>('add')
  const [selectedItem, setSelectedItem] = useState<Camping | Lead | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const [showPrintModal, setShowPrintModal] = useState(false)
  const [printCampingId, setPrintCampingId] = useState('')
  const [printing, setPrinting] = useState(false)

  const fetchCampings = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ page: String(campingPage), limit: '20' })
      if (campingSearch.trim()) params.set('search', campingSearch.trim())
      const r = await fetch(`/api/camping?${params}`, { signal }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to fetch camping records')
      setCampings(r.data ?? [])
      setCampingTotalPages(Math.max(1, r.pagination?.totalPages ?? 1))
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [campingPage, campingSearch])

  const fetchCampingsAll = useCallback(async () => {
    try {
      const r = await fetch('/api/camping?page=1&limit=500').then((x) => x.json())
      if (r.success) setCampingsAll(r.data ?? [])
    } catch {
      /* filter dropdowns stay empty */
    }
  }, [])

  const fetchLeads = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ page: String(leadsPage), limit: '20' })
      if (leadsSearch.trim()) params.set('search', leadsSearch.trim())
      if (selectedCamping) params.set('camping_id', selectedCamping)
      const r = await fetch(`/api/camping-leads?${params}`, { signal }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to fetch lead records')
      setLeads(r.data ?? [])
      setLeadsTotalPages(Math.max(1, r.pagination?.totalPages ?? 1))
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [leadsPage, leadsSearch, selectedCamping])

  const fetchDoctors = useCallback(async () => {
    try {
      const r = await fetch('/api/doctors').then((x) => x.json())
      if (r.success) setDoctors(r.data ?? [])
    } catch {
      /* doctor picker stays empty */
    }
  }, [])

  const fetchCampingDoctors = useCallback(async (campingId: number) => {
    try {
      const r = await fetch(`/api/camping-doctors/${campingId}`).then((x) => x.json())
      if (r.success) setCampingDoctors(r.data ?? [])
      else setCampingDoctors([])
    } catch {
      setCampingDoctors([])
    }
  }, [])

  useEffect(() => {
    // Directory + filter data, once. Tab lists load below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchDoctors()
    void fetchCampingsAll()
  }, [fetchDoctors, fetchCampingsAll])

  useEffect(() => {
    const ctrl = new AbortController()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (activeTab === 'camping') void fetchCampings(ctrl.signal)
    else void fetchLeads(ctrl.signal)
    return () => ctrl.abort()
  }, [activeTab, fetchCampings, fetchLeads])

  // Search keystrokes reset to page 1 (debounced); the loader above refetches.
  useEffect(() => {
    const t = setTimeout(() => {
      if (activeTab === 'camping') setCampingPage(1)
      else setLeadsPage(1)
    }, 350)
    return () => clearTimeout(t)
  }, [campingSearch, leadsSearch, activeTab])

  useEffect(() => {
    if (!openMenu) return
    const h = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpenMenu(null)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [openMenu])

  const set = (field: keyof FormState, value: string) =>
    setForm((f) => ({ ...f, [field]: value }))

  const openAdd = () => {
    setForm(EMPTY_FORM)
    setSelectedItem(null)
    setModalKind('add')
    setCampingDoctors([])
    setSelectedDoctor('')
    setExternalDoctor({ name: '', speciality: '', hospital: '' })
    setFormError(null)
    setShowModal(true)
  }

  const openRow = (kind: ModalKind, item: Camping | Lead) => {
    setSelectedItem(item)
    setModalKind(kind)
    setFormError(null)
    setOpenMenu(null)
    if (activeTab === 'camping') {
      const c = item as Camping
      setForm({
        ...EMPTY_FORM,
        camping_name: c.camping_name || '',
        location: c.location || '',
        start_date: (c.start_date ?? '').slice(0, 10),
        end_date: (c.end_date ?? '').slice(0, 10),
        organizer_name: c.organizer_name || '',
        contact_details: c.contact_details || '',
        participants_count: c.participants_count === null || c.participants_count === undefined ? '' : String(c.participants_count),
        remarks: c.remarks || '',
      })
      setCampingDoctors([])
      void fetchCampingDoctors(c.camping_id)
    } else {
      const l = item as Lead
      setForm({
        ...EMPTY_FORM,
        camping_id: String(l.camping_id),
        lead_name: l.lead_name || '',
        phone: l.phone || '',
        email: l.email || '',
        age: l.age === null || l.age === undefined ? '' : String(l.age),
        address: l.address || '',
        interest_level: l.interest_level || 'High',
        source: l.source || 'Website',
        remarks: l.remarks || '',
      })
    }
    setShowModal(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      if (activeTab === 'camping') {
        const payload = {
          camping_name: form.camping_name.trim(),
          location: form.location.trim(),
          start_date: form.start_date || null,
          end_date: form.end_date || null,
          organizer_name: form.organizer_name.trim(),
          contact_details: form.contact_details.trim(),
          participants_count: form.participants_count === '' ? 0 : Number(form.participants_count),
          remarks: form.remarks.trim() || null,
        }
        if (modalKind === 'edit' && selectedItem && 'camping_id' in selectedItem) {
          const r = await fetch(`/api/camping/${selectedItem.camping_id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
          if (!r.success) throw new Error(r.message || 'Failed to save camping')
        } else {
          const r = await fetch('/api/camping', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
          if (!r.success) throw new Error(r.message || 'Failed to save camping')
          const newId: number | undefined = r.data?.camping_id
          // Doctors staged while adding attach one by one, like the legacy screen.
          if (newId && campingDoctors.length > 0) {
            for (const doc of campingDoctors) {
              await fetch('/api/camping-doctors', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  camping_id: newId,
                  doctor_id: doc.doctor_id,
                  doctor_name: doc.DoctorName,
                  speciality: doc.Speciality,
                  hospital: doc.hospital,
                  is_external: doc.is_external,
                }),
              })
            }
          }
        }
        setShowModal(false)
        setCampingDoctors([])
        await Promise.all([fetchCampings(), fetchCampingsAll()])
      } else {
        const payload = {
          camping_id: form.camping_id === '' ? null : Number(form.camping_id),
          lead_name: form.lead_name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || null,
          age: form.age === '' ? null : Number(form.age),
          address: form.address.trim() || null,
          interest_level: form.interest_level,
          source: form.source,
          remarks: form.remarks.trim() || null,
        }
        if (modalKind === 'edit' && selectedItem && 'lead_id' in selectedItem) {
          const r = await fetch(`/api/camping-leads/${selectedItem.lead_id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
          if (!r.success) throw new Error(r.message || 'Failed to save lead')
        } else {
          const r = await fetch('/api/camping-leads', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
          if (!r.success) throw new Error(r.message || 'Failed to save lead')
        }
        setShowModal(false)
        await fetchLeads()
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save record')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    setOpenMenu(null)
    if (!(await swalConfirm('Are you sure you want to delete this record?'))) return
    try {
      const url = activeTab === 'camping' ? `/api/camping/${id}` : `/api/camping-leads/${id}`
      const r = await fetch(url, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to delete record')
      if (activeTab === 'camping') await Promise.all([fetchCampings(), fetchCampingsAll()])
      else await fetchLeads()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete record')
    }
  }

  const addDoctor = async () => {
    if (modalKind === 'view') return
    if (doctorType === 'hospital') {
      if (!selectedDoctor) return
      const doc = doctors.find((d) => String(d.DoctorId) === selectedDoctor)
      if (!doc) return
      if (modalKind === 'add' || !selectedItem || !('camping_id' in selectedItem)) {
        if (campingDoctors.some((d) => d.doctor_id === doc.DoctorId)) return
        setCampingDoctors((prev) => [
          ...prev,
          {
            id: `temp_${Date.now()}`,
            doctor_id: doc.DoctorId,
            DoctorName: doc.Doctor || `Doctor ${doc.DoctorId}`,
            Speciality: doc.Qualification || 'N/A',
            hospital: null,
            is_external: false,
          },
        ])
        setSelectedDoctor('')
      } else {
        const r = await fetch('/api/camping-doctors', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ camping_id: selectedItem.camping_id, doctor_id: doc.DoctorId }),
        }).then((x) => x.json())
        if (!r.success) {
          setFormError(r.message || 'Failed to add doctor')
          return
        }
        setSelectedDoctor('')
        await fetchCampingDoctors(selectedItem.camping_id)
      }
    } else {
      if (!externalDoctor.name.trim()) return
      if (modalKind === 'add' || !selectedItem || !('camping_id' in selectedItem)) {
        setCampingDoctors((prev) => [
          ...prev,
          {
            id: `temp_${Date.now()}`,
            doctor_id: null,
            DoctorName: externalDoctor.name.trim(),
            Speciality: externalDoctor.speciality.trim() || null,
            hospital: externalDoctor.hospital.trim() || null,
            is_external: true,
          },
        ])
        setExternalDoctor({ name: '', speciality: '', hospital: '' })
      } else {
        const r = await fetch('/api/camping-doctors', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            camping_id: selectedItem.camping_id,
            doctor_id: null,
            doctor_name: externalDoctor.name.trim(),
            speciality: externalDoctor.speciality.trim() || null,
            hospital: externalDoctor.hospital.trim() || null,
          }),
        }).then((x) => x.json())
        if (!r.success) {
          setFormError(r.message || 'Failed to add doctor')
          return
        }
        setExternalDoctor({ name: '', speciality: '', hospital: '' })
        await fetchCampingDoctors(selectedItem.camping_id)
      }
    }
  }

  const removeDoctor = async (rowId: number | string) => {
    if (modalKind === 'add' || typeof rowId === 'string') {
      setCampingDoctors((prev) => prev.filter((d) => d.id !== rowId))
      return
    }
    if (!selectedItem || !('camping_id' in selectedItem)) return
    const r = await fetch(`/api/camping-doctors/${rowId}`, { method: 'DELETE' }).then((x) => x.json())
    if (!r.success) {
      setFormError(r.message || 'Failed to remove doctor')
      return
    }
    await fetchCampingDoctors(selectedItem.camping_id)
  }

  const handlePrint = async () => {
    if (!printCampingId) {
      swalAlert('Please select a camping')
      return
    }
    setPrinting(true)
    try {
      const [campingRes, leadsRes, docsRes] = await Promise.all([
        fetch(`/api/camping/${printCampingId}`).then((x) => x.json()),
        fetch(`/api/camping-leads?camping_id=${printCampingId}&limit=1000`).then((x) => x.json()),
        fetch(`/api/camping-doctors/${printCampingId}`).then((x) => x.json()),
      ])
      if (!campingRes.success) throw new Error(campingRes.message || 'Camping not found')
      const camping = campingRes.data as Camping
      const allLeads: Lead[] = leadsRes.success ? (leadsRes.data ?? []) : []
      const docs: CampingDoctor[] = docsRes.success ? (docsRes.data ?? []) : []

      const win = window.open('', '_blank')
      if (!win) throw new Error('Popup blocked - allow popups to print the report')
      win.document.write(`<html><head><title>Camping Leads Report - ${esc(camping.camping_name)}</title>
<style>
body{font-family:Arial,sans-serif;padding:20px}
.header{text-align:center;margin-bottom:30px;border-bottom:3px solid #333;padding-bottom:20px}
.header h1{margin:0;color:#2c3e50}
.camping-info{background:#f8f9fa;padding:20px;border-radius:8px}
.content-wrapper{display:flex;gap:20px;margin-bottom:30px}
.left-section{flex:1}.right-section{flex:1}
.info-row{display:flex;margin-bottom:10px}
.info-label{font-weight:bold;width:150px;color:#555}
.doctors-section{padding:20px;background:#e3f2fd;border-radius:8px}
.doctor-item{padding:10px;margin:8px 0;background:#fff;border-left:4px solid #2196f3;border-radius:4px}
table{width:100%;border-collapse:collapse;margin-top:20px}
th{background:#2c3e50;color:#fff;padding:12px;text-align:left}
td{padding:10px;border-bottom:1px solid #ddd}
.badge{padding:4px 8px;border-radius:4px;font-size:12px;color:#fff}
.badge-high{background:#4caf50}.badge-medium{background:#ff9800}.badge-low{background:#9e9e9e}
.footer{margin-top:30px;text-align:center;color:#777;font-size:12px}
@media print{.no-print{display:none}}
</style></head><body>
<div class="header"><h1>Lords Healthcare - Camping Report</h1>
<p style="color:#666;margin-top:10px;">Generated on ${esc(new Date().toLocaleString())}</p></div>
<div class="content-wrapper"><div class="left-section"><div class="camping-info">
<h2 style="margin-top:0;color:#2c3e50;border-bottom:2px solid #ddd;padding-bottom:10px;">Camping Details</h2>
<div class="info-row"><span class="info-label">Name:</span><span><strong>${esc(camping.camping_name)}</strong></span></div>
<div class="info-row"><span class="info-label">Location:</span><span>${esc(camping.location)}</span></div>
<div class="info-row"><span class="info-label">Start Date:</span><span>${esc(fmtDate(camping.start_date))}</span></div>
<div class="info-row"><span class="info-label">End Date:</span><span>${esc(fmtDate(camping.end_date))}</span></div>
<div class="info-row"><span class="info-label">Organizer:</span><span>${esc(camping.organizer_name)}</span></div>
<div class="info-row"><span class="info-label">Contact:</span><span>${esc(camping.contact_details)}</span></div>
<div class="info-row"><span class="info-label">Participants:</span><span>${esc(camping.participants_count ?? 0)}</span></div>
${camping.remarks ? `<div class="info-row"><span class="info-label">Remarks:</span><span>${esc(camping.remarks)}</span></div>` : ''}
</div></div>
<div class="right-section"><div class="doctors-section">
<h2 style="margin-top:0;color:#1976d2;border-bottom:2px solid #90caf9;padding-bottom:10px;">Doctors (${docs.length})</h2>
${docs.length > 0 ? docs.map((doc, idx) => `
<div class="doctor-item"><strong style="font-size:16px;">${idx + 1}. ${esc(doc.DoctorName)}</strong>
${doc.is_external ? '<span class="badge" style="background:#ff9800;margin-left:8px;">External</span>' : '<span class="badge" style="background:#4caf50;margin-left:8px;">Hospital</span>'}
<div style="margin-top:5px;color:#666;">${esc(doc.Speciality || 'N/A')}</div>
${doc.hospital ? `<div style="margin-top:3px;color:#2196f3;">${esc(doc.hospital)}</div>` : ''}</div>`).join('') : '<p style="text-align:center;color:#999;padding:20px;">No doctors assigned</p>'}
</div></div></div>
<h3 style="color:#2c3e50;margin-top:30px;">Lead Management (${allLeads.length} Leads)</h3>
<table><thead><tr><th>#</th><th>Patient Name</th><th>Phone</th><th>Email</th><th>Age</th><th>Interest Level</th><th>Source</th><th>Address</th></tr></thead><tbody>
${allLeads.map((lead, index) => `<tr><td>${index + 1}</td><td><strong>${esc(lead.lead_name)}</strong></td><td>${esc(lead.phone)}</td><td>${esc(lead.email || 'N/A')}</td><td>${esc(lead.age ?? 'N/A')}</td><td><span class="badge badge-${esc((lead.interest_level || 'low').toLowerCase())}">${esc(lead.interest_level)}</span></td><td>${esc(lead.source)}</td><td>${esc(lead.address || 'N/A')}</td></tr>`).join('')}
</tbody></table>
<div class="footer"><p><strong>Lords Healthcare</strong> | Camping Management System</p><p>This is a computer-generated report</p></div>
<button class="no-print" onclick="window.print()" style="position:fixed;top:20px;right:20px;padding:10px 20px;background:#2196f3;color:#fff;border:none;border-radius:5px;cursor:pointer;">Print</button>
</body></html>`)
      win.document.close()
      setShowPrintModal(false)
      setPrintCampingId('')
    } catch (e) {
      swalError(e instanceof Error ? e.message : 'Failed to generate report')
    } finally {
      setPrinting(false)
    }
  }

  const readOnly = modalKind === 'view'
  const activeCampings = campingsAll.filter((c) => isCampActive(c.end_date))

  const interestPill = (level: string | null) => {
    const s = (level ?? '').toLowerCase()
    return s === 'high'
      ? 'bg-emerald-100 text-emerald-700'
      : s === 'medium'
        ? 'bg-amber-100 text-amber-700'
        : 'bg-slate-200 text-slate-600'
  }

  const menuId = (kind: Tab, id: number) => `${kind}:${id}`

  const actionMenu = (kind: Tab, id: number, item: Camping | Lead) => (
    <div className="relative" ref={openMenu === menuId(kind, id) ? menuRef : undefined}>
      <button
        onClick={(e) => {
          e.stopPropagation()
          setOpenMenu(openMenu === menuId(kind, id) ? null : menuId(kind, id))
        }}
        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-2.5 py-1.5 text-xs font-bold text-blue-600 hover:bg-blue-50"
      >
        Action <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {openMenu === menuId(kind, id) && (
        <div className="absolute left-0 z-20 mt-1 w-32 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          {(
            [
              { label: 'View', Icon: Eye, fn: () => openRow('view', item) },
              { label: 'Edit', Icon: PencilLine, fn: () => openRow('edit', item) },
              { label: 'Delete', Icon: Trash2, fn: () => void handleDelete(id), danger: true },
            ] as const
          ).map(({ label, Icon, fn, ...rest }) => (
            <button
              key={label}
              onClick={fn}
              className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-bold hover:bg-slate-50 ${
                'danger' in rest ? 'text-red-600' : 'text-slate-700'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )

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

      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-teal-600/40" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow-lg shadow-emerald-500/40">
              <TentTree className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-emerald-300">Marketing</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                Camping{' '}
                <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                  Management
                </span>
              </h1>
              <p className="mt-1 text-[13px] text-slate-300">
                {activeTab === 'camping' ? 'Camping events, doctors and schedules' : 'Patient leads per camping'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={activeTab === 'camping' ? campingSearch : leadsSearch}
                onChange={(e) => (activeTab === 'camping' ? setCampingSearch(e.target.value) : setLeadsSearch(e.target.value))}
                placeholder="Search..."
                className="w-full rounded-2xl border border-white/10 bg-white/[0.06] py-2.5 pl-10 pr-3 text-[13px] font-medium text-white shadow-sm outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-500/20"
              />
            </div>
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-2.5 text-[13px] font-black text-white shadow-lg shadow-emerald-500/30 hover:brightness-110"
            >
              <Plus className="h-4 w-4" /> Add New
            </button>
            {activeTab === 'leads' && (
              <button
                onClick={() => setShowPrintModal(true)}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 px-5 py-2.5 text-[13px] font-black text-white shadow-lg shadow-sky-500/30 hover:brightness-110"
              >
                <Printer className="h-4 w-4" /> Print Report
              </button>
            )}
          </div>
        </div>
        <div className="relative mt-5 flex gap-2">
          {(['camping', 'leads'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`rounded-xl px-4 py-2 text-[13px] font-bold transition-all ${
                activeTab === t ? 'bg-white text-slate-900 shadow-md' : 'border border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              {t === 'camping' ? 'Camping Events' : 'Lead Management'}
            </button>
          ))}
        </div>
      </div>

      {/* Leads camping filter */}
      {activeTab === 'leads' && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-3xl border border-white bg-white px-5 py-3.5 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
          <TentTree className="h-4 w-4 text-slate-400" />
          <select
            value={selectedCamping}
            onChange={(e) => {
              setSelectedCamping(e.target.value)
              setLeadsPage(1)
            }}
            className="min-w-[240px] cursor-pointer rounded-2xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-bold text-slate-600 outline-none focus:border-emerald-400"
          >
            <option value="">All Campings</option>
            {campingsAll.map((c) => (
              <option key={c.camping_id} value={c.camping_id}>
                {c.camping_name} - {c.location} ({isCampActive(c.end_date) ? 'Active' : 'Inactive'})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Tables */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        {activeTab === 'camping' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-[0.14em] text-slate-400">
                  <th className="w-10 px-4 py-3.5"><input type="checkbox" disabled className="h-4 w-4 rounded border-slate-300" /></th>
                  <th className="px-4 py-3.5 font-black">Action</th>
                  <th className="px-4 py-3.5 font-black">SL No.</th>
                  <th className="px-4 py-3.5 font-black">Camping Name</th>
                  <th className="px-4 py-3.5 font-black">Location</th>
                  <th className="px-4 py-3.5 font-black">Start Date</th>
                  <th className="px-4 py-3.5 font-black">End Date</th>
                  <th className="px-4 py-3.5 font-black">Status</th>
                  <th className="px-4 py-3.5 font-black">Organizer</th>
                  <th className="px-4 py-3.5 font-black">Contact</th>
                  <th className="px-4 py-3.5 text-center font-black">Participants</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={11} className="px-5 py-4"><div className="h-4 animate-pulse rounded bg-slate-100" /></td></tr>
                ) : campings.length === 0 ? (
                  <tr><td colSpan={11} className="px-4 py-14 text-center text-sm font-semibold text-slate-500">No camping records found</td></tr>
                ) : (
                  campings.map((c, i) => (
                    <tr key={c.camping_id} className="border-b border-slate-50 transition-colors last:border-0 hover:bg-emerald-50/40">
                      <td className="px-4 py-3"><input type="checkbox" className="h-4 w-4 cursor-pointer rounded border-slate-300" /></td>
                      <td className="px-4 py-3">{actionMenu('camping', c.camping_id, c)}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-500">{(campingPage - 1) * 20 + i + 1}</td>
                      <td className="max-w-[200px] truncate px-4 py-3 font-bold text-slate-900">{c.camping_name}</td>
                      <td className="max-w-[160px] truncate px-4 py-3 text-slate-600">{c.location}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{fmtDate(c.start_date)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{fmtDate(c.end_date)}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-black text-white ${isCampActive(c.end_date) ? 'bg-emerald-500' : 'bg-red-500'}`}>
                          {isCampActive(c.end_date) ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="max-w-[160px] truncate px-4 py-3 text-slate-600">{c.organizer_name}</td>
                      <td className="max-w-[160px] truncate px-4 py-3 font-mono text-[13px] text-slate-600">{c.contact_details}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-black text-sky-700">{c.participants_count ?? 0}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-[0.14em] text-slate-400">
                  <th className="w-10 px-4 py-3.5"><input type="checkbox" disabled className="h-4 w-4 rounded border-slate-300" /></th>
                  <th className="px-4 py-3.5 font-black">Action</th>
                  <th className="px-4 py-3.5 font-black">SL No.</th>
                  <th className="px-4 py-3.5 font-black">Camping</th>
                  <th className="px-4 py-3.5 font-black">Patient Name</th>
                  <th className="px-4 py-3.5 font-black">Phone</th>
                  <th className="px-4 py-3.5 font-black">Email</th>
                  <th className="px-4 py-3.5 font-black">Age</th>
                  <th className="px-4 py-3.5 font-black">Interest</th>
                  <th className="px-4 py-3.5 font-black">Source</th>
                  <th className="px-4 py-3.5 font-black">Date</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={11} className="px-5 py-4"><div className="h-4 animate-pulse rounded bg-slate-100" /></td></tr>
                ) : leads.length === 0 ? (
                  <tr><td colSpan={11} className="px-4 py-14 text-center text-sm font-semibold text-slate-500">No lead records found</td></tr>
                ) : (
                  leads.map((l, i) => (
                    <tr key={l.lead_id} className="border-b border-slate-50 transition-colors last:border-0 hover:bg-emerald-50/40">
                      <td className="px-4 py-3"><input type="checkbox" className="h-4 w-4 cursor-pointer rounded border-slate-300" /></td>
                      <td className="px-4 py-3">{actionMenu('leads', l.lead_id, l)}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-500">{(leadsPage - 1) * 20 + i + 1}</td>
                      <td className="max-w-[180px] truncate px-4 py-3 text-slate-600">{l.camping_name || '—'}</td>
                      <td className="max-w-[180px] truncate px-4 py-3 font-bold text-slate-900">{l.lead_name}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] text-slate-600">{l.phone}</td>
                      <td className="max-w-[180px] truncate px-4 py-3 text-slate-600">{l.email || 'N/A'}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">{l.age ?? 'N/A'}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-black ${interestPill(l.interest_level)}`}>
                          {l.interest_level || '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{l.source || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{fmtDate(l.created_at ?? null)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-sm">
          <span className="text-slate-500">
            Page <span className="font-bold text-slate-700">{activeTab === 'camping' ? campingPage : leadsPage}</span> of{' '}
            <span className="font-bold text-slate-700">{activeTab === 'camping' ? campingTotalPages : leadsTotalPages}</span>
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => (activeTab === 'camping' ? setCampingPage((p) => Math.max(1, p - 1)) : setLeadsPage((p) => Math.max(1, p - 1)))}
              disabled={(activeTab === 'camping' ? campingPage : leadsPage) <= 1 || loading}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ← Previous
            </button>
            <button
              onClick={() =>
                activeTab === 'camping'
                  ? setCampingPage((p) => Math.min(campingTotalPages, p + 1))
                  : setLeadsPage((p) => Math.min(leadsTotalPages, p + 1))
              }
              disabled={(activeTab === 'camping' ? campingPage >= campingTotalPages : leadsPage >= leadsTotalPages) || loading}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        </div>
      </div>

      {/* Drawer */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="relative flex h-full w-full max-w-[800px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">
                {modalKind === 'add' ? 'Add' : modalKind === 'edit' ? 'Edit' : 'View'}{' '}
                {activeTab === 'camping' ? 'Camping' : 'Lead'}
              </h3>
              <button onClick={() => setShowModal(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-auto p-6">
                {formError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{formError}</div>
                )}
                {activeTab === 'camping' ? (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Camping Name <span className="text-red-500">*</span></span>
                        <input value={form.camping_name} disabled={readOnly} onChange={(e) => set('camping_name', e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Location <span className="text-red-500">*</span></span>
                        <input value={form.location} disabled={readOnly} onChange={(e) => set('location', e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Start Date <span className="text-red-500">*</span></span>
                        <input type="date" value={form.start_date} disabled={readOnly} onChange={(e) => set('start_date', e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">End Date <span className="text-red-500">*</span></span>
                        <input type="date" value={form.end_date} disabled={readOnly} min={form.start_date || undefined} onChange={(e) => set('end_date', e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Organizer Name <span className="text-red-500">*</span></span>
                        <input value={form.organizer_name} disabled={readOnly} onChange={(e) => set('organizer_name', e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Contact Details <span className="text-red-500">*</span></span>
                        <input value={form.contact_details} disabled={readOnly} onChange={(e) => set('contact_details', e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Participants Count</span>
                        <input type="number" min="0" value={form.participants_count} disabled={readOnly} onChange={(e) => set('participants_count', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                      </label>
                    </div>
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Remarks</span>
                      <textarea rows={3} value={form.remarks} disabled={readOnly} onChange={(e) => set('remarks', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                    </label>

                    {/* Doctors section */}
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <h4 className="flex items-center gap-2 text-sm font-black text-slate-700">
                        <Stethoscope className="h-4 w-4 text-emerald-600" /> Doctors ({campingDoctors.length})
                      </h4>
                      {!readOnly && (
                        <>
                          <div className="mt-3 flex gap-2">
                            {(['hospital', 'external'] as const).map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => setDoctorType(t)}
                                className={`flex-1 rounded-xl px-3 py-2 text-[13px] font-bold transition-all ${
                                  doctorType === t ? 'bg-blue-600 text-white shadow' : 'border border-blue-200 text-blue-600 hover:bg-blue-50'
                                }`}
                              >
                                {t === 'hospital' ? 'Hospital Doctor' : 'External Doctor'}
                              </button>
                            ))}
                          </div>
                          {doctorType === 'hospital' ? (
                            <div className="mt-3 flex gap-2">
                              <select
                                value={selectedDoctor}
                                onChange={(e) => setSelectedDoctor(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-400"
                              >
                                <option value="">Select Doctor</option>
                                {doctors.map((d) => (
                                  <option key={d.DoctorId} value={d.DoctorId}>
                                    {d.Doctor || `Doctor ${d.DoctorId}`}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => void addDoctor()}
                                disabled={!selectedDoctor}
                                className="shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-40"
                              >
                                Add
                              </button>
                            </div>
                          ) : (
                            <div className="mt-3 rounded-xl bg-slate-50 p-3">
                              <p className="text-xs font-black uppercase tracking-wide text-slate-500">Add External Doctor</p>
                              <div className="mt-2 grid grid-cols-2 gap-2">
                                <input value={externalDoctor.name} onChange={(e) => setExternalDoctor((p) => ({ ...p, name: e.target.value }))} placeholder="Doctor Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400" />
                                <input value={externalDoctor.speciality} onChange={(e) => setExternalDoctor((p) => ({ ...p, speciality: e.target.value }))} placeholder="Speciality" className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400" />
                                <input value={externalDoctor.hospital} onChange={(e) => setExternalDoctor((p) => ({ ...p, hospital: e.target.value }))} placeholder="Hospital Name" className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400" />
                              </div>
                              <button
                                type="button"
                                onClick={() => void addDoctor()}
                                disabled={!externalDoctor.name.trim()}
                                className="mt-2 w-full rounded-lg bg-emerald-600 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                              >
                                Add External Doctor
                              </button>
                            </div>
                          )}
                        </>
                      )}
                      <ul className="mt-3 space-y-2">
                        <li className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-black uppercase tracking-wide text-white">
                          Added Doctors ({campingDoctors.length})
                        </li>
                        {campingDoctors.map((d) => (
                          <li key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-2.5">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-slate-800">
                                {d.DoctorName}
                                <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${d.is_external ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                  {d.is_external ? 'External' : 'Hospital'}
                                </span>
                              </p>
                              <p className="truncate text-xs text-slate-500">{d.Speciality || 'N/A'}</p>
                              {d.hospital && <p className="truncate text-xs text-sky-600">{d.hospital}</p>}
                            </div>
                            {!readOnly && (
                              <button
                                type="button"
                                onClick={() => void removeDoctor(d.id)}
                                title="Remove doctor"
                                className="shrink-0 rounded-lg bg-red-500 p-2 text-white hover:bg-red-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </li>
                        ))}
                        {campingDoctors.length === 0 && (
                          <li className="rounded-xl bg-slate-50 px-4 py-3 text-center text-xs text-slate-400">No doctors added yet</li>
                        )}
                      </ul>
                    </div>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Camping <span className="text-red-500">*</span></span>
                      <select value={form.camping_id} disabled={readOnly} onChange={(e) => set('camping_id', e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50">
                        <option value="">-- Select Active Camping --</option>
                        {activeCampings.map((c) => (
                          <option key={c.camping_id} value={c.camping_id}>{c.camping_name} - {c.location} (Active)</option>
                        ))}
                      </select>
                      {!readOnly && activeCampings.length === 0 && (
                        <span className="mt-1 block text-xs font-bold text-red-500">
                          No active campings available. Leads can only be added to active camps whose end date has not passed.
                        </span>
                      )}
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Patient Name <span className="text-red-500">*</span></span>
                      <input value={form.lead_name} disabled={readOnly} onChange={(e) => set('lead_name', e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Phone <span className="text-red-500">*</span></span>
                      <input type="tel" value={form.phone} disabled={readOnly} onChange={(e) => set('phone', e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Email</span>
                      <input type="email" value={form.email} disabled={readOnly} onChange={(e) => set('email', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Age</span>
                      <input type="number" min="0" max="150" value={form.age} disabled={readOnly} onChange={(e) => set('age', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Interest Level</span>
                      <select value={form.interest_level} disabled={readOnly} onChange={(e) => set('interest_level', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50">
                        {INTEREST_LEVELS.map((l) => (<option key={l} value={l}>{l}</option>))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Source</span>
                      <select value={form.source} disabled={readOnly} onChange={(e) => set('source', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50">
                        {SOURCES.map((s) => (<option key={s} value={s}>{s}</option>))}
                      </select>
                    </label>
                    <label className="block col-span-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Address</span>
                      <textarea rows={2} value={form.address} disabled={readOnly} onChange={(e) => set('address', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                    </label>
                    <label className="block col-span-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Remarks</span>
                      <textarea rows={2} value={form.remarks} disabled={readOnly} onChange={(e) => set('remarks', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
                    </label>
                  </div>
                )}
              </div>
              <div className="flex gap-3 border-t border-slate-200 p-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50"
                >
                  {readOnly ? 'Close' : 'Cancel'}
                </button>
                {!readOnly && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Print modal */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowPrintModal(false)} />
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-base font-black">Print Camping Leads Report</h3>
              <button onClick={() => setShowPrintModal(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <div className="space-y-4 p-6">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Select Camping</span>
                <select
                  value={printCampingId}
                  onChange={(e) => setPrintCampingId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-400"
                >
                  <option value="">-- Select Camping --</option>
                  {campingsAll.map((c) => (
                    <option key={c.camping_id} value={c.camping_id}>{c.camping_name} - {c.location}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex gap-3 border-t border-slate-100 p-4">
              <button
                onClick={() => setShowPrintModal(false)}
                className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => void handlePrint()}
                disabled={!printCampingId || printing}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
              >
                {printing ? 'Preparing…' : 'Generate Report'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
