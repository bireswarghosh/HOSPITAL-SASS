'use client'

/**
 * Ported from legacy `components/outdoor/DoctorManagement.jsx`
 * (route `/doctor`, sidebar permission `doctor_doctor`).
 *
 * Legacy shape kept: the "Doctors" card with a Group-by-Speciality / Show All
 * toggle and an Add Doctor button; a search box, an "All Specialities" and an
 * "All Types" dropdown; one table per speciality group (Actions, Doctor Name,
 * Qualification, [Speciality], Contact, Type, Status); a per-row Active/
 * Inactive button; a delete with a confirm; previous/next pagination; and the
 * four-tab Add/Edit modal (Basic Information, Qualifications, Rates & Settings,
 * Visit Days) with the collapsible "Visit Type Rates" grid, the doctor-type
 * check boxes, the photo file-picker plus camera capture, and the seven visit
 * day check boxes.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy's speciality and doctor-type dropdowns filtered the **current page
 *    of 20 rows** in the browser, so picking a speciality on page 1 of 455
 *    almost always showed an empty table. Both are query parameters now, so
 *    they filter the whole roster, and both reset to page 1.
 * 2. Legacy hardcoded `limit: 20` with no page-size control. There is one here
 *    (20/50/100, default 50) because the table holds 9,098 doctors.
 * 3. Legacy posted the modal as `multipart/form-data` with the photo as an
 *    uploaded file. The routes here are JSON and take `photoBase64`; the 1 MB
 *    ceiling and the image-only rule are legacy's multer limits.
 * 4. Legacy's visit-day check boxes never reflected what was stored —
 *    `GET /doctorvisitdt/:id` returned raw rows and the modal compared them
 *    with `includes(day.id)`, objects against numbers, which never matched, so
 *    saving a doctor silently wiped their visit days. The route now returns
 *    day indices and the check boxes round-trip.
 * 5. Legacy's `PUT /doctormaster/:id` built its `SET` clauses from every key
 *    in the body. The route is an explicit allowlist now.
 * 6. Legacy's `DELETE /doctormaster/:id` was a bare delete that tripped the
 *    `vrate` foreign key and answered 500 for any doctor with rates. The route
 *    clears the dependent rows first.
 * 7. Legacy's list showed a generic avatar and the photo only appeared in the
 *    edit modal, so that is kept - the preview is a plain `<img>` pointed at
 *    `/api/doctors/:id/photo` rather than legacy's `URL.createObjectURL` of a
 *    blob fetch.
 * 8. Legacy's toast stack (`react-toastify`) is replaced by inline banners;
 *    the app has no toast dependency. Legacy's socket emit after a status
 *    toggle is dropped — there is no socket server in this app.
 * 9. Legacy left new doctors at the column default `Status = 'off'`, so a
 *    freshly added doctor arrives inactive. Kept: the row's Active button is
 *    right there, and `/active-doctors` deliberately lists only `Status = 'on'`.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  AlertTriangle,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Layers,
  PencilLine,
  Plus,
  RefreshCw,
  Save,
  Search,
  Stethoscope,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Doctor = {
  DoctorId: number
  Doctor: string | null
  Qualification: string | null
  Phone: string | null
  SpecialityId: number | null
  Status: string | null
  OPDYN: string | null
  DiagnosticYN: string | null
  TelemedicineYN: string | null
  IndoorYN: string | null
  RMO: string | null
}

type Speciality = { SpecialityId: number; Speciality: string | null }
type VisitType = { VisitTypeId: number; VisitType: string | null }
type Area = { AreaId: number; Area: string | null }

type DoctorDetail = {
  DoctorId: number
  Doctor: string | null
  Add1: string | null
  Add2: string | null
  Add3: string | null
  Phone: string | null
  Fax: string | null
  Identification: string | null
  Qualification: string | null
  RegistrationNo: string | null
  IndoorRate: number | null
  ICURate: number | null
  CABRate: number | null
  SUITRate: number | null
  OnlineTeleRate: number | null
  OfflineTeleRate: number | null
  FixedDiscount: number | null
  SpecialityId: number | null
  areacode: number | null
  Status: string | null
  OPDYN: string | null
  DiagnosticYN: string | null
  TelemedicineYN: string | null
  IndoorYN: string | null
  RMO: string | null
  Email: string | null
  hasPassword?: boolean
  hasPhoto: boolean
}

type Rate = { Rate: string; ServiceCh: string; GroupA: string; GroupB: string; GroupC: string; GroupD: string }
type RateMap = Record<number, Rate>

type FormState = {
  Doctor: string
  RegistrationNo: string
  SpecialityId: string
  Phone: string
  Fax: string
  Identification: string
  Add1: string
  Add2: string
  Add3: string
  Qualification: string
  IndoorRate: string
  ICURate: string
  CABRate: string
  SUITRate: string
  OnlineTeleRate: string
  OfflineTeleRate: string
  FixedDiscount: string
  areacode: string
  OPDYN: string
  DiagnosticYN: string
  IndoorYN: string
  RMO: string
  TelemedicineYN: string
  Email: string
  Password: string
}

type TabKey = 'basic' | 'qualifications' | 'rates' | 'visitDays'
type TypeFilter = '' | 'OPD' | 'Diagnostic' | 'Indoor' | 'RMO' | 'Telemedicine'

const UNSPECIFIED = 'Not specified'
const PHOTO_MAX_BYTES = 1024 * 1024
const PAGE_SIZES = [20, 50, 100] as const

const WEEK_DAYS = [
  { id: 0, name: 'Sunday' },
  { id: 1, name: 'Monday' },
  { id: 2, name: 'Tuesday' },
  { id: 3, name: 'Wednesday' },
  { id: 4, name: 'Thursday' },
  { id: 5, name: 'Friday' },
  { id: 6, name: 'Saturday' },
]

const RATE_FIELDS = [
  { key: 'Rate', label: 'Rate' },
  { key: 'ServiceCh', label: 'Service Ch' },
  { key: 'GroupA', label: 'Group A' },
  { key: 'GroupB', label: 'Group B' },
  { key: 'GroupC', label: 'Group C' },
  { key: 'GroupD', label: 'Group D' },
] as const

const TYPE_BADGES = [
  { key: 'OPDYN', label: 'OPD' },
  { key: 'DiagnosticYN', label: 'Diagnostic' },
  { key: 'IndoorYN', label: 'Indoor' },
  { key: 'RMO', label: 'RMO' },
  { key: 'TelemedicineYN', label: 'Telemedicine' },
] as const

const EMPTY_FORM: FormState = {
  Doctor: '',
  RegistrationNo: '',
  SpecialityId: '',
  Phone: '',
  Fax: '',
  Identification: '',
  Add1: '',
  Add2: '',
  Add3: '',
  Qualification: '',
  IndoorRate: '0',
  ICURate: '0',
  CABRate: '0',
  SUITRate: '0',
  OnlineTeleRate: '0',
  OfflineTeleRate: '0',
  FixedDiscount: '0',
  areacode: '0',
  OPDYN: 'N',
  DiagnosticYN: 'N',
  IndoorYN: 'N',
  RMO: 'N',
  TelemedicineYN: 'N',
  Email: '',
  Password: '',
}

const EMPTY_RATE: Rate = { Rate: '', ServiceCh: '', GroupA: '', GroupB: '', GroupC: '', GroupD: '' }

const TEXT_FIELDS = [
  { key: 'RegistrationNo', label: 'Registration No.' },
  { key: 'Phone', label: 'Phone Number' },
  { key: 'Fax', label: 'Fax' },
  { key: 'Identification', label: 'Identification' },
  { key: 'Add2', label: 'Address Line 2' },
  { key: 'Add3', label: 'Address Line 3' },
] as const

const MONEY_FIELDS = [
  { key: 'IndoorRate', label: 'Indoor Rate' },
  { key: 'ICURate', label: 'ICU Rate' },
  { key: 'CABRate', label: 'CAB Rate' },
  { key: 'SUITRate', label: 'SUIT Rate' },
  { key: 'OnlineTeleRate', label: 'Online Telemedicine Rate' },
  { key: 'OfflineTeleRate', label: 'Offline Telemedicine Rate' },
  { key: 'FixedDiscount', label: 'Fixed Discount' },
] as const

function num(value: number | null | undefined): string {
  return value === null || value === undefined ? '0' : String(value)
}

function initials(name: string | null): string {
  return (
    (name ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || '?'
  )
}

/** Reads a `File` as a data URL, which is what `photoBase64` accepts. */
function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('Could not read the selected file'))
    reader.readAsDataURL(file)
  })
}

export default function DoctorManagementPage() {
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [specialities, setSpecialities] = useState<Speciality[]>([])
  const [visitTypes, setVisitTypes] = useState<VisitType[]>([])
  const [areas, setAreas] = useState<Area[]>([])

  const [search, setSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [specialityFilter, setSpecialityFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('')
  const [groupBySpeciality, setGroupBySpeciality] = useState(true)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState<number>(50)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [selected, setSelected] = useState<Doctor | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [tab, setTab] = useState<TabKey>('basic')
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [rates, setRates] = useState<RateMap>({})
  const [showVisitRates, setShowVisitRates] = useState(false)
  const [visitDays, setVisitDays] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const [emailCheck, setEmailCheck] = useState<{
    checking: boolean
    available: boolean | null
    message: string | null
  }>({ checking: false, available: null, message: null })

  const checkEmailUniqueness = useCallback(async (emailVal: string, excludeId?: number | null) => {
    const clean = emailVal.trim().toLowerCase()
    if (!clean) {
      setEmailCheck({ checking: false, available: false, message: 'Doctor email is required' })
      return false
    }
    setEmailCheck({ checking: true, available: null, message: 'Checking email uniqueness…' })
    try {
      const qs = new URLSearchParams({ email: clean })
      if (excludeId) qs.set('excludeId', String(excludeId))
      const res = await fetch(`/api/doctors/check-email?${qs.toString()}`, { cache: 'no-store' })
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

  const [cameraOpen, setCameraOpen] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  // ------------------------------------------------------------- loading

  const fetchDoctors = useCallback(
    async (term: string, specialityId: string, type: TypeFilter, currentPage: number, pageSize: number) => {
      const params = new URLSearchParams({
        includeAll: 'true',
        page: String(currentPage),
        limit: String(pageSize),
      })
      if (term) params.set('search', term)
      if (specialityId) params.set('specialityId', specialityId)
      if (type) params.set('type', type)

      const res = await fetch(`/api/doctors?${params.toString()}`)
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Could not load doctors')
      return {
        rows: (json.data ?? []) as Doctor[],
        total: json.total ?? 0,
        totalPages: json.pagination?.totalPages ?? 1,
        currentPage: json.pagination?.page ?? currentPage,
      }
    },
    []
  )

  // Every argument defaults to committed state so the Reload button and the
  // post-mutation refreshes can call `loadDoctors()` bare, while the filter
  // handlers pass the values they are about to commit. The fetch runs in the
  // handler rather than a `useEffect` on the filter state, so one state change
  // never costs two requests.
  const loadDoctors = useCallback(
    async (
      currentPage = page,
      term = appliedSearch,
      spec = specialityFilter,
      type = typeFilter,
      pageSize = limit
    ) => {
      setLoading(true)
      setError(null)
      try {
        let result = await fetchDoctors(term, spec, type, currentPage, pageSize)
        if (currentPage > result.totalPages) {
          // Narrower filter, or a shorter page size, can leave us past the end.
          result = await fetchDoctors(term, spec, type, result.totalPages, pageSize)
        }
        setDoctors(result.rows)
        setTotal(result.total)
        setTotalPages(result.totalPages)
        setPage(result.rows.length === 0 ? 1 : result.currentPage)
      } catch (e) {
        console.error('Error fetching doctors:', e)
        setDoctors([])
        setError('Failed to load doctors. Please try again.')
      } finally {
        setLoading(false)
      }
    },
    [fetchDoctors, appliedSearch, specialityFilter, typeFilter, limit, page]
  )

  useEffect(() => {
    let cancelled = false
    // Mount fetch goes straight to `fetchDoctors`; reusing `loadDoctors` would
    // setState synchronously inside the effect (React Compiler lint).
    fetchDoctors('', '', '', 1, 50)
      .then((result) => {
        if (cancelled) return
        setDoctors(result.rows)
        setTotal(result.total)
        setTotalPages(result.totalPages)
      })
      .catch((e) => {
        if (cancelled) return
        console.error('Error fetching doctors:', e)
        setDoctors([])
        setError('Failed to load doctors. Please try again.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    const lookups: Array<[string, (json: { success?: boolean; data?: unknown[] }) => void]> = [
      ['/api/speciality?includeInactive=true', (json) => {
        if (json?.success) setSpecialities((json.data ?? []) as Speciality[])
      }],
      ['/api/visittype', (json) => {
        if (json?.success) setVisitTypes((json.data ?? []) as VisitType[])
      }],
      ['/api/area?limit=1000', (json) => {
        if (json?.success) setAreas((json.data ?? []) as Area[])
      }],
    ]
    for (const [url, apply] of lookups) {
      fetch(url)
        .then((r) => r.json())
        .then((json) => {
          if (!cancelled) apply(json)
        })
        .catch(() => {
          /* Legacy swallowed these too: the dropdown just stays empty. */
        })
    }

    return () => {
      cancelled = true
    }
  }, [fetchDoctors])

  // ------------------------------------------------------------- grouping

  const specialityName = useCallback(
    (id: number | null) => {
      // Legacy stored 0, not NULL, for "no department" on many rows, so this
      // cannot rely on the lookup missing.
      if (id === null || id === 0) return UNSPECIFIED
      return specialities.find((s) => s.SpecialityId === id)?.Speciality || UNSPECIFIED
    },
    [specialities]
  )

  const groups = useMemo(() => {
    if (!groupBySpeciality) return [{ name: 'All Doctors', rows: doctors }]
    // Legacy bucketed into a plain object in list order, which left the groups
    // effectively unordered. Sorted by name here, "Not specified" last.
    const byName: Record<string, Doctor[]> = {}
    for (const doc of doctors) {
      const key = specialityName(doc.SpecialityId)
      if (byName[key]) byName[key].push(doc)
      else byName[key] = [doc]
    }
    return Object.entries(byName)
      .map(([name, rows]) => ({ name, rows }))
      .sort((a, b) => {
        if (a.name === UNSPECIFIED) return 1
        if (b.name === UNSPECIFIED) return -1
        return a.name.localeCompare(b.name)
      })
  }, [doctors, groupBySpeciality, specialityName])

  // ------------------------------------------------------------- filters

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault()
    const term = search.trim()
    setPage(1)
    setNotice(null)
    setAppliedSearch(term)
    void loadDoctors(1, term)
  }

  const clearSearch = () => {
    setSearch('')
    setPage(1)
    setNotice(null)
    setAppliedSearch('')
    void loadDoctors(1, '')
  }

  const applySpeciality = (value: string) => {
    setSpecialityFilter(value)
    setPage(1)
    setNotice(null)
    void loadDoctors(1, appliedSearch, value)
  }

  const applyType = (value: TypeFilter) => {
    setTypeFilter(value)
    setPage(1)
    setNotice(null)
    void loadDoctors(1, appliedSearch, specialityFilter, value)
  }

  const applyPageSize = (value: number) => {
    setLimit(value)
    setPage(1)
    void loadDoctors(1, appliedSearch, specialityFilter, typeFilter, value)
  }

  // ------------------------------------------------------------- modal

  const resetModal = () => {
    setModalOpen(false)
    setSelected(null)
    setIsEditMode(false)
    setForm(EMPTY_FORM)
    setTab('basic')
    setPhoto(null)
    setPhotoPreview(null)
    setRemovePhoto(false)
    setRates({})
    setShowVisitRates(false)
    setVisitDays([])
    setError(null)
  }

  const handleAddDoctor = () => {
    setForm({ ...EMPTY_FORM })
    setSelected(null)
    setIsEditMode(false)
    setTab('basic')
    setPhoto(null)
    setPhotoPreview(null)
    setRemovePhoto(false)
    setRates({})
    setShowVisitRates(false)
    setVisitDays([])
    setError(null)
    setModalOpen(true)
  }

  const handleEditDoctor = async (doctorId: number) => {
    setLoading(true)
    setError(null)
    try {
      const [detailRes, ratesRes, daysRes] = await Promise.all([
        fetch(`/api/doctors/${doctorId}`),
        fetch(`/api/doctors/${doctorId}/rates`),
        fetch(`/api/doctors/${doctorId}/visit-days`),
      ])
      const detail = await detailRes.json()
      if (!detailRes.ok || !detail.success) throw new Error(detail.message || 'Failed to load doctor details')

      const d = detail.data as DoctorDetail
      setSelected({ DoctorId: d.DoctorId, Doctor: d.Doctor, Status: d.Status } as Doctor)
      setForm({
        Doctor: d.Doctor ?? '',
        RegistrationNo: d.RegistrationNo ?? '',
        SpecialityId: d.SpecialityId === null ? '' : String(d.SpecialityId),
        Phone: d.Phone ?? '',
        Fax: d.Fax ?? '',
        Identification: d.Identification ?? '',
        Add1: d.Add1 ?? '',
        Add2: d.Add2 ?? '',
        Add3: d.Add3 ?? '',
        Email: d.Email ?? '',
        Password: '',
        Qualification: d.Qualification ?? '',
        IndoorRate: num(d.IndoorRate),
        ICURate: num(d.ICURate),
        CABRate: num(d.CABRate),
        SUITRate: num(d.SUITRate),
        OnlineTeleRate: num(d.OnlineTeleRate),
        OfflineTeleRate: num(d.OfflineTeleRate),
        FixedDiscount: num(d.FixedDiscount),
        areacode: num(d.areacode),
        OPDYN: d.OPDYN ?? 'N',
        DiagnosticYN: d.DiagnosticYN ?? 'N',
        IndoorYN: d.IndoorYN ?? 'N',
        RMO: d.RMO ?? 'N',
        TelemedicineYN: d.TelemedicineYN ?? 'N',
      })
      setPhoto(null)
      setRemovePhoto(false)
      setPhotoPreview(d.hasPhoto ? `/api/doctors/${doctorId}/photo` : null)

      const rateJson = await ratesRes.json()
      const nextRates: RateMap = {}
      if (rateJson?.success) {
        for (const r of rateJson.data ?? []) {
          nextRates[r.VisitTypeId] = {
            Rate: r.Rate === null ? '' : String(r.Rate),
            ServiceCh: r.ServiceCh === null ? '' : String(r.ServiceCh),
            GroupA: r.GroupA === null ? '' : String(r.GroupA),
            GroupB: r.GroupB === null ? '' : String(r.GroupB),
            GroupC: r.GroupC === null ? '' : String(r.GroupC),
            GroupD: r.GroupD === null ? '' : String(r.GroupD),
          }
        }
      }
      setRates(nextRates)
      setShowVisitRates(Object.keys(nextRates).length > 0)

      const daysJson = await daysRes.json()
      setVisitDays(Array.isArray(daysJson?.data) ? daysJson.data : [])

      setTab('basic')
      setIsEditMode(true)
      setModalOpen(true)
    } catch (e) {
      console.error('Error fetching doctor details:', e)
      setError('Failed to load doctor details. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const updateRate = (visitTypeId: number, field: keyof Rate, value: string) => {
    setRates((prev) => ({ ...prev, [visitTypeId]: { ...EMPTY_RATE, ...prev[visitTypeId], [field]: value } }))
  }

  const toggleVisitDay = (dayId: number) => {
    setVisitDays((prev) => (prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]))
  }

  // ------------------------------------------------------------- photo

  const pickPhotoFile = (file: File | null) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Only image files are allowed')
      return
    }
    if (file.size > PHOTO_MAX_BYTES) {
      setError('Image size must be less than 1MB')
      return
    }
    setError(null)
    setPhoto(file)
    setRemovePhoto(false)
    setPhotoPreview(URL.createObjectURL(file))
  }

  const dropPhoto = () => {
    setPhoto(null)
    setPhotoPreview(null)
    setRemovePhoto(true)
  }

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const openCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Your browser does not support camera access')
      return
    }
    setError(null)
    setCameraOpen(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
    } catch (e) {
      console.error('Error accessing camera:', e)
      setError('Failed to access camera. Please check permissions.')
      setCameraOpen(false)
    }
  }

  const closeCamera = () => {
    stopCamera()
    setCameraOpen(false)
  }

  const capturePhoto = () => {
    const video = videoRef.current
    if (!video) {
      setError('Video element not found')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')?.drawImage(video, 0, 0)
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Could not capture the photo')
          return
        }
        const file = new File([blob], `camera-capture-${Date.now()}.jpg`, { type: 'image/jpeg' })
        setPhoto(file)
        setRemovePhoto(false)
        setPhotoPreview(URL.createObjectURL(file))
        closeCamera()
      },
      'image/jpeg'
    )
  }

  // ------------------------------------------------------------- save

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const name = form.Doctor.trim()
    if (!name) {
      setError('Doctor name is required')
      setTab('basic')
      return
    }
    if (photo && photo.size > PHOTO_MAX_BYTES) {
      setError('Image size must be less than 1MB')
      return
    }

    const editing = isEditMode && selected
    const doctorId = editing ? selected.DoctorId : null

    const cleanEmail = form.Email.trim().toLowerCase()
    if (!cleanEmail) {
      setError('Doctor Email is required for Doctor Portal & App login')
      return
    }
    if (!editing && form.Password.trim().length < 6) {
      setError('App & Portal Login Password must be at least 6 characters')
      return
    }
    const emailOk = await checkEmailUniqueness(cleanEmail, doctorId)
    if (!emailOk) {
      setError('Doctor email must be unique across all hospitals. Enter a different email.')
      return
    }

    setSaving(true)
    setError(null)
    setNotice(null)

    try {
      let photoBase64: string | false | undefined
      if (removePhoto) photoBase64 = false
      else if (photo) photoBase64 = await fileToDataUrl(photo)

      const payload: Record<string, unknown> = {
        Doctor: name,
        RegistrationNo: form.RegistrationNo,
        SpecialityId: form.SpecialityId,
        Phone: form.Phone,
        Fax: form.Fax,
        Identification: form.Identification,
        Add1: form.Add1,
        Add2: form.Add2,
        Add3: form.Add3,
        Email: form.Email,
        Qualification: form.Qualification,
        IndoorRate: Number(form.IndoorRate) || 0,
        ICURate: Number(form.ICURate) || 0,
        CABRate: Number(form.CABRate) || 0,
        SUITRate: Number(form.SUITRate) || 0,
        OnlineTeleRate: Number(form.OnlineTeleRate) || 0,
        OfflineTeleRate: Number(form.OfflineTeleRate) || 0,
        FixedDiscount: Number(form.FixedDiscount) || 0,
        areacode: Number(form.areacode) || 0,
        OPDYN: form.OPDYN,
        DiagnosticYN: form.DiagnosticYN,
        IndoorYN: form.IndoorYN,
        RMO: form.RMO,
        TelemedicineYN: form.TelemedicineYN,
      }
      if (form.Password.trim()) payload.Password = form.Password.trim()
      if (photoBase64 !== undefined) payload.photoBase64 = photoBase64

      // Save the doctor first: the visit-days and rates routes are keyed off
      // the id, which a create only hands back afterwards.
      let id = doctorId
      if (editing) {
        const res = await fetch(`/api/doctors/${doctorId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (!res.ok || !json.success) throw new Error(json.message || 'Failed to update doctor')
      } else {
        const res = await fetch('/api/doctors', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (!res.ok || !json.success) throw new Error(json.message || 'Failed to create doctor')
        id = json.data?.doctorId as number
      }

      if (visitDays.length > 0 || editing) {
        const res = await fetch(`/api/doctors/${id}/visit-days`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ days: visitDays }),
        })
        const json = await res.json()
        if (!res.ok || !json.success) throw new Error(json.message || 'Failed to save visit days')
      }

      const ratePayload = Object.entries(rates)
        .map(([visitTypeId, r]) => ({ VisitTypeId: Number(visitTypeId), ...r }))
        .filter((r) => Object.values(r).some((v) => v !== ''))
      if (ratePayload.length > 0 || editing) {
        const res = await fetch(`/api/doctors/${id}/rates`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rates: ratePayload }),
        })
        const json = await res.json()
        if (!res.ok || !json.success) throw new Error(json.message || 'Failed to save rates')
      }

      setNotice(editing ? 'Doctor updated successfully!' : 'Doctor created successfully!')
      resetModal()
      await loadDoctors()
    } catch (e) {
      console.error('Error saving doctor:', e)
      setError(e instanceof Error ? e.message : 'Failed to save doctor. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  // ------------------------------------------------------------- row ops

  const handleStatusToggle = async (doctor: Doctor) => {
    const newStatus = (doctor.Status ?? 'off') === 'on' ? 'off' : 'on'
    setNotice(null)
    try {
      const res = await fetch(`/api/doctors/${doctor.DoctorId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to update doctor status')
      setDoctors((prev) => prev.map((d) => (d.DoctorId === doctor.DoctorId ? { ...d, Status: newStatus } : d)))
      setNotice(`Doctor status updated to ${newStatus === 'on' ? 'Active' : 'Inactive'}!`)
    } catch (e) {
      console.error('Error updating doctor status:', e)
      setError('Failed to update doctor status. Please try again.')
    }
  }

  const handleDeleteDoctor = async (doctorId: number) => {
    if (!await swalConfirm('Are you sure you want to delete this doctor?')) return
    setLoading(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(`/api/doctors/${doctorId}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to delete doctor')
      setNotice('Doctor deleted successfully!')
      await loadDoctors()
    } catch (e) {
      console.error('Error deleting doctor:', e)
      setError(e instanceof Error ? e.message : 'Failed to delete doctor. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // ------------------------------------------------------------- render

  const firstRow = total === 0 ? 0 : (page - 1) * limit + 1
  const lastRow = Math.min(page * limit, total)

  return (
    <div
      className="flex min-h-0 flex-col gap-3"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      {/* ---------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-sky-950 via-blue-900 to-indigo-800 px-5 py-5 text-white shadow-lg">
        <div className="orb left-[6%] top-[-60%] h-[22rem] w-[22rem] bg-sky-400/25" aria-hidden />
        <div className="orb right-[-4%] bottom-[-80%] h-[24rem] w-[24rem] bg-indigo-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur">
              <Stethoscope className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-black tracking-wide uppercase">Doctors</h1>
              <p className="truncate text-[11px] font-semibold text-sky-100">Manage hospital doctors</p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">{loading && total === 0 ? '…' : total}</div>
              <div className="text-[9px] font-bold tracking-widest text-sky-200 uppercase">Doctors</div>
            </div>
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">{loading ? '…' : groups.length}</div>
              <div className="text-[9px] font-bold tracking-widest text-sky-200 uppercase">Groups</div>
            </div>
            <button
              type="button"
              onClick={() => loadDoctors()}
              disabled={loading}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-4 text-[13px] font-black text-sky-950 shadow-lg transition hover:bg-sky-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Loading…' : 'Reload'}
            </button>
            <button
              type="button"
              onClick={groupBySpeciality ? () => setGroupBySpeciality(false) : () => setGroupBySpeciality(true)}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white/15 px-4 text-[12px] font-black text-white shadow-lg ring-1 ring-white/30 transition hover:bg-white/25"
            >
              <Layers className="h-4 w-4" />
              {groupBySpeciality ? 'Show All' : 'Group by Speciality'}
            </button>
            <button
              type="button"
              onClick={handleAddDoctor}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-500 px-5 text-[13px] font-black text-white shadow-lg transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" strokeWidth={3} />
              Add Doctor
            </button>
          </div>
        </div>
      </div>

      {error && !modalOpen && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-[11px] font-bold text-red-700">
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {notice && !error && !modalOpen && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-[11px] font-bold text-emerald-800">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------- filters */}
      <section className="flex shrink-0 flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <form onSubmit={handleSearch} className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-sm">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-sky-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-sky-100">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or qualification..."
              className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
            />
            {search && (
              <button type="button" onClick={clearSearch} title="Clear search">
                <X className="h-4 w-4 text-slate-400 hover:text-slate-600" />
              </button>
            )}
          </label>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-sky-700 px-4 text-xs font-black text-white shadow transition hover:bg-sky-800 disabled:opacity-60"
          >
            <Search className="h-3.5 w-3.5" />
            Search
          </button>
        </form>

        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-sky-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-sky-100 sm:max-w-xs">
          <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
          <select
            value={specialityFilter}
            onChange={(e) => applySpeciality(e.target.value)}
            className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none"
          >
            <option value="">All Specialities</option>
            {specialities.map((s) => (
              <option key={s.SpecialityId} value={String(s.SpecialityId)}>
                {s.Speciality}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-sky-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-sky-100 sm:max-w-44">
          <Users className="h-4 w-4 shrink-0 text-slate-400" />
          <select
            value={typeFilter}
            onChange={(e) => applyType(e.target.value as TypeFilter)}
            className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none"
          >
            <option value="">All Types</option>
            <option value="OPD">OPD</option>
            <option value="Diagnostic">Diagnostic</option>
            <option value="Indoor">Indoor</option>
            <option value="RMO">RMO</option>
            <option value="Telemedicine">Telemedicine</option>
          </select>
        </label>

        <label className="flex shrink-0 items-center gap-2 text-[11px] font-bold text-slate-500">
          Rows
          <select
            value={String(limit)}
            onChange={(e) => applyPageSize(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-black text-slate-700 outline-none"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={String(size)}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </section>

      {/* ---------------------------------------------------------- groups */}
      {loading ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-slate-400">
          <RefreshCw className="h-6 w-6 animate-spin text-sky-600" />
          <p className="text-[12px] font-semibold">Loading doctors...</p>
        </div>
      ) : groups.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-slate-400">
          <Stethoscope className="h-7 w-7" />
          <p className="text-[12px] font-semibold">No doctors found</p>
          {(appliedSearch || specialityFilter || typeFilter) && (
            <p className="text-[11px] font-semibold text-slate-400">Nothing matches the current filters</p>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {groups.map((group) => (
            <section
              key={group.name}
              className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              {groupBySpeciality && (
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-2.5">
                  <h2 className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-sky-700 uppercase">
                    <Stethoscope className="h-3.5 w-3.5" />
                    {group.name}
                  </h2>
                  <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[10.5px] font-black text-sky-800 tabular-nums">
                    {group.rows.length}
                  </span>
                </div>
              )}

              <div className="min-h-0 overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] tracking-wide text-slate-500 uppercase">
                      <th className="px-3 py-2.5 text-center">Actions</th>
                      <th className="px-3 py-2.5">Doctor Name</th>
                      <th className="px-3 py-2.5">Qualification</th>
                      {!groupBySpeciality && <th className="px-3 py-2.5">Speciality</th>}
                      <th className="px-3 py-2.5">Contact</th>
                      <th className="px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.rows.map((doctor) => {
                      const isOn = (doctor.Status ?? 'off') === 'on'
                      return (
                        <tr key={doctor.DoctorId} className="border-b border-slate-100 align-middle hover:bg-sky-50/60">
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleEditDoctor(doctor.DoctorId)}
                                title="Edit doctor"
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-sky-100 hover:text-sky-700"
                              >
                                <PencilLine className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDoctor(doctor.DoctorId)}
                                title="Delete doctor"
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-100 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              {/* Legacy showed a generic avatar here too - the photo
                                  only ever appeared in the edit modal. */}
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-black text-slate-500">
                                {initials(doctor.Doctor)}
                              </span>
                              <div className="min-w-0">
                                <span className="block font-bold text-slate-800">{doctor.Doctor || '—'}</span>
                                <span className="block font-mono text-[10px] font-semibold text-slate-400 tabular-nums">
                                  ID {doctor.DoctorId}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-slate-600">{doctor.Qualification || '-'}</td>
                          {!groupBySpeciality && (
                            <td className="px-3 py-2 text-slate-600">{specialityName(doctor.SpecialityId)}</td>
                          )}
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-600">{doctor.Phone || '-'}</td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap items-center gap-1">
                              {doctor.OPDYN === 'Y' && (
                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-black text-sky-800">OPD</span>
                              )}
                              {doctor.DiagnosticYN === 'Y' && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-800">Diagnostic</span>
                              )}
                              {doctor.IndoorYN === 'Y' && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">Indoor</span>
                              )}
                              {doctor.RMO === 'Y' && (
                                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-black text-indigo-800">RMO</span>
                              )}
                              {doctor.TelemedicineYN === 'Y' && (
                                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-black text-violet-800">Telemedicine</span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleStatusToggle(doctor)}
                              disabled={loading}
                              className={`rounded-lg px-3 py-1.5 text-[10.5px] font-black text-white shadow transition disabled:opacity-50 ${
                                isOn ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-500 hover:bg-red-600'
                              }`}
                            >
                              {isOn ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* ---------------------------------------------------------- pagination */}
      {total > limit && (
        <section className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500 tabular-nums">
            Showing {firstRow}-{lastRow} of {total} doctors
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => {
                setPage(page - 1)
                void loadDoctors(page - 1)
              }}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 px-3 text-[11px] font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </button>
            <span className="text-[11px] font-black text-slate-700 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => {
                setPage(page + 1)
                void loadDoctors(page + 1)
              }}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 px-3 text-[11px] font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------- doctor modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
          <button type="button" aria-label="Close" onClick={resetModal} className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" />
          <div className="relative flex h-full w-full max-w-4xl flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between bg-gradient-to-r from-sky-800 via-blue-700 to-indigo-700 px-5 py-3.5 text-white">
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-black tracking-wide uppercase">
                  {isEditMode ? 'Edit Doctor' : 'Add New Doctor'}
                </h2>
                {isEditMode && (
                  <p className="truncate text-[10.5px] font-semibold text-sky-100">
                    ID {selected?.DoctorId} · {selected?.Doctor || ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={resetModal}
                className="shrink-0 rounded-xl p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex shrink-0 gap-1 border-b border-slate-200 bg-slate-50 px-3 pt-2">
              {(
                [
                  { key: 'basic', label: 'Basic Information' },
                  { key: 'qualifications', label: 'Qualifications' },
                  { key: 'rates', label: 'Rates & Settings' },
                  { key: 'visitDays', label: 'Visit Days' },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`rounded-t-lg px-3 py-2 text-[11px] font-black transition ${
                    tab === t.key
                      ? 'bg-white text-sky-700 shadow-sm'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                {error && (
                  <div className="mb-4 flex items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-[11px] font-bold text-red-700">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    {error}
                  </div>
                )}

                {tab === 'basic' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">
                        Doctor Name <span className="text-red-500">*</span>
                      </span>
                      <input
                        value={form.Doctor}
                        onChange={(e) => setForm({ ...form, Doctor: e.target.value })}
                        placeholder="Enter doctor's full name"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">Speciality</span>
                      <select
                        value={form.SpecialityId}
                        onChange={(e) => setForm({ ...form, SpecialityId: e.target.value })}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                      >
                        <option value="">-- Select Speciality --</option>
                        {specialities.map((s) => (
                          <option key={s.SpecialityId} value={String(s.SpecialityId)}>
                            {s.Speciality}
                          </option>
                        ))}
                      </select>
                    </label>

                    {TEXT_FIELDS.map((f) => (
                      <label key={f.key} className="flex flex-col gap-1.5">
                        <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">{f.label}</span>
                        <input
                          value={form[f.key]}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                        />
                      </label>
                    ))}

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">
                        App &amp; Portal Login Email <span className="text-rose-500">*</span>
                      </span>
                      <input
                        type="email"
                        required
                        value={form.Email}
                        onChange={(e) => {
                          setForm({ ...form, Email: e.target.value })
                          setEmailCheck({ checking: false, available: null, message: null })
                        }}
                        onBlur={(e) => checkEmailUniqueness(e.target.value, isEditMode && selected ? selected.DoctorId : null)}
                        placeholder="unique.doctor@hospital.com"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                      />
                      {emailCheck.message && (
                        <span
                          className={`text-[10px] font-bold ${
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

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">
                        App &amp; Portal Password {!isEditMode && <span className="text-rose-500">*</span>}
                      </span>
                      <input
                        type="password"
                        value={form.Password}
                        onChange={(e) => setForm({ ...form, Password: e.target.value })}
                        autoComplete="new-password"
                        placeholder={isEditMode ? 'Leave blank to keep current' : 'Minimum 6 characters'}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                      />
                      <span className="text-[9.5px] font-semibold text-slate-400">
                        Automatically creates Doctor Portal (/doctor-login) &amp; Doctor App access.
                      </span>
                    </label>

                    <label className="flex flex-col gap-1.5 sm:col-span-2">
                      <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">Address Line 1</span>
                      <textarea
                        rows={2}
                        value={form.Add1}
                        onChange={(e) => setForm({ ...form, Add1: e.target.value })}
                        placeholder="Enter address line 1"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                      />
                    </label>
                  </div>
                )}

                {tab === 'qualifications' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">
                        Primary Qualification
                      </span>
                      <input
                        value={form.Qualification}
                        onChange={(e) => setForm({ ...form, Qualification: e.target.value })}
                        placeholder="e.g., MBBS, MD"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                      />
                    </label>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">Doctor&apos;s Photo</span>
                      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
                        {photoPreview ? (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={photoPreview}
                              alt="Doctor preview"
                              className="max-h-40 max-w-full rounded-lg object-contain"
                              onError={() => {
                                setPhotoPreview(null)
                                setPhoto(null)
                              }}
                            />
                            <button
                              type="button"
                              onClick={dropPhoto}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-[11px] font-black text-red-600 ring-1 ring-red-200 transition hover:bg-red-100"
                            >
                              <X className="h-3.5 w-3.5" />
                              Remove Photo
                            </button>
                          </>
                        ) : (
                          <>
                            <Stethoscope className="h-12 w-12 text-slate-300" />
                            <p className="text-[11px] font-semibold text-slate-400">No photo selected</p>
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-[11px] font-black text-white shadow transition hover:bg-sky-700">
                                <ImageIcon className="h-3.5 w-3.5" />
                                Select File
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => pickPhotoFile(e.target.files?.[0] ?? null)}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={openCamera}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-[11px] font-black text-white shadow transition hover:bg-indigo-700"
                              >
                                <Camera className="h-3.5 w-3.5" />
                                Take Photo
                              </button>
                            </div>
                            <p className="text-[10px] font-semibold text-slate-400">Image only, up to 1 MB</p>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {tab === 'rates' && (
                  <div className="flex flex-col gap-5">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {MONEY_FIELDS.map((f) => (
                        <label key={f.key} className="flex flex-col gap-1.5">
                          <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">{f.label}</span>
                          <input
                            type="number"
                            step="0.01"
                            value={form[f.key]}
                            onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-[12px] font-bold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                          />
                        </label>
                      ))}

                      <label className="flex flex-col gap-1.5">
                        <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">Area Code</span>
                        <select
                          value={form.areacode}
                          onChange={(e) => setForm({ ...form, areacode: e.target.value })}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                        >
                          <option value="0">---</option>
                          {areas.map((a) => (
                            <option key={a.AreaId} value={String(a.AreaId)}>
                              {a.Area}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="flex flex-col gap-1.5">
                        <span className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">Doctor Type</span>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          {TYPE_BADGES.map((b) => (
                            <label key={b.key} className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-slate-600">
                              <input
                                type="checkbox"
                                checked={form[b.key] === 'Y'}
                                onChange={(e) => setForm({ ...form, [b.key]: e.target.checked ? 'Y' : 'N' })}
                                className="h-3.5 w-3.5 accent-sky-600"
                              />
                              {b.key === 'RMO' ? 'RMO Doctor' : `${b.label} Doctor`}
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setShowVisitRates(!showVisitRates)}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-left transition hover:bg-slate-100"
                      >
                        <span className="text-[12px] font-black text-slate-700">Visit Type Rates</span>
                        <span className="text-[10.5px] font-black text-sky-700 uppercase">
                          {showVisitRates ? '▲ Collapse' : '▼ Expand'}
                        </span>
                      </button>

                      {showVisitRates && (
                        <div className="mt-3 flex flex-col gap-3">
                          {visitTypes.length === 0 ? (
                            <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-[11px] font-semibold text-slate-400">
                              No visit types configured
                            </p>
                          ) : (
                            visitTypes.map((vt) => (
                              <div key={vt.VisitTypeId} className="rounded-xl border border-slate-200 p-3">
                                <h4 className="mb-2.5 text-[11px] font-black text-sky-700 uppercase">{vt.VisitType}</h4>
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                                  {RATE_FIELDS.map((f) => (
                                    <label key={f.key} className="flex flex-col gap-1">
                                      <span className="text-[9.5px] font-black tracking-wider text-slate-400 uppercase">
                                        {f.label}
                                      </span>
                                      <input
                                        type="number"
                                        step="0.01"
                                        placeholder="0"
                                        value={rates[vt.VisitTypeId]?.[f.key] ?? ''}
                                        onChange={(e) => updateRate(vt.VisitTypeId, f.key, e.target.value)}
                                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-[11px] font-bold text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white"
                                      />
                                    </label>
                                  ))}
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {tab === 'visitDays' && (
                  <div>
                    <span className="mb-3 flex items-center gap-1.5 text-[10.5px] font-black tracking-wider text-slate-500 uppercase">
                      <CalendarDays className="h-3.5 w-3.5" />
                      Doctor Visit Days
                    </span>
                    <div className="flex flex-wrap gap-3">
                      {WEEK_DAYS.map((day) => (
                        <label
                          key={day.id}
                          className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-600 transition hover:border-sky-300"
                        >
                          <input
                            type="checkbox"
                            checked={visitDays.includes(day.id)}
                            onChange={() => toggleVisitDay(day.id)}
                            className="h-3.5 w-3.5 accent-sky-600"
                          />
                          {day.name}
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
                <button
                  type="button"
                  onClick={resetModal}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-[12px] font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-500 py-2.5 text-[12px] font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Saving...' : isEditMode ? 'Update Doctor' : 'Create Doctor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------- camera modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <button type="button" aria-label="Close camera" onClick={closeCamera} className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" />
          <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-700 to-sky-600 px-4 py-3 text-white">
              <h3 className="flex items-center gap-2 text-[13px] font-black">
                <Camera className="h-4 w-4" />
                Take Photo
              </h3>
              <button type="button" onClick={closeCamera} className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-900 p-3">
              <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-72 rounded-lg object-cover" />
            </div>
            <div className="flex gap-2 px-4 py-3">
              <button
                type="button"
                onClick={closeCamera}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-[12px] font-black text-slate-600 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={capturePhoto}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-[12px] font-black text-white transition hover:bg-indigo-700"
              >
                <Camera className="h-3.5 w-3.5" />
                Capture
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
