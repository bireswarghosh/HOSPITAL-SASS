'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Database,
  Globe2,
  Hospital,
  Mic,
  MicOff,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserRound,
} from 'lucide-react'
import { AiHero } from './ai-ui'
import BloodResultCards from './blood-result-cards'
import ChartBars from './chart-bars'
import { logVoiceHistory } from '@/lib/voice-history-log'

type TableData = {
  title?: string
  columns: string[]
  rows: (string | number)[][]
  summary?: string | null
  alerts?: string | null
  chart?: { title?: string; labels: string[]; values: number[] } | null
}

type Message = {
  id: number
  type: 'ai' | 'user'
  text: string
  tableData?: TableData | null
  bloodBanks?: BloodChatBank[]
  groupLabel?: string
  suggestions?: string[]
  timestamp: string
}

type BloodChatBank = {
  name: string
  phone: string | null
  available: boolean
  availabilityText: string
  updatedAt: string | null
  address: string | null
}

type RealPatient = {
  source: 'IPD' | 'OPD' | 'APP'
  id: string
  name: string
  phone: string | null
  age: number | null
  gender: string | null
  department: string | null
  bed: string | null
  doctor: string | null
  date: string | null
  status: string | null
  display: string
}

type PatientSummary = {
  source: 'IPD' | 'OPD' | 'APP'
  patient: {
    id: string
    mrn: string
    name: string
    age: number | null
    gender: string | null
    phone: string | null
    department: string | null
    bed: string | null
    doctor: string | null
    diagnosis: string | null
    admitted: string | null
    status: string | null
    bloodGroup: string | null
  }
  visits: Record<string, unknown>[]
  medications: Record<string, unknown>[]
  tests: Record<string, unknown>[]
  emr: { diagnosis: string[]; complaints: string[]; pastHistory: string[]; investigations: string[] }
  discharge: Record<string, unknown> | null
}

type ClinicalResponse = { text: string; tableData?: TableData | null; bloodBanks?: BloodChatBank[]; groupLabel?: string; suggestions?: string[] }
type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

const LANGUAGES = [
  ['en-US', 'English', 'EN'],
  ['hi-IN', 'Hindi', 'HI'],
  ['bn-BD', 'Bengali', 'BN'],
  ['ta-IN', 'Tamil', 'TA'],
  ['te-IN', 'Telugu', 'TE'],
  ['mr-IN', 'Marathi', 'MR'],
  ['gu-IN', 'Gujarati', 'GU'],
  ['kn-IN', 'Kannada', 'KN'],
  ['ml-IN', 'Malayalam', 'ML'],
  ['ur-IN', 'Urdu', 'UR'],
  ['ar-SA', 'Arabic', 'AR'],
  ['es-ES', 'Spanish', 'ES'],
  ['fr-FR', 'French', 'FR'],
  ['de-DE', 'German', 'DE'],
  ['zh-CN', 'Chinese', 'ZH'],
  ['ja-JP', 'Japanese', 'JA'],
  ['pt-BR', 'Portuguese', 'PT'],
  ['ru-RU', 'Russian', 'RU'],
  ['th-TH', 'Thai', 'TH'],
  ['vi-VN', 'Vietnamese', 'VI'],
] as const

const romanizedMap: Record<string, string> = {
  baki: 'pending', aaj: 'today', dikhao: 'show', paisa: 'revenue', paise: 'revenue',
  kamra: 'ward', operation: 'surgery', chutti: 'discharge', khoon: 'blood',
  karmchari: 'staff', dawa: 'pharmacy', sehat: 'health', bistar: 'bed', kam: 'low',
  jaanch: 'lab', rapat: 'report', nars: 'nurse', daactar: 'doctor',
  chahiye: 'need', chahie: 'need', chahiyee: 'need',
}

const startWords = ['start', 'begin', 'listen', 'shuru', 'shuru karo', 'bol', 'bolna', 'bolu', 'bolo', 'suno', 'suniye', 'haan bolo', 'start karo', 'begin karo']

const clinicalActions = [
  'Analyze patient vitals',
  'Review lab reports',
  'Check medications',
  'Generate health score',
  'Detect risks',
  'Generate discharge summary',
  'Check drug interactions',
  'Nursing shift handover',
]

const erpActions = [
  'Help — what can you answer?',
  'Hospital overview',
  'OPD dashboard',
  'IPD dashboard',
  'Laboratory query',
  'Test status',
  'OPD last 7 days',
  'Pending reports last 7 days',
  'Revenue this month',
  'Booking dashboard summary',
  'OPD queue today',
  'Visit entry today',
  'Find patient',
  'Diagnosis list',
  'Doctor list',
  'Doctor-wise appointments',
  'Loyalty points',
  'Health cards',
  'WhatsApp broadcasts',
  'IPD census',
  'Admissions today',
  'Lab reports pending',
  'Payments today',
  'Free beds',
  'Blood bank O+ve',
  'Ambulance trips',
  'Appointments today',
  'Nursing bookings',
  'Show ICU occupancy',
  'OT schedule',
  "Today's collections",
  'Compare revenue with last month',
  'Unpaid final bills',
  'Patient discharge list',
  'Low stock medicines',
  'Pending admissions',
]

function translateVoiceInput(text: string): string {
  let result = text.toLowerCase().trim()
  for (const [local, english] of Object.entries(romanizedMap)) {
    result = result.replace(new RegExp(`\\b${local}\\b`, 'gi'), english)
  }
  const phrases: [string, string][] = [
    ['icu bed', 'ICU occupancy'], ['icu occupancy', 'ICU occupancy'],
    ['ward bed', 'ward occupancy'], ['ward occupancy', 'ward occupancy'],
    ['surgery schedule', 'surgery schedule'], ['baki bill', 'unpaid final bills'],
    ['pending admission', 'pending admissions'], ['today revenue', 'today collections'],
    ['booking dashboard', 'booking dashboard summary'], ['booking status', 'booking dashboard summary'],
    ['opd dashboard', 'OPD dashboard'], ['opd summary', 'OPD dashboard'], ['opd collection', 'OPD dashboard'],
    ['ipd dashboard', 'IPD dashboard'], ['ipd summary', 'IPD dashboard'], ['admission summary', 'IPD dashboard'],
    ['lab query', 'laboratory query'], ['laboratory', 'laboratory query'], ['test status', 'laboratory query'],
    ['overview', 'hospital overview'], ['daily summary', 'hospital overview'], ['command center', 'hospital overview'],
    ['doctor wise', 'doctor-wise appointments'], ['doctor list', 'doctor list'],
    ['visit entry', 'visit entry today'], ['opd queue', 'OPD queue today'],
    ['diagnosis', 'diagnosis list'], ['loyalty', 'loyalty points'],
    ['health card', 'health cards'], ['whatsapp', 'WhatsApp broadcasts'],
    ['broadcast', 'WhatsApp broadcasts'], ['blood availability', 'blood bank status'],
  ]
  for (const [phrase, query] of phrases) if (result.includes(phrase)) return query
  if (result.includes('dashboard')) {
    if (result.includes('opd') || result.includes('outdoor')) return 'OPD dashboard'
    if (result.includes('ipd') || result.includes('indoor') || result.includes('admission')) return 'IPD dashboard'
    return 'hospital overview'
  }
  if (result.includes('laboratory') || result.includes('lab query') || result.includes('test status')) return 'laboratory query'
  if (result.includes('overview') || result.includes('command center') || result.includes('daily summary')) return 'hospital overview'
  if (result.includes('booking')) return 'booking dashboard summary'
  if (result.includes('doctor')) return result.includes('appointment') ? 'doctor-wise appointments' : 'doctor list'
  if (result.includes('loyalty') || result.includes('reward points')) return 'loyalty points'
  if (result.includes('health card') || result.includes('membership card')) return 'health cards'
  if (result.includes('whatsapp') || result.includes('broadcast') || result.includes('campaign') || result.includes('marketing')) return 'WhatsApp broadcasts'
  if (result.includes('diagnosis') || result.includes('dia report')) return 'diagnosis list'
  if (result.includes('visit entry') || result.includes('outdoor visit')) return 'visit entry today'
  if (result.includes('find patient') || result.includes('search patient') || result.includes('registration')) return result
  if (result.includes('icu')) return 'ICU occupancy'
  if (result.includes('stock')) return 'low stock medicines'
  if (result.includes('revenue')) return 'today collections'
  if (result.includes('ward')) return 'ward occupancy'
  if (result.includes('pending')) return 'unpaid final bills'
  if (result.includes('show')) return 'ICU occupancy'
  return result
}

const isStartCommand = (text: string) => startWords.some((word) => [word, `${word}!`, `${word}.`].includes(text.toLowerCase().trim()))

function fuzzy(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase()
  return keywords.some((keyword) => {
    const words = keyword.split(' ')
    if (words.length === 1) return lower.includes(words[0]) || lower.includes(words[0].slice(0, Math.max(3, words[0].length - 1)))
    return words.every((word) => lower.includes(word))
  })
}

function ChatTable({ table }: { table: TableData }) {
  const phoneRe = /^[+\d][\d\s-]{6,}$/
  return (
    <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {table.title ? (
        <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
          <span className="text-[11px] font-black text-slate-800">{table.title}</span>
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-[10px]">
          <thead>
            <tr className="bg-gradient-to-r from-indigo-500 to-violet-500 text-white">
              {table.columns.map((column) => <th key={column} className="whitespace-nowrap px-3 py-2 font-black">{column}</th>)}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rowIndex) => (
              <tr key={rowIndex} className={rowIndex % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                {row.map((cell, cellIndex) => {
                  const value = String(cell)
                  const lower = value.toLowerCase()
                  const tone = /critical|high|abnormal|cancelled/.test(lower)
                    ? 'text-rose-600 font-bold'
                    : /pending|low/.test(lower)
                      ? 'text-amber-600'
                      : /normal|reported|completed|approved/.test(lower)
                        ? 'text-emerald-600'
                        : 'text-slate-600'
                  const isPhone = phoneRe.test(value.replace(/,/g, '').trim()) && /\d{7,}/.test(value)
                  return (
                    <td key={cellIndex} className={`whitespace-nowrap border-b border-slate-100 px-3 py-1.5 ${tone}`}>
                      {isPhone ? (
                        <a href={`tel:${value.replace(/\s+/g, '')}`} className="font-bold text-emerald-700 underline">
                          {value}
                        </a>
                      ) : (
                        value
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.summary || table.alerts ? (
        <div className="space-y-1 border-t border-slate-100 bg-slate-50 px-3 py-2">
          {table.summary ? <p className="text-[10px] text-slate-500">{table.summary}</p> : null}
          {table.alerts ? <p className="flex items-start gap-1 text-[10px] font-semibold text-rose-600"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {table.alerts}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

function renderText(text: string) {
  return text.split('\n').map((line, index) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g)
    return (
      <div key={index}>
        {parts.map((part, partIndex) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={partIndex}>{part.replace(/\*\*/g, '')}</strong>
          ) : (
            <span key={partIndex}>{part}</span>
          )
        )}
      </div>
    )
  })
}

function vitalsTable(summary: PatientSummary): TableData | null {
  if (!summary.visits.length) return null
  return {
    title: 'Vitals — Recent Visits',
    columns: ['Date', 'Time', 'BP', 'Temp', 'Weight', 'Doctor'],
    rows: summary.visits.slice(0, 10).map((visit) => [
      visit.PVisitDate ? new Date(String(visit.PVisitDate)).toLocaleDateString() : '—',
      String(visit.vTime ?? '—'),
      visit.BpMax || visit.BpMin ? `${String(visit.BpMin ?? '—')}/${String(visit.BpMax ?? '—')}` : '—',
      visit.Temperatare ? `${String(visit.Temperatare)}°F` : '—',
      visit.Weight ? `${String(visit.Weight)} kg` : '—',
      String(visit.DoctorName ?? '—'),
    ]),
    summary: `${summary.visits.length} visit(s) on file.`,
    alerts: summary.visits.some((visit) => Number(visit.BpMax ?? 0) >= 140 || Number(visit.Temperatare ?? 0) >= 100) ? 'Some recent observations are outside normal range — review clinically.' : null,
  }
}

function clinicalResponse(question: string, summary: PatientSummary | null): ClinicalResponse {
  if (!summary) {
    return { text: 'Select a real patient first — use the 🌐 All / IPD / OPD / App pool above, search, then pick one from the dropdown.' }
  }
  const patient = summary.patient

  if (fuzzy(question, ['vital', 'heart', 'pulse', 'bp', 'blood pressure', 'temperature', 'oxygen', 'spo2', 'analyze vitals'])) {
    const table = vitalsTable(summary)
    return table
      ? { text: `**Vitals for ${patient.name}** (${patient.mrn}) from real OPD visit records.`, tableData: table }
      : { text: `No visit vitals are stored for ${patient.name}. IPD vital observations are not available in the current schema for this admission.` }
  }

  if (fuzzy(question, ['lab', 'report', 'test result', 'blood test', 'review lab'])) {
    if (!summary.tests.length) return { text: `No diagnostic tests are linked to ${patient.name} in the current database.` }
    return {
      text: `**Lab / diagnostic tests for ${patient.name}** (${patient.mrn})`,
      tableData: {
        title: 'Diagnostic Tests',
        columns: ['Case', 'Test', 'Case Date', 'Report Date', 'Status'],
        rows: summary.tests.map((test) => [
          String(test.CaseNo ?? '—'),
          String(test.test_name ?? '—'),
          test.CaseDate ? new Date(String(test.CaseDate)).toLocaleDateString() : '—',
          test.ReportDate ? new Date(String(test.ReportDate)).toLocaleDateString() : '—',
          test.cancelled === '1' || test.cancelled === 'Y' ? 'Cancelled' : test.ReportDate ? 'Reported' : 'Pending',
        ]),
        summary: `${summary.tests.length} test line(s) found.`,
        alerts: summary.tests.some((test) => !test.ReportDate && test.cancelled !== '1' && test.cancelled !== 'Y') ? 'Some tests are still pending.' : null,
      },
    }
  }

  if (fuzzy(question, ['medication', 'med', 'medicine', 'tablet', 'drug', 'prescription', 'check med'])) {
    if (!summary.medications.length) return { text: `No prescribed medicines are stored for ${patient.name}.` }
    return {
      text: `**Medications for ${patient.name}** (${patient.mrn}) from real prescription records.`,
      tableData: {
        title: 'Prescribed Medicines',
        columns: ['Medicine', 'Dose', 'Unit', 'Days'],
        rows: summary.medications.map((med) => [String(med.medicine ?? '—'), String(med.dose ?? '—'), String(med.unit ?? '—'), String(med.days ?? '—')]),
        summary: `${summary.medications.length} medicine line(s).`,
        alerts: summary.medications.length >= 5 ? 'Multiple medicines are prescribed — review interactions and duplications.' : null,
      },
    }
  }

  if (fuzzy(question, ['health score', 'health', 'score', 'overall health'])) {
    const agePenalty = Number(patient.age ?? 0) > 60 ? 10 : 0
    const medPenalty = Math.min(15, summary.medications.length * 2)
    const pendingTests = summary.tests.filter((test) => !test.ReportDate && test.cancelled !== '1' && test.cancelled !== 'Y').length
    const score = Math.max(20, 80 - agePenalty - medPenalty - Math.min(15, pendingTests * 3))
    return {
      text: `**Derived health score for ${patient.name}**: ${score}/100`,
      tableData: {
        title: 'Health Score Components',
        columns: ['Component', 'Value'],
        rows: [
          ['Base score', 80],
          ['Age adjustment', -agePenalty],
          ['Medication load adjustment', -medPenalty],
          ['Pending tests adjustment', -Math.min(15, pendingTests * 3)],
          ['Final score', score],
        ],
        summary: 'Score is derived from real age, medication count and pending diagnostic tests.',
        alerts: score < 50 ? 'Low derived score — prioritise clinical review.' : null,
      },
    }
  }

  if (fuzzy(question, ['risk', 'risks', 'danger', 'threat', 'detect risk'])) {
    const risks: (string | number)[][] = []
    if (Number(patient.age ?? 0) >= 60) risks.push(['Age-related risk', 'Moderate', 'Age 60+'])
    if (summary.medications.length >= 5) risks.push(['Polypharmacy', 'High', `${summary.medications.length} medicines`])
    if (summary.tests.some((test) => !test.ReportDate && test.cancelled !== '1' && test.cancelled !== 'Y')) risks.push(['Pending investigations', 'Moderate', 'Unreported tests'])
    if (summary.emr.diagnosis.length) risks.push(['Diagnosis complexity', 'Moderate', summary.emr.diagnosis.join(', ').slice(0, 80)])
    return {
      text: `**Derived risk signals for ${patient.name}**`,
      tableData: {
        title: 'Risk Signals',
        columns: ['Risk', 'Level', 'Evidence'],
        rows: risks.length ? risks : [['No derived risk signals', 'Low', 'Insufficient real data']],
        summary: `${risks.length} derived signal(s).`,
        alerts: risks.some((risk) => risk[1] === 'High') ? 'High-risk signal detected from real prescription data.' : null,
      },
    }
  }

  if (fuzzy(question, ['discharge', 'leaving', 'going home'])) {
    if (summary.discharge) {
      return {
        text: `**Discharge record for ${patient.name}** (${patient.mrn})`,
        tableData: {
          title: 'Discharge Certificate',
          columns: ['Certificate', 'Date', 'Type', 'Remarks'],
          rows: [[String(summary.discharge.DisCerNo ?? '—'), summary.discharge.DisCerDate ? new Date(String(summary.discharge.DisCerDate)).toLocaleDateString() : '—', String(summary.discharge.DiscType ?? '—'), String(summary.discharge.Remarks ?? '—')]],
          summary: 'Discharge data read from the live discert table.',
          alerts: null,
        },
      }
    }
    return {
      text: `No discharge certificate is stored for ${patient.name}.\n\n**Current record:** ${patient.status} · ${patient.department ?? '—'} · Bed ${patient.bed ?? '—'}\n**Doctor:** ${patient.doctor ?? '—'}\n**Diagnosis:** ${patient.diagnosis ?? '—'}`,
    }
  }

  if (fuzzy(question, ['drug interaction', 'interaction', 'medicine interaction'])) {
    return {
      text: `**Medication interaction review for ${patient.name}**`,
      tableData: {
        title: 'Current Prescriptions',
        columns: ['Medicine', 'Dose', 'Days'],
        rows: summary.medications.length ? summary.medications.map((med) => [String(med.medicine ?? '—'), String(med.dose ?? '—'), String(med.days ?? '—')]) : [['No medicines on file', '—', '—']],
        summary: 'A clinical interaction engine is not configured; this lists the real prescription set for review.',
        alerts: summary.medications.length >= 5 ? 'Polypharmacy — review interactions manually.' : null,
      },
    }
  }

  if (fuzzy(question, ['nursing', 'shift', 'handover', 'nurse'])) {
    return {
      text: `**Nursing handover for ${patient.name}**\n\n**Status:** ${patient.status}\n**Location:** ${patient.department ?? '—'} / ${patient.bed ?? '—'}\n**Doctor:** ${patient.doctor ?? '—'}`,
      tableData: {
        title: 'Handover Data',
        columns: ['Category', 'Details'],
        rows: [
          ['Diagnosis', summary.emr.diagnosis.join(', ') || patient.diagnosis || '—'],
          ['Complaints', summary.emr.complaints.join(', ') || '—'],
          ['Past history', summary.emr.pastHistory.join(', ') || '—'],
          ['Medicines', `${summary.medications.length} prescribed line(s)`],
          ['Pending tests', `${summary.tests.filter((test) => !test.ReportDate).length} pending`],
        ],
        summary: 'Compiled from admission/registration, EMR and prescription tables.',
        alerts: summary.medications.length >= 5 ? 'High medication load — verify before handover.' : null,
      },
    }
  }

  return {
    text: `**${patient.name}** (${patient.mrn})\n\nSource: ${summary.source}\nDepartment: ${patient.department ?? '—'}\nBed: ${patient.bed ?? '—'}\nDoctor: ${patient.doctor ?? '—'}\nDiagnosis: ${patient.diagnosis ?? '—'}\n\nReal data loaded: ${summary.visits.length} visit(s), ${summary.medications.length} medicine line(s), ${summary.tests.length} diagnostic test line(s). Try the quick actions for vitals, labs, medicines, risk, health score, discharge or handover.`,
  }
}

async function erpResponse(command: string): Promise<ClinicalResponse> {
  const response = await fetch(`/api/ai/voice?command=${encodeURIComponent(command)}`, { cache: 'no-store' }).then((res) => res.json())
  if (!response.success) throw new Error(response.message ?? 'ERP query failed')
  return { text: response.data.text, tableData: response.data.tableData, bloodBanks: response.data.bloodBanks, groupLabel: response.data.groupLabel, suggestions: response.data.suggestions }
}

export default function AiChatPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      type: 'ai',
      text: 'Welcome to Hospital AI Copilot. Select a real IPD, OPD or App patient for clinical analysis, or use ERP AI for live hospital data. I only read records — I never modify anything.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ])
  const [inputText, setInputText] = useState('')
  const [activeMode, setActiveMode] = useState<'clinical' | 'erp'>('clinical')
  const [patients, setPatients] = useState<RealPatient[]>([])
  const [patientsLoading, setPatientsLoading] = useState(true)
  const [patientSource, setPatientSource] = useState<'all' | 'ipd' | 'opd' | 'app'>('all')
  const [patientSearch, setPatientSearch] = useState('')
  const [selectedKey, setSelectedKey] = useState('')
  const [summary, setSummary] = useState<PatientSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [isTyping, setIsTyping] = useState(false)
  const [langCode, setLangCode] = useState('en-US')
  const [voiceError, setVoiceError] = useState('')
  const [interimText, setInterimText] = useState('')
  const [isListening, setIsListening] = useState(false)
  const [supported, setSupported] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const sendRef = useRef<(text?: string) => void>(() => {})
  const idRef = useRef(100)

  const selectedPatient = patients.find((patient) => `${patient.source}:${patient.id}` === selectedKey) ?? null
  const quickActions = activeMode === 'clinical' ? clinicalActions : erpActions
  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase()
    if (!q) return patients
    return patients.filter((patient) =>
      `${patient.name ?? ''} ${patient.phone ?? ''} ${patient.id} ${patient.department ?? ''}`.toLowerCase().includes(q)
    )
  }, [patients, patientSearch])

  useEffect(() => {
    let cancelled = false
    setPatientsLoading(true)
    setSelectedKey('')
    setSummary(null)
    fetch(`/api/ai/patients?source=${patientSource}&limit=500`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled || !response.success) return
        const list = (response.data ?? []) as RealPatient[]
        setPatients(list)
      })
      .catch(() => {
        if (!cancelled) setPatients([])
      })
      .finally(() => {
        if (!cancelled) setPatientsLoading(false)
      })
    return () => { cancelled = true }
  }, [patientSource])

  useEffect(() => {
    if (!selectedKey) return
    const [source, ...rest] = selectedKey.split(':')
    const id = rest.join(':')
    let cancelled = false
    setSummaryLoading(true)
    setSummary(null)
    fetch(`/api/ai/patient-summary?source=${encodeURIComponent(source)}&id=${encodeURIComponent(id)}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (!cancelled && response.success) setSummary(response.data as PatientSummary)
      })
      .catch(() => {
        if (!cancelled) setSummary(null)
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false)
      })
    return () => { cancelled = true }
  }, [selectedKey])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  const startVoice = useCallback(() => {
    if (!recognitionRef.current) {
      setVoiceError('Speech recognition is not supported in this browser.')
      return
    }
    setVoiceError('')
    setInterimText('')
    try {
      recognitionRef.current.lang = langCode
      recognitionRef.current.start()
      setIsListening(true)
    } catch {
      setVoiceError('Could not start voice recognition.')
    }
  }, [langCode])

  const stopVoice = useCallback(() => {
    recognitionRef.current?.stop()
    setIsListening(false)
    setInterimText('')
  }, [])

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!Ctor) return
    const recognition = new Ctor()
    recognition.continuous = false
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    recognition.lang = langCode
    recognition.onresult = (event) => {
      let interim = ''
      let final = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i][0]?.transcript ?? ''
        if (event.results[i].isFinal) final += transcript
        else interim += transcript
      }
      setInterimText(interim)
      if (final) {
        const translated = translateVoiceInput(final)
        if (isStartCommand(translated)) {
          setInterimText('')
          window.setTimeout(() => startVoice(), 300)
          return
        }
        setInputText(translated)
        window.setTimeout(() => sendRef.current(translated), 300)
      }
    }
    recognition.onerror = (event) => {
      const messages: Record<string, string> = {
        'no-speech': 'No speech detected. Please try again.',
        'audio-capture': 'Microphone not found. Check your device.',
        'not-allowed': 'Microphone access denied. Allow mic in browser settings.',
        network: 'Network error. Check your connection.',
      }
      setVoiceError(messages[event.error] ?? 'Voice recognition error')
      setIsListening(false)
      setInterimText('')
    }
    recognition.onend = () => {
      setIsListening(false)
      setInterimText('')
    }
    recognitionRef.current = recognition
    setSupported(true)
    return () => recognition.abort()
  }, [langCode, startVoice])

  useEffect(() => {
    if (recognitionRef.current) recognitionRef.current.lang = langCode
  }, [langCode])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (event.code !== 'Space' || target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT') return
      event.preventDefault()
      if (isListening) stopVoice()
      else startVoice()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [isListening, startVoice, stopVoice])

  const handleSend = async (text?: string) => {
    const rawText = (text ?? inputText).trim()
    if (!rawText || isTyping) return
    if (isStartCommand(rawText)) {
      setInputText('')
      startVoice()
      return
    }
    const question = translateVoiceInput(rawText)
    idRef.current += 1
    setMessages((prev) => [...prev, { id: idRef.current, type: 'user', text: rawText, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }])
    setInputText('')
    setIsTyping(true)
    try {
      let response: ClinicalResponse
      if (activeMode === 'clinical') {
        response = clinicalResponse(question, summary)
      } else {
        response = await erpResponse(question)
        logVoiceHistory({ original: rawText, translated: question, lang: langCode, confidence: '100%', resultTitle: response.text.split('\n')[0]?.slice(0, 255) ?? null, success: true })
      }
      idRef.current += 1
      setMessages((prev) => [...prev, { id: idRef.current, type: 'ai', text: response.text, tableData: response.tableData ?? null, bloodBanks: response.bloodBanks, groupLabel: response.groupLabel, suggestions: response.suggestions, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }])
    } catch (error) {
      idRef.current += 1
      setMessages((prev) => [...prev, { id: idRef.current, type: 'ai', text: error instanceof Error ? error.message : 'The query failed.', timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }])
    } finally {
      setIsTyping(false)
    }
  }

  useEffect(() => {
    sendRef.current = handleSend
  })

  return (
    <div className="space-y-4">
      <AiHero
        icon={Bot}
        title="Hospital AI Copilot"
        subtitle="Real IPD/OPD patient context and live ERP queries with voice commands in 20+ languages."
        tone="from-indigo-950 via-violet-950 to-slate-950"
        badges={['Real patients', 'Live ERP data', 'Voice in 20+ languages']}
        actions={
          <Link href="/ai/dashboard" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20">
            <ArrowLeft className="h-3.5 w-3.5" /> AI Dashboard
          </Link>
        }
      />

      <style>{`
        @keyframes typingBounce { 0%,60%,100% { transform: translateY(0); opacity: .4; } 30% { transform: translateY(-5px); opacity: 1; } }
        @keyframes voicePulse { 0%,100% { opacity: 1; } 50% { opacity: .6; } }
        @keyframes voiceBar { 0% { transform: scaleY(.3); } 100% { transform: scaleY(1); } }
        .ai-typing-dot { animation: typingBounce 1.4s infinite ease-in-out; }
      `}</style>

      <div className="grid gap-3 lg:grid-cols-[290px_1fr]" style={{ minHeight: '540px' }}>
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="flex items-center gap-2 text-xs font-black text-slate-900"><Settings2 className="h-4 w-4 text-indigo-500" /> Settings</h2>

            <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              <button type="button" onClick={() => setActiveMode('clinical')} className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-[10px] font-black transition ${activeMode === 'clinical' ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow' : 'text-slate-500'}`}><Stethoscope className="h-3.5 w-3.5" /> Clinical AI</button>
              <button type="button" onClick={() => setActiveMode('erp')} className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-[10px] font-black transition ${activeMode === 'erp' ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow' : 'text-slate-500'}`}><Hospital className="h-3.5 w-3.5" /> ERP AI</button>
            </div>

            <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-indigo-700"><Globe2 className="h-3 w-3" /> Voice</p>
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[8px] font-black text-indigo-600">{LANGUAGES.find(([code]) => code === langCode)?.[2]}</span>
              </div>
              <select value={langCode} onChange={(e) => setLangCode(e.target.value)} className="mt-2 h-8 w-full rounded-lg border border-indigo-200 bg-white px-2 text-[10px] font-semibold text-slate-700 outline-none">
                {LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
              <div className="mt-2 flex items-center gap-2">
                <button type="button" onClick={isListening ? stopVoice : startVoice} className={`flex h-9 w-9 items-center justify-center rounded-xl text-white shadow ${isListening ? 'animate-pulse bg-gradient-to-br from-rose-500 to-red-600' : 'bg-gradient-to-br from-indigo-500 to-violet-600'}`}>{isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button>
                <div className="min-w-0 flex-1">
                  {isListening ? (
                    <div className="flex items-center gap-1.5">
                      <div className="flex items-end gap-0.5" style={{ height: 14 }}>{[0.3, 0.6, 1, 0.7, 0.4].map((height, index) => <span key={index} className="w-0.5 rounded-full bg-rose-500" style={{ height: `${height * 14}px`, animation: `voiceBar .8s ease-in-out ${index * 0.1}s infinite alternate` }} />)}</div>
                      <span className="text-[8px] font-black text-rose-600" style={{ animation: 'voicePulse 1.5s infinite' }}>LIVE</span>
                    </div>
                  ) : <p className="text-[8px] leading-relaxed text-slate-400">Tap mic, press <kbd className="rounded bg-white px-1 text-[7px] ring-1 ring-slate-200">Space</kbd>, or say “start”.</p>}
                </div>
              </div>
              {interimText ? <p className="mt-1 truncate text-[9px] italic text-slate-500">{interimText}</p> : null}
              {voiceError ? <p className="mt-1 text-[9px] text-rose-600">{voiceError}</p> : null}
              {!supported ? <p className="mt-1 text-[8px] text-amber-600">Speech recognition is unavailable in this browser.</p> : null}
            </div>

            {activeMode === 'clinical' ? (
              <div className="mt-3">
                <p className="mb-1 flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-slate-500"><UserRound className="h-3 w-3" /> Select Real Patient</p>
                <div className="mb-1.5 flex gap-1">
                  {(['all', 'ipd', 'opd', 'app'] as const).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setPatientSource(src)}
                      className={`flex-1 rounded-lg px-1 py-1.5 text-[9px] font-black uppercase transition ${patientSource === src ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                    >
                      {src === 'all' ? '🌐 All' : src.toUpperCase()}
                    </button>
                  ))}
                </div>
                <input
                  value={patientSearch}
                  onChange={(e) => setPatientSearch(e.target.value)}
                  placeholder="Search name / phone / id…"
                  maxLength={100}
                  className="mb-1.5 h-9 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-[10px] font-semibold outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
                <select value={selectedKey} onChange={(e) => setSelectedKey(e.target.value)} disabled={patientsLoading} className="h-9 w-full rounded-xl border border-slate-300 bg-white px-2 text-[10px] font-semibold disabled:opacity-60">
                  {patientsLoading ? <option value="">Loading patients…</option> : null}
                  {!patientsLoading ? <option value="">— Select a patient ({filteredPatients.length}) —</option> : null}
                  {!patientsLoading && filteredPatients.length === 0 ? <option value="" disabled>No patients found</option> : null}
                  {filteredPatients.map((patient) => <option key={`${patient.source}:${patient.id}`} value={`${patient.source}:${patient.id}`}>{patient.source} · {patient.display}</option>)}
                </select>
                {!selectedPatient && !patientsLoading ? (
                  <p className="mt-1.5 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-2.5 py-2 text-center text-[9px] font-semibold text-slate-400">No patient selected — pick one above to unlock clinical analysis. ERP mode needs no patient.</p>
                ) : null}
                {selectedPatient ? (
                  <div className="mt-2 rounded-xl bg-slate-50 p-2.5 text-[9px] text-slate-500 ring-1 ring-inset ring-slate-100">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[10px] font-black text-slate-800">{selectedPatient.name}</p>
                      <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-black ${selectedPatient.source === 'IPD' ? 'bg-indigo-50 text-indigo-700' : selectedPatient.source === 'APP' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>{selectedPatient.source}</span>
                    </div>
                    <p className="mt-0.5">{selectedPatient.age ?? '—'}y {selectedPatient.gender ?? ''} · {selectedPatient.department ?? '—'}</p>
                    <p>ID: {selectedPatient.id}</p>
                    <p>{selectedPatient.doctor ?? '—'}{selectedPatient.bed ? ` · Bed ${selectedPatient.bed}` : ''}</p>
                    {summaryLoading ? <p className="mt-1 text-indigo-600">Loading real history…</p> : null}
                    {summary ? <p className="mt-1 text-slate-400">{summary.visits.length} visit(s) · {summary.medications.length} medicine(s) · {summary.tests.length} test(s)</p> : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="flex items-center gap-1 text-[10px] font-black text-slate-700"><Database className="h-3 w-3 text-indigo-500" /> ERP AI — Read-Only</p>
                <p className="mt-1 text-[9px] text-slate-400">Live hospital database. Read-only — never creates, edits or deletes records.</p>
                <div className="mt-2 flex flex-wrap gap-1">{['IPD', 'OPD', 'Beds', 'ICU', 'OT', 'Revenue', 'Payments', 'Labs', 'Reports', 'Blood Bank', 'Ambulance', 'Appointments', 'Discharges', 'Unpaid Bills'].map((tag) => <span key={tag} className="rounded-full bg-white px-1.5 py-0.5 text-[8px] font-bold text-slate-500 ring-1 ring-slate-200">{tag}</span>)}</div>
              </div>
            )}

            <div className="mt-3 rounded-xl border border-sky-100 bg-sky-50 px-2.5 py-2 text-[8px] leading-relaxed text-slate-500">
              <ShieldCheck className="mr-1 inline h-3 w-3 text-sky-600" /> Clinical mode uses real IPD admission and OPD registration data. ERP mode runs live database queries.
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className={`flex h-10 w-10 items-center justify-center rounded-full text-white shadow ${isListening ? 'bg-gradient-to-br from-rose-500 to-red-600' : 'bg-gradient-to-br from-indigo-500 to-violet-600'}`}>{isListening ? <Mic className="h-4 w-4" /> : <Bot className="h-5 w-5" />}</span>
              <div>
                <h2 className="text-xs font-black text-slate-900">Hospital AI Copilot</h2>
                <p className="text-[10px] text-slate-400">{activeMode === 'clinical' ? `Clinical · ${selectedPatient ? selectedPatient.name : 'select patient'}` : 'Hospital ERP Mode'}{isListening ? <span className="ml-1 font-bold text-rose-600">| Listening</span> : null}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-black text-emerald-700 ring-1 ring-emerald-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live DB</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-black text-slate-500">v2.1</span>
            </div>
          </div>

          <div className="min-h-[300px] flex-1 space-y-3 overflow-y-auto bg-slate-50/50 p-4">
            {messages.map((message) => (
              <div key={message.id} className={`flex gap-2 ${message.type === 'user' ? 'justify-end' : ''}`}>
                {message.type === 'ai' ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white"><Bot className="h-4 w-4" /></span> : null}
                <div className="max-w-[88%]">
                  <div className={`rounded-2xl px-3 py-2 text-[11px] leading-relaxed shadow-sm ${message.type === 'user' ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>
                    {message.text ? <div className="whitespace-pre-wrap">{renderText(message.text)}</div> : null}
                    {message.suggestions?.length ? (
                      <div className="mt-2 rounded-xl bg-amber-50 p-2 ring-1 ring-inset ring-amber-200">
                        <p className="text-[9px] font-black uppercase tracking-widest text-amber-700">Did you mean? Tap to run</p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {message.suggestions.map((s) => (
                            <button key={s} type="button" onClick={() => void handleSend(s)} disabled={isTyping} className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold text-amber-700 shadow-sm ring-1 ring-amber-200 transition hover:bg-amber-500 hover:text-white disabled:opacity-50">
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {message.bloodBanks?.length ? (
                      <div className="mt-2">
                        <BloodResultCards banks={message.bloodBanks} groupLabel={message.groupLabel ?? 'All groups'} />
                      </div>
                    ) : message.tableData ? (
                      <>
                        <ChatTable table={message.tableData} />
                        {message.tableData.chart ? <ChartBars chart={message.tableData.chart} /> : null}
                      </>
                    ) : null}
                  </div>
                  <p className={`mt-1 text-[9px] text-slate-400 ${message.type === 'user' ? 'text-right' : ''}`}>{message.timestamp}</p>
                </div>
                {message.type === 'user' ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-cyan-500 text-white"><UserRound className="h-4 w-4" /></span> : null}
              </div>
            ))}
            {isTyping ? (
              <div className="flex gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white"><Bot className="h-4 w-4" /></span>
                <div className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white px-3 py-2">
                  {[0, 1, 2].map((index) => <span key={index} className="ai-typing-dot h-1.5 w-1.5 rounded-full bg-indigo-500" style={{ animationDelay: `${index * 0.2}s` }} />)}
                  <span className="ml-1 text-[9px] text-slate-400">{isListening ? 'Processing voice command…' : 'Querying live data…'}</span>
                </div>
              </div>
            ) : null}
            <div ref={chatEndRef} />
          </div>

          <div className="border-t border-slate-100 bg-white p-3">
            <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
              {quickActions.map((action) => (
                <button key={action} type="button" onClick={() => void handleSend(action)} disabled={isTyping} className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[9px] font-bold text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50">
                  {action}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={isListening ? stopVoice : startVoice} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow transition ${isListening ? 'animate-pulse bg-gradient-to-br from-rose-500 to-red-600' : 'bg-gradient-to-br from-indigo-500 to-violet-600'}`}>{isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button>
              <input
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSend() } }}
                disabled={isTyping}
                placeholder={isListening ? 'Listening… speak now' : activeMode === 'clinical' ? 'Ask about the selected real patient…' : 'Query live hospital data…'}
                className={`h-10 min-w-0 flex-1 rounded-xl border bg-slate-50 px-3 text-xs outline-none transition focus:bg-white ${isListening ? 'border-rose-400 ring-2 ring-rose-100' : 'border-slate-300 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'}`}
              />
              <button type="button" onClick={() => void handleSend()} disabled={isTyping || !inputText.trim()} className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-3 text-xs font-black text-white shadow disabled:opacity-50"><Send className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
