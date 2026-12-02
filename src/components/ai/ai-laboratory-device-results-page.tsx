'use client'

import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  Eye,
  Filter,
  KeyRound,
  Link2,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Settings,
  TestTubes,
  TrendingUp,
  Trash2,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react'
import { AiHero } from './ai-ui'

type LabCategory =
  | 'hematology'
  | 'biochemistry'
  | 'immunology'
  | 'urinalysis'
  | 'coagulation'
  | 'bloodgas'
  | 'esr'
  | 'hba1c'
  | 'microbiology'
  | 'poc'
  | 'other'

type LabDevice = {
  id: string
  deviceCode: string
  name: string
  profileId: string
  manufacturer: string
  model: string
  serialNumber: string
  category: LabCategory
  location: string
  notes: string
  apiKey: string
  active: boolean
  connectionStatus: 'online' | 'offline' | 'error'
  lastSeenAt: string | null
  resultsToday: number
  totalResultsReceived: number
  createdAt: string
}

type ParameterFlag = 'normal' | 'low' | 'high' | 'critical-low' | 'critical-high'

type LabParameter = {
  parameterCode: string
  parameterName: string
  value: string
  unit: string
  normalRange: string
  flag: ParameterFlag
}

type MatchStatus = 'matched' | 'unmatched' | 'multiple' | 'manual'
type ResultStatus = 'pending' | 'approved' | 'applied' | 'rejected'

type IncomingLabResult = {
  id: string
  resultNumber: string
  sampleId: string
  deviceId: string
  deviceCode: string
  deviceName: string
  patientName: string
  patientId: string
  testName: string
  matchedTestNumber: string
  matchStatus: MatchStatus
  status: ResultStatus
  results: LabParameter[]
  hasCriticalValues: boolean
  receivedAt: string
  analyzedAt: string
  notes: string
  rejectionReason: string
}

type DeviceForm = {
  profileId: string
  deviceCode: string
  name: string
  manufacturer: string
  model: string
  serialNumber: string
  category: LabCategory
  location: string
  notes: string
}

type ApiKeyModal = { deviceName: string; apiKey: string; deviceCode: string } | null

const DEVICES_KEY = 'lords-lab-devices-v1'
const RESULTS_KEY = 'lords-lab-results-v1'

const categoryLabels: Record<LabCategory, string> = {
  hematology: 'Hematology',
  biochemistry: 'Chemistry',
  immunology: 'Immunoassay',
  urinalysis: 'Urinalysis',
  coagulation: 'Coagulation',
  bloodgas: 'Blood Gas',
  esr: 'ESR',
  hba1c: 'HbA1c',
  microbiology: 'Microbiology',
  poc: 'Point of Care',
  other: 'Other',
}

const categories = Object.keys(categoryLabels) as LabCategory[]

const deviceProfiles: Array<{ id: string; manufacturer: string; model: string; category: LabCategory }> = [
  { id: 'sysmex-xp-100', manufacturer: 'Sysmex', model: 'XP-100', category: 'hematology' },
  { id: 'sysmex-xn-series', manufacturer: 'Sysmex', model: 'XN-Series (XN-1000, XN-2000, XN-3000)', category: 'hematology' },
  { id: 'sysmex-xs-series', manufacturer: 'Sysmex', model: 'XS-Series (XS-500i, XS-800i, XS-1000i)', category: 'hematology' },
  { id: 'sysmex-kx-21n', manufacturer: 'Sysmex', model: 'KX-21N', category: 'hematology' },
  { id: 'sysmex-xt-series', manufacturer: 'Sysmex', model: 'XT-Series (XT-1800i, XT-2000i)', category: 'hematology' },
  { id: 'mythic-22-al', manufacturer: 'Orphée / C2 Diagnostics', model: 'Mythic 22 AL', category: 'hematology' },
  { id: 'mythic-18', manufacturer: 'Orphée / C2 Diagnostics', model: 'Mythic 18', category: 'hematology' },
  { id: 'mythic-22', manufacturer: 'Orphée / C2 Diagnostics', model: 'Mythic 22', category: 'hematology' },
  { id: 'mindray-bc-20', manufacturer: 'Mindray', model: 'BC-20', category: 'hematology' },
  { id: 'mindray-bc-30s', manufacturer: 'Mindray', model: 'BC-30s', category: 'hematology' },
  { id: 'mindray-bc-5000', manufacturer: 'Mindray', model: 'BC-5000', category: 'hematology' },
  { id: 'mindray-bc-5800', manufacturer: 'Mindray', model: 'BC-5800', category: 'hematology' },
  { id: 'mindray-bc-6800', manufacturer: 'Mindray', model: 'BC-6800', category: 'hematology' },
  { id: 'beckman-dxh-500', manufacturer: 'Beckman Coulter', model: 'DxH 500', category: 'hematology' },
  { id: 'beckman-dxh-800', manufacturer: 'Beckman Coulter', model: 'DxH 800', category: 'hematology' },
  { id: 'beckman-act-5diff', manufacturer: 'Beckman Coulter', model: 'Ac·T 5diff', category: 'hematology' },
  { id: 'beckman-lh-750', manufacturer: 'Beckman Coulter', model: 'LH 750', category: 'hematology' },
  { id: 'horiba-yumizen-h500', manufacturer: 'Horiba', model: 'Yumizen H500', category: 'hematology' },
  { id: 'horiba-pentra-60', manufacturer: 'Horiba', model: 'Pentra 60', category: 'hematology' },
  { id: 'horiba-pentra-es60', manufacturer: 'Horiba', model: 'Pentra ES 60', category: 'hematology' },
  { id: 'abbott-celldyn-ruby', manufacturer: 'Abbott', model: 'CELL-DYN Ruby', category: 'hematology' },
  { id: 'abbott-celldyn-emerald', manufacturer: 'Abbott', model: 'CELL-DYN Emerald', category: 'hematology' },
  { id: 'diatron-abacus-5', manufacturer: 'Diatron', model: 'Abacus 5', category: 'hematology' },
  { id: 'erba-h360', manufacturer: 'ERBA / Transasia', model: 'H360', category: 'hematology' },
  { id: 'erba-h560', manufacturer: 'ERBA / Transasia', model: 'H560', category: 'hematology' },
  { id: 'rayto-rt7600', manufacturer: 'Rayto', model: 'RT-7600', category: 'hematology' },
  { id: 'drew-hemavet-950', manufacturer: 'Drew Scientific', model: 'Hemavet 950', category: 'hematology' },
  { id: 'siemens-dimension-exl-200', manufacturer: 'Siemens', model: 'Dimension EXL 200', category: 'biochemistry' },
  { id: 'siemens-atellica-ch', manufacturer: 'Siemens', model: 'Atellica CH', category: 'biochemistry' },
  { id: 'siemens-advia-1800', manufacturer: 'Siemens', model: 'ADVIA 1800', category: 'biochemistry' },
  { id: 'roche-cobas-c111', manufacturer: 'Roche', model: 'Cobas c111', category: 'biochemistry' },
  { id: 'roche-cobas-c311', manufacturer: 'Roche', model: 'Cobas c311', category: 'biochemistry' },
  { id: 'roche-cobas-c501', manufacturer: 'Roche', model: 'Cobas c501', category: 'biochemistry' },
  { id: 'beckman-au480', manufacturer: 'Beckman Coulter', model: 'AU480', category: 'biochemistry' },
  { id: 'beckman-au680', manufacturer: 'Beckman Coulter', model: 'AU680', category: 'biochemistry' },
  { id: 'abbott-alinity-c', manufacturer: 'Abbott', model: 'Alinity c', category: 'biochemistry' },
  { id: 'abbott-architect-c4000', manufacturer: 'Abbott', model: 'Architect c4000', category: 'biochemistry' },
  { id: 'mindray-bs-230', manufacturer: 'Mindray', model: 'BS-230', category: 'biochemistry' },
  { id: 'mindray-bs-480', manufacturer: 'Mindray', model: 'BS-480', category: 'biochemistry' },
  { id: 'mindray-bs-800', manufacturer: 'Mindray', model: 'BS-800', category: 'biochemistry' },
  { id: 'erba-xl-200', manufacturer: 'ERBA / Transasia', model: 'XL-200', category: 'biochemistry' },
  { id: 'dirui-cs-600', manufacturer: 'Dirui', model: 'CS-600', category: 'biochemistry' },
  { id: 'sysmex-cs-1600', manufacturer: 'Sysmex', model: 'CS-1600', category: 'coagulation' },
  { id: 'sysmex-cs-5100', manufacturer: 'Sysmex', model: 'CS-5100', category: 'coagulation' },
  { id: 'sysmex-ca-660', manufacturer: 'Sysmex', model: 'CA-660', category: 'coagulation' },
  { id: 'stago-sta-compact', manufacturer: 'Stago', model: 'STA Compact', category: 'coagulation' },
  { id: 'stago-sta-compact-max', manufacturer: 'Stago', model: 'STA Compact Max', category: 'coagulation' },
  { id: 'siemens-bcs-xp', manufacturer: 'Siemens', model: 'BCS XP', category: 'coagulation' },
  { id: 'werfen-acl-top-550', manufacturer: 'IL Werfen', model: 'ACL TOP 550', category: 'coagulation' },
  { id: 'radiometer-abl90', manufacturer: 'Radiometer', model: 'ABL90 FLEX', category: 'bloodgas' },
  { id: 'radiometer-abl800', manufacturer: 'Radiometer', model: 'ABL800 FLEX', category: 'bloodgas' },
  { id: 'siemens-rapidpoint-500', manufacturer: 'Siemens', model: 'RAPIDPoint 500', category: 'bloodgas' },
  { id: 'abbott-istat', manufacturer: 'Abbott', model: 'i-STAT', category: 'bloodgas' },
  { id: 'werfen-gem-premier-5000', manufacturer: 'IL Werfen', model: 'GEM Premier 5000', category: 'bloodgas' },
  { id: 'sysmex-uc-3500', manufacturer: 'Sysmex', model: 'UC-3500', category: 'urinalysis' },
  { id: 'sysmex-uf-5000', manufacturer: 'Sysmex', model: 'UF-5000', category: 'urinalysis' },
  { id: 'roche-cobas-u601', manufacturer: 'Roche', model: 'Cobas u601', category: 'urinalysis' },
  { id: 'siemens-clinitek-novus', manufacturer: 'Siemens', model: 'CLINITEK Novus', category: 'urinalysis' },
  { id: 'arkray-aution-max', manufacturer: 'Arkray', model: 'AUTION MAX AX-4030', category: 'urinalysis' },
  { id: 'roche-cobas-e411', manufacturer: 'Roche', model: 'Cobas e411', category: 'immunology' },
  { id: 'roche-cobas-e601', manufacturer: 'Roche', model: 'Cobas e601', category: 'immunology' },
  { id: 'abbott-alinity-i', manufacturer: 'Abbott', model: 'Alinity i', category: 'immunology' },
  { id: 'siemens-atellica-im', manufacturer: 'Siemens', model: 'Atellica IM', category: 'immunology' },
  { id: 'alifax-test1', manufacturer: 'Alifax', model: 'Test 1', category: 'esr' },
  { id: 'alcor-ised', manufacturer: 'Alcor Scientific', model: 'iSED', category: 'esr' },
  { id: 'biorad-d10', manufacturer: 'Bio-Rad', model: 'D-10', category: 'hba1c' },
  { id: 'tosoh-g8', manufacturer: 'Tosoh', model: 'G8', category: 'hba1c' },
  { id: 'siemens-dca-vantage', manufacturer: 'Siemens', model: 'DCA Vantage', category: 'hba1c' },
]

const emptyForm: DeviceForm = {
  profileId: '',
  deviceCode: '',
  name: '',
  manufacturer: '',
  model: '',
  serialNumber: '',
  category: 'hematology',
  location: '',
  notes: '',
}

const inputClass =
  'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-100'

const categoryBadge: Record<string, string> = {
  hematology: 'bg-rose-100 text-rose-800',
  biochemistry: 'bg-blue-100 text-blue-800',
  immunology: 'bg-violet-100 text-violet-800',
  urinalysis: 'bg-amber-100 text-amber-800',
  coagulation: 'bg-orange-100 text-orange-800',
  bloodgas: 'bg-cyan-100 text-cyan-800',
  esr: 'bg-pink-100 text-pink-800',
  hba1c: 'bg-purple-100 text-purple-800',
  microbiology: 'bg-emerald-100 text-emerald-800',
  poc: 'bg-teal-100 text-teal-800',
  other: 'bg-slate-100 text-slate-700',
}

const matchBadge: Record<MatchStatus, string> = {
  matched: 'bg-emerald-100 text-emerald-800',
  unmatched: 'bg-slate-100 text-slate-700',
  multiple: 'bg-amber-100 text-amber-800',
  manual: 'bg-violet-100 text-violet-800',
}

const resultStatusBadge: Record<ResultStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-blue-100 text-blue-800',
  applied: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-rose-100 text-rose-800',
}

const flagBadge: Record<ParameterFlag, string> = {
  normal: 'bg-slate-100 text-slate-600',
  low: 'bg-amber-100 text-amber-800',
  high: 'bg-amber-100 text-amber-800',
  'critical-low': 'bg-rose-100 text-rose-800',
  'critical-high': 'bg-rose-100 text-rose-800',
}

function loadDevices(): LabDevice[] {
  try {
    const raw = window.localStorage.getItem(DEVICES_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as LabDevice[]) : []
  } catch {
    return []
  }
}

function loadResults(): IncomingLabResult[] {
  try {
    const raw = window.localStorage.getItem(RESULTS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as IncomingLabResult[]) : []
  } catch {
    return []
  }
}

function generateApiKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return `lab_${Array.from(bytes).map((byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

function relativeTime(value: string | null): string {
  if (!value) return 'Never'
  const diff = Date.now() - new Date(value).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function sameDay(value: string): boolean {
  const date = new Date(value)
  const now = new Date()
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()
}

function simulatedParameters(category: LabCategory): LabParameter[] {
  if (category === 'biochemistry') {
    return [
      { parameterCode: 'GLU', parameterName: 'Glucose (fasting)', value: '168', unit: 'mg/dL', normalRange: '70–100', flag: 'high' },
      { parameterCode: 'CREA', parameterName: 'Creatinine', value: '1.1', unit: 'mg/dL', normalRange: '0.6–1.2', flag: 'normal' },
      { parameterCode: 'K', parameterName: 'Potassium', value: '6.8', unit: 'mmol/L', normalRange: '3.5–5.1', flag: 'critical-high' },
    ]
  }
  if (category === 'immunology') {
    return [
      { parameterCode: 'TSH', parameterName: 'TSH', value: '7.8', unit: 'µIU/mL', normalRange: '0.4–4.0', flag: 'high' },
      { parameterCode: 'FT4', parameterName: 'Free T4', value: '0.9', unit: 'ng/dL', normalRange: '0.8–1.8', flag: 'normal' },
      { parameterCode: 'CRP', parameterName: 'CRP', value: '18', unit: 'mg/L', normalRange: '<5', flag: 'high' },
    ]
  }
  if (category === 'coagulation') {
    return [
      { parameterCode: 'PT', parameterName: 'Prothrombin time', value: '18.2', unit: 's', normalRange: '11–13.5', flag: 'high' },
      { parameterCode: 'INR', parameterName: 'INR', value: '5.4', unit: '', normalRange: '0.8–1.2', flag: 'critical-high' },
      { parameterCode: 'APTT', parameterName: 'APTT', value: '34', unit: 's', normalRange: '25–35', flag: 'normal' },
    ]
  }
  if (category === 'bloodgas') {
    return [
      { parameterCode: 'pH', parameterName: 'pH', value: '7.19', unit: '', normalRange: '7.35–7.45', flag: 'low' },
      { parameterCode: 'pCO2', parameterName: 'pCO₂', value: '58', unit: 'mmHg', normalRange: '35–45', flag: 'high' },
      { parameterCode: 'pO2', parameterName: 'pO₂', value: '48', unit: 'mmHg', normalRange: '80–100', flag: 'critical-low' },
    ]
  }
  if (category === 'urinalysis') {
    return [
      { parameterCode: 'PRO', parameterName: 'Protein', value: '2+', unit: '', normalRange: 'Negative', flag: 'high' },
      { parameterCode: 'GLU', parameterName: 'Glucose', value: 'Negative', unit: '', normalRange: 'Negative', flag: 'normal' },
      { parameterCode: 'RBC', parameterName: 'RBC', value: '12', unit: '/HPF', normalRange: '0–2', flag: 'high' },
    ]
  }
  if (category === 'hba1c') {
    return [
      { parameterCode: 'HBA1C', parameterName: 'HbA1c', value: '8.9', unit: '%', normalRange: '4.0–5.6', flag: 'high' },
      { parameterCode: 'EAG', parameterName: 'Estimated average glucose', value: '207', unit: 'mg/dL', normalRange: '70–126', flag: 'high' },
    ]
  }
  return [
    { parameterCode: 'HGB', parameterName: 'Hemoglobin', value: '10.8', unit: 'g/dL', normalRange: '12.0–16.0', flag: 'low' },
    { parameterCode: 'WBC', parameterName: 'WBC', value: '13.2', unit: '×10⁹/L', normalRange: '4.0–11.0', flag: 'high' },
    { parameterCode: 'PLT', parameterName: 'Platelets', value: '42', unit: '×10⁹/L', normalRange: '150–450', flag: 'critical-low' },
  ]
}

export default function AiLaboratoryDeviceResultsPage() {
  const [tab, setTab] = useState<'devices' | 'incoming'>('devices')
  const [devices, setDevices] = useState<LabDevice[]>([])
  const [results, setResults] = useState<IncomingLabResult[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [deviceSearch, setDeviceSearch] = useState('')
  const [deviceCategory, setDeviceCategory] = useState('all')
  const [deviceStatus, setDeviceStatus] = useState('all')
  const [resultSearch, setResultSearch] = useState('')
  const [resultStatus, setResultStatus] = useState('all')
  const [resultMatch, setResultMatch] = useState('all')
  const [criticalOnly, setCriticalOnly] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState<DeviceForm>(emptyForm)
  const [apiModal, setApiModal] = useState<ApiKeyModal>(null)
  const [detail, setDetail] = useState<IncomingLabResult | null>(null)
  const [copied, setCopied] = useState('')
  const [toast, setToast] = useState('')
  const [lastUpdated, setLastUpdated] = useState(new Date())

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDevices(loadDevices())
    setResults(loadResults())
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!autoRefresh || !hydrated) return
    const timer = window.setInterval(() => {
      setDevices(loadDevices())
      setResults(loadResults())
      setLastUpdated(new Date())
    }, 10000)
    return () => window.clearInterval(timer)
  }, [autoRefresh, hydrated])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const persistDevices = (next: LabDevice[]) => {
    setDevices(next)
    try {
      window.localStorage.setItem(DEVICES_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }

  const persistResults = (next: IncomingLabResult[]) => {
    setResults(next)
    try {
      window.localStorage.setItem(RESULTS_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(label)
      setToast(`${label} copied.`)
      window.setTimeout(() => setCopied(''), 1800)
    } catch {
      setToast('Could not copy. Select the text manually.')
    }
  }

  const deviceStats = useMemo(() => {
    const total = devices.length
    const active = devices.filter((device) => device.active).length
    const online = devices.filter((device) => device.active && device.connectionStatus === 'online').length
    return { total, active, online, offline: total - online }
  }, [devices])

  const resultStats = useMemo(() => {
    const today = results.filter((result) => sameDay(result.receivedAt))
    return {
      totalToday: today.length,
      pending: results.filter((result) => result.status === 'pending').length,
      critical: results.filter((result) => result.hasCriticalValues && result.status === 'pending').length,
      matched: results.filter((result) => result.matchStatus === 'matched' || result.matchStatus === 'manual').length,
      unmatched: results.filter((result) => result.matchStatus === 'unmatched' || result.matchStatus === 'multiple').length,
    }
  }, [results])

  const filteredDevices = devices.filter((device) => {
    const query = deviceSearch.trim().toLowerCase()
    const matchesQuery =
      !query ||
      [device.name, device.deviceCode, device.manufacturer, device.model, device.location]
        .join(' ')
        .toLowerCase()
        .includes(query)
    const matchesCategory = deviceCategory === 'all' || device.category === deviceCategory
    const matchesStatus = deviceStatus === 'all' || (deviceStatus === 'active' ? device.active : !device.active)
    return matchesQuery && matchesCategory && matchesStatus
  })

  const filteredResults = results.filter((result) => {
    const query = resultSearch.trim().toLowerCase()
    const matchesQuery =
      !query ||
      [result.resultNumber, result.sampleId, result.deviceCode, result.deviceName, result.patientName, result.testName]
        .join(' ')
        .toLowerCase()
        .includes(query)
    const matchesStatus = resultStatus === 'all' || result.status === resultStatus
    const matchesMatch = resultMatch === 'all' || result.matchStatus === resultMatch
    const matchesCritical = !criticalOnly || result.hasCriticalValues
    return matchesQuery && matchesStatus && matchesMatch && matchesCritical
  })

  const openAddDevice = () => {
    setForm(emptyForm)
    setShowAdd(true)
  }

  const chooseProfile = (profileId: string) => {
    const profile = deviceProfiles.find((item) => item.id === profileId)
    if (!profile) {
      setForm((current) => ({ ...current, profileId }))
      return
    }
    setForm((current) => ({
      ...current,
      profileId,
      manufacturer: profile.manufacturer,
      model: profile.model,
      category: profile.category,
      name: `${profile.manufacturer} ${profile.model}`,
    }))
  }

  const addDevice = (event: FormEvent) => {
    event.preventDefault()
    if (!form.deviceCode.trim() || !form.name.trim() || !form.profileId) return
    const now = new Date().toISOString()
    const device: LabDevice = {
      id: `lab-dev-${Date.now()}`,
      deviceCode: form.deviceCode.trim().toUpperCase(),
      name: form.name.trim(),
      profileId: form.profileId,
      manufacturer: form.manufacturer.trim(),
      model: form.model.trim(),
      serialNumber: form.serialNumber.trim(),
      category: form.category,
      location: form.location.trim(),
      notes: form.notes.trim(),
      apiKey: generateApiKey(),
      active: true,
      connectionStatus: 'online',
      lastSeenAt: now,
      resultsToday: 0,
      totalResultsReceived: 0,
      createdAt: now,
    }
    persistDevices([device, ...devices])
    setShowAdd(false)
    setForm(emptyForm)
    setApiModal({ deviceName: device.name, apiKey: device.apiKey, deviceCode: device.deviceCode })
  }

  const seedDevices = () => {
    const now = new Date().toISOString()
    const samples: LabDevice[] = deviceProfiles.slice(0, 4).map((profile, index) => ({
      id: `lab-seed-${Date.now()}-${index}`,
      deviceCode: `${profile.category.slice(0, 3).toUpperCase()}-${String(index + 1).padStart(3, '0')}`,
      name: `${profile.manufacturer} ${profile.model}`,
      profileId: profile.id,
      manufacturer: profile.manufacturer,
      model: profile.model,
      serialNumber: `SN-${Date.now().toString().slice(-6)}-${index}`,
      category: profile.category,
      location: index % 2 === 0 ? 'Main Laboratory' : 'Sample Processing Room',
      notes: 'Loaded from the pre-configured lab catalogue.',
      apiKey: generateApiKey(),
      active: true,
      connectionStatus: 'online',
      lastSeenAt: now,
      resultsToday: 0,
      totalResultsReceived: 0,
      createdAt: now,
    }))
    persistDevices([...samples, ...devices])
    setToast('Sample lab devices loaded.')
  }

  const testConnection = (device: LabDevice) => {
    persistDevices(
      devices.map((item) =>
        item.id === device.id
          ? { ...item, connectionStatus: 'online', lastSeenAt: new Date().toISOString(), active: true }
          : item
      )
    )
    setToast(`${device.name} connection is online.`)
  }

  const regenerateKey = (device: LabDevice) => {
    if (!window.confirm('Regenerate the API key? The old key will stop working immediately.')) return
    const apiKey = generateApiKey()
    persistDevices(devices.map((item) => (item.id === device.id ? { ...item, apiKey, connectionStatus: 'online', lastSeenAt: new Date().toISOString() } : item)))
    setApiModal({ deviceName: device.name, apiKey, deviceCode: device.deviceCode })
  }

  const toggleDevice = (device: LabDevice) => {
    persistDevices(
      devices.map((item) =>
        item.id === device.id
          ? { ...item, active: !item.active, connectionStatus: !item.active ? 'online' : 'offline', lastSeenAt: !item.active ? new Date().toISOString() : item.lastSeenAt }
          : item
      )
    )
  }

  const deleteDevice = (device: LabDevice) => {
    if (!window.confirm('Delete this device? This action cannot be undone.')) return
    persistDevices(devices.filter((item) => item.id !== device.id))
    setToast(`${device.name} deleted.`)
  }

  const simulateIncoming = () => {
    const device = devices.find((item) => item.active) ?? devices[0]
    const now = new Date().toISOString()
    const stamp = Date.now().toString().slice(-6)
    const parameters = simulatedParameters(device?.category ?? 'hematology')
    const hasCritical = parameters.some((parameter) => parameter.flag.startsWith('critical'))
    if (device) {
      persistDevices(
        devices.map((item) =>
          item.id === device.id
            ? {
                ...item,
                resultsToday: item.resultsToday + 1,
                totalResultsReceived: item.totalResultsReceived + 1,
                lastSeenAt: now,
                connectionStatus: 'online',
              }
            : item
        )
      )
    }
    const result: IncomingLabResult = {
      id: `lab-result-${Date.now()}`,
      resultNumber: `LAB-${stamp}`,
      sampleId: `S-${stamp}`,
      deviceId: device?.id ?? 'unassigned',
      deviceCode: device?.deviceCode ?? 'UNASSIGNED',
      deviceName: device?.name ?? 'Unassigned analyzer',
      patientName: 'Test Patient',
      patientId: 'DEMO-LAB-001',
      testName: `${categoryLabels[device?.category ?? 'hematology']} test`,
      matchedTestNumber: '',
      matchStatus: 'unmatched',
      status: 'pending',
      results: parameters,
      hasCriticalValues: hasCritical,
      receivedAt: now,
      analyzedAt: now,
      notes: 'Simulated incoming result for workflow testing.',
      rejectionReason: '',
    }
    persistResults([result, ...results])
    setTab('incoming')
    setToast('Simulated incoming lab result added to the queue.')
  }

  const matchResult = (result: IncomingLabResult) => {
    const testNumber = window.prompt('Enter the lab test number to match this result:')
    if (!testNumber?.trim()) return
    persistResults(
      results.map((item) => (item.id === result.id ? { ...item, matchStatus: 'manual', matchedTestNumber: testNumber.trim() } : item))
    )
    setDetail((current) => (current && current.id === result.id ? { ...current, matchStatus: 'manual', matchedTestNumber: testNumber.trim() } : current))
    setToast('Result matched to the selected lab test.')
  }

  const approve = (result: IncomingLabResult) => {
    if (result.matchStatus !== 'matched' && result.matchStatus !== 'manual') {
      setToast('Match this result to a lab test first.')
      return
    }
    persistResults(results.map((item) => (item.id === result.id ? { ...item, status: 'applied' } : item)))
    setDetail(null)
    setToast('Results approved and applied to the lab test.')
  }

  const reject = (result: IncomingLabResult) => {
    const reason = window.prompt('Enter rejection reason:')
    if (!reason?.trim()) {
      setToast('A rejection reason is required.')
      return
    }
    persistResults(results.map((item) => (item.id === result.id ? { ...item, status: 'rejected', rejectionReason: reason.trim() } : item)))
    setDetail(null)
    setToast('Result rejected.')
  }

  const printResult = (result: IncomingLabResult) => {
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(`<!doctype html><html><head><title>Lab Result ${result.resultNumber}</title><style>
      body{font-family:Segoe UI,Arial,sans-serif;color:#0f172a;margin:24px;font-size:12px;line-height:1.5}
      h1{font-size:18px;margin:0;color:#0f766e}h2{font-size:11px;color:#64748b;margin:2px 0 16px}
      table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left}
      th{background:#f1f5f9;font-size:10px;text-transform:uppercase}.critical{color:#be123c;font-weight:700}
      .foot{margin-top:20px;border-top:1px solid #e2e8f0;padding-top:6px;color:#64748b;font-size:10px}
    </style></head><body>
      <h1>Laboratory Result</h1><h2>${result.resultNumber} · ${result.sampleId} · ${new Date(result.receivedAt).toLocaleString('en-IN')}</h2>
      <p><strong>Patient:</strong> ${result.patientName} (${result.patientId})<br/><strong>Device:</strong> ${result.deviceName} (${result.deviceCode})<br/><strong>Test:</strong> ${result.testName}</p>
      <table><thead><tr><th>Parameter</th><th>Value</th><th>Unit</th><th>Normal Range</th><th>Flag</th></tr></thead><tbody>
      ${result.results.map((parameter) => `<tr class="${parameter.flag.startsWith('critical') ? 'critical' : ''}"><td>${parameter.parameterName} (${parameter.parameterCode})</td><td>${parameter.value}</td><td>${parameter.unit}</td><td>${parameter.normalRange}</td><td>${parameter.flag}</td></tr>`).join('')}
      </tbody></table>
      <div class="foot">Device result review draft. Confirm values with the laboratory information system.</div>
      <script>window.onload=()=>window.print()</script></body></html>`)
    win.document.close()
  }

  const setupEndpoint = typeof window === 'undefined' ? '/api/lab/device-results' : `${window.location.origin}/api/lab/device-results`

  return (
    <div className="space-y-4">
      <style>{`
        .lab-popup-scroll{scrollbar-width:thin;scrollbar-color:#0d9488 #f0fdfa}
        .lab-popup-scroll::-webkit-scrollbar{width:9px;height:9px}
        .lab-popup-scroll::-webkit-scrollbar-track{background:#f0fdfa;border-radius:999px}
        .lab-popup-scroll::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#14b8a6,#0d9488);border-radius:999px;border:2px solid #f0fdfa}
        .lab-popup-emerald{scrollbar-width:thin;scrollbar-color:#10b981 #ecfdf5}
        .lab-popup-emerald::-webkit-scrollbar{width:9px;height:9px}
        .lab-popup-emerald::-webkit-scrollbar-track{background:#ecfdf5;border-radius:999px}
        .lab-popup-emerald::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#10b981,#0d9488);border-radius:999px;border:2px solid #ecfdf5}
        .lab-popup-indigo{scrollbar-width:thin;scrollbar-color:#4f46e5 #eef2ff}
        .lab-popup-indigo::-webkit-scrollbar{width:9px;height:9px}
        .lab-popup-indigo::-webkit-scrollbar-track{background:#eef2ff;border-radius:999px}
        .lab-popup-indigo::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#6366f1,#4f46e5);border-radius:999px;border:2px solid #eef2ff}
      `}</style>
      {toast ? (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">
          <CheckCircle2 className="h-4 w-4" /> {toast}
        </div>
      ) : null}

      <AiHero
        icon={TestTubes}
        title="Laboratory Device & Results"
        subtitle="Connect laboratory analyzers, manage device API keys and review incoming results with critical-value alerts."
        tone="from-teal-950 via-emerald-950 to-slate-950"
        badges={['Lab analyzers', 'API connections', 'Critical results']}
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={openAddDevice} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-teal-800 shadow"><Plus className="h-3.5 w-3.5" /> Add Device</button>
            <button type="button" onClick={simulateIncoming} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20"><FlaskIcon /> Simulate Result</button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        {[
          { key: 'devices', label: 'Devices', icon: Cpu, count: devices.length },
          { key: 'incoming', label: 'Incoming Results', icon: TestTubes, count: resultStats.pending },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button key={item.key} type="button" onClick={() => setTab(item.key as typeof tab)} className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-black transition ${tab === item.key ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
              <Icon className="h-3.5 w-3.5" /> {item.label}
              <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${tab === item.key ? 'bg-white/20' : 'bg-white'}`}>{item.count}</span>
            </button>
          )
        })}
      </div>

      {tab === 'devices' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { label: 'Total Devices', value: deviceStats.total, icon: Cpu, color: 'text-slate-500', bg: 'bg-slate-100' },
              { label: 'Online', value: deviceStats.online, icon: Wifi, color: 'text-emerald-600', bg: 'bg-emerald-100' },
              { label: 'Offline', value: deviceStats.offline, icon: WifiOff, color: 'text-slate-500', bg: 'bg-slate-100' },
              { label: 'Active', value: deviceStats.active, icon: Activity, color: 'text-teal-600', bg: 'bg-teal-100' },
            ].map((card) => {
              const Icon = card.icon
              return (
                <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex items-center gap-2">
                    <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${card.bg}`}><Icon className={`h-4 w-4 ${card.color}`} /></span>
                    <div><p className="text-xl font-black text-slate-900">{card.value}</p><p className="text-[10px] text-slate-500">{card.label}</p></div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={deviceSearch} onChange={(event) => setDeviceSearch(event.target.value)} placeholder="Search devices…" className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100" />
              </div>
              <select value={deviceCategory} onChange={(event) => setDeviceCategory(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs">
                <option value="all">All Categories</option>
                {categories.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}
              </select>
              <select value={deviceStatus} onChange={(event) => setDeviceStatus(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs">
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <button type="button" onClick={() => { setDeviceSearch(''); setDeviceCategory('all'); setDeviceStatus('all') }} className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-100 px-3 text-xs font-bold text-slate-600 hover:bg-slate-200"><Filter className="h-4 w-4" /></button>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {!hydrated ? (
              <div className="p-8 text-center"><RefreshCw className="mx-auto h-7 w-7 animate-spin text-slate-400" /><p className="mt-2 text-xs text-slate-500">Loading devices…</p></div>
            ) : filteredDevices.length === 0 ? (
              <div className="p-10 text-center">
                <Cpu className="mx-auto h-12 w-12 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-800">No lab devices found</p>
                <p className="mt-1 text-xs text-slate-500">Add your first analyzer to generate an API connection.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={openAddDevice} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-bold text-white">Add Device</button>
                  <button type="button" onClick={seedDevices} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600">Load Sample Devices</button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5 font-black">Device</th>
                      <th className="px-3 py-2.5 font-black">Category</th>
                      <th className="px-3 py-2.5 font-black">Status</th>
                      <th className="px-3 py-2.5 font-black">Last Seen</th>
                      <th className="px-3 py-2.5 font-black">Results</th>
                      <th className="px-3 py-2.5 text-right font-black">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDevices.map((device) => (
                      <tr key={device.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-600"><Cpu className="h-4 w-4" /></span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900">{device.name}</p>
                              <p className="text-[10px] text-slate-500">{device.deviceCode} · {device.manufacturer} {device.model}</p>
                              {device.location ? <p className="text-[10px] text-slate-400">{device.location}</p> : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${categoryBadge[device.category] ?? 'bg-slate-100 text-slate-700'}`}>{categoryLabels[device.category]}</span></td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                            {device.connectionStatus === 'online' ? <Wifi className="h-3.5 w-3.5 text-emerald-500" /> : device.connectionStatus === 'error' ? <AlertTriangle className="h-3.5 w-3.5 text-rose-500" /> : <WifiOff className="h-3.5 w-3.5 text-slate-400" />}
                            <span className={`text-[10px] font-bold ${device.active ? 'text-slate-700' : 'text-slate-400'}`}>{device.connectionStatus}</span>
                            {!device.active ? <span className="text-[9px] font-bold text-rose-500">(Disabled)</span> : null}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{relativeTime(device.lastSeenAt)}</td>
                        <td className="px-3 py-2.5"><p className="font-bold text-slate-800">{device.resultsToday} today</p><p className="text-[10px] text-slate-500">{device.totalResultsReceived} total</p></td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1">
                            <button type="button" onClick={() => setApiModal({ deviceName: device.name, apiKey: device.apiKey, deviceCode: device.deviceCode })} className="rounded p-1 text-slate-400 hover:bg-teal-50 hover:text-teal-600" title="API connection"><KeyRound className="h-4 w-4" /></button>
                            <button type="button" onClick={() => testConnection(device)} className="rounded p-1 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600" title="Test connection"><Activity className="h-4 w-4" /></button>
                            <button type="button" onClick={() => regenerateKey(device)} className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600" title="Regenerate API key"><RefreshCw className="h-4 w-4" /></button>
                            <button type="button" onClick={() => toggleDevice(device)} className="rounded p-1 text-slate-400 hover:bg-amber-50 hover:text-amber-600" title={device.active ? 'Disable device' : 'Enable device'}><Settings className="h-4 w-4" /></button>
                            <button type="button" onClick={() => deleteDevice(device)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Delete device"><Trash2 className="h-4 w-4" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'incoming' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              { label: 'Total Today', value: resultStats.totalToday, icon: TrendingUp, color: 'text-blue-600', bg: 'bg-blue-100' },
              { label: 'Pending Review', value: resultStats.pending, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-100' },
              { label: 'Critical Values', value: resultStats.critical, icon: AlertTriangle, color: 'text-rose-600', bg: 'bg-rose-100' },
              { label: 'Matched', value: resultStats.matched, icon: Link2, color: 'text-emerald-600', bg: 'bg-emerald-100' },
              { label: 'Unmatched', value: resultStats.unmatched, icon: XCircle, color: 'text-orange-600', bg: 'bg-orange-100' },
            ].map((card) => {
              const Icon = card.icon
              return (
                <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex items-center gap-2">
                    <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${card.bg}`}><Icon className={`h-4 w-4 ${card.color}`} /></span>
                    <div><p className="text-xl font-black text-slate-900">{card.value}</p><p className="text-[10px] text-slate-500">{card.label}</p></div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={resultSearch} onChange={(event) => setResultSearch(event.target.value)} placeholder="Search by result #, sample ID, patient or device…" className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100" />
              </div>
              <select value={resultStatus} onChange={(event) => setResultStatus(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs">
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="applied">Applied</option>
                <option value="rejected">Rejected</option>
              </select>
              <select value={resultMatch} onChange={(event) => setResultMatch(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs">
                <option value="all">All Matches</option>
                <option value="matched">Matched</option>
                <option value="unmatched">Unmatched</option>
                <option value="multiple">Multiple</option>
                <option value="manual">Manual</option>
              </select>
              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600">
                <input type="checkbox" checked={criticalOnly} onChange={(event) => setCriticalOnly(event.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600" /> Critical only
              </label>
              <button type="button" onClick={() => setAutoRefresh((value) => !value)} className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[10px] font-bold ${autoRefresh ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                <RefreshCw className={`h-3.5 w-3.5 ${autoRefresh ? 'animate-spin' : ''}`} /> Auto-refresh {autoRefresh ? 'ON' : 'OFF'}
              </button>
              <button type="button" onClick={() => { setDevices(loadDevices()); setResults(loadResults()); setLastUpdated(new Date()) }} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600"><RefreshCw className="h-4 w-4" /> Refresh</button>
            </div>
            <p className="mt-1 text-[10px] text-slate-400">Last updated: {lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} {autoRefresh ? '· auto-refreshing every 10s' : ''}</p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {!hydrated ? (
              <div className="p-8 text-center"><RefreshCw className="mx-auto h-7 w-7 animate-spin text-slate-400" /><p className="mt-2 text-xs text-slate-500">Loading results…</p></div>
            ) : filteredResults.length === 0 ? (
              <div className="p-10 text-center">
                <TestTubes className="mx-auto h-12 w-12 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-800">No incoming results found</p>
                <p className="mt-1 text-xs text-slate-500">Results sent by a connected analyzer will appear here for review.</p>
                <button type="button" onClick={simulateIncoming} className="mt-4 rounded-lg bg-teal-600 px-4 py-2 text-xs font-bold text-white">Simulate Incoming Result</button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-xs">
                  <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5 font-black">Result / Sample</th>
                      <th className="px-3 py-2.5 font-black">Device</th>
                      <th className="px-3 py-2.5 font-black">Matched Test</th>
                      <th className="px-3 py-2.5 font-black">Status</th>
                      <th className="px-3 py-2.5 font-black">Results</th>
                      <th className="px-3 py-2.5 font-black">Time</th>
                      <th className="px-3 py-2.5 text-right font-black">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredResults.map((result) => (
                      <tr key={result.id} className={result.hasCriticalValues && result.status === 'pending' ? 'bg-rose-50/60' : 'hover:bg-slate-50/70'}>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-900">{result.resultNumber}</p>
                          <p className="text-[10px] text-slate-500">Sample: {result.sampleId}</p>
                          {result.hasCriticalValues ? <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[9px] font-black text-rose-800"><AlertTriangle className="h-3 w-3" /> Critical</span> : null}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5"><Cpu className="h-3.5 w-3.5 text-slate-400" /><div><p className="font-bold text-slate-800">{result.deviceCode}</p><p className="text-[10px] text-slate-500">{result.deviceName}</p></div></div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${matchBadge[result.matchStatus]}`}>{result.matchStatus}</span>
                          {result.matchedTestNumber ? <p className="mt-1 text-[10px] font-bold text-slate-600">{result.matchedTestNumber}</p> : null}
                        </td>
                        <td className="px-3 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${resultStatusBadge[result.status]}`}>{result.status}</span></td>
                        <td className="px-3 py-2.5">
                          <p className="text-slate-800">{result.results.length} parameters</p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {result.results.slice(0, 3).map((parameter) => <span key={parameter.parameterCode} className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${flagBadge[parameter.flag]}`}>{parameter.parameterCode}</span>)}
                            {result.results.length > 3 ? <span className="text-[9px] text-slate-400">+{result.results.length - 3}</span> : null}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[10px] text-slate-500">{new Date(result.receivedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}<br />{sameDay(result.receivedAt) ? 'Today' : new Date(result.receivedAt).toLocaleDateString('en-IN')}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1">
                            <button type="button" onClick={() => setDetail(result)} className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600" title="View details"><Eye className="h-4 w-4" /></button>
                            {result.status === 'pending' && (result.matchStatus === 'matched' || result.matchStatus === 'manual') ? <button type="button" onClick={() => approve(result)} className="rounded p-1 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600" title="Quick approve"><Check className="h-4 w-4" /></button> : null}
                            {result.status === 'pending' ? <button type="button" onClick={() => reject(result)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Reject"><X className="h-4 w-4" /></button> : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-[10px] text-blue-800">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0" />
            Device registry and incoming result queue are stored in this browser. Use the device API connection to configure an analyzer or LIS middleware.
          </div>
        </div>
      ) : null}

      {showAdd ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowAdd(false)} />
          <div className="lab-popup-scroll relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-teal-200 bg-white shadow-2xl shadow-teal-950/25">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-gradient-to-r from-teal-600 via-emerald-600 to-cyan-600 px-5 py-4 text-white shadow-lg shadow-teal-900/20">
              <h2 className="flex items-center gap-2 text-sm font-black"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25"><Cpu className="h-4 w-4" /></span> Add Laboratory Device</h2>
              <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={addDevice} className="space-y-3 p-5">
              <label className="block rounded-xl border border-teal-100 bg-gradient-to-r from-teal-50 to-emerald-50 p-3">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-teal-700">Select Device Profile *</span>
                <select value={form.profileId} onChange={(event) => chooseProfile(event.target.value)} required className={`${inputClass} border-teal-200 focus:border-teal-400 focus:ring-teal-100`}>
                  <option value="">-- Select a device profile --</option>
                  {deviceProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.manufacturer} - {profile.model}</option>)}
                </select>
                <p className="mt-1 text-[10px] text-teal-600/80">Select your device model to auto-configure parameter mappings.</p>
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Device Code *</span><input value={form.deviceCode} onChange={(event) => setForm((current) => ({ ...current, deviceCode: event.target.value.toUpperCase() }))} placeholder="e.g. HEM-001" required className={inputClass} /></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Display Name *</span><input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Hematology Lab 1" required className={inputClass} /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Manufacturer</span><input value={form.manufacturer} readOnly className={`${inputClass} bg-slate-50`} /></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Model</span><input value={form.model} readOnly className={`${inputClass} bg-slate-50`} /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Category *</span><select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value as LabCategory }))} className={inputClass}>{categories.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}</select></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Serial Number</span><input value={form.serialNumber} onChange={(event) => setForm((current) => ({ ...current, serialNumber: event.target.value }))} placeholder="Optional" className={inputClass} /></label>
              </div>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Location</span><input value={form.location} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} placeholder="e.g. Lab Room A" className={inputClass} /></label>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Notes</span><textarea rows={2} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Any additional notes…" className={`${inputClass} h-auto py-2`} /></label>
              <div className="flex justify-end gap-2 border-t border-teal-100 pt-3">
                <button type="button" onClick={() => setShowAdd(false)} className="rounded-xl border border-teal-200 bg-white px-4 py-2 text-xs font-bold text-teal-700 hover:bg-teal-50">Cancel</button>
                <button type="submit" className="rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-black text-white shadow-lg shadow-teal-600/20 hover:from-teal-700 hover:to-emerald-700">Add Device</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {apiModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setApiModal(null)} />
          <div className="lab-popup-emerald relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-emerald-200 bg-white p-5 shadow-2xl shadow-emerald-950/20">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900"><KeyRound className="mr-1 inline h-4 w-4 text-emerald-600" /> Device API Connection</h2>
              <button type="button" onClick={() => setApiModal(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100"><KeyRound className="h-5 w-5 text-emerald-600" /></div>
              <h3 className="mt-2 text-sm font-black text-slate-900">{apiModal.deviceName}</h3>
              <p className="text-[10px] text-slate-500">Device {apiModal.deviceCode} · Keep this key secure. Use the key button on the device row to view it again.</p>
            </div>
            <div className="mt-3 rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200">
              <div className="flex items-center justify-between gap-2">
                <code className="break-all font-mono text-[11px] text-slate-800">{apiModal.apiKey}</code>
                <button type="button" onClick={() => void copy(apiModal.apiKey, 'API key')} className="shrink-0 rounded-lg bg-white p-2 text-slate-500 ring-1 ring-slate-200 hover:bg-slate-100">{copied === 'API key' ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}</button>
              </div>
            </div>
            <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50 p-3">
              <h4 className="text-xs font-black text-blue-900">Device Setup Instructions</h4>
              <ol className="mt-1 space-y-1.5 text-[10px] text-blue-800">
                <li>1. Configure your analyzer or LIS/middleware software.</li>
                <li>2. Set the endpoint URL to:</li>
                <li className="flex items-center gap-1 rounded bg-blue-100 px-2 py-1 font-mono"><Link2 className="h-3 w-3 shrink-0" /> <span className="truncate">{setupEndpoint}</span><button type="button" onClick={() => void copy(setupEndpoint, 'Endpoint')} className="ml-auto shrink-0 rounded p-0.5 hover:bg-blue-200"><Copy className="h-3 w-3" /></button></li>
                <li>3. Add the API key to the request header:</li>
                <li className="flex items-center gap-1 rounded bg-blue-100 px-2 py-1 font-mono"><KeyRound className="h-3 w-3 shrink-0" /> X-Device-API-Key: {apiModal.apiKey.slice(0, 18)}… <button type="button" onClick={() => void copy(`X-Device-API-Key: ${apiModal.apiKey}`, 'Header')} className="ml-auto shrink-0 rounded p-0.5 hover:bg-blue-200"><Copy className="h-3 w-3" /></button></li>
                <li>4. Test the connection by sending a sample result.</li>
              </ol>
            </div>
            <button type="button" onClick={() => setApiModal(null)} className="mt-4 w-full rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 px-4 py-2 text-xs font-black text-white">Done</button>
          </div>
        </div>
      ) : null}

      {detail ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setDetail(null)} />
          <div className="lab-popup-indigo relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-indigo-200 bg-white p-5 shadow-2xl shadow-indigo-950/20">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900"><TestTubes className="mr-1 inline h-4 w-4 text-teal-500" /> Result Details</h2>
              <button type="button" onClick={() => setDetail(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>

            <div className="mt-3 rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
              <div className="grid gap-2 sm:grid-cols-3">
                <div><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Result / Sample</p><p className="text-xs font-bold text-slate-800">{detail.resultNumber}</p><p className="text-[10px] text-slate-500">{detail.sampleId}</p></div>
                <div><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Patient</p><p className="text-xs font-bold text-slate-800">{detail.patientName}</p><p className="text-[10px] text-slate-500">{detail.patientId}</p></div>
                <div><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Device</p><p className="text-xs font-bold text-slate-800">{detail.deviceName}</p><p className="text-[10px] text-slate-500">{detail.deviceCode}</p></div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className={`rounded px-2 py-0.5 text-[9px] font-black ${matchBadge[detail.matchStatus]}`}>{detail.matchStatus}</span>
                <span className={`rounded px-2 py-0.5 text-[9px] font-black ${resultStatusBadge[detail.status]}`}>{detail.status}</span>
                {detail.matchedTestNumber ? <span className="rounded bg-slate-200 px-2 py-0.5 text-[9px] font-bold text-slate-700">Test {detail.matchedTestNumber}</span> : null}
                <span className="rounded bg-slate-200 px-2 py-0.5 text-[9px] font-bold text-slate-700">{new Date(detail.receivedAt).toLocaleString('en-IN')}</span>
              </div>
            </div>

            {detail.hasCriticalValues ? (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div><p className="text-xs font-black text-rose-900">Critical Values Detected</p><p className="text-[10px] text-rose-800">This result contains critical values that require immediate clinical attention.</p></div>
              </div>
            ) : null}

            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
                  <tr><th className="px-3 py-2 font-black">Parameter</th><th className="px-3 py-2 font-black">Value</th><th className="px-3 py-2 font-black">Unit</th><th className="px-3 py-2 font-black">Normal Range</th><th className="px-3 py-2 font-black">Flag</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.results.map((parameter) => (
                    <tr key={`${parameter.parameterCode}-${parameter.parameterName}`} className={parameter.flag.startsWith('critical') ? 'bg-rose-50/60' : ''}>
                      <td className="px-3 py-2"><p className="font-bold text-slate-800">{parameter.parameterName}</p><p className="text-[10px] text-slate-500">{parameter.parameterCode}</p></td>
                      <td className={`px-3 py-2 font-black ${parameter.flag.startsWith('critical') ? 'text-rose-700' : parameter.flag === 'normal' ? 'text-slate-800' : 'text-amber-700'}`}>{parameter.value}</td>
                      <td className="px-3 py-2 text-slate-600">{parameter.unit || '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{parameter.normalRange}</td>
                      <td className="px-3 py-2"><span className={`rounded px-1.5 py-0.5 text-[9px] font-black ${flagBadge[parameter.flag]}`}>{parameter.flag}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {detail.notes ? <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-800">{detail.notes}</p> : null}
            {detail.rejectionReason ? <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[10px] text-rose-800">Rejection reason: {detail.rejectionReason}</p> : null}

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => printResult(detail)} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-600"><Printer className="mr-1 inline h-3.5 w-3.5" /> Print</button>
              {detail.matchStatus === 'unmatched' || detail.matchStatus === 'multiple' ? <button type="button" onClick={() => matchResult(detail)} className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-xs font-bold text-violet-700">Match Manually</button> : null}
              {detail.status === 'pending' ? (
                <>
                  <button type="button" onClick={() => reject(detail)} className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700">Reject</button>
                  <button type="button" onClick={() => approve(detail)} disabled={detail.matchStatus !== 'matched' && detail.matchStatus !== 'manual'} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">Approve & Apply</button>
                </>
              ) : null}
              <button type="button" onClick={() => setDetail(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Close</button>
            </div>
            {detail.status === 'pending' && detail.matchStatus !== 'matched' && detail.matchStatus !== 'manual' ? <p className="mt-2 text-right text-[10px] text-amber-700">Match this result to a lab test before approving.</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function FlaskIcon() {
  return <TestTubes className="h-3.5 w-3.5" />
}
