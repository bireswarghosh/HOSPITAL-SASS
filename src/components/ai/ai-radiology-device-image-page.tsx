'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Filter,
  Image as ImageIcon,
  KeyRound,
  Link2,
  MonitorPlay,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { AiHero } from './ai-ui'

type Modality = 'CR' | 'CT' | 'MR' | 'US' | 'MG' | 'XA' | 'DX' | 'NM' | 'PT' | 'RF' | 'OT'

type Device = {
  id: string
  deviceCode: string
  name: string
  aeTitle: string
  profileId: string
  manufacturer: string
  model: string
  serialNumber: string
  modality: Modality
  location: string
  notes: string
  apiKey: string
  active: boolean
  connectionStatus: 'online' | 'offline' | 'error'
  lastSeenAt: string | null
  totalImagesReceived: number
  imagesToday: number
  createdAt: string
}

type MatchStatus = 'matched' | 'unmatched' | 'multiple' | 'manual'
type IncomingStatus = 'pending' | 'approved' | 'rejected' | 'applied'

type IncomingImage = {
  id: string
  imageNumber: string
  deviceId: string
  deviceName: string
  patientName: string
  patientId: string
  modality: Modality
  studyDescription: string
  studyInstanceUid: string
  seriesCount: number
  imageCount: number
  matchStatus: MatchStatus
  status: IncomingStatus
  receivedAt: string
  bodyPartExamined: string
  notes: string
}

type IncomingStudy = {
  key: string
  patientName: string
  patientId: string
  studyDescription: string
  studyDate: string
  modality: Modality
  imageCount: number
  seriesCount: number
  matchStatus: MatchStatus
  status: IncomingStatus
  receivedAt: string
  deviceName: string
  images: IncomingImage[]
}

type DeviceForm = {
  profileId: string
  deviceCode: string
  name: string
  aeTitle: string
  manufacturer: string
  model: string
  serialNumber: string
  modality: Modality
  location: string
  notes: string
}

type ApiKeyModal = { deviceId: string; deviceName: string; apiKey: string; deviceCode: string; modality: Modality } | null

type ConnectionResult = { ok: boolean; status: number; message: string } | null
type DetailModal = { kind: 'image'; image: IncomingImage } | { kind: 'study'; study: IncomingStudy } | null

const DEVICES_KEY = 'lords-imaging-devices-v1'
const INCOMING_KEY = 'lords-imaging-incoming-v1'

const modalities: Modality[] = ['CR', 'CT', 'MR', 'US', 'MG', 'XA', 'DX', 'NM', 'PT', 'RF', 'OT']

const modalityNames: Record<Modality, string> = {
  CR: 'Computed Radiography',
  CT: 'CT Scan',
  MR: 'MRI',
  US: 'Ultrasound',
  MG: 'Mammography',
  XA: 'X-Ray Angiography',
  DX: 'Digital X-Ray',
  NM: 'Nuclear Medicine',
  PT: 'PET Scan',
  RF: 'Fluoroscopy',
  OT: 'Other',
}

const modalityBadge: Record<string, string> = {
  CT: 'bg-blue-100 text-blue-800',
  MR: 'bg-purple-100 text-purple-800',
  US: 'bg-emerald-100 text-emerald-800',
  DX: 'bg-amber-100 text-amber-800',
  CR: 'bg-orange-100 text-orange-800',
  MG: 'bg-pink-100 text-pink-800',
  XA: 'bg-red-100 text-red-800',
  NM: 'bg-indigo-100 text-indigo-800',
  PT: 'bg-cyan-100 text-cyan-800',
}

const deviceProfiles: Array<{ id: string; manufacturer: string; model: string; modality: Modality }> = [
  { id: 'ge-revolution-ct', manufacturer: 'GE Healthcare', model: 'Revolution CT', modality: 'CT' },
  { id: 'ge-optima-ct660', manufacturer: 'GE Healthcare', model: 'Optima CT660', modality: 'CT' },
  { id: 'ge-brightspeed', manufacturer: 'GE Healthcare', model: 'BrightSpeed', modality: 'CT' },
  { id: 'siemens-somatom-force', manufacturer: 'Siemens Healthineers', model: 'SOMATOM Force', modality: 'CT' },
  { id: 'siemens-somatom-go', manufacturer: 'Siemens Healthineers', model: 'SOMATOM go.', modality: 'CT' },
  { id: 'siemens-somatom-edge', manufacturer: 'Siemens Healthineers', model: 'SOMATOM Edge Plus', modality: 'CT' },
  { id: 'philips-brilliance-ict', manufacturer: 'Philips', model: 'Brilliance iCT', modality: 'CT' },
  { id: 'philips-incisive-ct', manufacturer: 'Philips', model: 'Incisive CT', modality: 'CT' },
  { id: 'canon-aquilion-one', manufacturer: 'Canon Medical', model: 'Aquilion ONE', modality: 'CT' },
  { id: 'canon-aquilion-prime', manufacturer: 'Canon Medical', model: 'Aquilion Prime SP', modality: 'CT' },
  { id: 'ge-signa-architect', manufacturer: 'GE Healthcare', model: 'SIGNA Architect', modality: 'MR' },
  { id: 'ge-optima-mr450w', manufacturer: 'GE Healthcare', model: 'Optima MR450w', modality: 'MR' },
  { id: 'siemens-magnetom-vida', manufacturer: 'Siemens Healthineers', model: 'MAGNETOM Vida', modality: 'MR' },
  { id: 'siemens-magnetom-sola', manufacturer: 'Siemens Healthineers', model: 'MAGNETOM Sola', modality: 'MR' },
  { id: 'siemens-magnetom-lumina', manufacturer: 'Siemens Healthineers', model: 'MAGNETOM Lumina', modality: 'MR' },
  { id: 'philips-ingenia-elition', manufacturer: 'Philips', model: 'Ingenia Elition', modality: 'MR' },
  { id: 'philips-ingenia-ambition', manufacturer: 'Philips', model: 'Ingenia Ambition', modality: 'MR' },
  { id: 'canon-vantage-orian', manufacturer: 'Canon Medical', model: 'Vantage Orian', modality: 'MR' },
  { id: 'canon-vantage-galan', manufacturer: 'Canon Medical', model: 'Vantage Galan 3T', modality: 'MR' },
  { id: 'ge-logiq-e10', manufacturer: 'GE Healthcare', model: 'LOGIQ E10', modality: 'US' },
  { id: 'ge-voluson-e10', manufacturer: 'GE Healthcare', model: 'Voluson E10', modality: 'US' },
  { id: 'ge-vivid-e95', manufacturer: 'GE Healthcare', model: 'Vivid E95', modality: 'US' },
  { id: 'siemens-acuson-sequoia', manufacturer: 'Siemens Healthineers', model: 'ACUSON Sequoia', modality: 'US' },
  { id: 'siemens-acuson-redwood', manufacturer: 'Siemens Healthineers', model: 'ACUSON Redwood', modality: 'US' },
  { id: 'philips-epiq-elite', manufacturer: 'Philips', model: 'EPIQ Elite', modality: 'US' },
  { id: 'philips-affiniti', manufacturer: 'Philips', model: 'Affiniti', modality: 'US' },
  { id: 'canon-aplio-i800', manufacturer: 'Canon Medical', model: 'Aplio i800', modality: 'US' },
  { id: 'samsung-rs85-prestige', manufacturer: 'Samsung', model: 'RS85 Prestige', modality: 'US' },
  { id: 'samsung-hs70a', manufacturer: 'Samsung', model: 'HS70A', modality: 'US' },
  { id: 'mindray-resona-7', manufacturer: 'Mindray', model: 'Resona 7', modality: 'US' },
  { id: 'mindray-dc-80', manufacturer: 'Mindray', model: 'DC-80', modality: 'US' },
  { id: 'ge-discovery-xr656', manufacturer: 'GE Healthcare', model: 'Discovery XR656 Plus', modality: 'DX' },
  { id: 'ge-optima-xr240amx', manufacturer: 'GE Healthcare', model: 'Optima XR240amx', modality: 'DX' },
  { id: 'siemens-ysio-max', manufacturer: 'Siemens Healthineers', model: 'Ysio Max', modality: 'DX' },
  { id: 'siemens-mobilett-elara-max', manufacturer: 'Siemens Healthineers', model: 'Mobilett Elara Max', modality: 'DX' },
  { id: 'philips-digitaldiagnost-c90', manufacturer: 'Philips', model: 'DigitalDiagnost C90', modality: 'DX' },
  { id: 'fujifilm-fdr-go-plus', manufacturer: 'Fujifilm', model: 'FDR Go PLUS', modality: 'DX' },
  { id: 'fujifilm-fdr-visionary-suite', manufacturer: 'Fujifilm', model: 'FDR Visionary Suite', modality: 'DX' },
  { id: 'carestream-drx-evolution-plus', manufacturer: 'Carestream', model: 'DRX-Evolution Plus', modality: 'DX' },
  { id: 'carestream-drx-revolution', manufacturer: 'Carestream', model: 'DRX-Revolution', modality: 'DX' },
  { id: 'ge-senographe-pristina', manufacturer: 'GE Healthcare', model: 'Senographe Pristina', modality: 'MG' },
  { id: 'siemens-mammomat-revelation', manufacturer: 'Siemens Healthineers', model: 'MAMMOMAT Revelation', modality: 'MG' },
  { id: 'hologic-selenia-dimensions', manufacturer: 'Hologic', model: 'Selenia Dimensions', modality: 'MG' },
  { id: 'hologic-3dimensions', manufacturer: 'Hologic', model: '3Dimensions', modality: 'MG' },
  { id: 'fujifilm-aspire-cristalle', manufacturer: 'Fujifilm', model: 'ASPIRE Cristalle', modality: 'MG' },
  { id: 'ge-oec-3d', manufacturer: 'GE Healthcare', model: 'OEC 3D', modality: 'RF' },
  { id: 'siemens-cios-alpha', manufacturer: 'Siemens Healthineers', model: 'Cios Alpha', modality: 'RF' },
  { id: 'siemens-artis-icono', manufacturer: 'Siemens Healthineers', model: 'Artis icono', modality: 'XA' },
  { id: 'philips-zenition-70', manufacturer: 'Philips', model: 'Zenition 70', modality: 'RF' },
  { id: 'philips-azurion', manufacturer: 'Philips', model: 'Azurion', modality: 'XA' },
  { id: 'ge-discovery-mi', manufacturer: 'GE Healthcare', model: 'Discovery MI', modality: 'PT' },
  { id: 'ge-nmct-870-dr', manufacturer: 'GE Healthcare', model: 'NM/CT 870 DR', modality: 'NM' },
  { id: 'siemens-biograph-vision', manufacturer: 'Siemens Healthineers', model: 'Biograph Vision', modality: 'PT' },
  { id: 'siemens-symbia-intevo', manufacturer: 'Siemens Healthineers', model: 'Symbia Intevo', modality: 'NM' },
  { id: 'philips-vereos', manufacturer: 'Philips', model: 'Vereos', modality: 'PT' },
]

const emptyForm: DeviceForm = {
  profileId: '',
  deviceCode: '',
  name: '',
  aeTitle: '',
  manufacturer: '',
  model: '',
  serialNumber: '',
  modality: 'CT',
  location: '',
  notes: '',
}

const inputClass =
  'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100'

function loadDevices(): Device[] {
  try {
    const raw = window.localStorage.getItem(DEVICES_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as Device[]) : []
  } catch {
    return []
  }
}

function loadIncoming(): IncomingImage[] {
  try {
    const raw = window.localStorage.getItem(INCOMING_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as IncomingImage[]) : []
  } catch {
    return []
  }
}

function generateApiKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return `img_${Array.from(bytes).map((byte) => byte.toString(16).padStart(2, '0')).join('')}`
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

const matchBadge: Record<MatchStatus, string> = {
  matched: 'bg-emerald-100 text-emerald-800',
  unmatched: 'bg-rose-100 text-rose-800',
  multiple: 'bg-amber-100 text-amber-800',
  manual: 'bg-blue-100 text-blue-800',
}

const statusBadge: Record<IncomingStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-blue-100 text-blue-800',
  rejected: 'bg-rose-100 text-rose-800',
  applied: 'bg-emerald-100 text-emerald-800',
}

export default function AiRadiologyDeviceImagePage() {
  const [tab, setTab] = useState<'devices' | 'incoming'>('devices')
  const [devices, setDevices] = useState<Device[]>([])
  const [incoming, setIncoming] = useState<IncomingImage[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [deviceSearch, setDeviceSearch] = useState('')
  const [deviceModality, setDeviceModality] = useState('all')
  const [deviceStatus, setDeviceStatus] = useState('all')
  const [incomingSearch, setIncomingSearch] = useState('')
  const [incomingStatus, setIncomingStatus] = useState('all')
  const [incomingMatch, setIncomingMatch] = useState('all')
  const [incomingModality, setIncomingModality] = useState('all')
  const [groupBy, setGroupBy] = useState<'studies' | 'images'>('studies')
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState<DeviceForm>(emptyForm)
  const [apiModal, setApiModal] = useState<ApiKeyModal>(null)
  const [detail, setDetail] = useState<DetailModal>(null)
  const [copied, setCopied] = useState('')
  const [toast, setToast] = useState('')
  const [testing, setTesting] = useState('')
  const [connectionResult, setConnectionResult] = useState<ConnectionResult>(null)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDevices(loadDevices())
    setIncoming(loadIncoming())
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!autoRefresh || !hydrated) return
    const timer = window.setInterval(() => {
      setDevices(loadDevices())
      setIncoming(loadIncoming())
    }, 10000)
    return () => window.clearInterval(timer)
  }, [autoRefresh, hydrated])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const persistDevices = (next: Device[]) => {
    setDevices(next)
    try {
      window.localStorage.setItem(DEVICES_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }

  const persistIncoming = (next: IncomingImage[]) => {
    setIncoming(next)
    try {
      window.localStorage.setItem(INCOMING_KEY, JSON.stringify(next))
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

  const incomingStats = useMemo(() => {
    const today = incoming.filter((image) => sameDay(image.receivedAt))
    return {
      totalToday: today.length,
      pending: incoming.filter((image) => image.status === 'pending').length,
      matched: incoming.filter((image) => image.matchStatus === 'matched' || image.matchStatus === 'manual').length,
      unmatched: incoming.filter((image) => image.matchStatus === 'unmatched' || image.matchStatus === 'multiple').length,
    }
  }, [incoming])

  const filteredDevices = devices.filter((device) => {
    const query = deviceSearch.trim().toLowerCase()
    const matchesQuery =
      !query ||
      [device.name, device.deviceCode, device.aeTitle, device.manufacturer, device.model, device.location]
        .join(' ')
        .toLowerCase()
        .includes(query)
    const matchesModality = deviceModality === 'all' || device.modality === deviceModality
    const matchesStatus = deviceStatus === 'all' || (deviceStatus === 'active' ? device.active : !device.active)
    return matchesQuery && matchesModality && matchesStatus
  })

  const filteredIncoming = incoming.filter((image) => {
    const query = incomingSearch.trim().toLowerCase()
    const matchesQuery =
      !query ||
      [image.patientName, image.patientId, image.studyDescription, image.imageNumber, image.deviceName]
        .join(' ')
        .toLowerCase()
        .includes(query)
    const matchesStatus = incomingStatus === 'all' || image.status === incomingStatus
    const matchesMatch = incomingMatch === 'all' || image.matchStatus === incomingMatch
    const matchesModality = incomingModality === 'all' || image.modality === incomingModality
    return matchesQuery && matchesStatus && matchesMatch && matchesModality
  })

  const studies = useMemo<IncomingStudy[]>(() => {
    const groups = new Map<string, IncomingImage[]>()
    for (const image of filteredIncoming) {
      const list = groups.get(image.studyInstanceUid) ?? []
      list.push(image)
      groups.set(image.studyInstanceUid, list)
    }
    return Array.from(groups.entries()).map(([key, images]) => {
      const sorted = images.slice().sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime())
      const first = sorted[0]
      const hasPending = images.some((image) => image.status === 'pending')
      const hasRejected = images.some((image) => image.status === 'rejected')
      const hasApproved = images.some((image) => image.status === 'approved' || image.status === 'applied')
      return {
        key,
        patientName: first.patientName,
        patientId: first.patientId,
        studyDescription: first.studyDescription,
        studyDate: first.receivedAt,
        modality: first.modality,
        imageCount: images.reduce((sum, image) => sum + image.imageCount, 0),
        seriesCount: Math.max(...images.map((image) => image.seriesCount)),
        matchStatus: images.some((image) => image.matchStatus === 'unmatched')
          ? 'unmatched'
          : images.some((image) => image.matchStatus === 'multiple')
            ? 'multiple'
            : images.every((image) => image.matchStatus === 'manual')
              ? 'manual'
              : 'matched',
        status: hasPending ? 'pending' : hasRejected ? 'rejected' : hasApproved ? 'applied' : 'approved',
        receivedAt: first.receivedAt,
        deviceName: first.deviceName,
        images: sorted,
      }
    })
  }, [filteredIncoming])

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
      modality: profile.modality,
      name: `${profile.manufacturer} ${profile.model}`,
      aeTitle: profile.model.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16),
    }))
  }

  const addDevice = (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.deviceCode.trim() || !form.name.trim() || !form.aeTitle.trim()) return
    const now = new Date().toISOString()
    const device: Device = {
      id: `dev-${Date.now()}`,
      deviceCode: form.deviceCode.trim().toUpperCase(),
      name: form.name.trim(),
      aeTitle: form.aeTitle.trim().toUpperCase().slice(0, 16),
      profileId: form.profileId,
      manufacturer: form.manufacturer.trim(),
      model: form.model.trim(),
      serialNumber: form.serialNumber.trim(),
      modality: form.modality,
      location: form.location.trim(),
      notes: form.notes.trim(),
      apiKey: generateApiKey(),
      active: true,
      connectionStatus: 'online',
      lastSeenAt: now,
      totalImagesReceived: 0,
      imagesToday: 0,
      createdAt: now,
    }
    persistDevices([device, ...devices])
    setShowAdd(false)
    setForm(emptyForm)
    setConnectionResult(null)
    setApiModal({ deviceId: device.id, deviceName: device.name, apiKey: device.apiKey, deviceCode: device.deviceCode, modality: device.modality })
  }

  const regenerateKey = (device: Device) => {
    if (!window.confirm('Regenerate the API key? The old key will stop working immediately.')) return
    const apiKey = generateApiKey()
    persistDevices(devices.map((item) => (item.id === device.id ? { ...item, apiKey, connectionStatus: 'online', lastSeenAt: new Date().toISOString() } : item)))
    setConnectionResult(null)
    setApiModal({ deviceId: device.id, deviceName: device.name, apiKey, deviceCode: device.deviceCode, modality: device.modality })
  }

  const probeDevice = async (device: { apiKey: string; modality: Modality; name: string }) => {
    try {
      const response = await fetch('/api/imaging/dicom/stow', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-device-api-key': device.apiKey },
        body: JSON.stringify({
          patientName: 'Connection Test',
          patientId: 'TEST-001',
          modality: device.modality,
          studyDescription: `${device.name} API connection test`,
          bodyPartExamined: 'TEST',
        }),
      })
      const json = await response.json().catch(() => ({}))
      return {
        ok: response.ok,
        status: response.status,
        message: typeof json.message === 'string' ? json.message : response.ok ? 'Connected' : `HTTP ${response.status}`,
      }
    } catch (error) {
      return { ok: false, status: 0, message: error instanceof Error ? error.message : 'Network error' }
    }
  }

  const applyConnectionResult = (deviceId: string, result: { ok: boolean }) => {
    persistDevices(
      devices.map((item) =>
        item.id === deviceId
          ? { ...item, connectionStatus: result.ok ? 'online' : 'error', lastSeenAt: result.ok ? new Date().toISOString() : item.lastSeenAt }
          : item
      )
    )
  }

  const testDeviceApi = async (device: Device) => {
    setTesting(device.id)
    setConnectionResult(null)
    const result = await probeDevice(device)
    setConnectionResult(result)
    applyConnectionResult(device.id, result)
    setToast(`${device.name}: ${result.message}`)
    setTesting('')
  }

  const testApiModalConnection = async () => {
    if (!apiModal) return
    setTesting(apiModal.deviceId)
    setConnectionResult(null)
    const result = await probeDevice({ apiKey: apiModal.apiKey, modality: apiModal.modality, name: apiModal.deviceName })
    setConnectionResult(result)
    applyConnectionResult(apiModal.deviceId, result)
    setToast(`${apiModal.deviceName}: ${result.message}`)
    setTesting('')
  }

  const testAllDevices = async () => {
    if (!devices.length) {
      setToast('Add a device before testing connections.')
      return
    }
    setTesting('all')
    setConnectionResult(null)
    const results = await Promise.all(devices.map(async (device) => ({ id: device.id, ...(await probeDevice(device)) })))
    const byId = new Map(results.map((result) => [result.id, result]))
    const next = devices.map((device) => {
      const result = byId.get(device.id)
      return result
        ? { ...device, connectionStatus: result.ok ? ('online' as const) : ('error' as const), lastSeenAt: result.ok ? new Date().toISOString() : device.lastSeenAt }
        : device
    })
    persistDevices(next)
    const successful = results.filter((result) => result.ok).length
    setConnectionResult({ ok: successful === devices.length, status: 0, message: `${successful}/${devices.length} device connections responded successfully.` })
    setToast(`${successful}/${devices.length} device connections responded successfully.`)
    setTesting('')
  }

  const toggleDevice = (device: Device) => {
    persistDevices(
      devices.map((item) =>
        item.id === device.id
          ? {
              ...item,
              active: !item.active,
              connectionStatus: !item.active ? 'online' : 'offline',
              lastSeenAt: !item.active ? new Date().toISOString() : item.lastSeenAt,
            }
          : item
      )
    )
  }

  const deleteDevice = (device: Device) => {
    if (!window.confirm('Delete this device? This action cannot be undone.')) return
    persistDevices(devices.filter((item) => item.id !== device.id))
    setToast(`${device.name} deleted.`)
  }

  const simulateIncoming = () => {
    const device = devices.find((item) => item.active) ?? devices[0]
    const now = new Date().toISOString()
    const stamp = Date.now().toString().slice(-6)
    if (device) {
      persistDevices(
        devices.map((item) =>
          item.id === device.id
            ? {
                ...item,
                totalImagesReceived: item.totalImagesReceived + 1,
                imagesToday: item.imagesToday + 1,
                lastSeenAt: now,
                connectionStatus: 'online',
              }
            : item
        )
      )
    }
    const image: IncomingImage = {
      id: `inc-${Date.now()}`,
      imageNumber: `IMG-${stamp}`,
      deviceId: device?.id ?? 'unassigned',
      deviceName: device?.name ?? 'Unassigned gateway',
      patientName: 'Test Patient',
      patientId: 'DEMO-001',
      modality: device?.modality ?? 'CT',
      studyDescription: `${device?.modality ?? 'CT'} test study`,
      studyInstanceUid: `1.2.826.0.1.${stamp}`,
      seriesCount: 1,
      imageCount: 1,
      matchStatus: 'unmatched',
      status: 'pending',
      receivedAt: now,
      bodyPartExamined: 'CHEST',
      notes: 'Simulated incoming image for workflow testing.',
    }
    persistIncoming([image, ...incoming])
    setTab('incoming')
    setToast('Simulated incoming image added to the queue.')
  }

  const updateIncoming = (ids: string[], status: IncomingStatus, notes?: string) => {
    persistIncoming(incoming.map((image) => (ids.includes(image.id) ? { ...image, status, notes: notes ?? image.notes } : image)))
    setDetail(null)
    setToast(`Study ${status}.`)
  }

  const approve = (images: IncomingImage[]) => updateIncoming(images.map((image) => image.id), 'approved')
  const reject = (images: IncomingImage[]) => {
    const reason = window.prompt('Enter rejection reason (optional):') ?? ''
    updateIncoming(images.map((image) => image.id), 'rejected', reason)
  }

  const matchStudy = (images: IncomingImage[]) => {
    const accession = window.prompt('Enter the hospital study / accession number to match:')
    if (!accession?.trim()) return
    persistIncoming(
      incoming.map((image) =>
        images.some((item) => item.id === image.id)
          ? { ...image, matchStatus: 'manual', notes: `${image.notes ? `${image.notes} · ` : ''}Matched to ${accession.trim()}` }
          : image
      )
    )
    setDetail(null)
    setToast(`Matched to ${accession.trim()}.`)
  }

  const setupEndpoint = typeof window === 'undefined' ? '/api/imaging/dicom/stow' : `${window.location.origin}/api/imaging/dicom/stow`

  return (
    <div className="space-y-4">
      <style>{`
        .radiology-popup-scroll{scrollbar-width:thin;scrollbar-color:#2563eb #eff6ff}
        .radiology-popup-scroll::-webkit-scrollbar{width:9px;height:9px}
        .radiology-popup-scroll::-webkit-scrollbar-track{background:#eff6ff;border-radius:999px}
        .radiology-popup-scroll::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#3b82f6,#2563eb);border-radius:999px;border:2px solid #eff6ff}
        .radiology-popup-scroll::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#2563eb,#1d4ed8)}
        .radiology-popup-emerald{scrollbar-width:thin;scrollbar-color:#2563eb #eff6ff}
        .radiology-popup-emerald::-webkit-scrollbar{width:9px;height:9px}
        .radiology-popup-emerald::-webkit-scrollbar-track{background:#eff6ff;border-radius:999px}
        .radiology-popup-emerald::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#3b82f6,#2563eb);border-radius:999px;border:2px solid #eff6ff}
        .radiology-popup-indigo{scrollbar-width:thin;scrollbar-color:#2563eb #eff6ff}
        .radiology-popup-indigo::-webkit-scrollbar{width:9px;height:9px}
        .radiology-popup-indigo::-webkit-scrollbar-track{background:#eff6ff;border-radius:999px}
        .radiology-popup-indigo::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#3b82f6,#2563eb);border-radius:999px;border:2px solid #eff6ff}
      `}</style>
      {toast ? (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">
          <CheckCircle2 className="h-4 w-4" /> {toast}
        </div>
      ) : null}

      <AiHero
        icon={ScanLine}
        title="Radiology Device & Image"
        subtitle="Manage DICOM imaging modalities, device API connections and incoming image approval."
        tone="from-violet-950 via-indigo-950 to-slate-950"
        badges={['DICOM devices', 'API keys', 'Incoming studies']}
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={openAddDevice} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-indigo-800 shadow"><Plus className="h-3.5 w-3.5" /> Add Device</button>
            <button type="button" onClick={simulateIncoming} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20"><ImageIcon className="h-3.5 w-3.5" /> Simulate Incoming</button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        {[
          { key: 'devices', label: 'Devices', icon: MonitorPlay, count: devices.length },
          { key: 'incoming', label: 'Incoming Images', icon: ImageIcon, count: incomingStats.pending },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button key={item.key} type="button" onClick={() => setTab(item.key as typeof tab)} className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-black transition ${tab === item.key ? 'bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
              <Icon className="h-3.5 w-3.5" /> {item.label}
              <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${tab === item.key ? 'bg-white/20' : 'bg-white'}`}>{item.count}</span>
            </button>
          )
        })}
      </div>

      {tab === 'devices' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            {[
              { label: 'Total Devices', value: deviceStats.total, icon: MonitorPlay, color: 'text-slate-500' },
              { label: 'Active', value: deviceStats.active, icon: Activity, color: 'text-blue-500' },
              { label: 'Online', value: deviceStats.online, icon: Wifi, color: 'text-emerald-500' },
              { label: 'Offline', value: deviceStats.offline, icon: WifiOff, color: 'text-slate-400' },
            ].map((card) => {
              const Icon = card.icon
              return (
                <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-slate-500">{card.label}</span>
                    <Icon className={`h-4 w-4 ${card.color}`} />
                  </div>
                  <p className="mt-1 text-2xl font-black text-slate-900">{card.value}</p>
                </div>
              )
            })}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex flex-col gap-2 lg:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={deviceSearch} onChange={(event) => setDeviceSearch(event.target.value)} placeholder="Search devices…" className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
              </div>
              <select value={deviceModality} onChange={(event) => setDeviceModality(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-violet-400">
                <option value="all">All Modalities</option>
                {modalities.map((modality) => <option key={modality} value={modality}>{modality} · {modalityNames[modality]}</option>)}
              </select>
              <select value={deviceStatus} onChange={(event) => setDeviceStatus(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-violet-400">
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <button type="button" onClick={() => { setDeviceSearch(''); setDeviceModality('all'); setDeviceStatus('all') }} className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-100 px-3 text-xs font-bold text-slate-600 hover:bg-slate-200"><Filter className="h-4 w-4" /></button>
              <button type="button" onClick={() => void testAllDevices()} disabled={testing === 'all' || devices.length === 0} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                <Activity className={`h-4 w-4 ${testing === 'all' ? 'animate-pulse' : ''}`} /> {testing === 'all' ? 'Testing all…' : 'Test All'}
              </button>
            </div>
          </div>

          {connectionResult ? (
            <div className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] ${connectionResult.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
              {connectionResult.ok ? <Wifi className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
              <span><strong>{connectionResult.ok ? 'Connection successful' : 'Connection failed'}{connectionResult.status ? ` (HTTP ${connectionResult.status})` : ''}:</strong> {connectionResult.message}</span>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {!hydrated ? (
              <div className="p-8 text-center"><RefreshCw className="mx-auto h-7 w-7 animate-spin text-slate-400" /><p className="mt-2 text-xs text-slate-500">Loading devices…</p></div>
            ) : filteredDevices.length === 0 ? (
              <div className="p-10 text-center">
                <MonitorPlay className="mx-auto h-12 w-12 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-800">No imaging devices found</p>
                <p className="mt-1 text-xs text-slate-500">Add your first DICOM modality to generate an API connection.</p>
                <button type="button" onClick={openAddDevice} className="mt-4 rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white">Add Your First Device</button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5 font-black">Status</th>
                      <th className="px-3 py-2.5 font-black">Device</th>
                      <th className="px-3 py-2.5 font-black">AE Title</th>
                      <th className="px-3 py-2.5 font-black">Modality</th>
                      <th className="px-3 py-2.5 font-black">Location</th>
                      <th className="px-3 py-2.5 font-black">Images</th>
                      <th className="px-3 py-2.5 font-black">Last Seen</th>
                      <th className="px-3 py-2.5 text-right font-black">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDevices.map((device) => (
                      <tr key={device.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                            {device.active ? <Wifi className="h-3.5 w-3.5 text-emerald-500" /> : <WifiOff className="h-3.5 w-3.5 text-slate-400" />}
                            <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${device.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{device.active ? 'Online' : 'Offline'}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-900">{device.name}</p>
                          <p className="text-[10px] text-slate-500">{device.deviceCode} · {device.manufacturer} {device.model}</p>
                        </td>
                        <td className="px-3 py-2.5"><code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">{device.aeTitle}</code></td>
                        <td className="px-3 py-2.5"><span className={`rounded px-2 py-0.5 text-[10px] font-bold ${modalityBadge[device.modality] ?? 'bg-slate-100 text-slate-700'}`}>{device.modality}</span></td>
                        <td className="px-3 py-2.5 text-slate-600">{device.location || '—'}</td>
                        <td className="px-3 py-2.5"><span className="font-bold text-slate-800">{device.totalImagesReceived}</span> <span className="text-[9px] text-slate-500">({device.imagesToday} today)</span></td>
                        <td className="px-3 py-2.5 text-slate-600">{relativeTime(device.lastSeenAt)}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1">
                            <button type="button" onClick={() => { setConnectionResult(null); setApiModal({ deviceId: device.id, deviceName: device.name, apiKey: device.apiKey, deviceCode: device.deviceCode, modality: device.modality }) }} className="rounded p-1 text-slate-400 hover:bg-violet-50 hover:text-violet-600" title="API connection"><KeyRound className="h-4 w-4" /></button>
                            <button type="button" onClick={() => void testDeviceApi(device)} disabled={testing === device.id || testing === 'all'} className="rounded p-1 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 disabled:opacity-50" title="Test real connection">{testing === device.id ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}</button>
                            <button type="button" onClick={() => regenerateKey(device)} className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600" title="Regenerate API key"><RefreshCw className="h-4 w-4" /></button>
                            <button type="button" onClick={() => toggleDevice(device)} className="rounded p-1 text-slate-400 hover:bg-amber-50 hover:text-amber-600" title={device.active ? 'Deactivate' : 'Activate'}>{device.active ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}</button>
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setGroupBy('studies')} className={`rounded-lg px-3 py-1.5 text-[10px] font-black ${groupBy === 'studies' ? 'bg-violet-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>By Study</button>
              <button type="button" onClick={() => setGroupBy('images')} className={`rounded-lg px-3 py-1.5 text-[10px] font-black ${groupBy === 'images' ? 'bg-violet-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>By Image</button>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setAutoRefresh((value) => !value)} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[10px] font-bold ${autoRefresh ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                <RefreshCw className={`h-3.5 w-3.5 ${autoRefresh ? 'animate-spin' : ''}`} /> Auto-refresh {autoRefresh ? 'ON' : 'OFF'}
              </button>
              <button type="button" onClick={() => { setDevices(loadDevices()); setIncoming(loadIncoming()) }} className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-700"><RefreshCw className="h-4 w-4" /></button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            {[
              { label: 'Received Today', value: incomingStats.totalToday, icon: Calendar, color: 'text-slate-500' },
              { label: 'Pending Review', value: incomingStats.pending, icon: Clock, color: 'text-amber-500' },
              { label: 'Matched', value: incomingStats.matched, icon: Link2, color: 'text-emerald-500' },
              { label: 'Unmatched', value: incomingStats.unmatched, icon: AlertTriangle, color: 'text-rose-500' },
            ].map((card) => {
              const Icon = card.icon
              return (
                <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex items-center justify-between"><span className="text-[10px] font-semibold text-slate-500">{card.label}</span><Icon className={`h-4 w-4 ${card.color}`} /></div>
                  <p className="mt-1 text-2xl font-black text-slate-900">{card.value}</p>
                </div>
              )
            })}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex flex-col gap-2 lg:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={incomingSearch} onChange={(event) => setIncomingSearch(event.target.value)} placeholder="Search by patient, ID, study or description…" className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
              </div>
              <select value={incomingStatus} onChange={(event) => setIncomingStatus(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs">
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="applied">Applied</option>
                <option value="rejected">Rejected</option>
              </select>
              <select value={incomingMatch} onChange={(event) => setIncomingMatch(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs">
                <option value="all">All Match Status</option>
                <option value="matched">Matched</option>
                <option value="unmatched">Unmatched</option>
                <option value="multiple">Multiple Matches</option>
                <option value="manual">Manually Matched</option>
              </select>
              <select value={incomingModality} onChange={(event) => setIncomingModality(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs">
                <option value="all">All Modalities</option>
                {modalities.map((modality) => <option key={modality} value={modality}>{modality}</option>)}
              </select>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {!hydrated ? (
              <div className="p-8 text-center"><RefreshCw className="mx-auto h-7 w-7 animate-spin text-slate-400" /><p className="mt-2 text-xs text-slate-500">Loading images…</p></div>
            ) : groupBy === 'studies' ? (
              studies.length === 0 ? (
                <div className="p-10 text-center">
                  <ImageIcon className="mx-auto h-12 w-12 text-slate-300" />
                  <p className="mt-2 text-sm font-bold text-slate-800">No incoming studies found</p>
                  <p className="mt-1 text-xs text-slate-500">Images sent by a connected device will appear here for review.</p>
                  <button type="button" onClick={simulateIncoming} className="mt-4 rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white">Simulate Incoming Study</button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[940px] text-left text-xs">
                    <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5 font-black">Patient</th>
                        <th className="px-3 py-2.5 font-black">Study</th>
                        <th className="px-3 py-2.5 font-black">Modality</th>
                        <th className="px-3 py-2.5 font-black">Images</th>
                        <th className="px-3 py-2.5 font-black">Match</th>
                        <th className="px-3 py-2.5 font-black">Status</th>
                        <th className="px-3 py-2.5 font-black">Received</th>
                        <th className="px-3 py-2.5 text-right font-black">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {studies.map((study) => (
                        <tr key={study.key} className={study.matchStatus === 'unmatched' ? 'bg-amber-50/50' : 'hover:bg-slate-50/70'}>
                          <td className="px-3 py-2.5"><p className="font-bold text-slate-900">{study.patientName}</p><p className="text-[10px] text-slate-500">{study.patientId}</p></td>
                          <td className="px-3 py-2.5"><p className="text-slate-900">{study.studyDescription}</p><p className="text-[10px] text-slate-500">{new Date(study.studyDate).toLocaleDateString('en-IN')}</p></td>
                          <td className="px-3 py-2.5"><span className={`rounded px-2 py-0.5 text-[10px] font-bold ${modalityBadge[study.modality] ?? 'bg-slate-100 text-slate-700'}`}>{study.modality}</span></td>
                          <td className="px-3 py-2.5"><span className="inline-flex items-center gap-1 font-bold text-slate-800"><ImageIcon className="h-3.5 w-3.5 text-slate-400" /> {study.imageCount}</span><span className="ml-1 text-[9px] text-slate-500">({study.seriesCount} series)</span></td>
                          <td className="px-3 py-2.5"><span className={`rounded px-2 py-0.5 text-[9px] font-black ${matchBadge[study.matchStatus]}`}>{study.matchStatus}</span></td>
                          <td className="px-3 py-2.5"><span className={`rounded px-2 py-0.5 text-[9px] font-black ${statusBadge[study.status]}`}>{study.status}</span></td>
                          <td className="px-3 py-2.5 text-[10px] text-slate-500">{new Date(study.receivedAt).toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center justify-end gap-1">
                              <button type="button" onClick={() => setDetail({ kind: 'study', study })} className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600" title="View details"><Eye className="h-4 w-4" /></button>
                              {study.matchStatus === 'unmatched' || study.matchStatus === 'multiple' ? (
                                <button type="button" onClick={() => matchStudy(study.images)} className="rounded p-1 text-slate-400 hover:bg-violet-50 hover:text-violet-600" title="Match to study"><Link2 className="h-4 w-4" /></button>
                              ) : null}
                              {study.status === 'pending' ? (
                                <>
                                  <button type="button" onClick={() => approve(study.images)} className="rounded p-1 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600" title="Approve"><Check className="h-4 w-4" /></button>
                                  <button type="button" onClick={() => reject(study.images)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Reject"><X className="h-4 w-4" /></button>
                                </>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : filteredIncoming.length === 0 ? (
              <div className="p-10 text-center">
                <ImageIcon className="mx-auto h-12 w-12 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-800">No incoming images found</p>
                <p className="mt-1 text-xs text-slate-500">Images sent by a connected device will appear here for review.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-left text-xs">
                  <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5 font-black">Image #</th>
                      <th className="px-3 py-2.5 font-black">Device</th>
                      <th className="px-3 py-2.5 font-black">Patient</th>
                      <th className="px-3 py-2.5 font-black">Modality</th>
                      <th className="px-3 py-2.5 font-black">Description</th>
                      <th className="px-3 py-2.5 font-black">Match</th>
                      <th className="px-3 py-2.5 font-black">Status</th>
                      <th className="px-3 py-2.5 text-right font-black">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredIncoming.map((image) => (
                      <tr key={image.id} className={image.matchStatus === 'unmatched' ? 'bg-amber-50/50' : 'hover:bg-slate-50/70'}>
                        <td className="px-3 py-2.5"><code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px]">{image.imageNumber}</code></td>
                        <td className="px-3 py-2.5"><span className="inline-flex items-center gap-1 text-slate-700"><MonitorPlay className="h-3.5 w-3.5 text-slate-400" /> {image.deviceName}</span></td>
                        <td className="px-3 py-2.5"><p className="font-bold text-slate-900">{image.patientName}</p><p className="text-[10px] text-slate-500">{image.patientId}</p></td>
                        <td className="px-3 py-2.5"><span className={`rounded px-2 py-0.5 text-[10px] font-bold ${modalityBadge[image.modality] ?? 'bg-slate-100 text-slate-700'}`}>{image.modality}</span></td>
                        <td className="px-3 py-2.5"><p className="max-w-[220px] truncate text-slate-800">{image.studyDescription}</p><p className="text-[10px] text-slate-500">{image.bodyPartExamined}</p></td>
                        <td className="px-3 py-2.5"><span className={`rounded px-2 py-0.5 text-[9px] font-black ${matchBadge[image.matchStatus]}`}>{image.matchStatus}</span></td>
                        <td className="px-3 py-2.5"><span className={`rounded px-2 py-0.5 text-[9px] font-black ${statusBadge[image.status]}`}>{image.status}</span></td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1">
                            <button type="button" onClick={() => setDetail({ kind: 'image', image })} className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600" title="View details"><Eye className="h-4 w-4" /></button>
                            {image.matchStatus === 'unmatched' || image.matchStatus === 'multiple' ? (
                              <button type="button" onClick={() => matchStudy([image])} className="rounded p-1 text-slate-400 hover:bg-violet-50 hover:text-violet-600" title="Match to study"><Link2 className="h-4 w-4" /></button>
                            ) : null}
                            {image.status === 'pending' ? (
                              <>
                                <button type="button" onClick={() => approve([image])} className="rounded p-1 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600" title="Approve"><Check className="h-4 w-4" /></button>
                                <button type="button" onClick={() => reject([image])} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Reject"><X className="h-4 w-4" /></button>
                              </>
                            ) : null}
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
            Device registry and incoming queue are stored in this browser for this workflow. Use the device API connection to configure a DICOM modality or middleware.
          </div>
        </div>
      ) : null}

      {showAdd ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowAdd(false)} />
          <div className="radiology-popup-scroll relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-violet-200 bg-white shadow-2xl shadow-violet-950/30">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 px-5 py-4 text-white shadow-lg shadow-violet-900/20">
              <h2 className="flex items-center gap-2 text-sm font-black"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25"><MonitorPlay className="h-4 w-4" /></span> Add Imaging Device</h2>
              <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={addDevice} className="space-y-3 p-5">
              <label className="block rounded-xl border border-violet-100 bg-gradient-to-r from-violet-50 to-indigo-50 p-3">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-violet-700">Device Profile (Optional)</span>
                <select value={form.profileId} onChange={(event) => chooseProfile(event.target.value)} className={`${inputClass} border-violet-200 focus:border-violet-400 focus:ring-violet-100`}>
                  <option value="">Select a pre-configured device…</option>
                  {deviceProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.manufacturer} {profile.model} ({profile.modality})</option>)}
                </select>
                <p className="mt-1 text-[10px] text-violet-600/80">Choose a profile to auto-fill model, modality, name and AE Title — or enter details manually below.</p>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Device Code *</span><input value={form.deviceCode} onChange={(event) => setForm((current) => ({ ...current, deviceCode: event.target.value.toUpperCase() }))} placeholder="e.g. CT-001" required className={inputClass} /></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">AE Title *</span><input value={form.aeTitle} onChange={(event) => setForm((current) => ({ ...current, aeTitle: event.target.value.toUpperCase() }))} placeholder="e.g. CT_SCANNER_1" required maxLength={16} className={`${inputClass} font-mono`} /></label>
              </div>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Device Name *</span><input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. CT Scanner Room 1" required className={inputClass} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Manufacturer *</span><input value={form.manufacturer} onChange={(event) => setForm((current) => ({ ...current, manufacturer: event.target.value }))} placeholder="e.g. Siemens" required className={inputClass} /></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Model *</span><input value={form.model} onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))} placeholder="e.g. SOMATOM Force" required className={inputClass} /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Modality *</span><select value={form.modality} onChange={(event) => setForm((current) => ({ ...current, modality: event.target.value as Modality }))} className={inputClass}>{modalities.map((modality) => <option key={modality} value={modality}>{modality} · {modalityNames[modality]}</option>)}</select></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Serial Number</span><input value={form.serialNumber} onChange={(event) => setForm((current) => ({ ...current, serialNumber: event.target.value }))} placeholder="Optional" className={inputClass} /></label>
              </div>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Location</span><input value={form.location} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} placeholder="e.g. Radiology Department, Room 101" className={inputClass} /></label>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Notes</span><textarea rows={2} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Optional notes about this device…" className={`${inputClass} h-auto py-2`} /></label>
              <div className="flex justify-end gap-2 border-t border-violet-100 pt-3">
                <button type="button" onClick={() => setShowAdd(false)} className="rounded-xl border border-violet-200 bg-white px-4 py-2 text-xs font-bold text-violet-700 hover:bg-violet-50">Cancel</button>
                <button type="submit" className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-black text-white shadow-lg shadow-violet-600/20 hover:from-violet-700 hover:to-indigo-700">Add Device</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {apiModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setApiModal(null)} />
          <div className="radiology-popup-emerald relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-emerald-200 bg-white shadow-2xl shadow-emerald-950/25">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 px-5 py-4 text-white shadow-lg shadow-emerald-900/20">
              <h2 className="flex items-center gap-2 text-sm font-black"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25"><KeyRound className="h-4 w-4" /></span> Device API Connection</h2>
              <button type="button" onClick={() => setApiModal(null)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5">
            <div className="mt-0 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100"><KeyRound className="h-5 w-5 text-emerald-600" /></div>
              <h3 className="mt-2 text-sm font-black text-slate-900">{apiModal.deviceName}</h3>
              <p className="text-[10px] text-slate-500">Device {apiModal.deviceCode} · Keep this key secure. Use the key button on the device row to view the connection again.</p>
            </div>
            <div className="mt-3 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-3 shadow-inner">
              <div className="flex items-center justify-between gap-2">
                <code className="break-all font-mono text-[11px] text-emerald-900">{apiModal.apiKey}</code>
                <button type="button" onClick={() => void copy(apiModal.apiKey, 'API key')} className="shrink-0 rounded-lg bg-white p-2 text-emerald-600 ring-1 ring-emerald-200 hover:bg-emerald-50">{copied === 'API key' ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}</button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => void testApiModalConnection()} disabled={testing === apiModal.deviceId} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                <Activity className={`h-4 w-4 ${testing === apiModal.deviceId ? 'animate-pulse' : ''}`} /> {testing === apiModal.deviceId ? 'Testing connection…' : 'Test Connection Now'}
              </button>
              <span className="text-[10px] text-slate-500">Sends a real test request to the device endpoint.</span>
            </div>
            {connectionResult ? (
              <div className={`mt-2 flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[10px] ${connectionResult.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                {connectionResult.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                <span><strong>{connectionResult.ok ? 'Connected' : 'Failed'}{connectionResult.status ? ` · HTTP ${connectionResult.status}` : ''}:</strong> {connectionResult.message}</span>
              </div>
            ) : null}
            <div className="mt-3 rounded-xl border border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50 p-3">
              <h4 className="text-xs font-black text-teal-900">Setup Instructions</h4>
              <ol className="mt-1 space-y-1.5 text-[10px] text-teal-800">
                <li>1. Configure your DICOM modality or middleware to send images to:</li>
                <li className="flex items-center gap-1 rounded-lg bg-white/80 px-2 py-1 font-mono ring-1 ring-teal-100"><Link2 className="h-3 w-3 shrink-0" /> <span className="truncate">{setupEndpoint}</span><button type="button" onClick={() => void copy(setupEndpoint, 'Endpoint')} className="ml-auto shrink-0 rounded p-0.5 hover:bg-teal-100"><Copy className="h-3 w-3" /></button></li>
                <li>2. Set the API key in the request header:</li>
                <li className="flex items-center gap-1 rounded-lg bg-white/80 px-2 py-1 font-mono ring-1 ring-teal-100"><KeyRound className="h-3 w-3 shrink-0" /> X-Device-API-Key: {apiModal.apiKey.slice(0, 18)}… <button type="button" onClick={() => void copy(`X-Device-API-Key: ${apiModal.apiKey}`, 'Header')} className="ml-auto shrink-0 rounded p-0.5 hover:bg-teal-100"><Copy className="h-3 w-3" /></button></li>
                <li>3. Send DICOM files as multipart/related or application/dicom.</li>
              </ol>
            </div>
            <button type="button" onClick={() => setApiModal(null)} className="mt-4 w-full rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-black text-white shadow-lg shadow-emerald-600/20 hover:from-emerald-700 hover:to-teal-700">Done</button>
            </div>
          </div>
        </div>
      ) : null}

      {detail ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setDetail(null)} />
          <div className="radiology-popup-indigo relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-indigo-200 bg-white shadow-2xl shadow-indigo-950/25">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 px-5 py-4 text-white shadow-lg shadow-indigo-900/20">
              <h2 className="flex items-center gap-2 text-sm font-black"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25"><ScanLine className="h-4 w-4" /></span> {detail.kind === 'study' ? 'Study Details' : 'Image Details'}</h2>
              <button type="button" onClick={() => setDetail(null)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5">
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1.2fr]">
              <div className="flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-gradient-to-br from-slate-900 to-indigo-950 p-4 text-center text-white">
                <ScanLine className="h-12 w-12 text-cyan-200" />
                <p className="mt-2 text-xs font-black">DICOM Preview</p>
                <p className="text-[10px] text-slate-300">{detail.kind === 'study' ? `${detail.study.imageCount} image(s)` : detail.image.imageNumber}</p>
                <p className="mt-2 rounded bg-white/10 px-2 py-1 text-[9px]">Viewer is ready for a connected DICOM gateway</p>
              </div>
              <div className="space-y-2">
                <div className="rounded-lg border border-indigo-100 bg-gradient-to-r from-indigo-50 to-violet-50 p-2.5">
                  <p className="text-[9px] font-black uppercase tracking-widest text-indigo-400">Patient</p>
                  <p className="text-xs font-bold text-slate-800">{detail.kind === 'study' ? detail.study.patientName : detail.image.patientName}</p>
                  <p className="text-[10px] text-slate-500">{detail.kind === 'study' ? detail.study.patientId : detail.image.patientId}</p>
                </div>
                <div className="rounded-lg border border-violet-100 bg-gradient-to-r from-violet-50 to-fuchsia-50 p-2.5">
                  <p className="text-[9px] font-black uppercase tracking-widest text-violet-400">Study</p>
                  <p className="text-xs font-bold text-slate-800">{detail.kind === 'study' ? detail.study.studyDescription : detail.image.studyDescription}</p>
                  <p className="text-[10px] text-slate-500">{detail.kind === 'study' ? `${detail.study.seriesCount} series · ${detail.study.imageCount} image(s)` : `${detail.image.seriesCount} series · ${detail.image.imageCount} image(s)`}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-slate-50 p-2 ring-1 ring-inset ring-slate-100"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Modality</p><p className="text-xs font-bold text-slate-800">{detail.kind === 'study' ? detail.study.modality : detail.image.modality}</p></div>
                  <div className="rounded-lg bg-slate-50 p-2 ring-1 ring-inset ring-slate-100"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Received</p><p className="text-[10px] font-bold text-slate-800">{new Date(detail.kind === 'study' ? detail.study.receivedAt : detail.image.receivedAt).toLocaleString('en-IN')}</p></div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className={`rounded px-2 py-0.5 text-[9px] font-black ${matchBadge[detail.kind === 'study' ? detail.study.matchStatus : detail.image.matchStatus]}`}>{detail.kind === 'study' ? detail.study.matchStatus : detail.image.matchStatus}</span>
                  <span className={`rounded px-2 py-0.5 text-[9px] font-black ${statusBadge[detail.kind === 'study' ? detail.study.status : detail.image.status]}`}>{detail.kind === 'study' ? detail.study.status : detail.image.status}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-600">{detail.kind === 'study' ? detail.study.deviceName : detail.image.deviceName}</span>
                </div>
                {detail.kind === 'image' && detail.image.notes ? <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-800">{detail.image.notes}</p> : null}
              </div>
            </div>
            {detail.kind === 'study' ? (
              <div className="mt-3">
                <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500">Images in this study</h3>
                <div className="mt-1 space-y-1">
                  {detail.study.images.map((image) => <div key={image.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px]"><span className="font-mono font-bold text-slate-700">{image.imageNumber}</span><span className="text-slate-500">{image.seriesCount} series · {image.imageCount} image(s)</span><span className={`rounded px-1.5 py-0.5 font-black ${statusBadge[image.status]}`}>{image.status}</span></div>)}
                </div>
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {(detail.kind === 'study' ? detail.study.matchStatus : detail.image.matchStatus) === 'unmatched' ||
              (detail.kind === 'study' ? detail.study.matchStatus : detail.image.matchStatus) === 'multiple' ? (
                <button type="button" onClick={() => matchStudy(detail.kind === 'study' ? detail.study.images : [detail.image])} className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-xs font-bold text-violet-700">Match to Study</button>
              ) : null}
              {(detail.kind === 'study' ? detail.study.status : detail.image.status) === 'pending' ? (
                <>
                  <button type="button" onClick={() => reject(detail.kind === 'study' ? detail.study.images : [detail.image])} className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700">Reject</button>
                  <button type="button" onClick={() => approve(detail.kind === 'study' ? detail.study.images : [detail.image])} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white">Approve & Apply</button>
                </>
              ) : null}
              <button type="button" onClick={() => setDetail(null)} className="rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50">Close</button>
            </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
