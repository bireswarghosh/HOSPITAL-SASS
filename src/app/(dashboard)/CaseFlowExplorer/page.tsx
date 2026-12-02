'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Database,
  FileText,
  FlaskConical,
  Folder,
  FolderOpen,
  GitBranch,
  History,
  Loader2,
  Network,
  PencilLine,
  Receipt,
  RotateCcw,
  Scan,
  Search,
  Tags,
  UserRound,
  Wallet,
  Workflow,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'

type CaseItem = {
  CaseId?: string | null
  CaseNo?: string | null
  PatientName?: string | null
  PatientId?: string | null
  Phone?: string | null
  CaseDate?: string | null
  GrossAmt?: number | null
  Total?: number | null
  Balance?: number | null
  ClearingDate?: string | null
  DoctorId?: number | null
  AgentId?: number | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  BillId?: string | null
  Remarks?: string | null
  CompanyId?: number | null
  LabId?: number | null
  IP?: string | null
  AdmitionYN?: string | null
  DiscAmt?: number | null
  Discount?: number | null
  CTestAmt?: number | null
  UserId?: number | null
}

type TestItem = {
  TestId?: number | null
  TestName?: string | null
  Rate?: number | null
  Delivery?: string | null
  DeliveryDate?: string | null
  DeliveryTime?: string | null
  ReportDate?: string | null
  Printed?: string | number | null
  PPBarCode?: string | null
  PrintUser?: string | null
  ValueEntry?: string | null
  Approve?: number | string | null
  Profile?: string | null
  ComYN?: string | null
  SubDepartmentId?: number | null
}

type TestPropertyRow = {
  TestPropertyId: number
  TestProperty?: string | null
  Uom?: string | null
  ComMin?: number | string | null
  ComMax?: number | string | null
  MaleMin?: number | string | null
  MaleMax?: number | string | null
  FemaleMin?: number | string | null
  FemaleMax?: number | string | null
  ChildMin?: number | string | null
  ChildMax?: number | string | null
  Others?: string | null
}

type ReceiptItem = {  ReceiptId?: string | null
  ReceiptNo?: string | null
  ReceiptDate?: string | null
  Amount?: number | null
  DiscAmt?: number | null
  BillAmount?: number | null
  CBalAmt?: number | null
  Narration?: string | null
}

type VizMode = 'flow' | 'tree' | 'schema'

const money = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const shortDate = (v: unknown) => {
  if (!v) return '—'
  const s = String(v).slice(0, 10)
  const d = new Date(s + 'T00:00:00')
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

/**
 * Legacy `/testproperty` returned a single `MinVal`/`MaxVal` pair already picked
 * for the patient. Our API returns the raw per-group columns, so the same pick
 * happens here: child range for young patients, then sex-specific, then common.
 */
function normalRange(
  prop: TestPropertyRow,
  sex: unknown,
  age: unknown
): { min: number; max: number } {
  const num = (v: unknown) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : 0
  }
  const isChild = Number(age) > 0 && Number(age) < 13
  const s = String(sex ?? '').trim().toUpperCase()
  if (isChild && (prop.ChildMin != null || prop.ChildMax != null)) {
    return { min: num(prop.ChildMin), max: num(prop.ChildMax) }
  }
  if (s.startsWith('F') && (prop.FemaleMin != null || prop.FemaleMax != null)) {
    return { min: num(prop.FemaleMin), max: num(prop.FemaleMax) }
  }
  if (s.startsWith('M') && (prop.MaleMin != null || prop.MaleMax != null)) {
    return { min: num(prop.MaleMin), max: num(prop.MaleMax) }
  }
  return { min: num(prop.ComMin), max: num(prop.ComMax) }
}

const NODE_W = 230
const POS_DEFAULT: Record<string, { x: number; y: number }> = {
  patient: { x: 60, y: 60 },
  case: { x: 360, y: 60 },
  billing: { x: 1040, y: 80 },
}

function FlowExplorerInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialCaseId = searchParams.get('caseId')

  const [searchTerm, setSearchTerm] = useState('')
  const [searchResults, setSearchResults] = useState<CaseItem[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [selectedCase, setSelectedCase] = useState<CaseItem | null>(null)
  const [filterStartDate, setFilterStartDate] = useState('')
  const [filterEndDate, setFilterEndDate] = useState('')
  const [visitHistory, setVisitHistory] = useState<CaseItem[]>([])
  const [vizMode, setVizMode] = useState<VizMode>('flow')
  const [caseTests, setCaseTests] = useState<TestItem[]>([])
  const [moneyReceipts, setMoneyReceipts] = useState<ReceiptItem[]>([])
  const [loadingWorkflow, setLoadingWorkflow] = useState(false)
  const [error, setError] = useState('')

  const [activeModal, setActiveModal] = useState<'test' | 'receipt' | null>(null)
  const [modalTest, setModalTest] = useState<TestItem | null>(null)
  const [modalReceipt, setModalReceipt] = useState<ReceiptItem | null>(null)
  /** Lab Test Parameters modal data (testproperty + testproval, legacy parity). */
  const [testProperties, setTestProperties] = useState<TestPropertyRow[]>([])
  const [testValues, setTestValues] = useState<Record<string, { value: string; alert: string }>>({})
  const [prevTestValues, setPrevTestValues] = useState<Record<string, { value: string; alert: string }>>({})
  const [prevCaseInfo, setPrevCaseInfo] = useState<{ CaseNo?: string | null; CaseDate?: string | null } | null>(null)
  const [modalLoading, setModalLoading] = useState(false)

  const [agentName, setAgentName] = useState('')
  const [doctorName, setDoctorName] = useState('')
  const [users, setUsers] = useState<{ UserId: number; UserName: string }[]>([])

  // Roster for "created by" chips (bill creator profile).
  useEffect(() => {
    fetch('/api/auth/users')
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.data)) {
          setUsers(
            (j.data as { UserId: number; UserName: string | null }[]).map((u) => ({
              UserId: Number(u.UserId),
              UserName: String(u.UserName ?? ''),
            }))
          )
        }
      })
      .catch(() => {})
  }, [])

  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [nodePositions, setNodePositions] = useState<Record<string, { x: number; y: number }>>({})
  const [hoveredNode, setHoveredNode] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const paneRef = useRef<HTMLDivElement | null>(null)
  /**
   * The header panel clips its overflow (needed for the decorative orbs), which
   * also clipped the absolutely-positioned search results - the list rendered
   * inside the header and was invisible. The results are now a fixed overlay
   * anchored to the input's measured position.
   */
  const searchBoxRef = useRef<HTMLDivElement | null>(null)
  const [resultsPos, setResultsPos] = useState<{ left: number; top: number; width: number } | null>(
    null
  )

  const syncSearchPos = useCallback(() => {
    const el = searchBoxRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setResultsPos({ left: r.left, top: r.bottom + 4, width: r.width })
  }, [])

  useEffect(() => {
    if (searchResults.length === 0) return
    syncSearchPos()
    const onMove = () => syncSearchPos()
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    return () => {
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
    }
  }, [searchResults, syncSearchPos])
  const zoomRef = useRef(1)
  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])
  const panRef = useRef<{
    startX: number
    startY: number
    ox: number
    oy: number
    z: number
    lastX: number
    lastY: number
  } | null>(null)
  const dragRef = useRef<{ key: string; dx: number; dy: number } | null>(null)

  const nodePos = useCallback(
    (key: string, fallback: { x: number; y: number }) => nodePositions[key] ?? fallback,
    [nodePositions]
  )

  // ---- data loading ----

  const fetchVisitHistory = useCallback(async (phone: unknown, patientId: unknown) => {
    const key = phone || patientId
    if (!key) {
      setVisitHistory([])
      return
    }
    try {
      const j = await fetch(
        `/api/cases?${new URLSearchParams({ search: String(key), limit: '100' })}`
      ).then((r) => r.json())
      const list: CaseItem[] = j.success ? j.data ?? [] : []
      list.sort(
        (a, b) =>
          new Date(String(b.CaseDate ?? 0)).getTime() - new Date(String(a.CaseDate ?? 0)).getTime()
      )
      setVisitHistory(list)
    } catch {
      setVisitHistory([])
    }
  }, [])

  /**
   * Legacy `handleOpenTestModal`: load the test's configured properties, this
   * case's values, then the most recent previous visit that has values for the
   * same test, so the modal can show a current-vs-previous comparison.
   */
  const openTestModal = useCallback(
    async (testItem: TestItem) => {
      setActiveModal('test')
      setModalTest(testItem)
      setModalLoading(true)
      setTestProperties([])
      setTestValues({})
      setPrevTestValues({})
      setPrevCaseInfo(null)

      const testId = testItem.TestId
      const caseId = selectedCase?.CaseId
      if (testId == null || !caseId) {
        setModalLoading(false)
        return
      }

      const loadValues = async (forCaseId: string) => {
        const j = await fetch(
          `/api/test-property-values?${new URLSearchParams({
            caseId: forCaseId,
            testId: String(testId),
          })}`
        ).then((r) => r.json())
        const rows: { TestPropertyId?: number; TestProVal?: string | null; Alart?: string | null }[] =
          j.success ? j.data ?? [] : []
        const map: Record<string, { value: string; alert: string }> = {}
        for (const row of rows) {
          if (row.TestPropertyId == null) continue
          map[String(row.TestPropertyId)] = {
            value: row.TestProVal == null ? '' : String(row.TestProVal),
            alert: String(row.Alart ?? ''),
          }
        }
        return map
      }

      try {
        const propJson = await fetch(
          `/api/test-properties?${new URLSearchParams({ testId: String(testId), limit: '200' })}`
        ).then((r) => r.json())
        setTestProperties(propJson.success ? propJson.data ?? [] : [])

        setTestValues(await loadValues(String(caseId)))

        // Previous visit: older than this case, newest first, first with values.
        const currentTime = new Date(String(selectedCase?.CaseDate ?? 0)).getTime()
        const previousVisits = visitHistory
          .filter(
            (v) =>
              v.CaseId &&
              v.CaseId !== caseId &&
              new Date(String(v.CaseDate ?? 0)).getTime() < currentTime
          )
          .slice(0, 3)

        for (const prevVisit of previousVisits) {
          const prevMap = await loadValues(String(prevVisit.CaseId))
          if (Object.keys(prevMap).length > 0) {
            setPrevTestValues(prevMap)
            setPrevCaseInfo({ CaseNo: prevVisit.CaseNo, CaseDate: prevVisit.CaseDate })
            break
          }
        }
      } catch {
        setTestProperties([])
      } finally {
        setModalLoading(false)
      }
    },
    [selectedCase, visitHistory]
  )

  const handleSelectCase = useCallback(
    async (caseItem: CaseItem) => {
      setSearchTerm('')
      setSearchResults([])
      setLoadingWorkflow(true)
      setError('')
      setSelectedCase(caseItem)
      setActiveModal(null)
      setModalTest(null)
      setModalReceipt(null)
      setPan({ x: 0, y: 0 })
      setZoom(1)
      setNodePositions({})
      setExpanded({})

      fetchVisitHistory(caseItem.Phone, caseItem.PatientId)

      if (caseItem.DoctorId) {
        try {
          const j = await fetch('/api/doctors?status=on').then((r) => r.json())
          const doc = (j.data ?? []).find(
            (d: { DoctorId: number; Doctor: string }) => String(d.DoctorId) === String(caseItem.DoctorId)
          )
          setDoctorName(doc ? doc.Doctor : `Dr. ID: ${caseItem.DoctorId}`)
        } catch {
          setDoctorName(`Dr. ID: ${caseItem.DoctorId}`)
        }
      } else {
        setDoctorName('N/A')
      }

      if (caseItem.AgentId) {
        try {
          const j = await fetch(
            `/api/agents?${new URLSearchParams({ limit: '1000' })}`
          ).then((r) => r.json())
          const ag = (j.data ?? []).find(
            (a: { AgentId: number; Agent: string }) => String(a.AgentId) === String(caseItem.AgentId)
          )
          setAgentName(ag ? ag.Agent : `Agent ID: ${caseItem.AgentId}`)
        } catch {
          setAgentName(`Agent ID: ${caseItem.AgentId}`)
        }
      } else {
        setAgentName('Direct Admission')
      }

      try {
        const id = caseItem.CaseId ? encodeURIComponent(String(caseItem.CaseId)) : null
        if (id) {
          const j = await fetch(`/api/cases/${id}`).then((r) => r.json())
          if (j.success) {
            setCaseTests(j.data?.tests ?? [])
            setMoneyReceipts(j.data?.receipts ?? [])
            setSelectedCase((prev) => (prev ? { ...prev, ...(j.data ?? {}) } : prev))
          } else {
            setCaseTests([])
            setMoneyReceipts([])
          }
        }
      } catch {
        setCaseTests([])
        setMoneyReceipts([])
      } finally {
        setLoadingWorkflow(false)
      }
    },
    [fetchVisitHistory]
  )

  // Debounced autocomplete (same as legacy search).
  useEffect(() => {
    const q = searchTerm.trim()
    if (q.length < 2) return
    const t = setTimeout(() => {
      setIsSearching(true)
      const qs = new URLSearchParams({ search: q, limit: '8' })
      if (filterStartDate) qs.set('fromDate', filterStartDate)
      if (filterEndDate) qs.set('toDate', filterEndDate)
      fetch(`/api/cases?${qs.toString()}`)
        .then((r) => r.json())
        .then((j) => setSearchResults(j.success ? j.data ?? [] : []))
        .catch(() => setSearchResults([]))
        .finally(() => setIsSearching(false))
    }, 400)
    return () => clearTimeout(t)
  }, [searchTerm, filterStartDate, filterEndDate])

  // Deep-link ?caseId= (same as legacy).
  //
  // Re-runs whenever the URL case changes: client-side navigation between two
  // Trace Flow links (same route, different ?caseId=) does NOT remount this
  // page, so an empty dep list would keep showing the previously opened
  // record. Exact CaseId wins over the partial-match list order so the
  // linked record always opens, never a similarly-numbered one.
  useEffect(() => {
    if (!initialCaseId) return
    const wanted = initialCaseId.trim()
    const t = setTimeout(() => {
      fetch(`/api/cases?${new URLSearchParams({ caseNo: wanted, limit: '5' })}`)
        .then((r) => r.json())
        .then((j) => {
          const hits = (j.data ?? []) as CaseItem[]
          const hit =
            hits.find((h) => String(h.CaseId ?? '').trim() === wanted) ?? hits[0]
          if (hit) handleSelectCase(hit)
          else setError(`Case "${initialCaseId}" not found`)
        })
        .catch(() => setError('Network error loading case'))
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCaseId])

  // ---- derived ----
  const totalBilled = Number(selectedCase?.GrossAmt ?? selectedCase?.Total ?? 0)
  const totalPaid = moneyReceipts.reduce((s, r) => s + Number(r.Amount ?? 0), 0)
  const remainingDue = Math.max(0, totalBilled - totalPaid)
  const paidPercent = totalBilled > 0 ? Math.min(100, Math.round((totalPaid / totalBilled) * 100)) : 0
  const isIPD =
    !!selectedCase &&
    (selectedCase.IP === '1' || selectedCase.AdmitionYN === 'Y' || selectedCase.CaseNo?.startsWith('IP'))
  const completedTests = caseTests.filter((t) => String(t.Delivery ?? '').toUpperCase() === 'Y').length
  const pendingTests = caseTests.length - completedTests
  const isLabDone = caseTests.length > 0 && pendingTests === 0
  const isPaymentDone = selectedCase ? remainingDue === 0 : false
  const discountTotal =
    Number(selectedCase?.DiscAmt ?? selectedCase?.Discount ?? 0) + Number(selectedCase?.CTestAmt ?? 0)

  const toggleExpand = (key: string, fallback = true) =>
    setExpanded((p) => ({ ...p, [key]: p[key] === undefined ? !fallback : !p[key] }))
  const isOpen = (key: string, fallback = true) => expanded[key] ?? fallback

  // ---- canvas pan / node drag ----
  // Pan is applied straight to the canvas DOM during the drag (no React
  // re-render per move) so it stays buttery-smooth, then committed on release.
  const canvasElRef = useRef<HTMLDivElement | null>(null)
  const onPanePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-node]')) return
    panRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      ox: pan.x,
      oy: pan.y,
      z: zoomRef.current,
      lastX: pan.x,
      lastY: pan.y,
    }
    const canvas = canvasElRef.current
    if (canvas) canvas.style.transition = 'none'
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onPanePointerMove = (e: React.PointerEvent) => {
    if (dragRef.current) {
      const { key, dx, dy } = dragRef.current
      const nx = (e.clientX - dx) / zoomRef.current
      const ny = (e.clientY - dy) / zoomRef.current
      setNodePositions((p) => ({ ...p, [key]: { x: Math.max(0, nx), y: Math.max(0, ny) } }))
      return
    }
    if (panRef.current) {
      const nx = panRef.current.ox + (e.clientX - panRef.current.startX)
      const ny = panRef.current.oy + (e.clientY - panRef.current.startY)
      panRef.current.lastX = nx
      panRef.current.lastY = ny
      const canvas = canvasElRef.current
      if (canvas) canvas.style.transform = `translate(${nx}px, ${ny}px) scale(${panRef.current.z})`
    }
  }
  const onPanePointerUp = () => {
    if (panRef.current) {
      setPan({ x: panRef.current.lastX, y: panRef.current.lastY })
    }
    panRef.current = null
    dragRef.current = null
    const canvas = canvasElRef.current
    if (canvas) canvas.style.transition = ''
  }
  // Wheel zoom anchored at the cursor position (pure updates, no nested setState).
  const onPaneWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    const pane = paneRef.current
    if (!pane) return
    const rect = pane.getBoundingClientRect()
    const px = e.clientX - rect.left
    const py = e.clientY - rect.top
    const factor = e.deltaY < 0 ? 1.12 : 0.89
    const prev = zoomRef.current
    const next = Math.min(2.5, Math.max(0.25, +(prev * factor).toFixed(2)))
    if (next === prev) return
    zoomRef.current = next
    const k = next / prev
    setPan((p) => ({ x: px - (px - p.x) * k, y: py - (py - p.y) * k }))
    setZoom(next)
  }
  const onNodePointerDown = (e: React.PointerEvent, key: string, fallback: { x: number; y: number }) => {
    e.stopPropagation()
    const pos = nodePos(key, fallback)
    dragRef.current = {
      key,
      dx: e.clientX - (pos.x * zoomRef.current + pan.x),
      dy: e.clientY - (pos.y * zoomRef.current + pan.y),
    }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const cy = (p: { x: number; y: number }, h: number) => ({ x1: p.x, y1: p.y, cx: p.x + NODE_W / 2, cy: p.y + h / 2 })

  /** Center-anchored zoom so +/- visibly scales around the viewport centre. */
  const zoomAt = (factor: number) => {
    const pane = paneRef.current
    const prev = zoomRef.current
    const next = Math.min(2.5, Math.max(0.25, +(prev * factor).toFixed(2)))
    if (next === prev) return
    zoomRef.current = next
    if (pane) {
      const cx = pane.clientWidth / 2
      const cy = pane.clientHeight / 2
      setPan((p) => ({
        x: cx - ((cx - p.x) * next) / prev,
        y: cy - ((cy - p.y) * next) / prev,
      }))
    }
    setZoom(next)
  }

  /** Fit every flow card into the visible pane (fixes cards being off-screen). */
  const fitToView = useCallback(() => {
    const pane = paneRef.current
    if (!pane) return
    const pts: { x: number; y: number; h: number }[] = []
    const add = (p: { x: number; y: number }, h: number) => pts.push({ x: p.x, y: p.y, h })
    add(nodePos('patient', POS_DEFAULT.patient), 150)
    add(nodePos('case', POS_DEFAULT.case), 170)
    caseTests.forEach((_, i) => add(nodePos(`test_${i}`, { x: 680, y: 60 + i * 165 }), 150))
    add(nodePos('billing', POS_DEFAULT.billing), 190)
    moneyReceipts.forEach((_, i) => add(nodePos(`receipt_${i}`, { x: 1360, y: 140 + i * 135 }), 130))
    if (!pts.length) return
    const minX = Math.min(...pts.map((n) => n.x))
    const minY = Math.min(...pts.map((n) => n.y))
    const maxX = Math.max(...pts.map((n) => n.x + NODE_W))
    const maxY = Math.max(...pts.map((n) => n.y + n.h))
    const bw = maxX - minX
    const bh = maxY - minY
    const pad = 80
    const pw = pane.clientWidth
    const ph = pane.clientHeight
    const z = Math.max(0.25, Math.min(1, (pw - pad * 2) / bw, (ph - pad * 2) / bh))
    const nz = +z.toFixed(2)
    zoomRef.current = nz
    setZoom(nz)
    setPan({ x: (pw - bw * nz) / 2 - minX * nz, y: (ph - bh * nz) / 2 - minY * nz })
  }, [caseTests, moneyReceipts, nodePos])

  // Auto-fit once the workflow data lands so ALL cards are visible.
  useEffect(() => {
    if (!selectedCase || vizMode !== 'flow' || loadingWorkflow) return
    const t = setTimeout(() => fitToView(), 80)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCase?.CaseId, vizMode, loadingWorkflow, caseTests.length, moneyReceipts.length])

  const patientP = nodePos('patient', POS_DEFAULT.patient)
  const caseP = nodePos('case', POS_DEFAULT.case)
  const billingP = nodePos('billing', POS_DEFAULT.billing)
  const testP = (i: number) => nodePos(`test_${i}`, { x: 700, y: 60 + i * 165 })
  const receiptP = (i: number) => nodePos(`receipt_${i}`, { x: 1360, y: 140 + i * 135 })

  // Bill creator + doctor profile chips (floating avatars).
  const creatorName =
    users.find((u) => u.UserId === Number(selectedCase?.UserId))?.UserName ||
    (selectedCase?.UserId ? `User #${selectedCase.UserId}` : '—')
  const creatorInitials = creatorName === '—' ? '?' : creatorName.trim().slice(0, 2).toUpperCase()
  const docInitials = !doctorName || doctorName === 'N/A' ? '?' : doctorName.trim().slice(0, 2).toUpperCase()
  const profileChip = (name: string, initials: string, tone: string, label: string) => (
    <div
      className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/60 bg-white/90 px-3 py-1.5 shadow-lg backdrop-blur-xl"
      title={`${label}: ${name}`}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-black text-white shadow ring-2 ring-white"
        style={{ background: tone }}
      >
        {initials}
      </span>
      <span className="min-w-0">
        <span className="block text-[9px] font-black tracking-wider text-slate-400 uppercase">{label}</span>
        <span className="block max-w-[150px] truncate text-[12px] font-black text-slate-800">{name}</span>
      </span>
    </div>
  )

  return (
    <div
      className="flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col gap-2 overflow-y-auto"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      <style>{`
        .cfx-canvas { transition: transform 0.4s cubic-bezier(.2,.7,.3,1); will-change: transform; }
        .cfx-node { animation: cfx-pop .45s cubic-bezier(.2,.7,.3,1) both; }
        @keyframes cfx-pop { from { opacity: 0; transform: translateY(10px) scale(.92); } to { opacity: 1; transform: none; } }
        .cfx-edge { stroke-dasharray: 7 5; animation: cfx-dash 1.1s linear infinite; }
        @keyframes cfx-dash { to { stroke-dashoffset: -24; } }
        .cfx-node:hover { z-index: 5; }
      `}</style>
      {/* Header */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-900 px-5 py-4 text-white shadow-lg">
        <div className="orb left-[4%] top-[-80%] h-[16rem] w-[16rem] bg-cyan-400/25" aria-hidden />
        <div className="orb right-[-2%] bottom-[-100%] h-[18rem] w-[18rem] bg-indigo-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 shadow-inner backdrop-blur">
            <Network className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-black uppercase tracking-wide">
              Case Workflow Explorer
            </h1>
            <p className="truncate text-[11px] font-semibold text-sky-100">
              Unified visual relationship explorer & patient visits cash flow visualizer
            </p>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <input
                type="date"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                title="Start Date"
                className="h-8 w-[130px] rounded-xl border border-white/20 bg-white/10 px-2 text-[11px] font-bold text-white outline-none backdrop-blur [color-scheme:dark] focus:border-white/50"
              />
              <span className="text-[11px] font-bold text-sky-100">to</span>
              <input
                type="date"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                title="End Date"
                className="h-8 w-[130px] rounded-xl border border-white/20 bg-white/10 px-2 text-[11px] font-bold text-white outline-none backdrop-blur [color-scheme:dark] focus:border-white/50"
              />
              {(filterStartDate || filterEndDate) && (
                <button
                  type="button"
                  title="Clear dates"
                  onClick={() => {
                    setFilterStartDate('')
                    setFilterEndDate('')
                  }}
                  className="rounded-lg bg-white/15 p-1.5 hover:bg-white/30"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="relative w-[300px]" ref={searchBoxRef}>
              <div className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 backdrop-blur focus-within:border-white/50">
                {isSearching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-200" />
                ) : (
                  <Search className="h-3.5 w-3.5 text-sky-200" />
                )}
                <input
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value)
                    if (e.target.value.trim().length < 2) {
                      setSearchResults([])
                      setIsSearching(false)
                    }
                  }}
                  placeholder="Search Name, Phone, Case ID..."
                  className="h-8 w-full bg-transparent text-xs font-semibold text-white outline-none placeholder:text-sky-200/70"
                />
              </div>
              {searchResults.length > 0 && resultsPos && (
                <div
                  className="theme-scroll z-[80] max-h-[280px] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl"
                  style={{
                    position: 'fixed',
                    left: resultsPos.left,
                    top: resultsPos.top,
                    width: Math.max(resultsPos.width, 300),
                  }}
                >
                  <div className="flex items-center justify-between border-b border-slate-100 px-2 py-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Admissions Found ({searchResults.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setSearchResults([])}
                      className="text-[11px] font-bold text-red-600 hover:underline"
                    >
                      Close
                    </button>
                  </div>
                  {searchResults.map((item) => (
                    <button
                      key={String(item.CaseId)}
                      type="button"
                      onClick={() => handleSelectCase(item)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-blue-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold text-slate-800">
                          {item.PatientName}
                        </span>
                        <span className="block text-[10px] text-slate-500">Case: {item.CaseNo}</span>
                        <span className="block text-[10px] text-slate-400">
                          Date: {shortDate(item.CaseDate)}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-black text-blue-700 tabular-nums">
                        ₹{money(Number(item.GrossAmt ?? item.Total ?? 0))}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {selectedCase && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border-0 bg-white px-4 py-2.5 shadow-sm">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'flow' as VizMode, label: 'WhatsApp Flow Canvas', Icon: Workflow },
                { id: 'tree' as VizMode, label: 'Relational Tree View', Icon: GitBranch },
                { id: 'schema' as VizMode, label: 'Database Schema Map', Icon: Database },
              ]
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setVizMode(id)}
                aria-pressed={vizMode === id}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-black transition ${
                  vizMode === id ? 'bg-indigo-600 text-white shadow' : 'bg-slate-100 text-slate-500 hover:text-indigo-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-[11px] font-black text-slate-600 hover:bg-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            <button
              type="button"
              onClick={() =>
                router.push(`/CaseEntry?caseId=${encodeURIComponent(String(selectedCase.CaseId ?? ''))}`)
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-blue-700"
            >
              <PencilLine className="h-3.5 w-3.5" /> Edit Case
            </button>
          </div>
        </div>
      )}

      {/* Lifecycle tracker */}
      {selectedCase && (
        <div className="flex shrink-0 flex-wrap items-center gap-3 rounded-2xl border-0 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-700">
              <FileText className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                Case Status Overview
              </span>
              <strong className="text-xs text-slate-800">Lifecycle Tracking Timeline</strong>
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-around gap-2">
            {[
              { label: 'Registered', done: true, spin: false },
              { label: 'Billed', done: true, spin: false },
              { label: `Lab tests (${completedTests}/${caseTests.length})`, done: isLabDone, spin: !isLabDone },
              { label: isPaymentDone ? 'Fully Paid' : 'Payments Pending', done: isPaymentDone, spin: false },
            ].map((s, i, arr) => (
              <span key={s.label} className="flex min-w-0 items-center gap-2">
                {i > 0 && <span className="hidden w-8 border-t-2 border-dashed border-slate-300 md:block" aria-hidden />}
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white ${
                    s.done ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                >
                  {s.done ? (
                    <Check className="h-3 w-3" />
                  ) : s.spin ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                </span>
                <span className="truncate text-[11px] font-bold text-slate-700">{s.label}</span>
                {i < arr.length - 1 && <span className="w-2 md:hidden" />}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Stats cards */}
      {selectedCase && (
        <div className="grid shrink-0 grid-cols-2 gap-2 xl:grid-cols-4">
          {[
            { label: 'Gross Billed', value: money(totalBilled), bar: '#6366f1', text: 'text-slate-900', Icon: FileText, bg: 'bg-indigo-50 text-indigo-600' },
            { label: 'Total Paid', value: money(totalPaid), bar: '#10b981', text: 'text-emerald-600', Icon: Wallet, bg: 'bg-emerald-50 text-emerald-600' },
            { label: 'Outstanding Due', value: money(remainingDue), bar: '#ef4444', text: 'text-red-600', Icon: Receipt, bg: 'bg-red-50 text-red-600' },
            { label: 'Discount & Cancelled', value: money(discountTotal), bar: '#f59e0b', text: 'text-amber-600', Icon: Tags, bg: 'bg-amber-50 text-amber-600' },
          ].map(({ label, value, bar, text, Icon, bg }) => (
            <div
              key={label}
              className="rounded-2xl border-0 bg-white p-3 shadow-sm"
              style={{ borderLeft: `5px solid ${bar}` }}
            >
              <div className="flex items-center gap-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${bg}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                    {label}
                  </span>
                  <strong className={`block truncate text-lg tabular-nums ${text}`}>₹{value}</strong>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Main workspace */}
      {selectedCase ? (
        <div className="flex min-h-[560px] flex-1 gap-4">
          {/* Visits timeline */}
          <div className="theme-scroll flex w-[310px] shrink-0 flex-col overflow-y-auto rounded-[20px] border-0 bg-white/80 p-5 shadow-sm backdrop-blur">
            <h6 className="border-b border-slate-200 pb-2 font-bold text-slate-800">
              <History className="mr-2 inline h-4 w-4 text-blue-600" />
              Visit History
            </h6>
            <div className="mt-1.5 mb-2 text-[11px] text-slate-500">
              All case records linked to this patient ({visitHistory.length})
            </div>
            <div className="relative mt-2 pl-5">
              <span className="absolute top-2 bottom-2 left-1 w-0.5 rounded bg-slate-300" aria-hidden />
              {visitHistory.map((visit) => {
                const active = visit.CaseId === selectedCase.CaseId
                const ipd =
                  visit.IP === '1' || visit.AdmitionYN === 'Y' || visit.CaseNo?.startsWith('IP')
                return (
                  <button
                    key={String(visit.CaseId)}
                    type="button"
                    onClick={() => handleSelectCase(visit)}
                    className="relative block w-full pb-5 text-left last:pb-0"
                  >
                    <span
                      className={`absolute top-1.5 -left-5 h-2.5 w-2.5 rounded-full border-2 border-white transition ${
                        active ? 'scale-125 bg-indigo-600 shadow-[0_0_0_2px_rgba(79,70,229,0.25)]' : 'bg-slate-300'
                      }`}
                      aria-hidden
                    />
                    <span
                      className={`block rounded-xl border p-3 transition ${
                        active
                          ? 'border-indigo-300 bg-indigo-50/50 shadow'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                      }`}
                    >
                      <span className="mb-1 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-800">{visit.CaseNo}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                            ipd ? 'bg-cyan-50 text-cyan-700' : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {ipd ? 'Indoor' : 'Outdoor'}
                        </span>
                      </span>
                      <span className="mb-1.5 block text-[11px] text-slate-500">
                        Date: {shortDate(visit.CaseDate)}
                      </span>
                      <span className="flex items-center justify-between text-[11px] text-slate-500">
                        Total:
                        <strong className="text-slate-800 tabular-nums">
                          ₹{money(Number(visit.GrossAmt ?? visit.Total ?? 0))}
                        </strong>
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Canvas */}
          <div className="min-w-0 flex-1">
            {loadingWorkflow ? (
              <div className="flex min-h-[550px] flex-col items-center justify-center gap-2 rounded-[20px] border-0 bg-white shadow-sm">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
                <p className="text-xs font-bold text-slate-500">Loading workflow…</p>
              </div>
            ) : vizMode === 'schema' ? (
              <div className="theme-scroll max-h-[580px] overflow-y-auto rounded-[20px] border-0 bg-white p-4 shadow-sm">
                <div className="mb-4 flex items-center gap-3 rounded-xl bg-indigo-50 p-3 text-indigo-700">
                  <Database className="h-5 w-5 shrink-0" />
                  <p className="text-[11px] leading-relaxed">
                    <strong>Relational Schema Structure:</strong> direct primary key (PK) and foreign
                    key (FK) mappings linking Case records, details, and money ledger receipts.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {[
                    {
                      table: 'case01',
                      badge: 'Primary',
                      badgeClass: 'bg-blue-600 text-white',
                      fields: [
                        ['CaseId', 'VARCHAR (PK)', true, false],
                        ['CaseNo', 'VARCHAR', false, false],
                        ['PatientName', 'VARCHAR', false, false],
                        ['Age', 'INT', false, false],
                        ['Sex', 'VARCHAR', false, false],
                        ['Phone', 'VARCHAR', false, false],
                        ['DoctorId', 'INT (FK)', false, true],
                        ['AgentId', 'INT (FK)', false, true],
                        ['Total', 'DECIMAL', false, false],
                        ['GrossAmt', 'DECIMAL', false, false],
                      ],
                    },
                    {
                      table: 'casedtl01',
                      badge: 'One-to-Many',
                      badgeClass: 'bg-amber-400 text-amber-950',
                      fields: [
                        ['CaseDtlId', 'INT (PK)', true, false],
                        ['CaseId', 'VARCHAR (FK)', false, true],
                        ['TestId', 'VARCHAR (FK)', false, true],
                        ['Rate', 'DECIMAL', false, false],
                        ['Delivery', 'CHAR(1)', false, false],
                        ['DeliveryDate', 'DATETIME', false, false],
                      ],
                    },
                    {
                      table: 'moneyreceipt01',
                      badge: 'One-to-Many',
                      badgeClass: 'bg-emerald-500 text-white',
                      fields: [
                        ['ReceiptId', 'VARCHAR (PK)', true, false],
                        ['ReceiptNo', 'VARCHAR', false, false],
                        ['ReffId', 'VARCHAR (FK)', false, true],
                        ['Amount', 'DECIMAL', false, false],
                        ['DiscAmt', 'DECIMAL', false, false],
                        ['ReceiptDate', 'DATETIME', false, false],
                        ['MRType', 'CHAR(1)', false, false],
                      ],
                    },
                  ].map((t) => (
                    <div key={t.table} className="overflow-hidden rounded-xl border border-slate-200">
                      <div className="flex items-center justify-between bg-slate-900 px-3 py-2">
                        <span className="font-mono text-[11px] font-bold text-white">table: {t.table}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${t.badgeClass}`}>
                          {t.badge}
                        </span>
                      </div>
                      {t.fields.map(([name, type, pk, fk]) => (
                        <div
                          key={name as string}
                          className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5 font-mono text-[11px] last:border-0"
                        >
                          <span className={pk ? 'font-black text-amber-600' : fk ? 'font-bold text-blue-600' : 'text-slate-700'}>
                            {name as string}
                          </span>
                          <span className="text-slate-400">{type as string}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ) : vizMode === 'tree' ? (
              <div className="theme-scroll max-h-[580px] overflow-y-auto rounded-[20px] border-0 bg-white p-4 shadow-sm">
                <TreeNode
                  icon={<UserRound className="h-4 w-4 text-violet-600" />}
                  label={`${selectedCase.PatientName} · ${selectedCase.CaseNo}`}
                  open={isOpen('patient')}
                  onToggle={() => toggleExpand('patient')}
                >
                  <TreeNode
                    icon={<FolderOpen className="h-4 w-4 text-amber-500" />}
                    label={`Visits (${visitHistory.length})`}
                    open={isOpen('visits_parent')}
                    onToggle={() => toggleExpand('visits_parent')}
                  >
                    {visitHistory.map((visit) => {
                      const vk = `visit_${visit.CaseId}`
                      const visitActive = visit.CaseId === selectedCase.CaseId
                      return (
                        <TreeNode
                          key={vk}
                          icon={<FileText className="h-4 w-4 text-blue-600" />}
                          label={`${visit.CaseNo} · ${shortDate(visit.CaseDate)}`}
                          action={
                            visitActive ? (
                              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[9px] font-black text-indigo-700">
                                OPEN
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSelectCase(visit)}
                                className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-black text-slate-500 hover:bg-indigo-100 hover:text-indigo-700"
                              >
                                OPEN
                              </button>
                            )
                          }
                          open={isOpen(vk, visitActive)}
                          onToggle={() => toggleExpand(vk, visitActive)}
                        >
                          <TreeNode
                            icon={<FlaskConical className="h-4 w-4 text-amber-600" />}
                            label={`Lab Queries (${visitActive ? caseTests.length : '…'})`}
                            open={isOpen(`lab_${visit.CaseId}`)}
                            onToggle={() => toggleExpand(`lab_${visit.CaseId}`)}
                          >
                            {(visitActive ? caseTests : []).map((t, i) => (
                              <div key={i} className="flex items-center gap-2 py-1 pl-8 text-xs text-slate-600">
                                <ChevronRight className="h-3 w-3 text-slate-300" />
                                {t.TestName ?? `Test #${t.TestId}`}
                                <span className="ml-auto font-bold tabular-nums">₹{money(Number(t.Rate ?? 0))}</span>
                              </div>
                            ))}
                            {visitActive && caseTests.length === 0 && (
                              <p className="py-1 pl-8 text-[11px] text-slate-400">No tests</p>
                            )}
                          </TreeNode>
                          <TreeNode
                            icon={<Receipt className="h-4 w-4 text-emerald-600" />}
                            label={`Tests & Receipts (${visitActive ? moneyReceipts.length : '…'})`}
                            open={isOpen(`receipts_${visit.CaseId}`)}
                            onToggle={() => toggleExpand(`receipts_${visit.CaseId}`)}
                          >
                            {(visitActive ? moneyReceipts : []).map((mr, i) => (
                              <div key={i} className="flex items-center gap-2 py-1 pl-8 text-xs text-slate-600">
                                <ChevronRight className="h-3 w-3 text-slate-300" />
                                {String(mr.ReceiptNo ?? mr.ReceiptId ?? '-')}
                                <span className="text-[10px] text-slate-400">{shortDate(mr.ReceiptDate)}</span>
                                <span className="ml-auto font-bold text-emerald-700 tabular-nums">
                                  ₹{money(Number(mr.Amount ?? 0))}
                                </span>
                              </div>
                            ))}
                            {visitActive && moneyReceipts.length === 0 && (
                              <p className="py-1 pl-8 text-[11px] text-slate-400">No receipts</p>
                            )}
                          </TreeNode>
                        </TreeNode>
                      )
                    })}
                  </TreeNode>
                </TreeNode>
              </div>
            ) : (
              <div
                ref={paneRef}
                onPointerDown={onPanePointerDown}
                onPointerMove={onPanePointerMove}
                onPointerUp={onPanePointerUp}
                onWheel={onPaneWheel}
                className="relative min-h-[550px] cursor-grab touch-none overflow-hidden rounded-[20px] border border-slate-200/80 bg-[#fcfdfe] shadow-sm active:cursor-grabbing"
                style={{
                  backgroundImage: 'radial-gradient(circle, rgba(99,102,241,0.12) 1.2px, transparent 1.2px)',
                  backgroundSize: '24px 24px',
                }}
              >
                {/* Zoom controls */}
                <div className="absolute top-3 right-3 z-20 flex items-center gap-1 rounded-xl border border-slate-200 bg-white/90 p-1 shadow backdrop-blur">
                  <button
                    type="button"
                    title="Zoom in"
                    onClick={() => zoomAt(1.15)}
                    className="rounded-lg p-1.5 text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                  <span className="min-w-11 text-center text-[11px] font-black tabular-nums">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    title="Zoom out"
                    onClick={() => zoomAt(0.87)}
                    className="rounded-lg p-1.5 text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden />
                  <button
                    type="button"
                    title="Fit all cards"
                    onClick={() => fitToView()}
                    className="rounded-lg bg-indigo-600 p-1.5 text-white transition hover:bg-indigo-500"
                  >
                    <Scan className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Reset view"
                    onClick={() => {
                      zoomRef.current = 1
                      setZoom(1)
                      setPan({ x: 0, y: 0 })
                    }}
                    className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                </div>
                {/* Floating involved profiles (doctor + bill creator) */}
                <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-col gap-1.5">
                  {profileChip(doctorName || '—', docInitials, 'linear-gradient(135deg,#3b82f6,#06b6d4)', 'Doctor')}
                  {profileChip(creatorName, creatorInitials, 'linear-gradient(135deg,#a855f7,#ec4899)', 'Bill Created By')}
                </div>

                {/* Live card-count legend */}
                <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-2.5 py-1.5 text-[10px] font-bold text-slate-500 shadow backdrop-blur">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-violet-500" /> Patient
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-indigo-500" /> Case
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-amber-500" /> {caseTests.length} Tests
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" /> Billing
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-cyan-500" /> {moneyReceipts.length} Receipts
                  </span>
                  <span className="ml-1 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[9px] font-black text-indigo-600 tabular-nums">
                    {Math.round(zoom * 100)}%
                  </span>
                </div>

                <div
                  ref={canvasElRef}
                  className="cfx-canvas absolute top-0 left-0 h-[3000px] w-[3000px] origin-top-left"
                  style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
                >
                  <svg className="pointer-events-none absolute top-0 left-0 h-full w-full">
                    <FlowEdge from={cy(patientP, 150)} to={cy(caseP, 170)} />
                    {caseTests.map((_, i) => (
                      <FlowEdge key={`t${i}`} from={cy(caseP, 170)} to={cy(testP(i), 150)} />
                    ))}
                    <FlowEdge from={cy(caseP, 170)} to={cy(billingP, 190)} />
                    {moneyReceipts.map((_, i) => (
                      <FlowEdge key={`r${i}`} from={cy(billingP, 190)} to={cy(receiptP(i), 130)} />
                    ))}
                  </svg>

                  {/* Patient node */}
                  <FlowNode
                    nodeKey="patient"
                    title="Patient"
                    tone="linear-gradient(135deg, #a855f7, #7c3aed)"
                    pos={patientP}
                    fallback={POS_DEFAULT.patient}
                    highlighted={hoveredNode === 'patient'}
                    onHeaderDown={onNodePointerDown}
                    onHover={setHoveredNode}
                  >
                    <NodeRow k="Name" v={selectedCase.PatientName ?? '—'} />
                    <NodeRow k="Phone" v={selectedCase.Phone ?? '—'} />
                    <NodeRow k="Age / Sex" v={`${selectedCase.Age ?? '—'}${selectedCase.AgeType ?? ''} / ${selectedCase.Sex ?? '—'}`} />
                    <NodeRow k="Doctor" v={doctorName || '—'} />
                    <NodeRow k="Agent" v={agentName || '—'} />
                  </FlowNode>

                  {/* Case node */}
                  <FlowNode
                    nodeKey="case"
                    title={`Case ${isIPD ? '(IPD)' : '(OPD)'}`}
                    tone="linear-gradient(135deg, #6366f1, #4f46e5)"
                    pos={caseP}
                    fallback={POS_DEFAULT.case}
                    highlighted={hoveredNode === 'case'}
                    onHeaderDown={onNodePointerDown}
                    onHover={setHoveredNode}
                  >
                    <NodeRow k="Case No" v={selectedCase.CaseNo ?? selectedCase.CaseId ?? '—'} />
                    <NodeRow k="Date" v={shortDate(selectedCase.CaseDate)} />
                    <NodeRow k="Tests" v={String(caseTests.length)} />
                    <NodeRow k="Gross" v={`₹${money(totalBilled)}`} />
                  </FlowNode>

                  {/* Test nodes */}
                  {caseTests.map((t, i) => {
                    const key = `test_${i}`
                    return (
                      <FlowNode
                        key={key}
                        nodeKey={key}
                        title="Lab Test"
                        tone="linear-gradient(135deg, #f59e0b, #d97706)"
                        pos={testP(i)}
                        fallback={{ x: 680, y: 60 + i * 150 }}
                        highlighted={hoveredNode === key}
                        onHeaderDown={onNodePointerDown}
                        onHover={setHoveredNode}
                        onOpen={() => {
                          void openTestModal(t)
                        }}
                      >
                        <NodeRow k="Test" v={t.TestName ?? `Test #${t.TestId}`} bold />
                        <NodeRow k="Rate" v={`₹${money(Number(t.Rate ?? 0))}`} />
                        <NodeRow k="Delivery" v={t.DeliveryDate ? shortDate(t.DeliveryDate) : '—'} />
                      </FlowNode>
                    )
                  })}

                  {/* Billing node */}
                  <FlowNode
                    nodeKey="billing"
                    title="Billing Summary"
                    tone="linear-gradient(135deg, #10b981, #059669)"
                    pos={billingP}
                    fallback={POS_DEFAULT.billing}
                    highlighted={hoveredNode === 'billing'}
                    onHeaderDown={onNodePointerDown}
                    onHover={setHoveredNode}
                  >
                    <NodeRow k="Gross" v={`₹${money(totalBilled)}`} />
                    <NodeRow k="Paid" v={`₹${money(totalPaid)}`} />
                    <NodeRow k="Due" v={`₹${money(remainingDue)}`} bold />
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${paidPercent}%` }} />
                    </div>
                    <p className="mt-1 text-right text-[10px] font-bold text-slate-400 tabular-nums">{paidPercent}% paid</p>
                  </FlowNode>

                  {/* Receipt nodes */}
                  {moneyReceipts.map((mr, i) => {
                    const key = `receipt_${i}`
                    return (
                      <FlowNode
                        key={key}
                        nodeKey={key}
                        title="Receipt"
                        tone="linear-gradient(135deg, #06b6d4, #0891b2)"
                        pos={receiptP(i)}
                        fallback={{ x: 1340, y: 130 + i * 120 }}
                        highlighted={hoveredNode === key}
                        onHeaderDown={onNodePointerDown}
                        onHover={setHoveredNode}
                        onOpen={() => {
                          setModalReceipt(mr)
                          setActiveModal('receipt')
                        }}
                      >
                        <NodeRow k="No" v={String(mr.ReceiptNo ?? mr.ReceiptId ?? '—')} bold />
                        <NodeRow k="Date" v={shortDate(mr.ReceiptDate)} />
                        <NodeRow k="Amount" v={`₹${money(Number(mr.Amount ?? 0))}`} />
                      </FlowNode>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-[20px] border-0 bg-white p-10 text-center shadow-sm">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500">
            <Network className="h-8 w-8" />
          </span>
          <h2 className="mt-4 text-sm font-black text-slate-800">No case selected</h2>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Search by name, phone or Case ID above — or open with{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">?caseId=…</code> — to
            visualise registration, lab tests, billing and receipts.
          </p>
        </div>
      )}

      {/* Detail modal */}
      {activeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setActiveModal(null)}
          />
          <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-slate-900 px-5 py-3.5 text-white">
              <h3 className="flex items-center gap-2 text-sm font-black">
                {activeModal === 'test' ? (
                  <>
                    <FlaskConical className="h-4 w-4 text-amber-300" /> Lab Test Parameters
                  </>
                ) : (
                  <>
                    <Receipt className="h-4 w-4 text-emerald-300" /> Receipt Transaction
                  </>
                )}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-white/70 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="theme-scroll max-h-[70vh] space-y-2 overflow-y-auto p-5">
              {activeModal === 'test' && modalTest && (
                <>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5">
                    <p className="text-[13px] font-black text-slate-800">
                      {modalTest.TestName ?? `Test #${modalTest.TestId}`}
                    </p>
                    <div className="mt-1 grid grid-cols-1 gap-0.5 text-[10.5px] font-semibold text-slate-500 sm:grid-cols-2">
                      <span>
                        Test Code: <b className="font-mono text-slate-800">{modalTest.TestId ?? '—'}</b>
                      </span>
                      <span>
                        Delivery:{' '}
                        <b className="text-slate-800">
                          {modalTest.DeliveryDate ? shortDate(modalTest.DeliveryDate) : 'Pending'}
                        </b>
                      </span>
                      <span>
                        Rate: <b className="text-slate-800">₹{money(Number(modalTest.Rate ?? 0))}</b>
                      </span>
                      <span>
                        Status:{' '}
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-black ${
                            String(modalTest.Delivery ?? '') === 'Y'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {String(modalTest.Delivery ?? '') === 'Y' ? 'Report Done' : 'Processing'}
                        </span>
                      </span>
                    </div>
                  </div>

                  <p className="pt-1 text-[10px] font-black tracking-wider text-slate-400 uppercase">
                    Parameter values (testproval)
                  </p>

                  {modalLoading ? (
                    <p className="flex items-center justify-center gap-2 py-6 text-[11.5px] font-semibold text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading properties…
                    </p>
                  ) : testProperties.length === 0 ? (
                    <p className="rounded-xl bg-sky-50 px-3 py-2 text-[11px] font-semibold text-sky-700">
                      No properties configured for this test.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-[520px] border-collapse text-[11.5px]">
                        <thead>
                          <tr className="bg-slate-800 text-left text-[9px] font-black tracking-wider text-white uppercase">
                            <th className="px-2 py-1.5">Property</th>
                            <th className="px-2 py-1.5">Current value</th>
                            <th className="px-2 py-1.5">
                              Previous value
                              {prevCaseInfo && (
                                <span className="block text-[8.5px] font-semibold normal-case text-slate-300">
                                  Case {prevCaseInfo.CaseNo} ({shortDate(prevCaseInfo.CaseDate)})
                                </span>
                              )}
                            </th>
                            <th className="px-2 py-1.5">UOM / Normal range</th>
                          </tr>
                        </thead>
                        <tbody>
                          {testProperties.map((prop) => {
                            const key = String(prop.TestPropertyId)
                            const val = testValues[key]
                            const prev = prevTestValues[key]
                            const { min, max } = normalRange(prop, selectedCase?.Sex, selectedCase?.Age)
                            const num = Number(val?.value)
                            const isAlert =
                              val?.alert === 'Y' ||
                              (val?.value !== '' &&
                                val?.value != null &&
                                Number.isFinite(num) &&
                                (num < min || num > max))
                            const numPrev = Number(prev?.value)
                            const isPrevAlert =
                              prev?.alert === 'Y' ||
                              (prev?.value !== '' &&
                                prev?.value != null &&
                                Number.isFinite(numPrev) &&
                                (numPrev < min || numPrev > max))
                            return (
                              <tr key={key} className="border-t border-slate-100">
                                <td className="px-2 py-1.5 font-bold text-slate-700">
                                  {prop.TestProperty ?? `#${prop.TestPropertyId}`}
                                </td>
                                <td
                                  className={`px-2 py-1.5 font-mono font-bold ${
                                    isAlert ? 'text-red-600' : 'text-sky-700'
                                  }`}
                                >
                                  {val?.value ? (
                                    val.value
                                  ) : (
                                    <span className="font-normal text-slate-400">Pending</span>
                                  )}
                                  {isAlert && <AlertTriangle className="ml-1 inline h-3 w-3" />}
                                </td>
                                <td
                                  className={`px-2 py-1.5 font-mono ${
                                    isPrevAlert ? 'text-red-600' : 'text-slate-500'
                                  }`}
                                >
                                  {prev?.value ? (
                                    <span className="font-bold">{prev.value}</span>
                                  ) : (
                                    <span className="text-slate-400">N/A</span>
                                  )}
                                  {isPrevAlert && <AlertTriangle className="ml-1 inline h-3 w-3" />}
                                </td>
                                <td className="px-2 py-1.5 text-slate-500">
                                  <span className="block">{prop.Uom || prop.Others || 'N/A'}</span>
                                  <span className="block text-[10px] text-slate-400">
                                    Range: {min} - {max}
                                  </span>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-600 transition hover:bg-slate-50"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null)
                        router.push('/caseWiseLab')
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-sky-800"
                    >
                      <FlaskConical className="h-3.5 w-3.5" /> Go to Lab Queries
                    </button>
                  </div>
                </>
              )}
              {activeModal === 'receipt' && modalReceipt && (
                <>
                  {(
                    [
                      ['Receipt', String(modalReceipt.ReceiptNo ?? modalReceipt.ReceiptId ?? '—')],
                      ['Date', shortDate(modalReceipt.ReceiptDate)],
                      ['Amount', `₹${money(Number(modalReceipt.Amount ?? 0))}`],
                      ['Discount', `₹${money(Number(modalReceipt.DiscAmt ?? 0))}`],
                      ['Bill Amount', modalReceipt.BillAmount != null ? `₹${money(Number(modalReceipt.BillAmount))}` : '—'],
                      ['Balance', modalReceipt.CBalAmt != null ? `₹${money(Number(modalReceipt.CBalAmt))}` : '—'],
                      ['Narration', modalReceipt.Narration != null ? String(modalReceipt.Narration) : '—'],
                    ] as [string, string][]
                  ).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                      <span className="font-bold text-slate-500">{k}</span>
                      <span className="max-w-[60%] text-right font-bold text-slate-800">{v}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function NodeRow({ k, v, bold = false }: { k: string; v: string; bold?: boolean }) {
  return (
    <span className="block">
      <span className="mb-0.5 block text-[10px] tracking-wide text-slate-400 uppercase">{k}</span>
      <span className={`mb-2 block truncate text-[13px] text-slate-800 ${bold ? 'font-black' : 'font-semibold'}`}>
        {v}
      </span>
    </span>
  )
}

function FlowNode({
  nodeKey,
  title,
  tone,
  pos,
  fallback,
  highlighted,
  onHeaderDown,
  onHover,
  onOpen,
  children,
}: {
  nodeKey: string
  title: string
  tone: string
  pos: { x: number; y: number }
  fallback: { x: number; y: number }
  highlighted: boolean
  onHeaderDown: (e: React.PointerEvent, key: string, fallback: { x: number; y: number }) => void
  onHover: (key: string | null) => void
  onOpen?: () => void
  children: React.ReactNode
}) {
  return (
    <div
      data-node={nodeKey}
      onMouseEnter={() => onHover(nodeKey)}
      onMouseLeave={() => onHover(null)}
      className={`cfx-node absolute w-[230px] rounded-[18px] border bg-white/90 shadow-[0_10px_32px_rgba(31,38,135,0.08)] backdrop-blur-xl transition-all duration-200 ${
        highlighted
          ? 'z-[6] scale-[1.03] border-indigo-500 shadow-[0_0_28px_rgba(99,102,241,0.35)]'
          : 'border-white/60 hover:scale-[1.02] hover:shadow-[0_14px_40px_rgba(31,38,135,0.14)]'
      }`}
      style={{ left: pos.x, top: pos.y }}
    >
      <div
        onPointerDown={(e) => onHeaderDown(e, nodeKey, fallback)}
        className="flex cursor-grab items-center justify-between rounded-t-[16px] px-3.5 py-2.5 text-[11.5px] font-bold tracking-wide text-white active:cursor-grabbing"
        style={{ background: tone }}
      >
        {title}
        {onOpen && (
          <button
            type="button"
            title="Open details"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onOpen()
            }}
            className="rounded-md bg-white/20 p-1 transition hover:bg-white/35 hover:scale-110"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className="p-3.5">{children}</div>
    </div>
  )
}

function FlowEdge({
  from,
  to,
}: {
  from: { x1: number; y1: number; cx: number; cy: number }
  to: { x1: number; y1: number; cx: number; cy: number }
}) {
  const x1 = from.cx + NODE_W / 2
  const y1 = from.cy
  const x2 = to.cx - NODE_W / 2
  const y2 = to.cy
  const mx = (x1 + x2) / 2
  return (
    <>
      <path
        d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
        fill="none"
        stroke="#a5b4fc"
        strokeOpacity={0.5}
        strokeWidth={3}
      />
      <path
        className="cfx-edge"
        d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
        fill="none"
        stroke="#6366f1"
        strokeOpacity={0.85}
        strokeWidth={1.6}
      />
    </>
  )
}

function TreeNode({
  icon,
  label,
  action,
  open,
  onToggle,
  children,
}: {
  icon: React.ReactNode
  label: string
  action?: React.ReactNode
  open: boolean
  onToggle: () => void
  children?: React.ReactNode
}) {
  return (
    <div className="py-0.5">
      <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50">
        <button type="button" onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {open ? <FolderOpen className="h-4 w-4 shrink-0 text-amber-500" /> : <Folder className="h-4 w-4 shrink-0 text-slate-400" />}
          <span className="shrink-0">{icon}</span>
          <span className="truncate text-xs font-bold text-slate-700">{label}</span>
        </button>
        {action}
      </div>
      {open && <div className="ml-4 border-l border-slate-200 pl-2">{children}</div>}
    </div>
  )
}

export default function CaseFlowExplorerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-400">
          Loading explorer…
        </div>
      }
    >
      <FlowExplorerInner />
    </Suspense>
  )
}
