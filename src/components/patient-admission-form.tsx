'use client'

import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { swalAlert, swalError } from '@/lib/swal'

/* ---------------------------------------------------------------------------
 * Design tokens — bound to the app's Admin Theme Studio (--dc-*) variables so
 * the form follows the runtime theme. Layout stays identical; only the colors
 * adapt to dark/light + the chosen accent.
 * ------------------------------------------------------------------------- */
/* Light (popup / embedded) palette — white body, dark fields. */
const LIGHT_ACCENT_ALT = '#dc2626'
const LIGHT_FG_SOFT = '#334155'
const LIGHT_PANEL_BG = '#ffffff'
const LIGHT_PANEL_BORDER = '#e2e8f0'
const LIGHT_INPUT_BORDER = '#cbd5e1'

type Lookup = { id: string; label: string }

const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const nowTime = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const ADM_TYPES = [
  'None', 'Police Case', 'Accident Case', 'Born Case', 'Suicide Case', 'Insurance', 'Blood Transfusion',
  'Hospital Case', 'Conservative Treatment', 'Surgical Management', 'Chemotherapy Treatment',
]

function toJSON<T = Record<string, unknown>>(r: Response): Promise<{ success: boolean; data?: T; message?: string } | null> {
  return r.json().catch(() => null)
}

export type AdmissionFormApi = {
  save: () => void
  print: () => void
  setMode: (m: 'create' | 'edit' | 'view') => void
  mode: 'create' | 'edit' | 'view'
  saving: boolean
}

export function PatientAdmissionForm({
  embedded = false,
  initialAdmissionId,
  onApiChange,
}: {
  embedded?: boolean
  initialAdmissionId?: string
  onApiChange?: (api: AdmissionFormApi) => void
}) {
  const light = embedded

  /* Palette is derived from embedded (popup → white body, dark fields). */
  const THEME_ACCENT = '#10b981'
  const ACCENT_ALT = light ? LIGHT_ACCENT_ALT : 'var(--dc-accent-alt)'
  const FG_SOFT = light ? LIGHT_FG_SOFT : 'var(--dc-fg-soft)'
  const PANEL_BG = light ? LIGHT_PANEL_BG : 'var(--dc-bg)'
  const PANEL_BORDER = light ? LIGHT_PANEL_BORDER : 'var(--dc-panel-border)'

  const labelStyle: React.CSSProperties = {
    fontSize: '0.75rem',
    fontWeight: 700,
    margin: 0,
    whiteSpace: 'nowrap',
    color: light ? '#0f172a' : 'var(--dc-fg-soft)',
    letterSpacing: '0.02em',
  }

  const inputStyle: React.CSSProperties = {
    fontSize: '0.85rem',
    padding: '0px 4px',
    height: 24,
    borderRadius: 0,
    color: FG_SOFT,
    border: light ? '1px solid ' + LIGHT_INPUT_BORDER : '1px solid color-mix(in srgb, var(--dc-accent) 22%, transparent)',
    backgroundColor: light ? '#ffffff' : 'transparent',
    outline: 'none',
  }

  const btnPrimary: React.CSSProperties = {
    background: light ? 'linear-gradient(180deg, #059669, #0d9488)' : 'linear-gradient(180deg, #10b981, #0d9488)',
    border: '1px solid rgba(16, 185, 129, 0.6)',
    color: '#ffffff',
    fontSize: '0.75rem',
    height: 26,
    borderRadius: 6,
    padding: '0 10px',
    fontWeight: 700,
    boxShadow: '0 1px 2px rgba(4, 120, 87, 0.35)',
  }

  const btnPrimaryDisabled: React.CSSProperties = { ...btnPrimary, opacity: 0.55, cursor: 'not-allowed' }

  const searchParams = useSearchParams()
  const regParam = searchParams.get('registrationId') ?? ''
  const admParam = initialAdmissionId || searchParams.get('admissionId') || ''
  const modeParam = (searchParams.get('mode') as 'edit' | 'view' | null) ?? 'create'
  const [mode, setMode] = useState<'create' | 'edit' | 'view'>(
    regParam || admParam ? (modeParam === 'view' ? 'view' : 'edit') : 'create'
  )
  const regId = regParam
  const [admId, setAdmId] = useState(admParam)
  const [loadError, setLoadError] = useState('')
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const [f, setF] = useState<Record<string, string>>({
    AdmitionNo: '', AdmitionDate: todayStr(), BillTime: '12:00', AdmitionTime: nowTime(),
    OPD: 'Y', OPDId: '', Booking: 'N', BookingId: '', PatientId: '', IPD: 'N', IPDId: '',
    PatientName: '', Add1: '', Add2: '', Add3: '', Occupation: '',
    Dob: '', Age: '', AgeD: '', AgeN: '', AgeType: 'Y', PhoneNo: '', IdentNo: '', CardNo: '', AreaId: '', URN: '',
    Sex: 'M', MStatus: 'U', ReligionId: '', PanNo: '', District: '', Passport: 'INDIAN', Weight: '0',
    GurdianName: '', RelativeName: '', Company: 'N', CompanyId: '', Relation: '', RelativePhoneNo: '', AdmType: '0',
    DepartmentId: '', RefDr1: '', RefDr2: '', RefDr3: '', Referral: 'N', ReferralId: '0',
    Package: 'N', CashLess: 'Y', CashLessId: '', InsComp: '0', SpRemarks: '', Remarks: '', AdmissionBy: 'Admin',
    BedId: '', BedNo: '', BedRate: '0', DayCareYN: 'N', DayCareId: '', DayCareRate: '0', Employee: '',
    DiseaseId: '', RMOId: '', Pkg1Amt: '0', TotalPkg: '0', CurrentUser: 'Admin',
    FinalBillDt: '', oprationdate: '', optime: '', MEXECUTIVE: '',
    diaginc: '', bedinc: '', otherchargeinc: '', otinpkg: '', pkgcons: '', Pkg: '',
  })
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }))

  const [currentUserName, setCurrentUserName] = useState('Admin')

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json().catch(() => null))
      .then((j) => {
        const name = String((j as { user?: { userName?: string | null } })?.user?.userName ?? '')
        if (name) {
          setCurrentUserName(name)
          setF((p) => ({ ...p, AdmissionBy: name, CurrentUser: name }))
        }
      })
      .catch(() => {})
  }, [])

  const [areas, setAreas] = useState<Lookup[]>([])
  const [areaZoneMap, setAreaZoneMap] = useState<Record<string, string>>({})
  const [zones, setZones] = useState<Lookup[]>([])
  const [doctors, setDoctors] = useState<Lookup[]>([])
  const [rmoDoctors, setRmoDoctors] = useState<Lookup[]>([])
  const [depts, setDepts] = useState<Lookup[]>([])
  const [diseases, setDiseases] = useState<Lookup[]>([])
  const [mexecs, setMexecs] = useState<Lookup[]>([])
  const [religions, setReligions] = useState<Lookup[]>([])
  const [cashless, setCashless] = useState<Lookup[]>([])
  const [referrals, setReferrals] = useState<Lookup[]>([])
  const [dayCare, setDayCare] = useState<Lookup[]>([])
  const [dayCareRates, setDayCareRates] = useState<Record<string, string>>({})
  const [beds, setBeds] = useState<Record<string, unknown>[]>([])
  const [selBed, setSelBed] = useState('')

  // Booking picker
  const [showBooking, setShowBooking] = useState(false)
  const [bookingRows, setBookingRows] = useState<Record<string, unknown>[]>([])
  const [bookingQ, setBookingQ] = useState('')
  const [bookingLoading, setBookingLoading] = useState(false)

  // Packages (up to 4 on the admission + JSON round-trip)
  type SelectedPackage = { PackageId: string; PackageName: string; Rate: string }
  const [packageOptions, setPackageOptions] = useState<{ id: string; label: string; rate: number }[]>([])
  const [selectedPackages, setSelectedPackages] = useState<SelectedPackage[]>([])
  const [showPackageModal, setShowPackageModal] = useState(false)
  const [pkgPickId, setPkgPickId] = useState('')
  const [pkgPickRate, setPkgPickRate] = useState('')

  // OPD / IPD picker drawers
  const [showOPD, setShowOPD] = useState(false)
  const [showIPD, setShowIPD] = useState(false)
  const [opdRows, setOpdRows] = useState<Record<string, unknown>[]>([])
  const [ipdRows, setIpdRows] = useState<Record<string, unknown>[]>([])
  const [opdQ, setOpdQ] = useState('')
  const [ipdQ, setIpdQ] = useState('')
  const [pickerLoading, setPickerLoading] = useState(false)

  // Add PS (Area) popup
  const [showAreaModal, setShowAreaModal] = useState(false)
  const [newAreaName, setNewAreaName] = useState('')
  const [newAreaZone, setNewAreaZone] = useState('')
  const [areaSaving, setAreaSaving] = useState(false)

  // Add District (Zone) popup
  const [showZoneModal, setShowZoneModal] = useState(false)
  const [newZoneName, setNewZoneName] = useState('')
  const [zoneSaving, setZoneSaving] = useState(false)

  // Doctor drawer (Under Care Dr 1/2/3)
  const [showDoctorDrawer, setShowDoctorDrawer] = useState(false)
  const [doctorField, setDoctorField] = useState('RefDr1')
  const [doctorQ, setDoctorQ] = useState('')

  // Bed drawer
  const [showBedDrawer, setShowBedDrawer] = useState(false)
  const [bedQ, setBedQ] = useState('')

  const norm = (j: unknown, idKey: string, nameKey: string): Lookup[] =>
    Array.isArray((j as { data?: unknown })?.data)
      ? ((j as { data: Record<string, unknown>[] }).data || [])
          .map((x) => ({ id: String(x[idKey] ?? ''), label: String(x[nameKey] ?? '') }))
          .filter((x) => x.id && x.label)
      : []

  useEffect(() => {
    const lookups = Promise.all([
      fetch('/api/area?limit=1000').then(toJSON).catch(() => null),
      fetch('/api/zone').then(toJSON).catch(() => null),
      fetch('/api/doctors?status=on').then(toJSON).catch(() => null),
      fetch('/api/doctors?type=RMO').then(toJSON).catch(() => null),
      fetch('/api/subdepartments').then(toJSON).catch(() => null),
      fetch('/api/disease').then(toJSON).catch(() => null),
      fetch('/api/mexecutives').then(toJSON).catch(() => null),
      fetch('/api/religion?limit=100').then(toJSON).catch(() => null),
      fetch('/api/cashless').then(toJSON).catch(() => null),
      fetch('/api/referals').then(toJSON).catch(() => null),
      fetch('/api/day-care?limit=500').then(toJSON).catch(() => null),
    ])
    lookups.then(
      ([a, z, d, rmo, dep, dis, m, rel, cl, ref, dc]) => {
        setAreas(norm(a, 'AreaId', 'Area'))
        const zoneMap: Record<string, string> = {}
        const areaData = a && Array.isArray((a as { data?: unknown }).data) ? ((a as unknown as { data: Record<string, unknown>[] }).data ?? []) : []
        areaData.forEach((x) => {
          if (x.AreaId != null && x.ZoneId != null) zoneMap[String(x.AreaId)] = String(x.ZoneId)
        })
        setAreaZoneMap(zoneMap)
        setZones(norm(z, 'ZoneId', 'Zone'))
        setDoctors(norm(d, 'DoctorId', 'Doctor'))
        setRmoDoctors(norm(rmo, 'DoctorId', 'Doctor'))
        setDepts(norm(dep, 'DepartmentId', 'Department'))
        setDiseases(norm(dis, 'DiseaseId', 'Disease'))
        setMexecs(norm(m, 'MExecutiveId', 'MExecutive'))
        setReligions(norm(rel, 'ReligionId', 'Religion'))
        setCashless(norm(cl, 'CashlessId', 'Cashless'))
        setReferrals(norm(ref, 'ReferalId', 'Referal'))
        setDayCare(norm(dc, 'DayCareId', 'DayCare'))
        const dcRates: Record<string, string> = {}
        const dcRows = Array.isArray(dc?.data) ? (dc.data as unknown as Record<string, unknown>[]) : []
        dcRows.forEach((row) => {
          const id = String(row.DayCareId ?? '')
          if (id) dcRates[id] = String(row.Rate ?? '0')
        })
        setDayCareRates(dcRates)
      }
    )
  }, [])

  useEffect(() => {
    fetch('/api/packages')
      .then(toJSON)
      .then((j) => {
        const rows = Array.isArray(j?.data) ? (j!.data as Record<string, unknown>[]) : []
        setPackageOptions(
          rows
            .map((p) => ({
              id: String(p.PackageId ?? ''),
              label: String(p.Package ?? ''),
              rate: Number(p.Rate ?? 0) || 0,
            }))
            .filter((p) => p.id && p.label)
        )
      })
      .catch(() => {})
  }, [])

  // Load existing registration (edit/view deep link)
  useEffect(() => {
    if (!regParam) return
    const t = setTimeout(async () => {
      try {
        const j = await fetch(`/api/patientregistration/${encodeURIComponent(regParam)}`).then(toJSON)
        if (!j?.success) {
          setLoadError((j as { message?: string })?.message || 'Not found')
          return
        }
        const p = (j.data ?? {}) as Record<string, unknown>
        const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
        setF((prev) => ({
          ...prev,
          PatientId: str(p.RegistrationId),
          PatientName: str(p.PatientName),
          Add1: str(p.Add1),
          Add2: str(p.Add2),
          Add3: str(p.Add3),
          Age: str(p.Age),
          AgeD: str(p.AgeD),
          AgeN: str(p.AgeN),
          Sex: str(p.Sex) || 'M',
          MStatus: str(p.MStatus) || 'U',
          PhoneNo: str(p.PhoneNo),
          AreaId: str(p.AreaId),
          ReligionId: str(p.ReligionId),
          GurdianName: str(p.GurdianName),
          Weight: str(p.Weight ?? p.PatientWeight ?? '0'),
          Occupation: str(p.Occupation),
          Dob: str(p.Dob).slice(0, 10),
          IdentNo: str(p.IdentNo),
          CardNo: str(p.CardNo),
          DepartmentId: str(p.SpecialityId ?? p.DepartmentId ?? ''),
          RefDr1: str(p.DoctorId ?? ''),
        }))
      } catch {
        setLoadError('Network error loading registration')
      }
    }, 0)
    return () => clearTimeout(t)
  }, [regParam])

  /* ---------------------- OPD / IPD drawers ---------------------- */
  const openOPDPicker = async () => {
    setShowOPD(true)
    setOpdQ('')
    setPickerLoading(true)
    try {
      const j = await fetch('/api/patient-visits?limit=100').then(toJSON)
      setOpdRows(Array.isArray(j?.data) ? (j!.data as Record<string, unknown>[]) : [])
    } catch {
      setOpdRows([])
    } finally {
      setPickerLoading(false)
    }
  }
  const searchOPD = async () => {
    setPickerLoading(true)
    try {
      const qs = new URLSearchParams({ limit: '100' })
      if (opdQ.trim()) qs.set('search', opdQ.trim())
      const j = await fetch(`/api/patient-visits?${qs.toString()}`).then(toJSON)
      setOpdRows(Array.isArray(j?.data) ? (j!.data as Record<string, unknown>[]) : [])
    } catch {
      setOpdRows([])
    } finally {
      setPickerLoading(false)
    }
  }
  useEffect(() => {
    if (!showOPD) return
    const timer = setTimeout(() => {
      void searchOPD()
    }, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opdQ, showOPD])

  const openIPDPicker = async () => {
    setShowIPD(true)
    setIpdQ('')
    setPickerLoading(true)
    try {
      const j = await fetch('/api/admissions?limit=100').then(toJSON)
      setIpdRows(Array.isArray(j?.data) ? (j!.data as Record<string, unknown>[]) : [])
    } catch {
      setIpdRows([])
    } finally {
      setPickerLoading(false)
    }
  }
  const searchIPD = async () => {
    setPickerLoading(true)
    try {
      const qs = new URLSearchParams({ limit: '100' })
      if (ipdQ.trim()) qs.set('search', ipdQ.trim())
      const j = await fetch(`/api/admissions?${qs.toString()}`).then(toJSON)
      setIpdRows(Array.isArray(j?.data) ? (j!.data as Record<string, unknown>[]) : [])
    } catch {
      setIpdRows([])
    } finally {
      setPickerLoading(false)
    }
  }
  const fillPatient = (p: Record<string, unknown>) => {
    const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
    setF((prev) => ({
      ...prev,
      PatientName: str(p.PatientName),
      Add1: str(p.Add1),
      Add2: str(p.Add2),
      Add3: str(p.Add3),
      Age: str(p.Age),
      AgeD: str(p.AgeD),
      AgeN: str(p.AgeN),
      Sex: str(p.Sex) || 'M',
      PhoneNo: str(p.PhoneNo),
      MStatus: str(p.MStatus) || 'U',
      GurdianName: str(p.GurdianName),
      AreaId: str(p.AreaId),
      ReligionId: str(p.ReligionId),
      Weight: str(p.Weight ?? p.PatientWeight ?? '0'),
      Occupation: str(p.Occupation),
      Dob: str(p.Dob).slice(0, 10),
      IdentNo: str(p.IdentNo),
      CardNo: str(p.CardNo),
    }))
  }
  const selectOPD = async (r: Record<string, unknown>) => {
    const reg = String(r.RegistrationId ?? '')
    setShowOPD(false)
    setF((prev) => ({ ...prev, OPD: 'Y', IPD: 'N', OPDId: reg, PatientId: reg }))
    if (reg) {
      try {
        const j = await fetch(`/api/patientregistration/${encodeURIComponent(reg)}`).then(toJSON)
        if (j?.success) fillPatient((j.data ?? {}) as Record<string, unknown>)
      } catch { /* keep current */ }
    }
  }
  const selectIPD = async (r: Record<string, unknown>) => {
    const reg = String(r.AdmitionId ?? r.RegistrationId ?? '')
    setShowIPD(false)
    setF((prev) => ({
      ...prev,
      IPD: 'Y', OPD: 'N', IPDId: reg, PatientId: reg,
      BedNo: String(r.Bed ?? ''), BedRate: String(r.BedRate ?? prev.BedRate),
      DepartmentId: String(r.DepartmentId ?? prev.DepartmentId),
      RefDr1: String(r.DoctorId ?? prev.RefDr1),
    }))
    if (reg) {
      try {
        const j = await fetch(`/api/admissions/${encodeURIComponent(reg)}`).then(toJSON)
        const p = (j?.data as { admission?: Record<string, unknown> })?.admission ?? {}
        if (j?.success) fillPatient(p)
      } catch { /* keep current */ }
    }
  }

  /* ---------------------- Booking picker ---------------------- */
  const loadBookings = async (q: string) => {
    setBookingLoading(true)
    try {
      const qs = new URLSearchParams({ page: '1', limit: '50' })
      if (q.trim()) qs.set('search', q.trim())
      const j = await fetch(`/api/bookings/search?${qs.toString()}`).then(toJSON)
      setBookingRows(Array.isArray(j?.data) ? (j!.data as Record<string, unknown>[]) : [])
    } catch {
      setBookingRows([])
    } finally {
      setBookingLoading(false)
    }
  }
  const openBookingPicker = async () => {
    if (mode === 'view') return
    setShowBooking(true)
    setBookingQ('')
    await loadBookings('')
  }
  const selectBooking = (r: Record<string, unknown>) => {
    const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
    const bookingId = str(r.BookingId)
    setShowBooking(false)
    setF((prev) => ({
      ...prev,
      Booking: 'Y',
      BookingId: bookingId,
      PatientName: str(r.PatientName) || prev.PatientName,
      Add1: str(r.Add1) || prev.Add1,
      Add2: str(r.Add2) || prev.Add2,
      Add3: str(r.Add3) || prev.Add3,
      PhoneNo: str(r.Phone ?? r.PhoneNo) || prev.PhoneNo,
      Age: str(r.Age) || prev.Age,
      AgeType: str(r.AgeType) || prev.AgeType || 'Y',
      Sex: str(r.Sex) || prev.Sex,
    }))
  }

  /* ---------------------- Admission deep link ---------------------- */
  // `/admissionreg?admissionId=<AdmitionId>&mode=view` opens an existing indoor
  // admission. The `registrationId` param above is a *patient registration* id,
  // which is why an admission id there used to end in "Not found".
  useEffect(() => {
    if (!admId) return
    let active = true
    const t = setTimeout(async () => {
      try {
        const j = await fetch(`/api/admissions/${encodeURIComponent(admId)}`).then(toJSON)
        const adm = (j?.data as { admission?: Record<string, unknown> } | undefined)?.admission
        if (!active) return
        if (!j?.success || !adm) {
          setLoadError('Admission not found')
          return
        }
        const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
        const dt = (v: unknown) => (v ? str(v).slice(0, 10) : '')
        fillPatient(adm)
        setF((prev) => ({
          ...prev,
          IPD: str(adm.IPD) || 'Y',
          OPDId: str(adm.OPDId),
          IPDId: str(adm.IPDId) || str(adm.AdmitionId),
          PatientId: str(adm.PatientId) || str(adm.AdmitionId),
          AdmitionNo: str(adm.AdmitionNo),
          AdmitionDate: dt(adm.AdmitionDate),
          AdmitionTime: str(adm.AdmitionTime),
          BillTime: str(adm.BillTime),
          AgeType: str(adm.AgeType) || prev.AgeType || 'Y',
          Age: str(adm.Age),
          AgeD: str(adm.AgeD),
          AgeN: str(adm.AgeN),
          URN: str(adm.URN),
          PanNo: str(adm.PanNo),
          Passport: str(adm.Passport),
          District: str(adm.District),
          Occupation: str(adm.Occupation),
          MStatus: str(adm.MStatus) || 'U',
          ReligionId: str(adm.ReligionId),
          Company: str(adm.Company) || 'N',
          CompanyId: str(adm.CompanyId),
          RelativeName: str(adm.RelativeName),
          RelativePhoneNo: str(adm.RelativePhoneNo),
          Relation: str(adm.Relation),
          AdmType: str(adm.AdmType || '0'),
          DepartmentId: str(adm.DepartmentId),
          RefDr1: str(adm.UCDoctor1Id),
          RefDr2: str(adm.UCDoctor2Id),
          RefDr3: str(adm.UCDoctor3Id),
          Referral: str(adm.Referral) || 'N',
          ReferralId: str(adm.ReferralId || '0'),
          DiseaseId: str(adm.DiseaseId),
          RMOId: str(adm.RMOId),
          Package: str(adm.Package) || 'N',
          CashLess: str(adm.CashLess) || 'Y',
          CashLessId: str(adm.CashLessId),
          InsComp: str(adm.InsComp || '0'),
          SpRemarks: str(adm.SpRemarks),
          Remarks: str(adm.Remarks),
          MEXECUTIVE: str(adm.MEXECUTIVE),
          BedId: str(adm.BedId),
          BedNo: str(adm.Bed),
          BedRate: str(adm.BedRate || '0'),
          DayCareYN: str(adm.DayCareYN) || 'N',
          DayCareId: str(adm.DayCareId),
          DietChartId: str(adm.DietChartId),
          Employee: str(adm.Nameemp),
          oprationdate: dt(adm.oprationdate),
          optime: str(adm.optime),
          optotinc: str(adm.optotinc),
          optotherchargeinc: str(adm.optotherchargeinc),
          optmediinc: str(adm.optmediinc),
          optdiagoinc: str(adm.optdiagoinc),
          AgeTypeD: str(adm.AgeTypeD),
          AgeTypeN: str(adm.AgeTypeN),
          GurdianName: str(adm.GurdianName),
          Weight: str(adm.Weight ?? prev.Weight),
        }))
        setMode((m) => (m === 'view' ? 'view' : 'edit'))

        // Restore packages from the JSON list, or from the 4 slots.
        const rows: SelectedPackage[] = []
        const raw = str(adm.PackagesList)
        if (raw) {
          try {
            const parsed = JSON.parse(raw)
            if (Array.isArray(parsed)) {
              for (const p of parsed as Record<string, unknown>[]) {
                const id = String(p.PackageId ?? p.id ?? '')
                if (!id) continue
                rows.push({
                  PackageId: id,
                  PackageName: String(p.PackageName ?? p.Package ?? p.name ?? ''),
                  Rate: String(p.Rate ?? p.PackageAmount ?? p.amount ?? '0'),
                })
              }
            }
          } catch {
            /* not JSON — fall through to the slots */
          }
        }
        if (rows.length === 0) {
          const slotIds = [adm.PackageId, adm.PackageId2, adm.PackageId3, adm.PackageId4]
          const slotAmts = [adm.PackageAmount, adm.PackageAmount2, adm.PackageAmount3, adm.PackageAmount4]
          slotIds.forEach((sid, i) => {
            const id = str(sid)
            if (id) rows.push({ PackageId: id, PackageName: '', Rate: str(slotAmts[i] ?? '0') })
          })
        }
        setSelectedPackages(rows)
        if (rows.length > 0) {
          const firstRate = String(Number(rows[0].Rate) || 0)
          const total = rows.reduce((sum, p) => sum + (Number(p.Rate) || 0), 0)
          setF((prev) => ({ ...prev, Package: 'Y', Pkg1Amt: firstRate, TotalPkg: String(total) }))
        }
      } catch {
        if (active) setLoadError('Network error loading admission')
      }
    }, 0)
    return () => {
      active = false
      clearTimeout(t)
    }
  }, [admId])

  /* ---------------------- Doctor drawer ---------------------- */
  const openDoctorDrawer = (field: string) => {
    if (mode === 'view') return
    setDoctorField(field)
    setDoctorQ('')
    setShowDoctorDrawer(true)
  }
  const doctorName = (id: string) => (id ? doctors.find((d) => d.id === id)?.label || '' : '')

  /* ---------------------- Bed drawer ---------------------- */
  const loadBeds = async () => {
    setPickerLoading(true)
    try {
      const qs = new URLSearchParams({ limit: '500', page: '1' })
      if (f.DepartmentId) qs.set('departmentId', f.DepartmentId)
      if (bedQ.trim()) qs.set('search', bedQ.trim())
      const j = await fetch(`/api/bed?${qs.toString()}`).then(toJSON)
      const all = Array.isArray(j?.data) ? (j!.data as Record<string, unknown>[]) : []
      setBeds(all.filter((b) => String(b.Vacant ?? 'Y') === 'Y'))
    } catch {
      setBeds([])
    } finally {
      setPickerLoading(false)
    }
  }
  const openBedDrawer = async () => {
    if (mode === 'view') return
    setShowBedDrawer(true)
    setBedQ('')
    await loadBeds()
  }
  const searchBeds = loadBeds
  const selectBed = (b: Record<string, unknown>) => {
    setF((prev) => ({ ...prev, BedId: String(b.BedId ?? ''), BedNo: String(b.Bed ?? ''), BedRate: String(b.BedCh ?? prev.BedRate) }))
    setSelBed(String(b.Bed ?? ''))
    setShowBedDrawer(false)
  }

  /* ---------------------- Add PS (Area) ---------------------- */
  const saveArea = async () => {
    const name = newAreaName.trim()
    if (!name) {
      swalAlert('Please enter a PS name')
      return
    }
    setAreaSaving(true)
    try {
      const j = await fetch('/api/area', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Area: name, ZoneId: newAreaZone || null }),
      }).then(toJSON)
      if (!j?.success) {
        swalError((j as { message?: string })?.message || 'Failed to save PS')
      } else {
        setMsg({ kind: 'ok', text: `PS "${name}" added` })
        setNewAreaName('')
        setNewAreaZone('')
        setShowAreaModal(false)
        const id = String((j.data as Record<string, unknown>)?.AreaId ?? '')
        if (id) {
          setAreas((prev) => [...prev, { id, label: name }])
          setAreaZoneMap((prev) => ({ ...prev, [id]: newAreaZone }))
          set('AreaId', id)
        }
      }
    } catch {
      swalError('Network error while saving PS')
    } finally {
      setAreaSaving(false)
    }
  }

  /* ---------------------- Add District (Zone) ---------------------- */
  const saveZone = async () => {
    const name = newZoneName.trim()
    if (!name) {
      swalAlert('Please enter a District name')
      return
    }
    setZoneSaving(true)
    try {
      const j = await fetch('/api/zone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Zone: name }),
      }).then(toJSON)
      if (!j?.success) {
        swalError((j as { message?: string })?.message || 'Failed to save District')
      } else {
        setMsg({ kind: 'ok', text: `District "${name}" added` })
        setNewZoneName('')
        setShowZoneModal(false)
        const id = String((j.data as Record<string, unknown>)?.ZoneId ?? '')
        if (id) setZones((prev) => [...prev, { id, label: name }])
      }
    } catch {
      swalError('Network error while saving District')
    } finally {
      setZoneSaving(false)
    }
  }

  /* ---------------------- Print (admission form, matches legacy) ---------------------- */
  const print = async () => {
    const fmtDate = (v: unknown) => String(v ?? '').slice(0, 10)
    const hospitalSettings = await fetch('/api/hospital-settings')
      .then((r) => r.json().catch(() => null))
      .then((j) => (j?.success ? (j.data ?? {}) : {}))
      .catch(() => ({}))
    const hospital = {
      name: String(hospitalSettings.hospitalName || 'LORDS HEALTH CARE (NURSING HOME)'),
      address: String(hospitalSettings.address || '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.'),
      phone: String(hospitalSettings.phone || '8272904444 | HELPLINE-7003378414 | Toll Free No:-1800-309-0895'),
      email: String(hospitalSettings.email || 'patientdesk@lordshealthcare.org'),
      logoTimestamp: hospitalSettings.logoTimestamp ? String(hospitalSettings.logoTimestamp) : String(Date.now()),
    }
    const ageStr = [f.Age ? `${f.Age} Y` : '', f.AgeD ? `${f.AgeD} M` : '', f.AgeN ? `${f.AgeN} D` : ''].filter(Boolean).join(' ')
    const admissionNo = f.AdmitionNo || `${regId ? '' : 'New'}`
    const admissionDate = fmtDate(f.AdmitionDate).split('-').reverse().join('-')
    const admissionTime = f.AdmitionTime
      ? new Date(`1970-01-01T${f.AdmitionTime}`).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
      : ''
    const doctorName = (id: string) => (id ? doctors.find((d) => d.id === id)?.label || '' : '')

    const printWindow = window.open('', '', 'height=800,width=1000')
    if (!printWindow) {
      swalAlert('Please allow popups to print the document.')
      return
    }

    const htmlContent = `<!DOCTYPE html>
<html>
 <script src="https://cdn.jsdelivr.net/npm/qrcode/build/qrcode.min.js"></script>
   <head>
      <title>Admission Form Print</title>
      <style>
         @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;700&display=swap');
         body { font-family: 'Roboto', sans-serif; font-size: 11px; margin: 0; padding: 12px; color: #000; }
         .text-center { text-align: center; }
         .text-right { text-align: right; }
         .font-bold { font-weight: 700; }
         .text-red { color: red; }
         .uppercase { text-transform: uppercase; }
         .flex { display: flex; }
         .justify-between { justify-content: space-between; }
         .items-center { align-items: center; }
         .w-full { width: 100%; }
         .mt-2 { margin-top: 8px; }
         .mb-1 { margin-bottom: 4px; }
         .container { width: 100%; max-width: 900px; margin: 0 0; }
         .header-table { width: 100%; border-collapse: collapse; border: none; margin-bottom: 10px; }
         .header-table td { border: none; vertical-align: middle; }
         .logo-col { width: 80px; text-align: left; }
         .logo-col img { width: 80px; height: auto; display: block; }
         .barcode-col { width: 120px; text-align: right; }
         .barcode-col canvas { display: inline-block; width: 80px; height: 80px; }
         .info-col { text-align: center; padding: 0 10px; }
         .hospital-name { font-size: 18px; font-weight: 800; margin: 0; letter-spacing: 0.5px; }
         .company-unit { font-size: 11px; font-weight: 700; margin: 2px 0; }
         .hospital-details { font-size: 11px; line-height: 1.4; }
         .barcode-box { text-align: center; }
         .barcode-lines { display: inline-block; height: 30px; width: 150px; background: repeating-linear-gradient(to right, black 0px, black 2px, white 2px, white 4px); }
         .form-title { text-align: center; font-size: 16px; font-weight: bold; color: red; margin: 10px 0; text-transform: uppercase; }
         .meta-row { display: flex; justify-content: space-between; font-weight: bold; margin-bottom: 5px; font-size: 12px; }
         .section-box { border: 1px solid #000; padding: 5px 10px; margin-bottom: 5px; }
         .info-grid { display: grid; grid-template-columns: 100px minmax(0, 1fr) 80px minmax(0, 1fr); gap: 5px 10px; align-items: start; }
         .info-grid span { word-break: break-word; overflow-wrap: anywhere; }
         .info-grid-2 { display: grid; grid-template-columns: 100px 1fr; gap: 5px 10px; }
         .label { font-weight: bold; }
         .terms-box { border: 1px solid #000; padding: 10px; font-size: 10px; line-height: 1.4; margin-top: 5px; }
         .terms-list { margin: 5px 0 0 15px; padding: 0; }
         .footer-box { margin-top: 20px; padding-top: 5px; }
         .checkbox { display: inline-block; width: 12px; height: 12px; border: 1px solid #000; margin-right: 5px; vertical-align: middle; position: relative; }
         .checkbox.checked::after { content: '✓'; position: absolute; top: -4px; left: 1px; font-size: 12px; font-weight: bold; }
         .signature-row { display: flex; justify-content: space-between; margin-top: 30px; align-items: flex-end; }
         .signature-line { border-top: 1px solid #000; width: 200px; text-align: center; padding-top: 2px; }
         @media print { @page { margin: 0.5cm; } body { -webkit-print-color-adjust: exact; } }
      </style>
   </head>
   <body>
      <div class="container">
        <table class="header-table">
          <tr>
            <td class="logo-col">
              <img src="/assets/lords.png?t=${hospital.logoTimestamp}" alt="logo" />
            </td>
            <td class="info-col">
              <div class="hospital-name">${hospital.name}</div>
              ${hospital.name.toUpperCase().includes('LORDS') ? '<div class="company-unit"><b>(A Unit of MJJ Enterprises Pvt. Ltd.)</b></div>' : ''}
              <div class="hospital-details">
                ${String(hospital.address).replace(/\n/g, '<br>')}<br>
                Phone No.: ${hospital.phone}<br>
                E-mail: ${hospital.email}
              </div>
            </td>
            <td class="barcode-col">
              <canvas id="qrcode"></canvas>
            </td>
          </tr>
        </table>
         <div class="form-title">ADMISSION FORM</div>
         <div class="flex justify-between font-bold mb-1">
            <span>UHID : ${f.PatientId || ''}</span>
         </div>
         <div class="meta-row">
            <span>ADMISSION NO. : <span class="text-red">${admissionNo}</span></span>
            <span>ADMISSION DATE : ${admissionDate}</span>
            <span>ADMISSION TIME : ${admissionTime}</span>
         </div>
         <div class="section-box">
            <div class="info-grid">
               <span class="label">PATIENT NAME</span> <span>: ${f.PatientName}</span>
               <span class="label">AGE</span> <span>: ${ageStr}</span>
               <span class="label">ADDRESS</span> <span style="word-break: break-word; overflow-wrap: anywhere; white-space: pre-wrap;">: ${[f.Add1, f.Add2, f.Add3].filter(Boolean).join(', ')}</span>
               <span class="label">GENDER</span> <span>: ${f.Sex === 'M' ? 'MALE' : f.Sex === 'F' ? 'FEMALE' : 'OTHER'}</span>
               <span class="label">AREA</span> <span>: ${f.Add2}</span>
               <span class="label">RELIGION</span> <span>: ${religions.find((r) => r.id === f.ReligionId)?.label || ''}</span>
               <span class="label">OCCUPATION</span> <span>: ${f.Occupation}</span>
               <span class="label">STATUS</span> <span>: ${f.MStatus === 'U' ? 'UNMARRIED' : 'MARRIED'}</span>
               <span class="label">PHONE NO.</span> <span>: ${f.PhoneNo}</span>
               <span class="label">NATIONALITY</span> <span>: ${f.Passport}</span>
            </div>
         </div>
         <div class="section-box">
            <div class="info-grid">
               <span class="label">W/O S/O D/O</span> <span>: ${f.GurdianName}</span>
               <span class="label">RELATION</span> <span>: ${f.Relation}</span>
               <span class="label">RELATIVE NAME</span> <span>: ${f.RelativeName}</span>
               <span class="label">PHONE NO.</span> <span>: ${f.RelativePhoneNo}</span>
            </div>
         </div>
         <div class="section-box">
            <div class="info-grid">
               <span class="label">BED NO.</span> <span>: ${selBed || f.BedNo}</span>
               <span class="label">DEPARTMENT</span> <span>: ${depts.find((d) => d.id === f.DepartmentId)?.label || ''}</span>
            </div>
            <div class="info-grid-2 mt-2">
               <span class="label">UNDER CARE</span> <span>: ${[doctorName(f.RefDr1), doctorName(f.RefDr2), doctorName(f.RefDr3)].filter(Boolean).join(', ')}</span>
            </div>
         </div>
         <div class="section-box">
            <div class="info-grid">
               <span class="label">TPA</span> <span>: ${cashless.find((c) => c.id === f.CashLessId)?.label || ''}</span>
               <span class="label">COMPANY</span> <span>: ${cashless.find((c) => c.id === f.CompanyId)?.label || ''}</span>
            </div>
         </div>
         <div class="terms-box">
            <span style="margin:0; font-weight:bold;">I do hereby give my full consent to undertake treatment of above Patient by Medical Management, Surgical Management, Intensive Care at this Nursing Home.</span>
            <br>I ..................................................................... in my full sense hereby authorize Dr. ......................................................... & Such Associates, Doctors, Consultants, Nurses & Paramedical staff of Hospital to conduct all necessary Investigation, Medical/Surgical/Procedure on me/my patient under General or religional anaesthesia as deemed suitable for the same.
            <br>I agree to pay all the bills and when submitted by hospital authority for my/my patient's treatment , and clear all the dues of Nursing Home incurred for the treatment of the patient before discharge /DORB.
            <br>I shall not hold the institution, it's staff and the doctors responsible for any unwanted consequences during the course of medical treatment and the surgery administration of anaesthesia/drug or investigation/treatment etc..
            <br>I have been fully explained the consequences of the procedures and their risks.
            <strong style="display:block; margin-top:10px;">GENERAL NORMS FOR PATIENT ADMISSION:</strong>
            <ol class="terms-list">
               <li>An ADVANCE PAYMENT should be made at the time of admission accordingly. <br> a) Rs. 10000/- For GENERAL WARD. <br> b) Rs. 12000/- For CABINS. <br> c) Rs. 15000/- For ICU.</li>
               <li>A minimum of 80% to 85% amount of the surgery package must be paid before the operation.</li>
               <li>Patient should NOT bear any cash, valuables, mobile phone etc. during his/her stay in the Nursing Home.</li>
               <li>Only two persons are allowed during visiting hours, childrens are allowed only on Sunday evening.</li>
               <li>No foods from outside are allowed without prior permission.</li>
               <li>Patient availing cash less facility should submit  His/Her documents at the Insurance Desk.</li>
               <li>Patient Party should enquire about there outstanding payment regularly  from the respective counters, so that maximum outstanding does not exceeds Rs.10,000/</li>
               <li> Shifting from ICU to Ward depends on bed availiabilty.</li>
               <li> PATIENT / PARTIES ID DOCUMENT IS MANDATARY . PLEASE PROVIDE US AT THE EARLIEST.</li>
            </ol>
         </div>
         <div class="signature-row" style="margin-top:20px;">
            <div>
               <strong>Witness Signature with relation</strong><br>
               Contact No :
            </div>
         </div>
         <div class="footer-box">
         <div style=" display: flex; justify-content: space-between;">
        <div class="text-red font-bold text-center mb-1" style="font-size:10px;">
            Full charge on the day of the admission. No charge if the patient leaves before 11:30 am on the day of discharge.
         </div>
         <div class="flex justify-between items-center" style="margin-top:-15px;">
            <div></div>
            <div class="signature-line">Signature of Patient / Party</div>
         </div>
         </div>
            <div class="text-center font-bold" style="margin: 10px 0; color: darkblue; border-top: 1px solid #000;">FOR OFFICE USE</div>
            <div class="flex justify-between font-bold" style="font-size:10px;">
               <span>Date of Admission: ${admissionDate}</span>
               <span>Admission Time: ${admissionTime}</span>
               <span class="text-red">Admission No: ${admissionNo}</span>
               <span>Bed No: ${selBed || f.BedNo}</span>
            </div>
            <div class="mt-2" style="font-size:10px;">
               <strong>Under Care Doctor:</strong> ${[doctorName(f.RefDr1), doctorName(f.RefDr2), doctorName(f.RefDr3)].filter(Boolean).join(', ')}
            </div>
            <div class="flex mt-2" style="gap: 20px; align-items:center;">
               <div class="text-red font-bold">VEGETARIAN :</div>
               <div><span class="checkbox"></span> YES</div>
               <div><span class="checkbox"></span> NO</div>
               <div class="text-red font-bold ml-4">Insurance / TPA :</div>
            </div>
            <div class="flex mt-2" style="gap: 20px; align-items:center;">
               <div class="text-red font-bold">Patient's History :</div>
               <div><span class="checkbox"></span> Diabetic</div>
               <div><span class="checkbox"></span> HTN</div>
               <div><span class="checkbox"></span> Asthma</div>
               <div><span class="checkbox"></span> Cardiac</div>
            </div>
            <div class="flex mt-2" style="gap: 20px; align-items:center;">
               <div class="text-red font-bold">Allergies to Food and/or Drugs :</div>
               <div><span class="checkbox "></span> Asprin/Ecosprin</div>
               <div><span class="checkbox "></span> Clopitogril</div>
               <div><span class="checkbox"></span> Others</div>
            </div>
            <div class="signature-row" style="margin-top:20px;">
              <div>
  Signature of the Front Office Executive :
  <span style="text-decoration: underline;">
    ${currentUserName || '____________________________'}
  </span>
</div>
               <div></div>
               <div class="text-right">DATE : ${admissionDate}</div>
            </div>
         </div>
      </div>

       <script>
try {
    const qrText = "${admissionNo || 'S-008791/25-26'}";
    QRCode.toCanvas(document.getElementById("qrcode"), qrText, {
      width: 80,
      margin: 1
    }, function (error) {
      if (error) console.error(error);
    });
  } catch (e) { console.log(e); }
  setTimeout(() => {
    window.print();
    setTimeout(() => window.close(), 100);
  }, 500);
        </script>
   </body>
</html>`

    printWindow.document.write(htmlContent)
    printWindow.document.close()
    printWindow.focus()

    setTimeout(() => {
      printWindow.print()
    }, 250)
  }

  /* ---------------------- Packages ---------------------- */
  const applyPackageTotals = (rows: SelectedPackage[]) => {
    const first = rows[0]
    const total = rows.reduce((sum, p) => sum + (Number(p.Rate) || 0), 0)
    setF((prev) => ({
      ...prev,
      Package: rows.length > 0 ? 'Y' : prev.Package,
      Pkg1Amt: first ? String(Number(first.Rate) || 0) : '0',
      TotalPkg: String(total),
    }))
  }
  const addPackage = () => {
    if (!pkgPickId) {
      swalAlert('Please select a package')
      return
    }
    if (selectedPackages.some((p) => p.PackageId === pkgPickId)) {
      swalAlert('This package is already added')
      return
    }
    if (selectedPackages.length >= 4) {
      swalAlert('You can add at most 4 packages')
      return
    }
    const opt = packageOptions.find((o) => o.id === pkgPickId)
    const next = [
      ...selectedPackages,
      { PackageId: pkgPickId, PackageName: opt?.label ?? '', Rate: String(pkgPickRate || opt?.rate || 0) },
    ]
    setSelectedPackages(next)
    applyPackageTotals(next)
    setShowPackageModal(false)
    setPkgPickId('')
    setPkgPickRate('')
  }
  const removePackage = (index: number) => {
    const next = selectedPackages.filter((_, i) => i !== index)
    setSelectedPackages(next)
    applyPackageTotals(next)
  }

  /* ---------------------- Save ---------------------- */
  const save = async () => {
    setSaving(true)
    setMsg(null)
    try {
      /* Legacy patient-registration edit (a `registrationId` deep link with no
         admission id). Kept so older links keep working unchanged. */
      if (regId && !admId) {
        const payload: Record<string, unknown> = {
          PatientName: f.PatientName,
          Add1: f.Add1,
          Add2: f.Add2,
          Add3: f.Add3,
          Occupation: f.Occupation,
          Dob: f.Dob || null,
          Age: f.Age ? Number(f.Age) : null,
          AgeD: f.AgeD ? Number(f.AgeD) : null,
          AgeN: f.AgeN ? Number(f.AgeN) : null,
          Sex: f.Sex || null,
          MStatus: f.MStatus || null,
          PhoneNo: f.PhoneNo,
          IdentNo: f.IdentNo,
          CardNo: f.CardNo,
          AreaId: f.AreaId ? Number(f.AreaId) : null,
          ReligionId: f.ReligionId ? Number(f.ReligionId) : null,
          GurdianName: f.GurdianName,
          Weight: f.Weight ? Number(f.Weight) : 0,
          SpecialityId: f.DepartmentId ? Number(f.DepartmentId) : null,
          DoctorId: f.RefDr1 ? Number(f.RefDr1) : null,
        }
        const res = await fetch(`/api/patientregistration/${encodeURIComponent(regId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }).then(toJSON)
        if (!res?.success) {
          setMsg({ kind: 'err', text: res?.message || 'Failed to save' })
        } else {
          const reg = String((res.data as Record<string, unknown>)?.RegistrationNo ?? (res.data as Record<string, unknown>)?.RegistrationId ?? '')
          setMsg({ kind: 'ok', text: `Saved — Registration ${reg}` })
          if (mode === 'create') setMode('view')
        }
        return
      }

      /* Indoor admission save (POST on create, PUT on edit). */
      const missing: string[] = []
      if (!f.PatientName.trim()) missing.push('Patient Name')
      if (!f.AdmitionDate) missing.push('Admission Date')
      if (!f.PhoneNo.trim()) missing.push('Phone')
      if (!f.Sex) missing.push('Sex')
      if (!f.DepartmentId) missing.push('Department')
      if (!f.RefDr1) missing.push('Under Care Doctor')
      if (!f.BedId) missing.push('Bed No.')
      if (!f.DiseaseId) missing.push('Disease')
      if (!f.RMOId) missing.push('R.M.O.')
      if (missing.length > 0) {
        setMsg({ kind: 'err', text: `Required: ${missing.join(', ')}` })
        return
      }

      const int = (v: string) => (v == null || String(v).trim() === '' ? null : Number(v))
      const flt = (v: string) => (v == null || String(v).trim() === '' ? 0 : Number(v))
      const pkgs = selectedPackages.slice(0, 4)
      const pkgAt = (i: number) => pkgs[i]?.PackageId ?? null
      const pkgAmtAt = (i: number) => (pkgs[i] ? flt(pkgs[i].Rate) : null)

      const payload: Record<string, unknown> = {
        PatientName: f.PatientName,
        Add1: f.Add1,
        Add2: f.Add2,
        Add3: f.Add3,
        Occupation: f.Occupation,
        Dob: f.Dob || null,
        Age: f.Age ? Number(f.Age) : null,
        AgeD: f.AgeD ? Number(f.AgeD) : null,
        AgeN: f.AgeN ? Number(f.AgeN) : null,
        AgeType: f.AgeType || 'Y',
        Sex: f.Sex || null,
        MStatus: f.MStatus || null,
        PhoneNo: f.PhoneNo,
        IdentNo: f.IdentNo,
        CardNo: f.CardNo,
        AreaId: int(f.AreaId),
        ReligionId: int(f.ReligionId),
        Company: f.Company,
        CompanyId: int(f.CompanyId),
        GurdianName: f.GurdianName,
        Weight: f.Weight,
        URN: f.URN,
        PanNo: f.PanNo,
        Passport: f.Passport,
        District: f.District,
        RelativeName: f.RelativeName,
        RelativePhoneNo: f.RelativePhoneNo,
        Relation: f.Relation,
        AdmType: int(f.AdmType) ?? 0,
        DepartmentId: int(f.DepartmentId),
        UCDoctor1Id: int(f.RefDr1),
        UCDoctor2Id: int(f.RefDr2),
        UCDoctor3Id: int(f.RefDr3),
        Referral: f.Referral || 'N',
        ReferralId: int(f.ReferralId) ?? 0,
        DiseaseId: int(f.DiseaseId),
        RMOId: int(f.RMOId),
        Package: f.Package || 'N',
        PackageId: pkgAt(0),
        PackageAmount: pkgAmtAt(0),
        PackageId2: pkgAt(1),
        PackageAmount2: pkgAmtAt(1),
        PackageId3: pkgAt(2),
        PackageAmount3: pkgAmtAt(2),
        PackageId4: pkgAt(3),
        PackageAmount4: pkgAmtAt(3),
        PackagesList: pkgs.length > 0 ? JSON.stringify(pkgs) : null,
        packagestart: pkgs.length > 0 ? f.AdmitionDate : null,
        CashLess: f.CashLess || 'Y',
        CashLessId: int(f.CashLessId),
        InsComp: f.InsComp || '0',
        SpRemarks: f.SpRemarks,
        Remarks: f.Remarks,
        MEXECUTIVE: int(f.MEXECUTIVE),
        BedId: int(f.BedId),
        BedRate: flt(f.BedRate),
        DayCareYN: f.DayCareYN || 'N',
        DayCareId: int(f.DayCareId),
        DietChartId: int(f.DietChartId),
        Nameemp: f.Employee,
        oprationdate: f.oprationdate || null,
        optime: f.optime || null,
        optotinc: int(f.optotinc),
        optotherchargeinc: int(f.optotherchargeinc),
        optmediinc: int(f.optmediinc),
        optdiagoinc: int(f.optdiagoinc),
        AdmitionDate: f.AdmitionDate,
        AdmitionTime: f.AdmitionTime,
        BillTime: f.BillTime,
        OPD: f.OPD,
        OPDId: f.OPDId,
        Booking: f.Booking,
        BookingId: f.BookingId,
        PatientId: f.PatientId,
        IPD: f.IPD || 'Y',
        IPDId: f.IPDId || f.AdmitionId || admId || '',
      }

      const res = admId
        ? await fetch(`/api/admissions/${encodeURIComponent(admId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then(toJSON)
        : await fetch('/api/admissions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then(toJSON)

      if (!res?.success) {
        setMsg({ kind: 'err', text: res?.message || 'Failed to save admission' })
      } else {
        const data = (res.data ?? {}) as Record<string, unknown>
        const newId = String(data.AdmitionId ?? admId ?? '')
        const newNo = String(data.AdmitionNo ?? f.AdmitionNo ?? '')
        if (newId) setAdmId(newId)
        if (newNo) set('AdmitionNo', newNo)
        if (newId) setF((prev) => ({ ...prev, IPDId: newId, PatientId: prev.PatientId || newId }))
        setMsg({ kind: 'ok', text: `Saved — Admission ${newNo || newId}` })
        if (mode === 'create') setMode('view')
      }
    } catch {
      setMsg({ kind: 'err', text: 'Network error while saving' })
    } finally {
      setSaving(false)
    }
  }

  const yn = (k: string, v: string) => (
    <select style={{ ...inputStyle, width: 50, padding: '0 2px' }} value={v} onChange={(e) => set(k, e.target.value)} disabled={mode === 'view'}>
      <option value="">--</option>
      <option value="Y">Y</option>
      <option value="N">N</option>
    </select>
  )

  const districtValue = () => {
    if (f.AreaId) {
      const zoneId = areaZoneMap[f.AreaId]
      if (zoneId) return zoneId
    }
    return f.District || ''
  }

  const saveRef = useRef<() => void>(() => {})
  const setModeRef = useRef<(m: 'create' | 'edit' | 'view') => void>(() => {})
  const printRef = useRef<() => void>(() => {})
  const lastApi = useRef<{ mode: string; saving: boolean } | null>(null)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Keep the refs pointing at the latest closures; no render dependency.
    saveRef.current = save
    setModeRef.current = setMode
    printRef.current = print
  })

  useEffect(() => {
    if (lastApi.current && lastApi.current.mode === mode && lastApi.current.saving === saving) return
    lastApi.current = { mode, saving }
    onApiChange?.({
      save: () => saveRef.current(),
      print: () => printRef.current(),
      setMode: (m) => setModeRef.current(m),
      mode,
      saving,
    })
  })

  return (
    <div
      className={`admission-form ${embedded ? 'flex h-full min-h-0 flex-col overflow-hidden' : 'flex h-[calc(100vh-132px)] flex-col overflow-hidden lg:h-[calc(100vh-212px)]'}`}
      style={{ display: 'flex', fontFamily: 'Tahoma, sans-serif', border: '1px solid ' + PANEL_BORDER, background: PANEL_BG, boxShadow: '0 20px 60px -28px rgba(15,23,42,0.55)' }}
    >
      {/* ================= HEADER (standalone only; popup renders its own header) ================= */}
      {!embedded && (
        <div
          className="relative flex items-center justify-end gap-2 border-b px-3"
          style={{
            height: 48,
            flexShrink: 0,
            borderColor: PANEL_BORDER,
            background: light ? '#f0fdf4' : 'linear-gradient(90deg, rgba(6,78,59,0.55), rgba(13,148,136,0.28))',
          }}
        >
          <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(16,185,129,0.08), transparent 45%)' }} />
          <span className="relative mr-auto flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.2em]" style={{ color: light ? '#047857' : '#6ee7b7' }}>
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden>
              <path d="M12 2a1 1 0 0 1 1 1v8h8a1 1 0 1 1 0 2h-8v8a1 1 0 1 1-2 0v-8H3a1 1 0 1 1 0-2h8V3a1 1 0 0 1 1-1z" />
            </svg>
            Patient Admission
          </span>
          <button type="button" onClick={() => setMode('edit')} disabled={mode === 'create'} style={mode === 'create' ? btnPrimaryDisabled : btnPrimary}>
            Edit
          </button>
          <button type="button" onClick={save} disabled={saving || mode === 'view'} style={{ ...btnPrimary, minWidth: 60 }}>
            {saving ? 'Saving...' : 'Save'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (mode !== 'create') setMode('view')
            }}
            disabled={mode === 'create'}
            style={mode === 'create' ? btnPrimaryDisabled : btnPrimary}
          >
            Undo
          </button>
          <button type="button" onClick={print} style={btnPrimary}>
            Print
          </button>
        </div>
      )}

      {/* ================= BODY ================= */}
      <div className="flex min-h-0 flex-1 flex-col" style={{ overflow: 'hidden' }}>
        <div className="relative min-h-0 flex-1" style={{ overflow: 'hidden' }}>
          <div className="theme-scroll h-full w-full overflow-y-auto overflow-x-hidden p-3">
            {/* ── ADMISSION DETAIL ── */}
            <div className="mb-3">
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-block h-3.5 w-1 rounded-sm" style={{ background: THEME_ACCENT }} />
                <label style={{ ...labelStyle, fontSize: '0.78rem' }}>Admission Detail</label>
                <div className="h-px flex-1" style={{ background: 'linear-gradient(90deg, ' + THEME_ACCENT + '66, transparent)' }} />
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Admission No</label>
                  <input type="text" name="AdmitionNo" readOnly value={f.AdmitionNo} style={{ ...inputStyle, width: 120 }} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={labelStyle}>Date</label>
                  <input type="date" name="AdmitionDate" value={f.AdmitionDate} onChange={(e) => set('AdmitionDate', e.target.value)} style={{ ...inputStyle, width: 110 }} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={labelStyle}>Bill Time</label>
                  <input type="time" name="BillTime" value={f.BillTime} onChange={(e) => set('BillTime', e.target.value)} style={{ ...inputStyle, width: 80 }} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={labelStyle}>Adm. Time</label>
                  <input type="time" name="AdmitionTime" value={f.AdmitionTime} onChange={(e) => set('AdmitionTime', e.target.value)} style={{ ...inputStyle, width: 80 }} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={labelStyle}>Patient Id</label>
                  <input type="text" name="PatientId" value={f.PatientId} onChange={(e) => set('PatientId', e.target.value)} style={{ ...inputStyle, width: 100 }} readOnly />
                  <button type="button" style={{ ...btnPrimary, height: 24, fontSize: '0.7rem' }}>Detail</button>
                </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>O.P.D. [Y/N]</label>
                  <select
                    name="OPD"
                    value={f.OPD}
                    onChange={(e) => setF((p) => ({ ...p, OPD: e.target.value, IPD: e.target.value === 'Y' ? 'N' : p.IPD }))}
                    style={{ ...inputStyle, width: 50, padding: '0 2px' }}
                    disabled={mode === 'view'}
                  >
                    <option value="">--</option>
                    <option value="Y">Y</option>
                    <option value="N">N</option>
                  </select>
                  <button type="button" onClick={openOPDPicker} disabled={mode === 'view' || f.OPD !== 'Y'} style={{ ...btnPrimary, height: 24, fontSize: '0.7rem', padding: '0 5px' }}>
                    ...
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>I.P.D. [Y/N]</label>
                  <select
                    name="IPD"
                    value={f.IPD}
                    onChange={(e) => setF((p) => ({ ...p, IPD: e.target.value, OPD: e.target.value === 'Y' ? 'N' : p.OPD }))}
                    style={{ ...inputStyle, width: 50, padding: '0 2px' }}
                    disabled={mode === 'view'}
                  >
                    <option value="">--</option>
                    <option value="Y">Y</option>
                    <option value="N">N</option>
                  </select>
                  <button type="button" onClick={openIPDPicker} disabled={mode === 'view' || f.IPD !== 'Y'} style={{ ...btnPrimary, height: 24, fontSize: '0.7rem', padding: '0 5px' }}>
                    ...
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <label style={labelStyle}>Booking [Y/N]</label>
                  {yn('Booking', f.Booking)}
                  <button
                    type="button"
                    onClick={openBookingPicker}
                    disabled={mode === 'view' || f.Booking !== 'Y'}
                    style={{ ...btnPrimary, height: 24, fontSize: '0.7rem', padding: '0 5px', ...(mode === 'view' || f.Booking !== 'Y' ? btnPrimaryDisabled : {}) }}
                  >
                    ...
                  </button>
                </div>
                </div>
              </div>
            </div>

            {/* ── PATIENT DETAIL ── */}
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
              <div className="col-span-full mb-2 flex items-center gap-2">
                <span className="inline-block h-3.5 w-1 rounded-sm" style={{ background: THEME_ACCENT }} />
                <label style={{ ...labelStyle, fontSize: '0.78rem' }}>Patient Detail</label>
                <div className="h-px flex-1" style={{ background: 'linear-gradient(90deg, ' + THEME_ACCENT + '66, transparent)' }} />
              </div>

              {/* Col 1 */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Patient&apos;s Name <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <input type="text" name="PatientName" value={f.PatientName} onChange={(e) => set('PatientName', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-start gap-1">
                  <label style={{ ...labelStyle, width: 90, paddingTop: 3 }}>Address <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <textarea name="Add1" value={f.Add1} onChange={(e) => set('Add1', e.target.value)} style={{ ...inputStyle, height: 48, width: 175, resize: 'vertical' }} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Area</label>
                  <input type="text" name="Add2" value={f.Add2} onChange={(e) => set('Add2', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Pin Code</label>
                  <input type="text" name="Add3" value={f.Add3} onChange={(e) => set('Add3', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Occupation <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <input type="text" name="Occupation" value={f.Occupation} onChange={(e) => set('Occupation', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
              </div>

              {/* Col 2 */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>DOB <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <input type="date" name="Dob" value={f.Dob} onChange={(e) => set('Dob', e.target.value)} style={{ ...inputStyle, width: 95 }} disabled={mode === 'view'} />
                  <div className="flex items-center gap-1">
                    <label style={labelStyle}>Age</label>
                    <input type="text" name="Age" value={f.Age} onChange={(e) => set('Age', e.target.value)} style={{ ...inputStyle, width: 45, textAlign: 'center' }} disabled={mode === 'view'} />
                    <select name="AgeType" value={f.AgeType || 'Y'} onChange={(e) => set('AgeType', e.target.value)} style={{ ...inputStyle, width: 40, padding: '0 2px' }} disabled={mode === 'view'}>
                      <option value="Y">Y</option>
                      <option value="M">M</option>
                      <option value="D">D</option>
                    </select>
                    <input type="text" name="AgeD" value={f.AgeD} onChange={(e) => set('AgeD', e.target.value)} style={{ ...inputStyle, width: 45, textAlign: 'center' }} disabled={mode === 'view'} /> M
                    <input type="text" name="AgeN" value={f.AgeN} onChange={(e) => set('AgeN', e.target.value)} style={{ ...inputStyle, width: 45, textAlign: 'center' }} disabled={mode === 'view'} /> D
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Phone <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <input type="text" name="PhoneNo" value={f.PhoneNo} onChange={(e) => set('PhoneNo', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>ID Proof <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <input type="text" name="IdentNo" value={f.IdentNo} onChange={(e) => set('IdentNo', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Aadhaar</label>
                  <input type="text" name="CardNo" value={f.CardNo} onChange={(e) => set('CardNo', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>PS</label>
                  <select
                    name="AreaId"
                    value={f.AreaId}
                    onChange={(e) => set('AreaId', e.target.value)}
                    style={{ ...inputStyle, width: 175 }}
                    disabled={mode === 'view'}
                  >
                    <option value="">--select--</option>
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>{a.label}</option>
                    ))}
                  </select>
                  {mode !== 'view' && (
                    <button
                      type="button"
                      title="Add PS"
                      onClick={() => setShowAreaModal(true)}
                      className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-sm font-bold leading-none text-white"
                      style={{ background: THEME_ACCENT, boxShadow: '0 1px 2px rgba(4,120,87,0.35)' }}
                    >
                      +
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>URN</label>
                  <input type="text" name="URN" value={f.URN} onChange={(e) => set('URN', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
              </div>

              {/* Col 3 */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 70 }}>Sex <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <select name="Sex" value={f.Sex} onChange={(e) => set('Sex', e.target.value)} style={{ ...inputStyle, width: 50, padding: '0 2px' }} disabled={mode === 'view'}>
                    <option value="">--</option>
                    <option value="M">M</option>
                    <option value="F">F</option>
                    <option value="O">O</option>
                  </select>
                  <label style={{ ...labelStyle, marginLeft: 4 }}>Marital Status <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <select name="MStatus" value={f.MStatus} onChange={(e) => set('MStatus', e.target.value)} style={{ ...inputStyle, padding: '0 2px' }} disabled={mode === 'view'}>
                    <option value="">--</option>
                    <option value="U">U</option>
                    <option value="M">M</option>
                  </select>
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 70 }}>Religion</label>
                  <select name="ReligionId" value={f.ReligionId} onChange={(e) => set('ReligionId', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'}>
                    <option value="">---Select---</option>
                    {religions.map((r) => (
                      <option key={r.id} value={r.id}>{r.label}</option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1 pl-1" style={labelStyle}>
                    <input type="checkbox" className="m-0" style={{ width: 12, height: 12 }} checked={f.Pkg === '1'} onChange={(e) => set('Pkg', e.target.checked ? '1' : '')} />
                    Pkg
                  </label>
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 70 }}>PAN No</label>
                  <input type="text" name="PanNo" value={f.PanNo} onChange={(e) => set('PanNo', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                  <button type="button" style={{ ...btnPrimary, height: 24, fontSize: '0.7rem', minWidth: 40 }}>EMR</button>
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 70 }}>District</label>
                  <select name="District" value={districtValue()} style={{ ...inputStyle, width: 175 }} disabled>
                    <option value="">-- Select --</option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>{z.label}</option>
                    ))}
                  </select>
                  {mode !== 'view' && (
                    <button
                      type="button"
                      title="Add District"
                      onClick={() => setShowZoneModal(true)}
                      className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-sm font-bold leading-none text-white"
                      style={{ background: THEME_ACCENT, boxShadow: '0 1px 2px rgba(4,120,87,0.35)' }}
                    >
                      +
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 70 }}>Nationality</label>
                  <input type="text" name="Passport" value={f.Passport} onChange={(e) => set('Passport', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 70 }}>Weight</label>
                  <input type="text" name="Weight" value={f.Weight} onChange={(e) => set('Weight', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
              </div>
            </div>

            {/* ── GUARDIAN DETAIL ── */}
            <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
              <div className="col-span-full mb-2 flex items-center gap-2">
                <span className="inline-block h-3.5 w-1 rounded-sm" style={{ background: THEME_ACCENT }} />
                <label style={{ ...labelStyle, fontSize: '0.78rem' }}>Guardian Detail</label>
                <div className="h-px flex-1" style={{ background: 'linear-gradient(90deg, ' + THEME_ACCENT + '66, transparent)' }} />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>W/O S/O D/O</label>
                  <input type="text" name="GurdianName" value={f.GurdianName} onChange={(e) => set('GurdianName', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Relative Name</label>
                  <input type="text" name="RelativeName" value={f.RelativeName} onChange={(e) => set('RelativeName', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Company [Y/N]</label>
                  <select name="Company" value={f.Company} onChange={(e) => setF((p) => ({ ...p, Company: e.target.value, CompanyId: e.target.value === 'N' || e.target.value === '' ? '' : p.CompanyId }))} style={{ ...inputStyle, width: 50, padding: '0 2px' }} disabled={mode === 'view'}>
                    <option value="">-</option>
                    <option value="Y">Y</option>
                    <option value="N">N</option>
                  </select>
                  {f.Company === 'Y' ? (
                    <select name="CompanyId" value={f.CompanyId} onChange={(e) => set('CompanyId', e.target.value)} className="w-1/2 min-w-0 flex-1" style={{ ...inputStyle, padding: '0 2px' }} disabled={mode === 'view'}>
                      <option value="">--- Select ---</option>
                      {cashless.map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  ) : (
                    <input className="w-1/2 min-w-0 flex-1" style={{ ...inputStyle, padding: '0 2px' }} readOnly />
                  )}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Relation</label>
                  <input type="text" name="Relation" value={f.Relation} onChange={(e) => set('Relation', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Phone No.</label>
                  <input type="text" name="RelativePhoneNo" value={f.RelativePhoneNo} onChange={(e) => set('RelativePhoneNo', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Admn Type <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <select name="AdmType" value={f.AdmType} onChange={(e) => set('AdmType', e.target.value)} className="w-1/4 min-w-0 flex-1" style={{ ...inputStyle, padding: '0 2px' }} disabled={mode === 'view'}>
                    {ADM_TYPES.map((t, i) => (
                      <option key={i} value={i}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div />
            </div>

            {/* ── OTHERS DETAIL ── */}
            <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
              <div className="col-span-full mb-2 flex items-center gap-2">
                <span className="inline-block h-3.5 w-1 rounded-sm" style={{ background: THEME_ACCENT }} />
                <label style={{ ...labelStyle, fontSize: '0.78rem' }}>Others Detail</label>
                <div className="h-px flex-1" style={{ background: 'linear-gradient(90deg, ' + THEME_ACCENT + '66, transparent)' }} />
              </div>

              {/* Col 1 */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Department <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <select name="DepartmentId" value={f.DepartmentId} onChange={(e) => set('DepartmentId', e.target.value)} style={{ ...inputStyle, width: 175 }} disabled={mode !== 'create'}>
                    <option value="">- SELECT ONE -</option>
                    {depts.map((d) => (
                      <option key={d.id} value={d.id}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  {[
                    { key: 'RefDr1', label: 'Under Care Dr 1', req: true },
                    { key: 'RefDr2', label: 'Under Care Dr 2', req: false },
                    { key: 'RefDr3', label: 'Under Care Dr 3', req: false },
                  ].map((row) => (
                    <div key={row.key} className="flex items-center gap-1">
                      <label style={{ ...labelStyle, width: 90 }}>
                        {row.label}{row.req && <span style={{ color: ACCENT_ALT }}>*</span>}
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={doctorName(f[row.key])}
                        onClick={() => openDoctorDrawer(row.key)}
                        className="ml-2 min-w-0 flex-1"
                        style={{ ...inputStyle, cursor: 'pointer' }}
                      />
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Referral [Y/N]</label>
                  <select name="Referral" value={f.Referral} onChange={(e) => setF((p) => ({ ...p, Referral: e.target.value, ReferralId: e.target.value === 'N' || e.target.value === '' ? '0' : p.ReferralId }))} style={{ ...inputStyle, width: 50, padding: '0 2px' }} disabled={mode === 'view'}>
                    <option value="">--</option>
                    <option value="Y">Y</option>
                    <option value="N">N</option>
                  </select>
                  {f.Referral === 'Y' ? (
                    <select name="ReferralId" value={f.ReferralId} onChange={(e) => set('ReferralId', e.target.value)} className="w-1/2 min-w-0 flex-1" style={{ ...inputStyle, padding: '0 2px' }} disabled={mode === 'view'}>
                      <option value="0">--- Select ---</option>
                      {referrals.map((r) => (
                        <option key={r.id} value={r.id}>{r.label}</option>
                      ))}
                    </select>
                  ) : (
                    <input className="w-1/2 min-w-0 flex-1" style={{ ...inputStyle, padding: '0 2px' }} readOnly />
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1">
                    <label style={{ ...labelStyle, width: 90 }}>Package [Y/N]</label>
                    {yn('Package', f.Package)}
                    <button
                      type="button"
                      onClick={() => {
                        setPkgPickId('')
                        setPkgPickRate('')
                        setShowPackageModal(true)
                      }}
                      disabled={mode === 'view' || selectedPackages.length >= 4}
                      style={{ ...btnPrimary, height: 24, fontSize: '0.7rem', padding: '0 6px', ...(mode === 'view' || selectedPackages.length >= 4 ? btnPrimaryDisabled : {}) }}
                    >
                      + Add
                    </button>
                  </div>
                  {selectedPackages.length > 0 && (
                    <div className="flex flex-col gap-0.5 pl-[94px]">
                      {selectedPackages.map((p, i) => (
                        <div key={`${p.PackageId}-${i}`} className="flex items-center gap-1.5 text-[11px]">
                          <span className="max-w-[140px] truncate rounded bg-violet-100 px-1.5 py-0.5 font-bold text-violet-700">
                            {packageOptions.find((o) => o.id === p.PackageId)?.label || p.PackageName || `Pkg ${p.PackageId}`}
                          </span>
                          <span className="font-mono font-semibold text-slate-600">₹{p.Rate || 0}</span>
                          {mode !== 'view' && (
                            <button
                              type="button"
                              onClick={() => removePackage(i)}
                              title="Remove package"
                              className="flex h-4 w-4 items-center justify-center rounded-full bg-red-100 text-[10px] font-black leading-none text-red-600 transition-colors hover:bg-red-500 hover:text-white"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>CashLess [Y/N]</label>
                  <select name="CashLess" value={f.CashLess} onChange={(e) => setF((p) => ({ ...p, CashLess: e.target.value, CashLessId: e.target.value === 'N' || e.target.value === '' ? '' : p.CashLessId }))} style={{ ...inputStyle, width: 50, padding: '0 2px' }} disabled={mode === 'view'}>
                    <option value="">--</option>
                    <option value="Y">Y</option>
                    <option value="N">N</option>
                  </select>
                  {f.CashLess === 'Y' ? (
                    <select name="CashLessId" value={f.CashLessId} onChange={(e) => set('CashLessId', e.target.value)} className="w-1/2 min-w-0 flex-1" style={{ ...inputStyle, padding: '0 2px' }} disabled={mode === 'view'}>
                      <option value="">--- Select ---</option>
                      {cashless.map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  ) : (
                    <input className="w-1/2 min-w-0 flex-1" style={{ ...inputStyle, padding: '0 2px' }} readOnly />
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Ins. Comp.</label>
                  <select name="InsComp" value={f.InsComp} onChange={(e) => set('InsComp', e.target.value)} className="w-1/2 min-w-0 flex-1" style={{ ...inputStyle, padding: '0 2px' }} disabled={mode === 'view'}>
                    <option value="0">--- Select ---</option>
                    {cashless.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Notes (PKG)</label>
                  <input type="text" name="SpRemarks" value={f.SpRemarks} onChange={(e) => set('SpRemarks', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                  <label style={labelStyle}>M Executive:</label>
                  <select name="MEXECUTIVE" value={f.MEXECUTIVE} onChange={(e) => set('MEXECUTIVE', e.target.value)} style={{ ...inputStyle, width: 140 }} disabled={mode === 'view'}>
                    <option value="">---</option>
                    {mexecs.map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Remarks</label>
                  <input type="text" name="Remarks" value={f.Remarks} onChange={(e) => set('Remarks', e.target.value)} className="min-w-0 flex-1" style={inputStyle} disabled={mode === 'view'} />
                </div>
              </div>

              {/* Col 2 */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Bed No. <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <input
                    type="text"
                    value={selBed || f.BedNo}
                    onClick={openBedDrawer}
                    readOnly
                    className="min-w-0 flex-1"
                    style={{ ...inputStyle, cursor: 'pointer' }}
                  />
                  <label style={labelStyle}>Rate</label>
                  <input type="text" name="BedRate" value={f.BedRate} onChange={(e) => set('BedRate', e.target.value)} className="w-1/2 min-w-0" style={inputStyle} readOnly={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Day Care [Y/N]</label>
                  <select name="DayCareYN" value={f.DayCareYN} onChange={(e) => setF((p) => ({ ...p, DayCareYN: e.target.value, DayCareId: e.target.value === 'N' || e.target.value === '' ? '' : p.DayCareId, DayCareRate: e.target.value === 'N' || e.target.value === '' ? '0' : p.DayCareRate }))} style={{ ...inputStyle, width: 50, padding: '0 2px' }} disabled={mode === 'view'}>
                    <option value="">--</option>
                    <option value="Y">Y</option>
                    <option value="N">N</option>
                  </select>
                  <label style={labelStyle}>Particular</label>
                  {f.DayCareYN === 'Y' ? (
                    <select
                      name="DayCareId"
                      value={f.DayCareId}
                      onChange={(e) => {
                        const val = e.target.value
                        setF((p) => ({
                          ...p,
                          DayCareId: val,
                          DayCareRate: val ? (dayCareRates[val] ?? '0') : '0',
                        }))
                      }}
                      style={{ ...inputStyle, width: 120 }}
                      disabled={mode === 'view'}
                    >
                      <option value="">--- Select ---</option>
                      {dayCare.map((d) => (
                        <option key={d.id} value={d.id}>{d.label}</option>
                      ))}
                    </select>
                  ) : (
                    <input style={{ ...inputStyle, width: 120 }} readOnly />
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Day Care Rate</label>
                  <input
                    type="text"
                    disabled
                    value={f.DayCareRate || '0'}
                    style={inputStyle}
                  />
                  <label style={labelStyle}>Employee</label>
                  <input type="text" name="Nameemp" value={f.Employee} onChange={(e) => set('Employee', e.target.value)} style={{ ...inputStyle, width: 100 }} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Disease <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <select name="DiseaseId" value={f.DiseaseId} onChange={(e) => set('DiseaseId', e.target.value)} style={{ ...inputStyle, width: 175 }} disabled={mode === 'view'}>
                    <option value="">---</option>
                    {diseases.map((d) => (
                      <option key={d.id} value={d.id}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>R.M.O. <span style={{ color: ACCENT_ALT }}>*</span></label>
                  <select name="RMOId" value={f.RMOId} onChange={(e) => set('RMOId', e.target.value)} style={{ ...inputStyle, width: 175 }} disabled={mode === 'view'}>
                    <option value="">---</option>
                    {rmoDoctors.map((d) => (
                      <option key={d.id} value={d.id}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 90 }}>Pkg 1 Amount</label>
                  <input type="text" readOnly value={f.Pkg1Amt} style={inputStyle} />
                  <label style={labelStyle}>Current User</label>
                  <input type="text" readOnly value={currentUserName} style={inputStyle} />
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <div className="flex items-center gap-1 whitespace-nowrap">
                    <label style={{ ...labelStyle, width: 90 }}>Total Pkg</label>
                    <input type="text" disabled value={f.TotalPkg} style={inputStyle} />
                    <label style={labelStyle}>Admission By</label>
                    <input type="text" value={currentUserName} disabled style={inputStyle} />
                  </div>
                  <span className="mx-1 block" style={{ width: 1, height: 18, background: PANEL_BORDER }} />
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <label className="flex cursor-pointer items-center gap-1" style={labelStyle}>
                      <input type="checkbox" className="m-0" style={{ width: 12, height: 12 }} checked={f.diaginc === '1'} onChange={(e) => set('diaginc', e.target.checked ? '1' : '')} disabled={mode === 'view'} />
                      Diag inc in pkg
                    </label>
                    <label className="flex cursor-pointer items-center gap-1" style={labelStyle}>
                      <input type="checkbox" className="m-0" style={{ width: 12, height: 12 }} checked={f.bedinc === '1'} onChange={(e) => set('bedinc', e.target.checked ? '1' : '')} disabled={mode === 'view'} />
                      Bed inc in pkg
                    </label>
                    <label className="flex cursor-pointer items-center gap-1" style={labelStyle}>
                      <input type="checkbox" className="m-0" style={{ width: 12, height: 12 }} checked={f.otherchargeinc === '1'} onChange={(e) => set('otherchargeinc', e.target.checked ? '1' : '')} disabled={mode === 'view'} />
                      OtherCharge inc
                    </label>
                    <label className="flex cursor-pointer items-center gap-1" style={labelStyle}>
                      <input type="checkbox" className="m-0" style={{ width: 12, height: 12 }} checked={f.otinpkg === '1'} onChange={(e) => set('otinpkg', e.target.checked ? '1' : '')} disabled={mode === 'view'} />
                      OT IN PKG
                    </label>
                    <label className="flex cursor-pointer items-center gap-1" style={labelStyle}>
                      <input type="checkbox" className="m-0" style={{ width: 12, height: 12 }} checked={f.pkgcons === '1'} onChange={(e) => set('pkgcons', e.target.checked ? '1' : '')} disabled={mode === 'view'} />
                      PKG+CONS
                    </label>
                  </div>
                </div>
              </div>

              {/* Col 3 */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Final Bill DT</label>
                  <input type="text" name="FinalBillDt" value={f.FinalBillDt} onChange={(e) => set('FinalBillDt', e.target.value)} style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Operat.Date</label>
                  <input type="date" name="oprationdate" value={f.oprationdate} onChange={(e) => set('oprationdate', e.target.value)} style={inputStyle} disabled={mode === 'view'} />
                </div>
                <div className="mt-3 flex items-center gap-1">
                  <label style={{ ...labelStyle, width: 80 }}>Operation Time</label>
                  <input type="time" name="optime" value={f.optime} onChange={(e) => set('optime', e.target.value)} style={inputStyle} disabled={mode === 'view'} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ============ OPD SELECTION POPUP ============ */}
      {showOPD && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setShowOPD(false)}>
          <div className="rise-in flex h-full max-h-[85vh] w-full max-w-[720px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="relative flex shrink-0 items-center justify-between bg-gradient-to-r from-sky-950 via-cyan-900 to-sky-900 px-5 py-3.5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(34,211,238,0.18), transparent 55%)' }} />
              <div className="relative flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4.5 w-4.5"><path strokeLinecap="round" strokeLinejoin="round" d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
                </span>
                <div>
                  <h3 className="text-sm font-black tracking-wide">OPD Visit Selection</h3>
                  <p className="text-[11px] text-cyan-200">Select an OPD visit to fill the form</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowOPD(false)} aria-label="Close" className="relative rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="theme-scroll min-h-0 flex-1 overflow-y-auto p-4">
              <div className="mb-4 flex gap-2">
                <div className="relative flex-1">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"><circle cx="11" cy="11" r="8" /><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35" /></svg>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-9 pr-3 text-sm font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
                    placeholder="Search by name / reg no…"
                    value={opdQ}
                    onChange={(e) => setOpdQ(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && searchOPD()}
                  />
                </div>
                <button type="button" onClick={searchOPD} disabled={pickerLoading} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cyan-600 px-4 text-sm font-bold text-white shadow-md shadow-cyan-500/30 transition-all hover:bg-cyan-700 disabled:opacity-60">
                  {pickerLoading ? 'Loading…' : 'Search'}
                </button>
              </div>

              {pickerLoading ? (
                <div className="flex flex-col items-center justify-center gap-2 py-16">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-200 border-t-cyan-600" />
                  <p className="text-sm font-semibold text-slate-400">Loading OPD visits…</p>
                </div>
              ) : opdRows.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-7 w-7"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
                  </span>
                  <p className="text-sm font-bold text-slate-600">No OPD visits found.</p>
                  <p className="text-xs text-slate-400">Try a different search.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {opdRows.map((v, i) => {
                    const selected = f.OPDId === String(v.RegistrationId ?? '')
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => selectOPD(v)}
                        className={`group flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ${
                          selected
                            ? 'border-cyan-500 bg-cyan-50 shadow-md shadow-cyan-500/10'
                            : 'border-slate-200 bg-white hover:border-cyan-300 hover:bg-cyan-50/50'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                            selected ? 'border-cyan-600 bg-cyan-600 text-white' : 'border-slate-300 text-transparent group-hover:border-cyan-400'
                          }`}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="h-3 w-3"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-sm font-bold text-slate-800">{String(v.PatientName ?? '')}</span>
                            <span className="shrink-0 rounded-md bg-cyan-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-700">{String(v.RegistrationId ?? '')}</span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                            {String(v.DoctorName ?? '')}
                            <span className="text-slate-300">·</span>
                            <span className="font-mono">{String(v.PVisitDate ?? v.VisitDate ?? '').slice(0, 10)}</span>
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <p className="text-[11px] font-semibold text-slate-500">{opdRows.length} visit{opdRows.length === 1 ? '' : 's'}</p>
              <button
                type="button"
                onClick={() => setShowOPD(false)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:bg-slate-700"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ IPD SELECTION POPUP ============ */}
      {showIPD && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setShowIPD(false)}>
          <div className="rise-in flex h-full max-h-[85vh] w-full max-w-[720px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="relative flex shrink-0 items-center justify-between bg-gradient-to-r from-indigo-950 via-blue-900 to-indigo-900 px-5 py-3.5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(129,140,248,0.18), transparent 55%)' }} />
              <div className="relative flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4.5 w-4.5"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                </span>
                <div>
                  <h3 className="text-sm font-black tracking-wide">IPD Admission Selection</h3>
                  <p className="text-[11px] text-indigo-200">Select an admitted patient to fill the form</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowIPD(false)} aria-label="Close" className="relative rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="theme-scroll min-h-0 flex-1 overflow-y-auto p-4">
              <div className="mb-4 flex gap-2">
                <div className="relative flex-1">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"><circle cx="11" cy="11" r="8" /><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35" /></svg>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-9 pr-3 text-sm font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                    placeholder="Search by name / admission no…"
                    value={ipdQ}
                    onChange={(e) => setIpdQ(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && searchIPD()}
                  />
                </div>
                <button type="button" onClick={searchIPD} disabled={pickerLoading} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white shadow-md shadow-indigo-500/30 transition-all hover:bg-indigo-700 disabled:opacity-60">
                  {pickerLoading ? 'Loading…' : 'Search'}
                </button>
              </div>

              {pickerLoading ? (
                <div className="flex flex-col items-center justify-center gap-2 py-16">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
                  <p className="text-sm font-semibold text-slate-400">Loading admissions…</p>
                </div>
              ) : ipdRows.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-7 w-7"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
                  </span>
                  <p className="text-sm font-bold text-slate-600">No admitted (IPD) patients found.</p>
                  <p className="text-xs text-slate-400">Try a different search or adjust the filters.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {ipdRows.map((r, i) => {
                    const selected = f.IPDId === String(r.AdmitionId ?? '')
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => selectIPD(r)}
                        className={`group flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ${
                          selected
                            ? 'border-indigo-500 bg-indigo-50 shadow-md shadow-indigo-500/10'
                            : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/50'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                            selected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 text-transparent group-hover:border-indigo-400'
                          }`}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="h-3 w-3"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-sm font-bold text-slate-800">{String(r.PatientName ?? '')}</span>
                            <span className="shrink-0 rounded-md bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700">{String(r.AdmitionId ?? r.RegistrationId ?? '')}</span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                            {String(r.BedDepartment ?? r.DepartmentName ?? '—')}
                            <span className="text-slate-300">·</span>
                            <span className="font-mono">{String(r.PhoneNo ?? '')}</span>
                          </span>
                        </span>
                        <span className="shrink-0 rounded-lg bg-violet-100 px-2 py-1 text-[11px] font-bold text-violet-700">
                          {String(r.Bed ?? '—')}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <p className="text-[11px] font-semibold text-slate-500">{ipdRows.length} admission{ipdRows.length === 1 ? '' : 's'}</p>
              <button
                type="button"
                onClick={() => setShowIPD(false)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:bg-slate-700"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ DOCTOR DRAWER ============ */}
      {showDoctorDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/60" onClick={() => setShowDoctorDrawer(false)} />
          <div className="relative flex h-full w-full max-w-[520px] flex-col bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between px-5 py-3 text-white" style={{ background: '#0a1735', borderBottom: '1px solid ' + PANEL_BORDER }}>
              <h3 className="text-sm font-bold">Doctor Selection</h3>
              <button type="button" onClick={() => setShowDoctorDrawer(false)} className="rounded px-2 py-1 text-white hover:bg-white/15">✕</button>
            </div>
            <div className="theme-scroll min-h-0 flex-1 overflow-y-auto p-3">
              <input
                className="mb-3 w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none"
                placeholder="Search…"
                value={doctorQ}
                onChange={(e) => setDoctorQ(e.target.value)}
              />
              <div className="flex flex-col gap-1">
                {doctors
                  .filter((d) => d.label.toLowerCase().includes(doctorQ.toLowerCase()))
                  .map((d) => (
                    <label key={d.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-indigo-50">
                      <input
                        type="radio"
                        name="doctorSelection"
                        className="m-0"
                        checked={f[doctorField] === d.id}
                        onChange={() => {
                          set(doctorField, d.id)
                          setShowDoctorDrawer(false)
                        }}
                      />
                      {d.label}
                    </label>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============ BED DRAWER ============ */}
      {showBedDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/60" onClick={() => setShowBedDrawer(false)} />
          <div className="relative flex h-full w-full max-w-[520px] flex-col bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between px-5 py-3 text-white" style={{ background: '#0a1735', borderBottom: '1px solid ' + PANEL_BORDER }}>
              <h3 className="text-sm font-bold">Bed Selection</h3>
              <button type="button" onClick={() => setShowBedDrawer(false)} className="rounded px-2 py-1 text-white hover:bg-white/15">✕</button>
            </div>
            <div className="theme-scroll min-h-0 flex-1 overflow-y-auto p-3">
              <div className="mb-3 flex gap-2">
                <input
                  className="flex-1 rounded border border-slate-300 px-3 py-2 text-sm outline-none"
                  placeholder="Search bed…"
                  value={bedQ}
                  onChange={(e) => setBedQ(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchBeds()}
                />
                <button type="button" onClick={searchBeds} disabled={pickerLoading} className="rounded bg-indigo-600 px-4 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60">
                  🔍
                </button>
              </div>
              <div className="flex flex-col gap-1">
                {pickerLoading ? (
                  <p className="py-6 text-center text-sm text-slate-400">Loading…</p>
                ) : beds.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">No vacant beds found for this department.</p>
                ) : (
                  beds.map((b, i) => (
                    <label key={i} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-indigo-50">
                      <input
                        type="radio"
                        name="bedSelection"
                        className="m-0"
                        checked={f.BedId === String(b.BedId ?? '')}
                        onChange={() => selectBed(b)}
                      />
                      {String(b.Bed ?? '')}
                      <span className="ml-auto text-xs text-slate-400">₹{String(b.BedCh ?? 0)}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {msg && (
        <div
          className={`fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-lg border px-4 py-2 text-sm font-bold shadow-xl ${
            msg.kind === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{msg.text}</span>
          <button type="button" onClick={() => setMsg(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* ============ Add PS (Area) modal ============ */}
      {showAreaModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" onClick={() => setShowAreaModal(false)}>
          <div className="w-full max-w-[420px] rounded-xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-4 text-base font-black text-slate-800">Add New PS</h3>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">PS Name</label>
                <input
                  type="text"
                  value={newAreaName}
                  onChange={(e) => setNewAreaName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  placeholder="Enter PS name"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">District</label>
                <select
                  value={newAreaZone}
                  onChange={(e) => setNewAreaZone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                >
                  <option value="">-- Select District --</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>{z.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAreaModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveArea}
                disabled={areaSaving}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60"
              >
                {areaSaving ? 'Saving…' : 'Save PS'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ Add District (Zone) modal ============ */}
      {showZoneModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" onClick={() => setShowZoneModal(false)}>
          <div className="w-full max-w-[420px] rounded-xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-4 text-base font-black text-slate-800">Add New District</h3>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">District Name</label>
              <input
                type="text"
                value={newZoneName}
                onChange={(e) => setNewZoneName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                placeholder="Enter District name"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowZoneModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveZone}
                disabled={zoneSaving}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60"
              >
                {zoneSaving ? 'Saving…' : 'Save District'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ Booking selection popup ============ */}
      {showBooking && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setShowBooking(false)}>
          <div className="rise-in flex h-full max-h-[85vh] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="relative flex shrink-0 items-center justify-between bg-gradient-to-r from-fuchsia-950 via-purple-900 to-fuchsia-900 px-5 py-3.5 text-white">
              <div className="relative flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4.5 w-4.5"><path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3M3 11h18M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2z" /></svg>
                </span>
                <div>
                  <h3 className="text-sm font-black tracking-wide">Booking Selection</h3>
                  <p className="text-[11px] text-purple-200">Pick a booking to fill patient details</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowBooking(false)} aria-label="Close" className="relative rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="theme-scroll min-h-0 flex-1 overflow-y-auto p-4">
              <div className="mb-4 flex gap-2">
                <input
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-purple-400 focus:bg-white focus:ring-4 focus:ring-purple-100"
                  placeholder="Search by name / phone / booking id…"
                  value={bookingQ}
                  onChange={(e) => setBookingQ(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadBookings(bookingQ)}
                />
                <button type="button" onClick={() => loadBookings(bookingQ)} disabled={bookingLoading} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-purple-600 px-4 text-sm font-bold text-white shadow-md shadow-purple-500/30 transition-all hover:bg-purple-700 disabled:opacity-60">
                  {bookingLoading ? 'Loading…' : 'Search'}
                </button>
              </div>
              {bookingLoading ? (
                <p className="py-10 text-center text-sm font-semibold text-slate-400">Loading bookings…</p>
              ) : bookingRows.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">No bookings found.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {bookingRows.map((b, i) => {
                    const selected = f.BookingId === String(b.BookingId ?? '')
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => selectBooking(b)}
                        className={`group flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ${
                          selected ? 'border-purple-500 bg-purple-50 shadow-md shadow-purple-500/10' : 'border-slate-200 bg-white hover:border-purple-300 hover:bg-purple-50/50'
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-sm font-bold text-slate-800">{String(b.PatientName ?? '')}</span>
                            <span className="shrink-0 rounded-md bg-purple-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-purple-700">{String(b.BookingId ?? '')}</span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                            <span>{String(b.Phone ?? '')}</span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono">{String(b.BookingDate ?? '').slice(0, 10)}</span>
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <p className="text-[11px] font-semibold text-slate-500">{bookingRows.length} booking{bookingRows.length === 1 ? '' : 's'}</p>
              <button type="button" onClick={() => setShowBooking(false)} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:bg-slate-700">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ Add Package modal ============ */}
      {showPackageModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" onClick={() => setShowPackageModal(false)}>
          <div className="w-full max-w-[440px] rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-4 text-base font-black text-slate-800">Add Package</h3>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">Package</label>
                <select
                  value={pkgPickId}
                  onChange={(e) => {
                    const id = e.target.value
                    const opt = packageOptions.find((o) => o.id === id)
                    setPkgPickId(id)
                    setPkgPickRate(opt ? String(opt.rate) : '')
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                >
                  <option value="">-- Select package --</option>
                  {packageOptions.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">Rate</label>
                <input
                  type="number"
                  value={pkgPickRate}
                  onChange={(e) => setPkgPickRate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                  placeholder="0"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setShowPackageModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" onClick={addPackage} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-violet-500">
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {loadError && (
        <div className="fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-bold text-red-700 shadow-xl">
          <span>{loadError}</span>
          <button type="button" onClick={() => setLoadError('')} className="underline">Dismiss</button>
        </div>
      )}
    </div>
  )
}