'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  ClipboardList,
  FileBarChart,
  Info,
  Loader2,
  Printer,
  Search,
  Users,
} from 'lucide-react'

import {
  DR_RECT_REPORT_TYPES,
  DR_RECT_VIEW_OPTIONS,
  getPDFGenerator,
  type DrRectRow,
  type ReportType,
  type SelectionOption,
  type ViewOption,
} from '@/components/dr-rect-visit-detail/pdf'
import { swalAlert, swalError } from '@/lib/swal'
import { ReportHero } from '@/components/reports/report-hero'

/**
 * Ported from the legacy `DrRectVisitDetail.jsx`.
 *
 * Deviations from the legacy page (all deliberate, all behaviour-preserving or
 * bug fixes - see RESUME_LOG.md):
 *
 * 1. The user list is derived from the visits returned for the chosen date range
 *    instead of `GET /users`. The Next app has no hospital id on the session, so
 *    a users endpoint could not be tenant-scoped safely.
 * 2. Ref wise / Advance Booking selective filtering compares referral IDs.
 *    Legacy stored `referal.Referal` (the name) in the selection array but
 *    tested `selected.includes(visit.Referalid)` (the id), so the filter could
 *    never match and always alerted "no data".
 * 3. The unreachable view/report validation in the legacy `handlePrintReport`
 *    is omitted: both values are constrained to the allowed sets by the radios,
 *    so the condition can never be true.
 * 4. The legacy "Loading visit types..." placeholder and hardcoded visit-type
 *    fallback list are kept as a placeholder only; there is no invented data.
 */

const PER_PAGE = 8

type Doctor = { DoctorId: number; Doctor: string }
type VisitType = { VisitTypeId: number; VisitType: string }
type Referal = { ReferalId: number; Referal: string }
type UserOption = { UserId: number | null; UserName: string }

const STYLES = `
.drvd-root {
  width: 100%;
  font-family: var(--font-sans), system-ui, -apple-system, 'Segoe UI', sans-serif;
}
.drvd-root .drvd-card {
  width: 100%;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  box-shadow: 0 18px 40px -32px rgba(15, 23, 42, 0.5);
  overflow: hidden;
}
.drvd-root .drvd-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 22px;
  background: linear-gradient(90deg, #eef2ff 0%, #ecfdf5 100%);
  border-bottom: 1px solid #e2e8f0;
}
.drvd-root .drvd-header-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid #c7d2fe;
  color: #4f46e5;
  flex-shrink: 0;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
}
.drvd-root .drvd-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: #0f172a;
}
.drvd-root .drvd-subtitle {
  margin: 3px 0 0;
  font-size: 0.78rem;
  color: #64748b;
}
.drvd-root .drvd-body { padding: 22px; }

.drvd-root .drvd-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 18px 22px;
  width: 100%;
}
.drvd-root .drvd-field { flex: 1 1 210px; min-width: 0; max-width: 320px; }
.drvd-root .drvd-field-label {
  display: block;
  margin-bottom: 6px;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #475569;
}
.drvd-root .drvd-input-group { position: relative; display: flex; }
.drvd-root .drvd-input {
  width: 100%;
  padding: 10px 40px 10px 13px;
  border-radius: 10px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
  font-size: 0.9rem;
  letter-spacing: 0.04em;
  outline: none;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  transition: border-color 0.15s, box-shadow 0.15s;
}
.drvd-root .drvd-input::placeholder { color: #94a3b8; letter-spacing: 0.06em; }
.drvd-root .drvd-input:focus {
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15);
}
.drvd-root .drvd-input--plain { padding-right: 12px; letter-spacing: normal; }
.drvd-root .drvd-picker {
  position: absolute;
  right: 3px;
  top: 50%;
  transform: translateY(-50%);
  height: 30px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  border: none;
  border-radius: 6px;
  background: #eef2ff;
  color: #4f46e5;
  cursor: pointer;
}
.drvd-root .drvd-picker:hover { background: #e0e7ff; color: #4338ca; }
.drvd-root .drvd-native {
  position: absolute;
  left: 0;
  top: 0;
  width: calc(100% - 40px);
  height: 100%;
  opacity: 0;
  cursor: pointer;
  border: none;
  background: transparent;
}
.drvd-root .drvd-hint { margin: 5px 0 0; font-size: 0.7rem; color: #94a3b8; }
.drvd-root .drvd-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  padding-bottom: 10px;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: #94a3b8;
}

.drvd-root .drvd-section {
  margin-top: 22px;
  padding: 16px 18px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #fbfdff;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}
.drvd-root .drvd-section-title {
  margin: 0 0 12px;
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #334155;
}
.drvd-root .drvd-radio-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 8px 16px;
}
.drvd-root .drvd-radio {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  color: #1e293b;
  cursor: pointer;
}
.drvd-root .drvd-radio input { accent-color: #4f46e5; width: 15px; height: 15px; cursor: pointer; }
.drvd-root .drvd-radio input:focus-visible { outline: 2px solid #6366f1; outline-offset: 2px; }

.drvd-root .drvd-mode-row { display: flex; flex-wrap: wrap; gap: 10px 26px; }
.drvd-root .drvd-search { position: relative; margin: 12px 0 10px; }
.drvd-root .drvd-search-icon {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: #94a3b8;
  pointer-events: none;
}

.drvd-root .drvd-check-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 6px 16px;
  padding: 12px;
  max-height: 180px;
  overflow: auto;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #ffffff;
}
.drvd-root .drvd-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.82rem;
  color: #1e293b;
  cursor: pointer;
}
.drvd-root .drvd-check input { accent-color: #4f46e5; width: 14px; height: 14px; cursor: pointer; }
.drvd-root .drvd-empty { padding: 14px; font-size: 0.8rem; color: #94a3b8; }

.drvd-root .drvd-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.drvd-root .drvd-page-btn {
  min-width: 30px;
  padding: 4px 9px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  background: #ffffff;
  color: #334155;
  font-size: 0.76rem;
  cursor: pointer;
}
.drvd-root .drvd-page-btn:hover:not(:disabled) { background: #eef2ff; border-color: #a5b4fc; }
.drvd-root .drvd-page-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.drvd-root .drvd-page-btn--active {
  background: linear-gradient(135deg, #4f46e5, #7c3aed);
  border-color: transparent;
  color: #ffffff;
  font-weight: 600;
}
.drvd-root .drvd-page-count { font-size: 0.72rem; color: #94a3b8; }

.drvd-root .drvd-actions { display: flex; justify-content: center; margin-top: 26px; }
.drvd-root .drvd-print {
  padding: 11px 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  border: none;
  border-radius: 12px;
  background: linear-gradient(135deg, #4f46e5, #7c3aed);
  color: #ffffff;
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(79, 70, 229, 0.28);
  transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s;
}
.drvd-root .drvd-print:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(79, 70, 229, 0.34);
}
.drvd-root .drvd-print:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

.drvd-root .drvd-note {
  margin-top: 22px;
  padding: 13px 16px;
  display: flex;
  gap: 12px;
  border-radius: 10px;
  border: 1px solid #a7f3d0;
  background: #ecfdf5;
  color: #065f46;
  font-size: 0.78rem;
  line-height: 1.65;
}
.drvd-root .drvd-note strong { color: #064e3b; }
.drvd-root .drvd-note-icon { flex-shrink: 0; margin-top: 2px; color: #059669; }
`

/** Masks raw keystrokes into dd/mm/yyyy exactly as the legacy page did. */
function maskDate(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '').slice(0, 8)
  if (digits.length >= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`
  }
  if (digits.length >= 2) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`
  }
  return digits
}

/** yyyy-mm-dd (native input value) -> dd/mm/yyyy (visible input value). */
function toDisplayDate(nativeValue: string): string {
  const [year, month, day] = nativeValue.split('-')
  return `${day}/${month}/${year}`
}

/** dd/mm/yyyy -> yyyy-mm-dd for the API. */
function toApiDate(displayValue: string): string {
  const [day, month, year] = displayValue.split('/')
  return `${year}-${month}-${day}`
}

function isCompleteDate(displayValue: string): boolean {
  return /^\d{2}\/\d{2}\/\d{4}$/.test(displayValue)
}

function openNativePicker(input: HTMLInputElement | null) {
  if (!input) return
  const el = input as HTMLInputElement & { showPicker?: () => void }
  try {
    if (el.showPicker) el.showPicker()
    else input.focus()
  } catch {
    input.focus()
  }
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

/** Inclusive 5-page window around the current page, as in the legacy pager. */
function pageWindow(current: number, total: number, maxVisible = 5): number[] {
  const start = Math.max(1, current - 2)
  const end = Math.min(total, start + maxVisible - 1)
  const pages: number[] = []
  for (let i = start; i <= end; i += 1) pages.push(i)
  return pages
}

export default function DrRectVisitDetailPage() {
  const [fromDisplay, setFromDisplay] = useState('')
  const [toDisplay, setToDisplay] = useState('')
  const [loading, setLoading] = useState(false)

  const [viewOption, setViewOption] = useState<ViewOption>('UserWise')
  const [reportType, setReportType] = useState<ReportType>('All')

  // Entry By (UserWise only)
  const [entryBySelect, setEntryBySelect] = useState<'allUsers' | 'selectiveUsers'>('allUsers')
  const [selectedUsers, setSelectedUsers] = useState<string[]>([])

  // Doctor selection (DoctorWise)
  const [doctorSelect, setDoctorSelect] = useState<'allDoctors' | 'selectiveDoctors'>('allDoctors')
  const [selectedDoctors, setSelectedDoctors] = useState<string[]>([])
  const [doctorSearch, setDoctorSearch] = useState('')
  const [doctorPage, setDoctorPage] = useState(1)

  // Visit Type selection
  const [visitTypeSelect, setVisitTypeSelect] = useState<'allVisitTypes' | 'selectiveVisitTypes'>(
    'allVisitTypes'
  )
  const [selectedVisitTypes, setSelectedVisitTypes] = useState<string[]>([])

  // RefDoctorWise selection
  const [refDoctorSelect, setRefDoctorSelect] = useState<'allDoctors' | 'selectiveDoctors'>(
    'allDoctors'
  )
  const [selectedRefDoctors, setSelectedRefDoctors] = useState<string[]>([])
  const [refDoctorSearch, setRefDoctorSearch] = useState('')
  const [refDoctorPage, setRefDoctorPage] = useState(1)

  // Ref wise selection
  const [refWiseSelect, setRefWiseSelect] = useState<'allReferals' | 'selectiveReferals'>(
    'allReferals'
  )
  const [selectedRefWise, setSelectedRefWise] = useState<number[]>([])
  const [refWiseSearch, setRefWiseSearch] = useState('')
  const [refWisePage, setRefWisePage] = useState(1)

  // Advance Booking selection
  const [advanceBookingSelect, setAdvanceBookingSelect] = useState<'allReferals' | 'selectiveReferals'>(
    'allReferals'
  )
  const [selectedAdvanceBooking, setSelectedAdvanceBooking] = useState<number[]>([])
  const [advanceBookingSearch, setAdvanceBookingSearch] = useState('')
  const [advanceBookingPage, setAdvanceBookingPage] = useState(1)

  const [doctorList, setDoctorList] = useState<Doctor[]>([])
  const [visitTypeList, setVisitTypeList] = useState<VisitType[]>([])
  const [referalList, setReferalList] = useState<Referal[]>([])

  // Users are derived from the visit rows of the selected range (see deviation 1).
  const [userList, setUserList] = useState<UserOption[]>([])
  const [userListKey, setUserListKey] = useState('')
  const [userListLoading, setUserListLoading] = useState(false)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const [doctorsRes, visitTypesRes, referalsRes] = await Promise.all([
          fetch('/api/doctors'),
          fetch('/api/visittype'),
          fetch('/api/referals'),
        ])

        const doctorsJson = (await doctorsRes.json()) as { data?: Doctor[] }
        const visitTypesJson = (await visitTypesRes.json()) as { data?: VisitType[] }
        const referalsJson = (await referalsRes.json()) as { data?: Referal[] }

        if (cancelled) return
        setDoctorList(doctorsJson.data || [])
        setVisitTypeList(visitTypesJson.data || [])
        setReferalList(referalsJson.data || [])
      } catch (error) {
        console.error('Error fetching filter options:', error)
        if (!cancelled) {
          setDoctorList([])
          setVisitTypeList([])
          setReferalList([])
        }
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  // Build the Entry By list from the visits in the chosen range.
  const rangeKey = `${fromDisplay}|${toDisplay}`
  const needsUserList =
    viewOption === 'UserWise' && entryBySelect === 'selectiveUsers' && userListKey !== rangeKey

  useEffect(() => {
    if (!needsUserList) return
    if (!isCompleteDate(fromDisplay) || !isCompleteDate(toDisplay)) return

    let cancelled = false
    const load = async () => {
      setUserListLoading(true)
      try {
        const res = await fetch(
          `/api/patient-visits-enhanced/date-range?fromDate=${toApiDate(fromDisplay)}&toDate=${toApiDate(toDisplay)}`
        )
        const json = (await res.json()) as { data?: DrRectRow[] }
        if (cancelled) return

        const seen = new Map<string, UserOption>()
        for (const visit of json.data || []) {
          const name = visit.UserName
          if (!name || seen.has(name)) continue
          seen.set(name, { UserName: name, UserId: visit.UserId })
        }
        const list = [...seen.values()].sort((a, b) => a.UserName.localeCompare(b.UserName))
        setUserList(list)
        setUserListKey(rangeKey)
      } catch (error) {
        console.error('Error loading users for the selected range:', error)
        if (!cancelled) {
          setUserList([])
          setUserListKey(rangeKey)
        }
      } finally {
        if (!cancelled) setUserListLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [needsUserList, fromDisplay, toDisplay, rangeKey])

  const filteredDoctors = useMemo(
    () =>
      doctorList.filter((doctor) =>
        doctor.Doctor.toLowerCase().includes(doctorSearch.toLowerCase())
      ),
    [doctorList, doctorSearch]
  )

  const filteredRefDoctors = useMemo(
    () =>
      doctorList.filter((doctor) =>
        doctor.Doctor.toLowerCase().includes(refDoctorSearch.toLowerCase())
      ),
    [doctorList, refDoctorSearch]
  )

  const filteredRefWise = useMemo(
    () =>
      referalList.filter((referal) =>
        referal.Referal.toLowerCase().includes(refWiseSearch.toLowerCase())
      ),
    [referalList, refWiseSearch]
  )

  const filteredAdvanceBooking = useMemo(
    () =>
      referalList.filter((referal) =>
        referal.Referal.toLowerCase().includes(advanceBookingSearch.toLowerCase())
      ),
    [referalList, advanceBookingSearch]
  )

  // Legacy reset the pager to page 1 whenever a search term changed; doing it
  // in the change handler avoids a setState-in-effect render pass.
  const handleDoctorSearch = useCallback((value: string) => {
    setDoctorSearch(value)
    setDoctorPage(1)
  }, [])

  const handleRefDoctorSearch = useCallback((value: string) => {
    setRefDoctorSearch(value)
    setRefDoctorPage(1)
  }, [])

  const handleRefWiseSearch = useCallback((value: string) => {
    setRefWiseSearch(value)
    setRefWisePage(1)
  }, [])

  const handleAdvanceBookingSearch = useCallback((value: string) => {
    setAdvanceBookingSearch(value)
    setAdvanceBookingPage(1)
  }, [])

  const handlePrintReport = useCallback(async () => {
    if (!fromDisplay || !toDisplay) {
      swalAlert('Please select both From and To dates')
      return
    }

    const fromDate = toApiDate(fromDisplay)
    const toDate = toApiDate(toDisplay)

    setLoading(true)
    try {
      const res = await fetch(
        `/api/patient-visits-enhanced/date-range?fromDate=${fromDate}&toDate=${toDate}`
      )
      const json = (await res.json()) as { success?: boolean; data?: DrRectRow[]; message?: string }

      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Request failed')
      }

      let apiData = json.data || []
      if (apiData.length === 0) {
        swalAlert('No data found for the selected date range')
        return
      }

      // Same guards as the legacy page: the filter only applies in selective mode
      // and only when at least one option is ticked.
      if (
        viewOption === 'UserWise' &&
        entryBySelect === 'selectiveUsers' &&
        selectedUsers.length > 0
      ) {
        apiData = apiData.filter((visit) => selectedUsers.includes(visit.UserName || ''))
        if (apiData.length === 0) {
          swalAlert('No data found for the selected users in the date range')
          return
        }
      }

      if (viewOption === 'DoctorWise' && doctorSelect === 'selectiveDoctors' && selectedDoctors.length > 0) {
        apiData = apiData.filter((visit) => selectedDoctors.includes(visit.DoctorName || ''))
        if (apiData.length === 0) {
          swalAlert('No data found for the selected doctors in the date range')
          return
        }
      }

      if (
        viewOption === 'Visit Type' &&
        visitTypeSelect === 'selectiveVisitTypes' &&
        selectedVisitTypes.length > 0
      ) {
        apiData = apiData.filter((visit) => selectedVisitTypes.includes(visit.VisitTypeName || ''))
        if (apiData.length === 0) {
          swalAlert('No data found for the selected visit types in the date range')
          return
        }
      }

      if (
        viewOption === 'RefDoctorWise' &&
        refDoctorSelect === 'selectiveDoctors' &&
        selectedRefDoctors.length > 0
      ) {
        apiData = apiData.filter((visit) => selectedRefDoctors.includes(visit.DoctorName || ''))
        if (apiData.length === 0) {
          swalAlert('No data found for the selected ref doctors in the date range')
          return
        }
      }

      // Deviation 2: legacy compared these against the referral NAME, which can
      // never equal visit.Referalid, so the filter always came back empty.
      if (viewOption === 'Ref wise' && refWiseSelect === 'selectiveReferals' && selectedRefWise.length > 0) {
        apiData = apiData.filter((visit) => selectedRefWise.includes(Number(visit.Referalid)))
        if (apiData.length === 0) {
          swalAlert('No data found for the selected referals in the date range')
          return
        }
      }

      if (
        viewOption === 'Advance Booking' &&
        advanceBookingSelect === 'selectiveReferals' &&
        selectedAdvanceBooking.length > 0
      ) {
        apiData = apiData.filter((visit) => selectedAdvanceBooking.includes(Number(visit.Referalid)))
        if (apiData.length === 0) {
          swalAlert('No data found for the selected advance booking referals in the date range')
          return
        }
      }

      // Selection option resolution, verbatim from the legacy page.
      let selectionOption: SelectionOption = 'allDoctors'
      if (viewOption === 'DoctorWise') {
        selectionOption = doctorSelect === 'selectiveDoctors' ? 'selectiveDoctors' : 'allDoctors'
      } else if (viewOption === 'Visit Type') {
        selectionOption = visitTypeSelect === 'selectiveVisitTypes' ? 'selectiveVisitTypes' : 'allVisitTypes'
      } else if (viewOption === 'RefDoctorWise') {
        selectionOption = refDoctorSelect === 'selectiveDoctors' ? 'selectiveDoctors' : 'allDoctors'
      } else if (viewOption === 'Ref wise') {
        selectionOption = refWiseSelect === 'selectiveReferals' ? 'selectiveReferals' : 'allReferals'
      } else if (viewOption === 'Advance Booking') {
        selectionOption =
          advanceBookingSelect === 'selectiveReferals' ? 'selectiveReferals' : 'allReferals'
      }

      const pdfGenerator = getPDFGenerator(viewOption, selectionOption, reportType)
      const doc = await pdfGenerator(apiData, fromDisplay, toDisplay)
      window.open(doc.output('bloburl') as unknown as string, '_blank')
    } catch (error) {
      console.error('Error fetching data:', error)
      swalError('Error fetching data from server')
    } finally {
      setLoading(false)
    }
  }, [
    advanceBookingSelect,
    doctorSelect,
    entryBySelect,
    fromDisplay,
    refDoctorSelect,
    refWiseSelect,
    reportType,
    selectedAdvanceBooking,
    selectedDoctors,
    selectedRefDoctors,
    selectedRefWise,
    selectedUsers,
    selectedVisitTypes,
    toDisplay,
    viewOption,
    visitTypeSelect,
  ])

  const doctorTotalPages = Math.ceil(filteredDoctors.length / PER_PAGE)
  const refDoctorTotalPages = Math.ceil(filteredRefDoctors.length / PER_PAGE)
  const refWiseTotalPages = Math.ceil(filteredRefWise.length / PER_PAGE)
  const advanceBookingTotalPages = Math.ceil(filteredAdvanceBooking.length / PER_PAGE)

  return (
    <div className="drvd-root flex flex-col gap-3.5">
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />

      <ReportHero
        icon={<FileBarChart className="h-5 w-5" />}
        title="Dr. Rect Visit"
        highlight="Detail"
        subtitle="Outdoor (Dr. Rect) visits grouped by user, doctor, visit type or referral"
        accent="violet"
        right={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10.5px] font-black text-violet-100 backdrop-blur">
            <Printer className="h-3.5 w-3.5" /> PDF report
          </span>
        }
      />

      <div className="drvd-card">
        <div className="drvd-body">
          <div className="drvd-filters">
            <div className="drvd-field">
              <label className="drvd-field-label" htmlFor="drvd-from">
                Date Range — From
              </label>
              <div className="drvd-input-group">
                <input
                  id="drvd-from"
                  type="text"
                  className="drvd-input"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={fromDisplay}
                  onChange={(e) => setFromDisplay(maskDate(e.target.value))}
                />
                <button
                  type="button"
                  className="drvd-picker"
                  title="Pick from date"
                  aria-label="Pick from date"
                  onClick={(e) =>
                    openNativePicker(
                      e.currentTarget.parentElement?.querySelector<HTMLInputElement>('input[type="date"]') ??
                        null
                    )
                  }
                >
                  <CalendarDays size={16} aria-hidden />
                </button>
                <input
                  type="date"
                  className="drvd-native"
                  tabIndex={-1}
                  aria-hidden
                  value={isCompleteDate(fromDisplay) ? toApiDate(fromDisplay) : ''}
                  onChange={(e) => {
                    if (e.target.value) setFromDisplay(toDisplayDate(e.target.value))
                  }}
                />
              </div>
              <p className="drvd-hint">From Date (dd/mm/yyyy)</p>
            </div>

            <div className="drvd-divider">- To -</div>

            <div className="drvd-field">
              <label className="drvd-field-label" htmlFor="drvd-to">
                To
              </label>
              <div className="drvd-input-group">
                <input
                  id="drvd-to"
                  type="text"
                  className="drvd-input"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={toDisplay}
                  onChange={(e) => setToDisplay(maskDate(e.target.value))}
                />
                <button
                  type="button"
                  className="drvd-picker"
                  title="Pick to date"
                  aria-label="Pick to date"
                  onClick={(e) =>
                    openNativePicker(
                      e.currentTarget.parentElement?.querySelector<HTMLInputElement>('input[type="date"]') ??
                        null
                    )
                  }
                >
                  <CalendarDays size={16} aria-hidden />
                </button>
                <input
                  type="date"
                  className="drvd-native"
                  tabIndex={-1}
                  aria-hidden
                  value={isCompleteDate(toDisplay) ? toApiDate(toDisplay) : ''}
                  onChange={(e) => {
                    if (e.target.value) setToDisplay(toDisplayDate(e.target.value))
                  }}
                />
              </div>
              <p className="drvd-hint">To Date (dd/mm/yyyy)</p>
            </div>
          </div>

          {/* VIEW OPTIONS */}
          <div className="drvd-section">
            <h2 className="drvd-section-title">View Options</h2>
            <div className="drvd-radio-grid">
              {DR_RECT_VIEW_OPTIONS.map((opt) => (
                <label className="drvd-radio" key={opt}>
                  <input
                    type="radio"
                    name="viewOption"
                    checked={viewOption === opt}
                    onChange={() => setViewOption(opt)}
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </div>
          </div>

          {/* ENTRY BY - UserWise only */}
          {viewOption === 'UserWise' && (
            <div className="drvd-section">
              <h2 className="drvd-section-title">Entry By Selection</h2>
              <div className="drvd-mode-row">
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="entryBySelect"
                    checked={entryBySelect === 'allUsers'}
                    onChange={() => setEntryBySelect('allUsers')}
                  />
                  <span>All Users</span>
                </label>
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="entryBySelect"
                    checked={entryBySelect === 'selectiveUsers'}
                    onChange={() => setEntryBySelect('selectiveUsers')}
                  />
                  <span>Selective Users</span>
                </label>
              </div>

              {entryBySelect === 'selectiveUsers' && (
                <div>
                  {!isCompleteDate(fromDisplay) || !isCompleteDate(toDisplay) ? (
                    <p className="drvd-empty">
                      Select a From and To date to load the users who have visits in that range.
                    </p>
                  ) : userListLoading ? (
                    <p className="drvd-empty">Loading users...</p>
                  ) : userList.length === 0 ? (
                    <p className="drvd-empty">No users found for the selected date range.</p>
                  ) : (
                    <div className="drvd-check-grid">
                      {userList.map((user) => (
                        <label className="drvd-check" key={user.UserName}>
                          <input
                            type="checkbox"
                            checked={selectedUsers.includes(user.UserName)}
                            onChange={() => setSelectedUsers((prev) => toggle(prev, user.UserName))}
                          />
                          <span>
                            {user.UserName} (ID: {user.UserId ?? '-'})
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* DOCTOR SELECTION - DoctorWise only */}
          {viewOption === 'DoctorWise' && (
            <div className="drvd-section">
              <h2 className="drvd-section-title">Doctor Selection</h2>
              <div className="drvd-mode-row">
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="doctorSelect"
                    checked={doctorSelect === 'allDoctors'}
                    onChange={() => setDoctorSelect('allDoctors')}
                  />
                  <span>All Doctors</span>
                </label>
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="doctorSelect"
                    checked={doctorSelect === 'selectiveDoctors'}
                    onChange={() => setDoctorSelect('selectiveDoctors')}
                  />
                  <span>Selective Doctors</span>
                </label>
              </div>

              {doctorSelect === 'selectiveDoctors' && (
                <div>
                  <div className="drvd-search">
                    <Search size={15} className="drvd-search-icon" aria-hidden />
                    <input
                      type="text"
                      className="drvd-input drvd-input--plain"
                      placeholder="Search doctor by name..."
                      style={{ paddingLeft: 34 }}
                      value={doctorSearch}
                      onChange={(e) => handleDoctorSearch(e.target.value)}
                    />
                  </div>

                  {filteredDoctors.length === 0 ? (
                    <p className="drvd-empty">No doctors found.</p>
                  ) : (
                    <div className="drvd-check-grid">
                      {filteredDoctors
                        .slice((doctorPage - 1) * PER_PAGE, doctorPage * PER_PAGE)
                        .map((doctor) => (
                          <label className="drvd-check" key={doctor.DoctorId}>
                            <input
                              type="checkbox"
                              checked={selectedDoctors.includes(doctor.Doctor)}
                              onChange={() =>
                                setSelectedDoctors((prev) => toggle(prev, doctor.Doctor))
                              }
                            />
                            <span>{doctor.Doctor}</span>
                          </label>
                        ))}
                    </div>
                  )}

                  {doctorTotalPages > 1 && (
                    <nav className="drvd-pager" aria-label="Doctor pages">
                      <button
                        type="button"
                        className="drvd-page-btn"
                        onClick={() => setDoctorPage((p) => Math.max(p - 1, 1))}
                        disabled={doctorPage === 1}
                      >
                        ← Prev
                      </button>
                      {pageWindow(doctorPage, doctorTotalPages).map((n) => (
                        <button
                          type="button"
                          key={n}
                          className={`drvd-page-btn${n === doctorPage ? ' drvd-page-btn--active' : ''}`}
                          onClick={() => setDoctorPage(n)}
                        >
                          {n}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="drvd-page-btn"
                        onClick={() => setDoctorPage((p) => Math.min(p + 1, doctorTotalPages))}
                        disabled={doctorPage === doctorTotalPages}
                      >
                        Next →
                      </button>
                      <span className="drvd-page-count">
                        Page {doctorPage} of {doctorTotalPages}
                      </span>
                    </nav>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VISIT TYPE SELECTION */}
          {viewOption === 'Visit Type' && (
            <div className="drvd-section">
              <h2 className="drvd-section-title">Visit Type Selection</h2>
              <div className="drvd-mode-row">
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="visitTypeSelect"
                    checked={visitTypeSelect === 'allVisitTypes'}
                    onChange={() => setVisitTypeSelect('allVisitTypes')}
                  />
                  <span>All Visit Types</span>
                </label>
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="visitTypeSelect"
                    checked={visitTypeSelect === 'selectiveVisitTypes'}
                    onChange={() => setVisitTypeSelect('selectiveVisitTypes')}
                  />
                  <span>Selective Visit Types</span>
                </label>
              </div>

              {visitTypeSelect === 'selectiveVisitTypes' &&
                (visitTypeList.length === 0 ? (
                  <p className="drvd-empty">Loading visit types...</p>
                ) : (
                  <div className="drvd-check-grid">
                    {visitTypeList.map((visitType) => (
                      <label className="drvd-check" key={visitType.VisitTypeId}>
                        <input
                          type="checkbox"
                          checked={selectedVisitTypes.includes(visitType.VisitType)}
                          onChange={() =>
                            setSelectedVisitTypes((prev) => toggle(prev, visitType.VisitType))
                          }
                        />
                        <span>{visitType.VisitType}</span>
                      </label>
                    ))}
                  </div>
                ))}
            </div>
          )}

          {/* DOCTOR SELECTION - RefDoctorWise only */}
          {viewOption === 'RefDoctorWise' && (
            <div className="drvd-section">
              <h2 className="drvd-section-title">Doctor Selection</h2>
              <div className="drvd-mode-row">
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="refDoctorSelect"
                    checked={refDoctorSelect === 'allDoctors'}
                    onChange={() => setRefDoctorSelect('allDoctors')}
                  />
                  <span>All Doctors</span>
                </label>
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="refDoctorSelect"
                    checked={refDoctorSelect === 'selectiveDoctors'}
                    onChange={() => setRefDoctorSelect('selectiveDoctors')}
                  />
                  <span>Selective Doctors</span>
                </label>
              </div>

              {refDoctorSelect === 'selectiveDoctors' && (
                <div>
                  <div className="drvd-search">
                    <Search size={15} className="drvd-search-icon" aria-hidden />
                    <input
                      type="text"
                      className="drvd-input drvd-input--plain"
                      placeholder="Search doctor by name..."
                      style={{ paddingLeft: 34 }}
                      value={refDoctorSearch}
                      onChange={(e) => handleRefDoctorSearch(e.target.value)}
                    />
                  </div>

                  {filteredRefDoctors.length === 0 ? (
                    <p className="drvd-empty">No doctors found.</p>
                  ) : (
                    <div className="drvd-check-grid">
                      {filteredRefDoctors
                        .slice((refDoctorPage - 1) * PER_PAGE, refDoctorPage * PER_PAGE)
                        .map((doctor) => (
                          <label className="drvd-check" key={doctor.DoctorId}>
                            <input
                              type="checkbox"
                              checked={selectedRefDoctors.includes(doctor.Doctor)}
                              onChange={() =>
                                setSelectedRefDoctors((prev) => toggle(prev, doctor.Doctor))
                              }
                            />
                            <span>{doctor.Doctor}</span>
                          </label>
                        ))}
                    </div>
                  )}

                  {refDoctorTotalPages > 1 && (
                    <nav className="drvd-pager" aria-label="Ref doctor pages">
                      <button
                        type="button"
                        className="drvd-page-btn"
                        onClick={() => setRefDoctorPage((p) => Math.max(p - 1, 1))}
                        disabled={refDoctorPage === 1}
                      >
                        ← Prev
                      </button>
                      {pageWindow(refDoctorPage, refDoctorTotalPages).map((n) => (
                        <button
                          type="button"
                          key={n}
                          className={`drvd-page-btn${n === refDoctorPage ? ' drvd-page-btn--active' : ''}`}
                          onClick={() => setRefDoctorPage(n)}
                        >
                          {n}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="drvd-page-btn"
                        onClick={() =>
                          setRefDoctorPage((p) => Math.min(p + 1, refDoctorTotalPages))
                        }
                        disabled={refDoctorPage === refDoctorTotalPages}
                      >
                        Next →
                      </button>
                      <span className="drvd-page-count">
                        Page {refDoctorPage} of {refDoctorTotalPages}
                      </span>
                    </nav>
                  )}
                </div>
              )}
            </div>
          )}

          {/* REFERRAL SELECTION - Ref wise only */}
          {viewOption === 'Ref wise' && (
            <div className="drvd-section">
              <h2 className="drvd-section-title">Referral Selection</h2>
              <div className="drvd-mode-row">
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="refWiseSelect"
                    checked={refWiseSelect === 'allReferals'}
                    onChange={() => setRefWiseSelect('allReferals')}
                  />
                  <span>All Referrals</span>
                </label>
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="refWiseSelect"
                    checked={refWiseSelect === 'selectiveReferals'}
                    onChange={() => setRefWiseSelect('selectiveReferals')}
                  />
                  <span>Selective Referrals</span>
                </label>
              </div>

              {refWiseSelect === 'selectiveReferals' && (
                <div>
                  <div className="drvd-search">
                    <Search size={15} className="drvd-search-icon" aria-hidden />
                    <input
                      type="text"
                      className="drvd-input drvd-input--plain"
                      placeholder="Search referral by name..."
                      style={{ paddingLeft: 34 }}
                      value={refWiseSearch}
                      onChange={(e) => handleRefWiseSearch(e.target.value)}
                    />
                  </div>

                  {filteredRefWise.length === 0 ? (
                    <p className="drvd-empty">No referrals found.</p>
                  ) : (
                    <div className="drvd-check-grid">
                      {filteredRefWise
                        .slice((refWisePage - 1) * PER_PAGE, refWisePage * PER_PAGE)
                        .map((referal) => (
                          <label className="drvd-check" key={referal.ReferalId}>
                            <input
                              type="checkbox"
                              checked={selectedRefWise.includes(referal.ReferalId)}
                              onChange={() =>
                                setSelectedRefWise((prev) => toggle(prev, referal.ReferalId))
                              }
                            />
                            <span>{referal.Referal}</span>
                          </label>
                        ))}
                    </div>
                  )}

                  {refWiseTotalPages > 1 && (
                    <nav className="drvd-pager" aria-label="Referral pages">
                      <button
                        type="button"
                        className="drvd-page-btn"
                        onClick={() => setRefWisePage((p) => Math.max(p - 1, 1))}
                        disabled={refWisePage === 1}
                      >
                        ← Prev
                      </button>
                      {pageWindow(refWisePage, refWiseTotalPages).map((n) => (
                        <button
                          type="button"
                          key={n}
                          className={`drvd-page-btn${n === refWisePage ? ' drvd-page-btn--active' : ''}`}
                          onClick={() => setRefWisePage(n)}
                        >
                          {n}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="drvd-page-btn"
                        onClick={() => setRefWisePage((p) => Math.min(p + 1, refWiseTotalPages))}
                        disabled={refWisePage === refWiseTotalPages}
                      >
                        Next →
                      </button>
                      <span className="drvd-page-count">
                        Page {refWisePage} of {refWiseTotalPages}
                      </span>
                    </nav>
                  )}
                </div>
              )}
            </div>
          )}

          {/* REFERRAL SELECTION - Advance Booking only */}
          {viewOption === 'Advance Booking' && (
            <div className="drvd-section">
              <h2 className="drvd-section-title">Referral Selection</h2>
              <div className="drvd-mode-row">
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="advanceBookingSelect"
                    checked={advanceBookingSelect === 'allReferals'}
                    onChange={() => setAdvanceBookingSelect('allReferals')}
                  />
                  <span>All Referrals</span>
                </label>
                <label className="drvd-radio">
                  <input
                    type="radio"
                    name="advanceBookingSelect"
                    checked={advanceBookingSelect === 'selectiveReferals'}
                    onChange={() => setAdvanceBookingSelect('selectiveReferals')}
                  />
                  <span>Selective Referrals</span>
                </label>
              </div>

              {advanceBookingSelect === 'selectiveReferals' && (
                <div>
                  <div className="drvd-search">
                    <Search size={15} className="drvd-search-icon" aria-hidden />
                    <input
                      type="text"
                      className="drvd-input drvd-input--plain"
                      placeholder="Search referral by name..."
                      style={{ paddingLeft: 34 }}
                      value={advanceBookingSearch}
                      onChange={(e) => handleAdvanceBookingSearch(e.target.value)}
                    />
                  </div>

                  {filteredAdvanceBooking.length === 0 ? (
                    <p className="drvd-empty">No referrals found.</p>
                  ) : (
                    <div className="drvd-check-grid">
                      {filteredAdvanceBooking
                        .slice(
                          (advanceBookingPage - 1) * PER_PAGE,
                          advanceBookingPage * PER_PAGE
                        )
                        .map((referal) => (
                          <label className="drvd-check" key={referal.ReferalId}>
                            <input
                              type="checkbox"
                              checked={selectedAdvanceBooking.includes(referal.ReferalId)}
                              onChange={() =>
                                setSelectedAdvanceBooking((prev) => toggle(prev, referal.ReferalId))
                              }
                            />
                            <span>{referal.Referal}</span>
                          </label>
                        ))}
                    </div>
                  )}

                  {advanceBookingTotalPages > 1 && (
                    <nav className="drvd-pager" aria-label="Advance booking pages">
                      <button
                        type="button"
                        className="drvd-page-btn"
                        onClick={() => setAdvanceBookingPage((p) => Math.max(p - 1, 1))}
                        disabled={advanceBookingPage === 1}
                      >
                        ← Prev
                      </button>
                      {pageWindow(advanceBookingPage, advanceBookingTotalPages).map((n) => (
                        <button
                          type="button"
                          key={n}
                          className={`drvd-page-btn${n === advanceBookingPage ? ' drvd-page-btn--active' : ''}`}
                          onClick={() => setAdvanceBookingPage(n)}
                        >
                          {n}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="drvd-page-btn"
                        onClick={() =>
                          setAdvanceBookingPage((p) => Math.min(p + 1, advanceBookingTotalPages))
                        }
                        disabled={advanceBookingPage === advanceBookingTotalPages}
                      >
                        Next →
                      </button>
                      <span className="drvd-page-count">
                        Page {advanceBookingPage} of {advanceBookingTotalPages}
                      </span>
                    </nav>
                  )}
                </div>
              )}
            </div>
          )}

          {/* REPORT TYPE */}
          <div className="drvd-section">
            <h2 className="drvd-section-title">Report Type</h2>
            <div className="drvd-radio-grid">
              {DR_RECT_REPORT_TYPES.map((type) => (
                <label className="drvd-radio" key={type}>
                  <input
                    type="radio"
                    name="reportType"
                    checked={reportType === type}
                    onChange={() => setReportType(type)}
                  />
                  <span>{type}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="drvd-actions">
            <button type="button" className="drvd-print" onClick={handlePrintReport} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 size={17} className="animate-spin" aria-hidden /> Loading...
                </>
              ) : (
                <>
                  <Printer size={17} aria-hidden /> Print Report
                </>
              )}
            </button>
          </div>

          <div className="drvd-note">
            <Info size={16} className="drvd-note-icon" aria-hidden />
            <div>
              Pick a date range, a <strong>View Option</strong> and a <strong>Report Type</strong>,
              then print. The PDF opens in a new tab. Selective modes narrow the visits before the
              report is built; if nothing matches you get a &quot;no data found&quot; message rather
              than an empty PDF. The <strong>Entry By</strong> list is built from the visits inside
              the selected range.
            </div>
          </div>

          <div className="drvd-note" style={{ marginTop: 12 }}>
            <Users size={16} className="drvd-note-icon" aria-hidden />
            <div>
              Referral filters match on referral id. In the current data most visits carry{' '}
              <code>Referalid = 0</code> or <code>null</code>, so a selective referral filter can
              legitimately return no rows.
            </div>
          </div>

          <div className="drvd-note" style={{ marginTop: 12 }}>
            <ClipboardList size={16} className="drvd-note-icon" aria-hidden />
            <div>
              <strong>Visit Type grp Wise</strong> keeps the legacy behaviour of labelling the
              group header &quot;Visit Type : CONSULTATION&quot; regardless of the configured visit
              type group, and <strong>COMPANY WISE</strong> falls back to <strong>CASH</strong> when
              a visit has no company.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
