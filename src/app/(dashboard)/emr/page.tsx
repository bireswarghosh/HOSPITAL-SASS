'use client'

/**
 * Outdoor-patient EMR editor (`/emr`, permission `outdoor_emr`).
 *
 * Search OPD registrations, open one patient, and maintain the six clinical
 * sections - Past History, Chief Complaints, Diagnosis, Investigations, Advice
 * and Medicine - with append (`POST /api/emr/bulk`), replace
 * (`PUT /api/emr/bulk`) and delete-selected (`POST /api/emr/bulk-delete`).
 *
 * The tab-to-table mapping follows the legacy screen: the Advice tab writes
 * `opdmed.Medicine` (one free-text line per row) and the Medicine tab writes
 * `advmeddtl` (name + dose + days + unit). Every read/write is tenant-scoped.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  FileText,
  FlaskConical,
  Inbox,
  Pill,
  Plus,
  RotateCcw,
  Save,
  Search,
  Stethoscope,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'

type Patient = {
  RegistrationId: string
  RegistrationNo?: string | null
  PatientName?: string | null
  Age?: number | null
  Sex?: string | null
  PhoneNo?: string | null
  RegistrationDate?: string | null
  PVisitId?: number | null
  PVisitDate?: string | null
  vTime?: string | null
  Weight?: number | null
  DoctorName?: string | null
  Department?: string | null
}

type TabId = 'pastHistory' | 'complaints' | 'diagnosis' | 'investigations' | 'advice' | 'medicine'

type SingleRow = { id: string; value: string; slno?: number | null; isExisting: boolean }
type MedRow = {
  id: string
  medicine: string
  dose: string
  days: string
  unit: string
  slno?: number | null
  isExisting: boolean
}

type DetailSets = {
  pastHistory: { VisitId?: number | null; SlNo?: number | null; pasthistory?: string | null }[]
  diagnosis: { VisitId?: number | null; SlNo?: number | null; diagonisis?: string | null }[]
  medicine: { VisitId?: number | null; SlNo?: number | null; Medicine?: string | null }[]
  complaints: { VisitId?: number | null; SlNo?: number | null; chief?: string | null }[]
  investigations: { VisitId?: number | null; SlNo?: number | null; Invest?: string | null }[]
  adviceMedicine: {
    VisitId?: number | null
    SlNo?: number | null
    advmed?: string | null
    dose?: string | null
    nodays?: string | null
    dunit?: string | null
  }[]
}

const TABS: { id: TabId; label: string; Icon: typeof FileText; hint: string }[] = [
  { id: 'pastHistory', label: 'Past History', Icon: FileText, hint: 'Chronic conditions, surgeries and past illnesses recorded for this patient.' },
  { id: 'complaints', label: 'Chief Complaints', Icon: Stethoscope, hint: 'What the patient presented with for this visit.' },
  { id: 'diagnosis', label: 'Diagnosis', Icon: ClipboardList, hint: 'Clinical diagnosis recorded by the doctor.' },
  { id: 'investigations', label: 'Investigations', Icon: FlaskConical, hint: 'Tests and investigations advised.' },
  { id: 'advice', label: 'Advice', Icon: Activity, hint: 'Free-text advice given to the patient.' },
  { id: 'medicine', label: 'Medicine', Icon: Pill, hint: 'Prescription lines with dose, duration and unit.' },
]

let uid = 0
const nid = (p: string) => `${p}-${Date.now()}-${(uid += 1)}`

function fmtDate(v: string | null | undefined): string {
  if (!v) return '—'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? String(v).slice(0, 10) : d.toLocaleDateString('en-IN')
}

function initialsOf(name?: string | null) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const AVATAR_GRADIENTS = [
  'from-teal-500 to-cyan-600',
  'from-sky-500 to-blue-600',
  'from-indigo-500 to-violet-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
]
function avatarGradient(seed: string) {
  let n = 0
  for (let i = 0; i < seed.length; i += 1) n = (n + seed.charCodeAt(i)) % 997
  return AVATAR_GRADIENTS[n % AVATAR_GRADIENTS.length]
}

const emptyDel = () => ({
  pastHistory: [] as number[],
  diagnosis: [] as number[],
  medicine: [] as number[],
  complaints: [] as number[],
  investigations: [] as number[],
  adviceMedicine: [] as number[],
})

const INPUT =
  'w-full rounded-lg border border-transparent bg-transparent px-2.5 py-1.5 text-[12px] font-semibold text-slate-700 outline-none transition placeholder:text-slate-300 hover:border-slate-200 focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-100 disabled:opacity-60'

export default function EmrPage() {
  const [search, setSearch] = useState('')
  const [registrationId, setRegistrationId] = useState('')
  const [patientName, setPatientName] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const [patients, setPatients] = useState<Patient[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)

  const [selected, setSelected] = useState<Patient | null>(null)
  const [showDetail, setShowDetail] = useState(false)
  const [activeTab, setActiveTab] = useState<TabId>('pastHistory')
  const [busy, setBusy] = useState(false)

  const [pastHistoryRows, setPastHistoryRows] = useState<SingleRow[]>([])
  const [diagnosisRows, setDiagnosisRows] = useState<SingleRow[]>([])
  const [medicineRows, setMedicineRows] = useState<SingleRow[]>([])
  const [complaintRows, setComplaintRows] = useState<SingleRow[]>([])
  const [investigationRows, setInvestigationRows] = useState<SingleRow[]>([])
  const [adviceRows, setAdviceRows] = useState<MedRow[]>([])

  const [pastHistoryMap, setPastHistoryMap] = useState<string[]>([])
  const [showDropDown, setShowDropDown] = useState(true)

  const [bulkDlt, setBulkDlt] = useState(emptyDel())
  const [bulkUpd, setBulkUpd] = useState<{
    pastHistory: { SlNo: number; pasthistory: string }[]
    diagnosis: { SlNo: number; diagonisis: string }[]
    medicine: { SlNo: number; Medicine: string }[]
    complaints: { SlNo: number; chief: string }[]
    investigations: { SlNo: number; Invest: string }[]
    adviceMedicine: { SlNo: number; advmed: string; dose: string; nodays: string; dunit: string }[]
  }>({
    pastHistory: [],
    diagnosis: [],
    medicine: [],
    complaints: [],
    investigations: [],
    adviceMedicine: [],
  })

  const dltCount = useMemo(() => Object.values(bulkDlt).reduce((s, a) => s + a.length, 0), [bulkDlt])
  const updCount = useMemo(() => Object.values(bulkUpd).reduce((s, a) => s + a.length, 0), [bulkUpd])

  const loadPatients = useCallback(
    async (p = 1) => {
      setLoading(true)
      setError('')
      try {
        const qs = new URLSearchParams({ page: String(p), limit: '20' })
        if (search.trim()) qs.set('search', search.trim())
        if (registrationId.trim()) qs.set('registrationId', registrationId.trim())
        if (patientName.trim()) qs.set('patientName', patientName.trim())
        if (fromDate) qs.set('fromDate', fromDate)
        if (toDate) qs.set('toDate', toDate)
        const res = await fetch(`/api/emr/patients?${qs.toString()}`, { cache: 'no-store' }).then((r) => r.json())
        if (!res.success) throw new Error(res.message || 'Request failed')
        setPatients(res.data ?? [])
        setPage(res.pagination?.currentPage ?? p)
        setTotalPages(res.pagination?.totalPages ?? 1)
        setTotalItems(res.pagination?.totalItems ?? 0)
      } catch (e) {
        console.error('Error fetching EMR patients:', e)
        setPatients([])
        setError('Error fetching data from server')
      } finally {
        setLoading(false)
      }
    },
    [search, registrationId, patientName, fromDate, toDate]
  )

  useEffect(() => {
    const t = setTimeout(() => loadPatients(1), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    fetch('/api/past-histories')
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          setPastHistoryMap(
            (j.data ?? [])
              .map((x: { pasthistory?: string | null }) => x.pasthistory ?? '')
              .filter(Boolean)
          )
        }
      })
      .catch(() => {})
  }, [])

  const clearFilters = () => {
    setSearch('')
    setRegistrationId('')
    setPatientName('')
    setFromDate('')
    setToDate('')
    setTimeout(() => {
      setLoading(true)
      fetch('/api/emr/patients?page=1&limit=20', { cache: 'no-store' })
        .then((r) => r.json())
        .then((res) => {
          if (res.success) {
            setPatients(res.data ?? [])
            setPage(1)
            setTotalPages(res.pagination?.totalPages ?? 1)
            setTotalItems(res.pagination?.totalItems ?? 0)
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false))
    }, 0)
  }

  const toSingle = <T extends { SlNo?: number | null }>(
    rows: T[],
    get: (r: T) => string | null | undefined
  ): SingleRow[] =>
    rows.map((r) => ({
      id: nid('r'),
      value: get(r) ?? '',
      slno: r.SlNo ?? null,
      isExisting: r.SlNo != null,
    }))

  const loadDetail = useCallback(async (p: Patient) => {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(
        `/api/emr/detail?registrationId=${encodeURIComponent(p.RegistrationId)}`,
        { cache: 'no-store' }
      ).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Request failed')
      const d = res.data as DetailSets
      setPastHistoryRows(toSingle(d.pastHistory ?? [], (r) => r.pasthistory))
      setDiagnosisRows(toSingle(d.diagnosis ?? [], (r) => r.diagonisis))
      setMedicineRows(toSingle(d.medicine ?? [], (r) => r.Medicine))
      setComplaintRows(toSingle(d.complaints ?? [], (r) => r.chief))
      setInvestigationRows(toSingle(d.investigations ?? [], (r) => r.Invest))
      setAdviceRows(
        (d.adviceMedicine ?? []).map((r) => ({
          id: nid('m'),
          medicine: r.advmed ?? '',
          dose: r.dose ?? '',
          days: r.nodays ?? '',
          unit: r.dunit ?? '',
          slno: r.SlNo ?? null,
          isExisting: r.SlNo != null,
        }))
      )
      setBulkDlt(emptyDel())
      setBulkUpd({ pastHistory: [], diagnosis: [], medicine: [], complaints: [], investigations: [], adviceMedicine: [] })
      setShowDropDown(true)
    } catch (e) {
      console.error('Error loading EMR detail:', e)
      setError('Could not load EMR records')
    } finally {
      setBusy(false)
    }
  }, [])

  const openDetail = (p: Patient) => {
    setSelected(p)
    setShowDetail(true)
    setActiveTab('pastHistory')
    setNotice('')
    setError('')
    loadDetail(p)
  }

  /* ------------------------------ row helpers ------------------------------ */

  const singleState = (tab: TabId): [SingleRow[], React.Dispatch<React.SetStateAction<SingleRow[]>>] => {
    switch (tab) {
      case 'pastHistory':
        return [pastHistoryRows, setPastHistoryRows]
      case 'diagnosis':
        return [diagnosisRows, setDiagnosisRows]
      case 'complaints':
        return [complaintRows, setComplaintRows]
      case 'investigations':
        return [investigationRows, setInvestigationRows]
      case 'advice':
        return [medicineRows, setMedicineRows]
      default:
        return [pastHistoryRows, setPastHistoryRows]
    }
  }

  /** Delete-selection key per tab (Advice tab -> `medicine` table). */
  const delKey = (tab: TabId): keyof ReturnType<typeof emptyDel> =>
    tab === 'medicine' ? 'adviceMedicine' : tab === 'advice' ? 'medicine' : tab

  const toggleDelete = (tab: TabId, slno: number | null | undefined) => {
    if (slno == null) return
    const k = delKey(tab)
    setBulkDlt((prev) => ({
      ...prev,
      [k]: prev[k].includes(slno) ? prev[k].filter((x) => x !== slno) : [...prev[k], slno],
    }))
  }

  const stageSingle = (tab: TabId, slno: number | null | undefined, value: string) => {
    if (slno == null) return
    const k = delKey(tab)
    setBulkUpd((prev) => {
      const rest = prev[k].filter((x) => (x as { SlNo: number }).SlNo !== slno)
      const entry =
        k === 'pastHistory'
          ? { SlNo: slno, pasthistory: value }
          : k === 'diagnosis'
            ? { SlNo: slno, diagonisis: value }
            : k === 'medicine'
              ? { SlNo: slno, Medicine: value }
              : k === 'complaints'
                ? { SlNo: slno, chief: value }
                : { SlNo: slno, Invest: value }
      return { ...prev, [k]: [...rest, entry] } as typeof prev
    })
  }

  const editSingle = (tab: TabId, id: string, value: string) => {
    const [rows, setRows] = singleState(tab)
    const row = rows.find((r) => r.id === id)
    setRows(rows.map((r) => (r.id === id ? { ...r, value } : r)))
    if (row?.isExisting) stageSingle(tab, row.slno, value)
  }

  const editMed = (id: string, patch: Partial<MedRow>) => {
    const current = adviceRows.find((r) => r.id === id)
    if (!current) return
    const next = { ...current, ...patch }
    setAdviceRows((prev) => prev.map((r) => (r.id === id ? next : r)))
    if (next.isExisting && next.slno != null) {
      setBulkUpd((b) => ({
        ...b,
        adviceMedicine: [
          ...b.adviceMedicine.filter((x) => x.SlNo !== next.slno),
          {
            SlNo: next.slno as number,
            advmed: next.medicine,
            dose: next.dose,
            nodays: next.days,
            dunit: next.unit,
          },
        ],
      }))
    }
  }

  const addSingleRow = (tab: TabId) => {
    const [, setRows] = singleState(tab)
    setRows((prev) => [...prev, { id: nid('r'), value: '', isExisting: false }])
    if (tab === 'pastHistory') setShowDropDown(true)
    setNotice('')
  }

  const addMedRow = () => {
    setAdviceRows((prev) => [
      ...prev,
      { id: nid('m'), medicine: '', dose: '', days: '', unit: '', isExisting: false },
    ])
    setNotice('')
  }

  /* ------------------------------ server actions ------------------------------ */

  const postJson = async (url: string, body: unknown) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then((r) => r.json())
    if (!res.success) throw new Error(res.message || 'Request failed')
    return res
  }

  const visitId = selected?.PVisitId ?? ''

  const saveDocuments = async () => {
    if (!selected) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await postJson('/api/emr/bulk', {
        RegistrationId: selected.RegistrationId,
        VisitId: visitId,
        admissionid: null,
        pastHistory: pastHistoryRows.filter((r) => !r.isExisting && r.value.trim()).map((r) => ({ pasthistory: r.value.trim() })),
        diagnosis: diagnosisRows.filter((r) => !r.isExisting && r.value.trim()).map((r) => ({ diagonisis: r.value.trim() })),
        medicine: medicineRows.filter((r) => !r.isExisting && r.value.trim()).map((r) => ({ Medicine: r.value.trim() })),
        complaints: complaintRows.filter((r) => !r.isExisting && r.value.trim()).map((r) => ({ chief: r.value.trim() })),
        investigations: investigationRows.filter((r) => !r.isExisting && r.value.trim()).map((r) => ({ Invest: r.value.trim() })),
        adviceMedicine: adviceRows
          .filter((r) => !r.isExisting && r.medicine.trim())
          .map((r) => ({ advmed: r.medicine.trim(), dose: r.dose.trim(), nodays: r.days.trim(), dunit: r.unit.trim() })),
      })
      await loadDetail(selected)
      setNotice(res.message || 'New EMR rows saved')
    } catch (e) {
      console.error('Error saving EMR:', e)
      setError(e instanceof Error ? e.message : 'Error saving EMR data')
    } finally {
      setBusy(false)
    }
  }

  const updateRows = async () => {
    if (!selected) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      // Full replace from the current row sets (the legacy PUT did the same);
      // the server keeps the visit/admission links when nothing new is supplied.
      const full = (rows: SingleRow[]) => rows.filter((r) => r.value.trim()).map((r) => r.value.trim())
      const res = await fetch('/api/emr/bulk', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          RegistrationId: selected.RegistrationId,
          VisitId: visitId,
          admissionid: null,
          pastHistory: full(pastHistoryRows).map((pasthistory) => ({ pasthistory })),
          diagnosis: full(diagnosisRows).map((diagonisis) => ({ diagonisis })),
          medicine: full(medicineRows).map((Medicine) => ({ Medicine })),
          complaints: full(complaintRows).map((chief) => ({ chief })),
          investigations: full(investigationRows).map((Invest) => ({ Invest })),
          adviceMedicine: adviceRows
            .filter((r) => r.medicine.trim())
            .map((r) => ({ advmed: r.medicine.trim(), dose: r.dose.trim(), nodays: r.days.trim(), dunit: r.unit.trim() })),
        }),
      }).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Request failed')
      await loadDetail(selected)
      setNotice(res.message || 'EMR records updated')
    } catch (e) {
      console.error('Error updating EMR:', e)
      setError(e instanceof Error ? e.message : 'Error updating EMR data')
    } finally {
      setBusy(false)
    }
  }

  const deleteRows = async () => {
    if (!selected) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await postJson('/api/emr/bulk-delete', {
        RegistrationId: selected.RegistrationId,
        ...bulkDlt,
      })
      await loadDetail(selected)
      setNotice(res.message || 'Selected rows deleted')
    } catch (e) {
      console.error('Error deleting EMR:', e)
      setError(e instanceof Error ? e.message : 'Error deleting EMR data')
    } finally {
      setBusy(false)
    }
  }

  const cancelUpdate = async () => {
    if (!selected) return
    setBulkUpd({ pastHistory: [], diagnosis: [], medicine: [], complaints: [], investigations: [], adviceMedicine: [] })
    setBulkDlt(emptyDel())
    await loadDetail(selected)
    setNotice('Changes discarded')
  }

  /* --------------------------------- derived --------------------------------- */

  const sectionCounts: Record<TabId, number> = {
    pastHistory: pastHistoryRows.length,
    complaints: complaintRows.length,
    diagnosis: diagnosisRows.length,
    investigations: investigationRows.length,
    advice: medicineRows.length,
    medicine: adviceRows.length,
  }

  const newRowsCount = useMemo(() => {
    const single = (rows: SingleRow[]) => rows.filter((r) => !r.isExisting && r.value.trim()).length
    return (
      single(pastHistoryRows) +
      single(complaintRows) +
      single(diagnosisRows) +
      single(investigationRows) +
      single(medicineRows) +
      adviceRows.filter((r) => !r.isExisting && r.medicine.trim()).length
    )
  }, [pastHistoryRows, complaintRows, diagnosisRows, investigationRows, medicineRows, adviceRows])

  const isRowDirty = (tab: TabId, slno: number | null | undefined) => {
    if (slno == null) return false
    const k = delKey(tab)
    return bulkDlt[k].includes(slno) || bulkUpd[k].some((x) => (x as { SlNo: number }).SlNo === slno)
  }

  const from = (page - 1) * 20
  const showingFrom = totalItems === 0 ? 0 : from + 1
  const showingTo = Math.min(from + 20, totalItems)
  const pageWindow = useMemo(() => {
    const arr: number[] = []
    for (let p = Math.max(1, page - 3); p <= Math.min(totalPages, page + 3); p++) arr.push(p)
    return arr
  }, [page, totalPages])

  const activeMeta = TABS.find((t) => t.id === activeTab) ?? TABS[0]

  /* --------------------------------- render --------------------------------- */

  const sectionToolbar = (extra?: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50/70 px-3 py-2.5">
      <div className="mr-auto flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-sm">
          <activeMeta.Icon className="h-3.5 w-3.5" />
        </span>
        <div>
          <p className="text-[12px] font-black text-slate-800">{activeMeta.label}</p>
          <p className="text-[10px] font-medium text-slate-400">{activeMeta.hint}</p>
        </div>
      </div>
      {extra}
      <button
        type="button"
        onClick={() => (activeTab === 'medicine' ? addMedRow() : addSingleRow(activeTab))}
        disabled={busy}
        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
      >
        <Plus className="h-3.5 w-3.5" /> Add {activeTab === 'medicine' ? 'medicine' : 'row'}
      </button>
      {newRowsCount > 0 && (
        <button
          type="button"
          onClick={saveDocuments}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 px-2.5 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:brightness-110 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" /> Save new ({newRowsCount})
        </button>
      )}
      {updCount > 0 && (
        <button
          type="button"
          onClick={updateRows}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" /> Update ({updCount})
        </button>
      )}
      {dltCount > 0 && (
        <button
          type="button"
          onClick={deleteRows}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete ({dltCount})
        </button>
      )}
      {(updCount > 0 || dltCount > 0 || newRowsCount > 0) && (
        <button
          type="button"
          onClick={cancelUpdate}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition hover:bg-slate-100 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" /> Discard
        </button>
      )}
    </div>
  )

  const singleTab = (tab: TabId, placeholder: string) => {
    const [rows] = singleState(tab)
    const k = delKey(tab)
    return (
      <div>
        {sectionToolbar(
          <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-black text-slate-500 tabular-nums">
            {rows.length} row{rows.length === 1 ? '' : 's'}
          </span>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[12px]">
            <thead>
              <tr className="bg-white text-left text-[10px] font-black tracking-wider text-slate-400 uppercase">
                <th className="w-12 px-3 py-2">#</th>
                <th className="px-3 py-2">Description</th>
                <th className="w-24 px-3 py-2 text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-3 py-10 text-center">
                    <div className="flex flex-col items-center gap-1 text-slate-400">
                      <Inbox className="h-6 w-6" />
                      <p className="text-[12px] font-bold">No {activeMeta.label.toLowerCase()} recorded yet.</p>
                      <p className="text-[10px]">Use “Add row” to start.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const dirty = r.isExisting && isRowDirty(tab, r.slno)
                  const marked = r.isExisting && r.slno != null && bulkDlt[k].includes(r.slno)
                  return (
                    <tr
                      key={r.id}
                      className={`border-t border-slate-100 transition ${marked ? 'bg-rose-50/60' : dirty ? 'bg-amber-50/40' : 'hover:bg-slate-50/60'}`}
                    >
                      <td className="px-3 py-1.5 text-center">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-[10px] font-black text-slate-500 tabular-nums">
                          {r.isExisting ? r.slno ?? i + 1 : 'new'}
                        </span>
                      </td>
                      <td className="px-2 py-1">
                        {tab === 'pastHistory' && !r.isExisting && showDropDown ? (
                          <select
                            value={pastHistoryMap.includes(r.value) ? r.value : r.value ? '__custom__' : ''}
                            onChange={(e) => {
                              if (e.target.value === '__custom__') {
                                setShowDropDown(false)
                                editSingle(tab, r.id, '')
                              } else editSingle(tab, r.id, e.target.value)
                            }}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[12px] font-semibold outline-none focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-100"
                          >
                            <option value="">--- Select from past history ---</option>
                            {pastHistoryMap.map((m) => (
                              <option key={m} value={m}>{m}</option>
                            ))}
                            <option value="__custom__">Write your own past history</option>
                          </select>
                        ) : (
                          <input
                            value={r.value}
                            onChange={(e) => editSingle(tab, r.id, e.target.value)}
                            placeholder={placeholder}
                            disabled={busy}
                            className={INPUT}
                          />
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {r.isExisting && r.slno != null ? (
                          <div className="flex items-center justify-center gap-1">
                            {dirty && !marked && (
                              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-black text-amber-700">
                                edited
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleDelete(tab, r.slno)}
                              disabled={busy}
                              title={marked ? 'Unmark delete' : 'Mark for delete'}
                              className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                                marked
                                  ? 'border-rose-300 bg-rose-600 text-white'
                                  : 'border-slate-200 bg-white text-slate-400 hover:border-rose-300 hover:text-rose-600'
                              }`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[9px] font-black tracking-wide text-emerald-600 uppercase">new</span>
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
    )
  }

  const medicineTab = () => (
    <div>
      {sectionToolbar(
        <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-black text-slate-500 tabular-nums">
          {adviceRows.length} medicine{adviceRows.length === 1 ? '' : 's'}
        </span>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-[12px]">
          <thead>
            <tr className="bg-white text-left text-[10px] font-black tracking-wider text-slate-400 uppercase">
              <th className="w-12 px-3 py-2">#</th>
              <th className="px-3 py-2">Medicine name</th>
              <th className="w-36 px-3 py-2">Dose</th>
              <th className="w-24 px-3 py-2">Days</th>
              <th className="w-24 px-3 py-2">Unit</th>
              <th className="w-24 px-3 py-2 text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {adviceRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-10 text-center">
                  <div className="flex flex-col items-center gap-1 text-slate-400">
                    <Pill className="h-6 w-6" />
                    <p className="text-[12px] font-bold">No medicines prescribed yet.</p>
                    <p className="text-[10px]">Use “Add medicine” to start.</p>
                  </div>
                </td>
              </tr>
            ) : (
              adviceRows.map((r, i) => {
                const marked = r.isExisting && r.slno != null && bulkDlt.adviceMedicine.includes(r.slno)
                const dirty = r.isExisting && isRowDirty('medicine', r.slno)
                return (
                  <tr
                    key={r.id}
                    className={`border-t border-slate-100 transition ${marked ? 'bg-rose-50/60' : dirty ? 'bg-amber-50/40' : 'hover:bg-slate-50/60'}`}
                  >
                    <td className="px-3 py-1.5 text-center">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-[10px] font-black text-slate-500 tabular-nums">
                        {r.isExisting ? r.slno ?? i + 1 : 'new'}
                      </span>
                    </td>
                    {(
                      [
                        ['medicine', 'e.g. Paracetamol 500mg'],
                        ['dose', 'e.g. 1-0-1'],
                        ['days', 'e.g. 5'],
                        ['unit', 'e.g. Tab'],
                      ] as const
                    ).map(([f, ph]) => (
                      <td key={f} className="px-2 py-1">
                        <input
                          value={r[f]}
                          onChange={(e) => editMed(r.id, { [f]: e.target.value })}
                          placeholder={ph}
                          disabled={busy}
                          className={INPUT}
                        />
                      </td>
                    ))}
                    <td className="px-2 py-1.5 text-center">
                      {r.isExisting && r.slno != null ? (
                        <div className="flex items-center justify-center gap-1">
                          {dirty && !marked && (
                            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-black text-amber-700">
                              edited
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleDelete('medicine', r.slno)}
                            disabled={busy}
                            title={marked ? 'Unmark delete' : 'Mark for delete'}
                            className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                              marked
                                ? 'border-rose-300 bg-rose-600 text-white'
                                : 'border-slate-200 bg-white text-slate-400 hover:border-rose-300 hover:text-rose-600'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[9px] font-black tracking-wide text-emerald-600 uppercase">new</span>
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
  )

  return (
    <div className="flex min-h-[calc(100dvh-32px)] flex-col gap-3 lg:min-h-0">
      {/* ── Hero ── */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg shadow-teal-950/30 sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb right-[3%] top-[-120%] h-[13rem] w-[13rem] bg-teal-500/35" />
          <div className="orb bottom-[-130%] left-[38%] h-[11rem] w-[11rem] bg-cyan-500/25" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-400/70 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 via-emerald-500 to-cyan-500 text-white shadow-md shadow-teal-500/40">
              <FileText className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                {showDetail ? 'Electronic Medical ' : 'Patient EMR '}
                <span className="bg-gradient-to-r from-teal-300 via-emerald-300 to-cyan-300 bg-clip-text text-transparent">
                  {showDetail ? 'Records' : 'Registry'}
                </span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-teal-100/70">
                {showDetail && selected
                  ? `${selected.RegistrationId} · ${selected.PatientName ?? 'Patient'}`
                  : 'Past history, complaints, diagnosis, investigations, advice and medicine'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {showDetail ? (
              <button
                type="button"
                onClick={() => setShowDetail(false)}
                disabled={busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 text-[11px] font-black backdrop-blur transition hover:border-white/30 hover:bg-white/20 disabled:opacity-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to list
              </button>
            ) : (
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold whitespace-nowrap tabular-nums backdrop-blur">
                {loading ? 'Syncing…' : `${totalItems.toLocaleString('en-IN')} patients`}
              </span>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-[11px] font-bold text-rose-700">
          <span className="flex items-center gap-2">
            <X className="h-3.5 w-3.5" /> {error}
          </span>
          <button type="button" onClick={() => setError('')} className="font-black underline">
            Dismiss
          </button>
        </div>
      )}
      {notice && !error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[11px] font-bold text-emerald-700">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5" /> {notice}
          </span>
          <button type="button" onClick={() => setNotice('')} className="font-black underline">
            Dismiss
          </button>
        </div>
      )}

      {!showDetail ? (
        <>
          {/* ── Filters ── */}
          <section className="shrink-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-teal-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-teal-100 sm:max-w-[260px]">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadPatients(1)}
                  placeholder="Search by ID, name or phone…"
                  className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
                />
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-teal-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-teal-100">
                <span className="text-[10px] font-black tracking-wide text-slate-400 uppercase">Reg ID</span>
                <input
                  value={registrationId}
                  onChange={(e) => setRegistrationId(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadPatients(1)}
                  className="w-28 bg-transparent text-[12px] font-bold text-slate-700 outline-none"
                />
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-teal-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-teal-100">
                <span className="text-[10px] font-black tracking-wide text-slate-400 uppercase">Name</span>
                <input
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadPatients(1)}
                  className="w-32 bg-transparent text-[12px] font-bold text-slate-700 outline-none"
                />
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-teal-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-teal-100">
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="bg-transparent text-[12px] font-bold text-slate-700 outline-none" />
              </label>
              <span className="pb-2 text-xs font-black text-slate-300">→</span>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-teal-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-teal-100">
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="bg-transparent text-[12px] font-bold text-slate-700 outline-none" />
              </label>
              <button
                type="button"
                onClick={() => loadPatients(1)}
                disabled={loading}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 px-4 text-[11px] font-black text-white shadow-md shadow-teal-500/25 transition hover:brightness-110 disabled:opacity-50"
              >
                <Search className="h-3.5 w-3.5" /> Search
              </button>
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-[11px] font-black text-slate-500 transition hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Clear
              </button>
            </div>
          </section>

          {/* ── Patient list ── */}
          <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full min-w-[820px] border-collapse text-[12px]">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-900 text-left text-[10px] font-black tracking-[0.12em] text-white uppercase">
                    <th className="px-3 py-2.5">Registration</th>
                    <th className="px-3 py-2.5">Patient</th>
                    <th className="px-3 py-2.5">Visit date</th>
                    <th className="px-3 py-2.5">Doctor</th>
                    <th className="px-3 py-2.5">Department</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i} className="border-t border-slate-100">
                        <td colSpan={6} className="px-4 py-2">
                          <div className="flex animate-pulse items-center gap-3">
                            <div className="h-8 w-8 rounded-full bg-slate-200" />
                            <div className="h-3 flex-1 rounded bg-slate-100" />
                            <div className="h-7 w-24 rounded-lg bg-slate-200" />
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : patients.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-14 text-center">
                        <div className="flex flex-col items-center gap-1 text-slate-400">
                          <Inbox className="h-7 w-7" />
                          <p className="text-[12px] font-bold text-slate-600">No patients found</p>
                          <p className="text-[10px]">Try a different date range or search term.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    patients.map((p) => (
                      <tr key={p.RegistrationId} className="border-t border-slate-100 transition hover:bg-teal-50/40">
                        <td className="px-3 py-2">
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-slate-600">
                            {p.RegistrationId}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2.5">
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[10px] font-black text-white shadow ${avatarGradient(p.RegistrationId)}`}>
                              {initialsOf(p.PatientName)}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-bold text-slate-800">{p.PatientName ?? '—'}</span>
                              <span className="block truncate text-[10px] font-semibold text-slate-400">
                                {p.Age ?? '—'} yrs · {p.Sex ?? '—'} {p.PhoneNo ? `· ${p.PhoneNo}` : ''}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">{fmtDate(p.PVisitDate)}</td>
                        <td className="px-3 py-2 text-slate-600">{p.DoctorName ?? '—'}</td>
                        <td className="px-3 py-2 text-slate-600">{p.Department ?? '—'}</td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => openDetail(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-[11px] font-black text-teal-700 transition hover:bg-teal-600 hover:text-white"
                          >
                            <Eye className="h-3.5 w-3.5" /> Open EMR
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
              <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                Showing {showingFrom}–{showingTo} of {totalItems.toLocaleString('en-IN')}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => loadPatients(page - 1)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
                  title="Previous"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                {pageWindow.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => loadPatients(p)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black tabular-nums transition ${
                      p === page ? 'bg-teal-700 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => loadPatients(page + 1)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
                  title="Next"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>
        </>
      ) : (
        selected && (
          <>
            {/* ── Patient banner ── */}
            <section className="relative shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-teal-400 to-cyan-600" />
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 pl-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-black text-white shadow-lg ${avatarGradient(selected.RegistrationId)}`}>
                    {initialsOf(selected.PatientName)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-[15px] font-black tracking-tight text-slate-900">
                        {selected.PatientName ?? 'Patient'}
                      </h2>
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                        {selected.RegistrationId}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <UserRound className="h-3 w-3 text-slate-400" /> {selected.Age ?? '—'} yrs · {selected.Sex ?? '—'}
                      </span>
                      <span className="text-slate-300">•</span>
                      <span>{selected.PhoneNo ?? 'no phone'}</span>
                      <span className="text-slate-300">•</span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3 w-3 text-slate-400" /> {fmtDate(selected.PVisitDate)}
                      </span>
                      {selected.DoctorName && (
                        <>
                          <span className="text-slate-300">•</span>
                          <span>Dr. {selected.DoctorName}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    ['Weight', selected.Weight ?? '0.000'],
                    ['Time', selected.vTime ?? '—'],
                    ['Dept', selected.Department ?? '—'],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-center">
                      <p className="text-[9px] font-black tracking-wider text-slate-400 uppercase">{label}</p>
                      <p className="text-[11px] font-black text-slate-700">{String(value)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* ── Tabs ── */}
            <div className="thin-scrollbar flex shrink-0 gap-1.5 overflow-x-auto pb-0.5">
              {TABS.map(({ id, label, Icon }) => {
                const isActive = activeTab === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-black whitespace-nowrap transition ${
                      isActive
                        ? 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-md shadow-teal-500/25'
                        : 'border border-slate-200 bg-white text-slate-500 hover:border-teal-300 hover:text-teal-700'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9px] font-black tabular-nums ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {sectionCounts[id]}
                    </span>
                  </button>
                )
              })}
              {busy && (
                <span className="self-center pl-1 text-[11px] font-bold text-teal-600">Working…</span>
              )}
            </div>

            {/* ── Section body ── */}
            <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="min-h-0 flex-1 overflow-y-auto">
                {activeTab === 'pastHistory' && singleTab('pastHistory', 'Past history…')}
                {activeTab === 'complaints' && singleTab('complaints', 'Complaint…')}
                {activeTab === 'diagnosis' && singleTab('diagnosis', 'Diagnosis…')}
                {activeTab === 'investigations' && singleTab('investigations', 'Investigation…')}
                {activeTab === 'advice' && singleTab('advice', 'Advice…')}
                {activeTab === 'medicine' && medicineTab()}
              </div>
            </section>
          </>
        )
      )}
    </div>
  )
}
