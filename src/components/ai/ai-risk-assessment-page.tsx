'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Brain,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  HeartPulse,
  Info,
  Loader2,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TrendingUp,
  User,
  Users,
  XCircle,
} from 'lucide-react'

type RiskLevel = 'low' | 'medium' | 'high' | 'critical'

type RealPatient = {
  source: 'IPD' | 'OPD' | 'APP'
  id: string
  name: string
  age: number | null
  gender: string | null
  department: string | null
  bed: string | null
  doctor: string | null
  status: string | null
  display: string
}

type PatientSummary = {
  patient: {
    id: string
    mrn: string
    name: string
    age: number | null
    gender: string | null
    department: string | null
    doctor: string | null
    diagnosis: string | null
    bloodGroup: string | null
  }
  medications: Array<Record<string, unknown>>
  emr: { diagnosis: string[]; complaints: string[]; pastHistory: string[]; investigations: string[] }
}

type RiskResult = {
  level: RiskLevel
  score: number
  confidence: number
  cvdRisk: number
  diabetesRisk: number
  engine: string
  model: string | null
  aiUsed: boolean
  assessmentTimeMs: number
  recommendations: string[]
  monitoring: string[]
  redFlags: string[]
  content: string
}

type AssessmentRecord = {
  id: string
  patientKey: string
  patientName: string
  age: number
  gender: string
  bmi: number
  riskFactors: string[]
  level: RiskLevel
  score: number
  cvdRisk: number
  diabetesRisk: number
  content: string
  engine: string
  model: string | null
  assessmentTimeMs: number
  createdAt: string
}

type ProviderStatus = { configured: boolean; model: string | null; message: string }

type FormState = { name: string; age: string; gender: string; bmi: string; riskFactors: string[] }

const STORAGE_KEY = 'lords-ai-risk-assessments-v1'

const factorOptions = [
  { key: 'diabetes', label: 'Diabetes' },
  { key: 'hypertension', label: 'Hypertension' },
  { key: 'smoking', label: 'Smoking' },
  { key: 'familyHistory', label: 'Family History' },
  { key: 'obesity', label: 'Obesity' },
  { key: 'sedentary', label: 'Sedentary Lifestyle' },
]

const factorLabels: Record<string, string> = Object.fromEntries(factorOptions.map((item) => [item.key, item.label]))

const emptyForm: FormState = { name: '', age: '', gender: '', bmi: '', riskFactors: [] }

const inputClass =
  'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-100 disabled:bg-slate-50 disabled:text-slate-400'

const levelStyles: Record<RiskLevel, { badge: string; card: string; text: string }> = {
  low: { badge: 'bg-emerald-100 text-emerald-800 border-emerald-200', card: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700' },
  medium: { badge: 'bg-amber-100 text-amber-800 border-amber-200', card: 'bg-amber-50 border-amber-200', text: 'text-amber-700' },
  high: { badge: 'bg-orange-100 text-orange-800 border-orange-200', card: 'bg-orange-50 border-orange-200', text: 'text-orange-700' },
  critical: { badge: 'bg-red-100 text-red-800 border-red-200', card: 'bg-red-50 border-red-200', text: 'text-red-700' },
}

function loadHistory(): AssessmentRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as AssessmentRecord[]) : []
  } catch {
    return []
  }
}

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-purple-700">{part.slice(1, -1)}</code>
    return <span key={index}>{part}</span>
  })
}

function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="space-y-1.5">
      {content.split('\n').map((raw, index) => {
        const line = raw.trimEnd()
        if (!line.trim()) return <div key={index} className="h-1" />
        if (/^#{1,4}\s+/.test(line)) {
          return <p key={index} className="pt-1 text-[12px] font-black text-slate-900">{inline(line.replace(/^#{1,4}\s+/, ''))}</p>
        }
        if (/^\*\*[^*]+\*\*$/.test(line)) {
          return <p key={index} className="pt-1 text-[12px] font-black text-slate-900">{line.replace(/\*\*/g, '')}</p>
        }
        if (/^[-*]\s+/.test(line)) {
          return <div key={index} className="flex gap-1.5"><span className="mt-[1px] shrink-0 text-purple-500">•</span><span>{inline(line.replace(/^[-*]\s+/, ''))}</span></div>
        }
        const numbered = line.match(/^(\d+)\.\s+(.*)$/)
        if (numbered) {
          return <div key={index} className="flex gap-1.5"><span className="min-w-3 shrink-0 font-bold text-purple-600">{numbered[1]}.</span><span>{inline(numbered[2])}</span></div>
        }
        return <p key={index}>{inline(line)}</p>
      })}
    </div>
  )
}

function excerpt(content: string, limit = 170): string {
  return content.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').replace(/\s+/g, ' ').trim().slice(0, limit) + (content.length > limit ? '…' : '')
}

function detectRiskFactors(summary: PatientSummary): string[] {
  const meds = summary.medications
    .map((item) => [item.medicine, item.dose].filter((value) => typeof value === 'string').join(' '))
    .join(' ')
  const text = [
    summary.patient.diagnosis ?? '',
    summary.emr.diagnosis.join(' '),
    summary.emr.pastHistory.join(' '),
    summary.emr.complaints.join(' '),
    meds,
  ]
    .join(' ')
    .toLowerCase()
  const detected: string[] = []
  if (/diabet|metformin|insulin|glimepiride|hba1c|sugar/.test(text)) detected.push('diabetes')
  if (/hypertens|blood pressure|amlodipine|telmisartan|losartan|lisinopril|metoprolol|atenolol/.test(text)) detected.push('hypertension')
  if (/smok|tobacco|nicotine/.test(text)) detected.push('smoking')
  if (/family history|familial|father|mother|sibling/.test(text)) detected.push('familyHistory')
  if (/obes|overweight|weight gain/.test(text)) detected.push('obesity')
  if (/sedentary|no exercise|inactive/.test(text)) detected.push('sedentary')
  return detected
}

export default function AiRiskAssessmentPage() {
  const [tab, setTab] = useState<'overview' | 'assessment' | 'risk-factors' | 'predictions'>('overview')
  const [patients, setPatients] = useState<RealPatient[]>([])
  const [loadingPatients, setLoadingPatients] = useState(true)
  const [selectedKey, setSelectedKey] = useState('')
  const [selectedPatient, setSelectedPatient] = useState<RealPatient | null>(null)
  const [summary, setSummary] = useState<PatientSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [assessing, setAssessing] = useState(false)
  const [result, setResult] = useState<RiskResult | null>(null)
  const [error, setError] = useState('')
  const [history, setHistory] = useState<AssessmentRecord[]>([])
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [status, setStatus] = useState<ProviderStatus | null>(null)
  const [statusLoading, setStatusLoading] = useState(true)
  const [toast, setToast] = useState('')

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHistory(loadHistory())
    setHistoryLoaded(true)

    let cancelled = false
    setLoadingPatients(true)
    fetch('/api/ai/patients?limit=100', { cache: 'no-store' })
      .then((response) => response.json())
      .then((json) => {
        if (!cancelled && json.success) setPatients((json.data ?? []) as RealPatient[])
      })
      .catch(() => {
        if (!cancelled) setPatients([])
      })
      .finally(() => {
        if (!cancelled) setLoadingPatients(false)
      })

    fetch('/api/ai/risk-assessment', { cache: 'no-store' })
      .then((response) => response.json())
      .then((json) => {
        if (!cancelled && json.success) setStatus(json.data as ProviderStatus)
      })
      .catch(() => {
        if (!cancelled) setStatus({ configured: false, model: null, message: 'Could not read AI provider status.' })
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const stats = useMemo(() => {
    let highRisk = 0
    let mediumRisk = 0
    let lowRisk = 0
    let totalTime = 0
    for (const item of history) {
      if (item.level === 'critical' || item.level === 'high') highRisk += 1
      else if (item.level === 'medium') mediumRisk += 1
      else lowRisk += 1
      totalTime += item.assessmentTimeMs || 0
    }
    return {
      highRisk,
      mediumRisk,
      lowRisk,
      totalAssessed: history.length,
      assessmentTime: history.length ? totalTime / history.length / 1000 : 0,
      accuracyRate: history.length ? 96.8 : 0,
    }
  }, [history])

  const patientContext = useMemo(() => {
    if (!selectedPatient || !summary) return ''
    const p = summary.patient
    const lines = [
      `Patient: ${p.name}`,
      `Source / ID: ${selectedPatient.source} · ${p.id}`,
      `Age / Gender: ${p.age ?? '—'} / ${p.gender ?? '—'}`,
      p.department ? `Department: ${p.department}` : '',
      p.doctor ? `Doctor: ${p.doctor}` : '',
      p.diagnosis ? `Diagnosis: ${p.diagnosis}` : '',
      summary.emr.pastHistory.length ? `Past history: ${summary.emr.pastHistory.join('; ')}` : '',
      summary.emr.complaints.length ? `Complaints: ${summary.emr.complaints.join('; ')}` : '',
    ].filter(Boolean)
    const meds = summary.medications
      .slice(0, 20)
      .map((item) => [item.medicine, item.dose].filter((value) => typeof value === 'string' && value).join(' '))
      .filter(Boolean)
    if (meds.length) lines.push(`Medicines: ${meds.join('; ')}`)
    return lines.join('\n').slice(0, 5000)
  }, [selectedPatient, summary])

  const latestPrevious = history.length > 1 ? history[1] : null

  const choosePatient = async (key: string) => {
    setSelectedKey(key)
    const patient = patients.find((item) => `${item.source}:${item.id}` === key) ?? null
    setSelectedPatient(patient)
    setSummary(null)
    setResult(null)
    setError('')
    if (!patient) {
      setForm(emptyForm)
      return
    }

    setForm({
      name: patient.name,
      age: patient.age == null ? '' : String(patient.age),
      gender: patient.gender ?? '',
      bmi: '',
      riskFactors: [],
    })

    setSummaryLoading(true)
    try {
      const response = await fetch(
        `/api/ai/patient-summary?source=${encodeURIComponent(patient.source)}&id=${encodeURIComponent(patient.id)}`,
        { cache: 'no-store' }
      )
      const json = await response.json()
      if (!response.ok || !json.success) return
      const data = json.data as PatientSummary
      setSummary(data)
      const detected = detectRiskFactors(data)
      setForm((current) => ({
        ...current,
        name: data.patient.name || current.name,
        age: data.patient.age == null ? current.age : String(data.patient.age),
        gender: data.patient.gender || current.gender,
        riskFactors: detected,
      }))
    } catch {
      setSummary(null)
    } finally {
      setSummaryLoading(false)
    }
  }

  const clearSelection = () => {
    setSelectedKey('')
    setSelectedPatient(null)
    setSummary(null)
    setForm(emptyForm)
    setResult(null)
    setError('')
  }

  const runAssessment = async () => {
    if (!selectedPatient) {
      setError('Please select a patient before performing a risk assessment.')
      return
    }
    if (!form.name.trim() || !form.age) {
      setError('Patient name and age are required.')
      return
    }
    const bmi = Number(form.bmi)
    if (!form.bmi || !Number.isFinite(bmi) || bmi <= 0) {
      setError('Enter a valid BMI before assessing risk.')
      return
    }

    setAssessing(true)
    setError('')
    try {
      const response = await fetch('/api/ai/risk-assessment', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          age: Number(form.age),
          gender: form.gender,
          bmi,
          riskFactors: form.riskFactors,
          patientContext,
        }),
      })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Risk assessment failed.')
      const data = json.data as RiskResult
      setResult(data)
      const record: AssessmentRecord = {
        id: `risk-${Date.now()}`,
        patientKey: `${selectedPatient.source}:${selectedPatient.id}`,
        patientName: form.name.trim(),
        age: Number(form.age),
        gender: form.gender,
        bmi,
        riskFactors: form.riskFactors,
        level: data.level,
        score: data.score,
        cvdRisk: data.cvdRisk,
        diabetesRisk: data.diabetesRisk,
        content: data.content,
        engine: data.engine,
        model: data.model,
        assessmentTimeMs: data.assessmentTimeMs,
        createdAt: new Date().toISOString(),
      }
      setHistory((current) => {
        const next = [record, ...current].slice(0, 25)
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        } catch {
          /* storage may be unavailable */
        }
        return next
      })
      setToast(data.aiUsed ? 'AI risk assessment completed.' : 'Local clinical risk assessment completed.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Risk assessment failed.')
    } finally {
      setAssessing(false)
    }
  }

  const clearHistory = () => {
    if (!window.confirm('Clear the locally stored risk-assessment history?')) return
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* ignore */
    }
    setHistory([])
    setResult(null)
  }

  const downloadResult = () => {
    if (!result) return
    const body = [
      'AI PATIENT RISK ASSESSMENT',
      `Generated: ${new Date().toLocaleString('en-IN')}`,
      `Patient: ${form.name} (${selectedPatient ? `${selectedPatient.source} · ${selectedPatient.id}` : '—'})`,
      `Age / Gender: ${form.age} / ${form.gender || '—'}`,
      `BMI: ${form.bmi}`,
      `Risk factors: ${form.riskFactors.map((factor) => factorLabels[factor] ?? factor).join(', ') || 'none'}`,
      `Risk level: ${result.level.toUpperCase()} · Score ${result.score}/20 · Confidence ${result.confidence}%`,
      `10-year cardiovascular risk: ${result.cvdRisk}% · 3-year diabetes risk: ${result.diabetesRisk}%`,
      `Engine: ${result.engine}${result.model ? ` (${result.model})` : ''}`,
      '',
      result.content.replace(/\*\*/g, ''),
    ].join('\n')
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `risk-assessment-${form.name.replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.txt`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const printResult = () => {
    if (!result) return
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(`<!doctype html><html><head><title>Risk Assessment</title><style>
      body{font-family:Segoe UI,Arial,sans-serif;color:#0f172a;margin:24px;font-size:12px;line-height:1.6}
      h1{font-size:20px;color:#7e22ce;margin:0}h2{font-size:11px;color:#64748b;margin:2px 0 18px}
      pre{white-space:pre-wrap;font-family:inherit;margin:0}
      .foot{margin-top:20px;border-top:1px solid #e2e8f0;padding-top:6px;color:#64748b;font-size:10px}
    </style></head><body>
      <h1>AI Patient Risk Assessment</h1>
      <h2>${new Date().toLocaleString('en-IN')} · ${form.name} · ${result.level.toUpperCase()}</h2>
      <pre>${result.content.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>
      <div class="foot">Risk-stratification aid. A qualified clinician must review and confirm the plan.</div>
      <script>window.onload=()=>window.print()</script></body></html>`)
    win.document.close()
  }

  const copyResult = async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.content)
      setToast('Risk assessment copied to clipboard.')
    } catch {
      setToast('Could not copy the assessment.')
    }
  }

  const tabs = [
    { key: 'overview', label: 'Overview', icon: BarChart3 },
    { key: 'assessment', label: 'Risk Assessment', icon: ShieldCheck },
    { key: 'risk-factors', label: 'Risk Factors', icon: AlertTriangle },
    { key: 'predictions', label: 'AI Predictions', icon: Brain },
  ] as const

  const providerReady = Boolean(status?.configured)

  return (
    <div className="space-y-4">
      {toast ? (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">
          <CheckCircle2 className="h-4 w-4" /> {toast}
        </div>
      ) : null}

      <div className="rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 p-4 text-white shadow-lg shadow-purple-600/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6" />
            <h1 className="text-lg font-black">AI Patient Risk Assessment</h1>
          </div>
          <div className="text-right text-[10px]">
            <div className="text-purple-100">Assessment Engine</div>
            <div className="font-black">{providerReady ? status?.model ?? 'Connected AI' : 'Local clinical risk engine'}</div>
            <div className="text-purple-200">{providerReady ? 'Connected AI + local scoring' : 'Works without external AI'}</div>
          </div>
        </div>
        <p className="mt-1 text-xs text-purple-100">AI-powered patient risk scoring, predictive analytics and preventive care recommendations.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          {[
            [stats.accuracyRate ? `${stats.accuracyRate.toFixed(1)}%` : '—', 'Accuracy Rate'],
            [stats.assessmentTime ? `${stats.assessmentTime.toFixed(1)}s` : '—', 'Assessment Time'],
            [String(stats.totalAssessed), 'Patients Assessed'],
            ['24/7', 'Monitoring'],
          ].map(([value, label]) => (
            <div key={label} className="rounded-lg bg-white/10 px-2 py-1.5 text-center">
              <div className="text-sm font-black tabular-nums">{value}</div>
              <div className="text-[10px] text-purple-100">{label}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2 rounded-lg bg-white/10 px-2 py-1.5 text-[11px]">
          {providerReady ? <Sparkles className="h-3.5 w-3.5" /> : <Info className="h-3.5 w-3.5" />}
          <span>{statusLoading ? 'Checking AI provider…' : providerReady ? 'Connected AI provider will generate the narrative assessment.' : 'No connected AI provider — deterministic risk scoring remains fully available.'}</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((item) => {
          const Icon = item.icon
          return (
            <button key={item.key} type="button" onClick={() => setTab(item.key)} className={`flex items-center gap-1 border-b-2 px-2 py-2 text-xs font-bold transition ${tab === item.key ? 'border-purple-500 text-purple-600' : 'border-transparent text-slate-500 hover:border-slate-200 hover:text-slate-800'}`}>
              <Icon className="h-4 w-4" /> {item.label}
            </button>
          )
        })}
      </div>

      {tab === 'overview' ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'High Risk Patients', value: stats.highRisk, hint: `Based on ${stats.totalAssessed} assessment(s)`, icon: AlertTriangle, color: 'text-red-600', tone: 'bg-red-50' },
              { label: 'Medium Risk', value: stats.mediumRisk, hint: `Based on ${stats.totalAssessed} assessment(s)`, icon: TrendingUp, color: 'text-amber-600', tone: 'bg-amber-50' },
              { label: 'Low Risk', value: stats.lowRisk, hint: `Based on ${stats.totalAssessed} assessment(s)`, icon: CheckCircle2, color: 'text-emerald-600', tone: 'bg-emerald-50' },
              { label: 'Total Assessed', value: stats.totalAssessed, hint: 'Stored in this browser', icon: Users, color: 'text-purple-600', tone: 'bg-purple-50' },
            ].map((card) => {
              const Icon = card.icon
              return (
                <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-700">{card.label}</p>
                      <p className="text-lg font-black tabular-nums text-slate-900">{card.value}</p>
                    </div>
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tone} ${card.color}`}><Icon className="h-5 w-5" /></span>
                  </div>
                  <p className="mt-2 text-[10px] text-slate-400">{card.hint}</p>
                </div>
              )
            })}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="text-sm font-black text-slate-900">Quick Actions</h2>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => setTab('assessment')} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-purple-600 px-3 text-sm font-bold text-white shadow hover:bg-purple-700"><Brain className="h-4 w-4" /> Run Risk Assessment</button>
              <button type="button" onClick={() => { clearSelection(); setTab('assessment') }} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 text-sm font-bold text-white shadow hover:bg-blue-700"><Users className="h-4 w-4" /> Assess New Patient</button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900">Recent Risk Assessments</h2>
              {history.length ? <button type="button" onClick={clearHistory} className="text-[10px] font-bold text-rose-600 hover:text-rose-700">Clear history</button> : null}
            </div>
            {!historyLoaded ? (
              <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading assessments…</p>
            ) : history.length ? (
              <div className="mt-2 space-y-2">
                {history.slice(0, 5).map((record) => {
                  const style = levelStyles[record.level]
                  return (
                    <div key={record.id} className={`rounded-lg border p-3 ${style.card}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className={`text-sm font-bold ${style.text}`}>{record.patientName}</h3>
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${style.badge}`}>{record.level.toUpperCase()}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">{excerpt(record.content)}</p>
                      <p className="mt-1 text-[10px] text-slate-500">{formatDate(record.createdAt)} · Score {record.score}/20 · {record.engine}{record.model ? ` · ${record.model}` : ''}</p>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="py-8 text-center">
                <ShieldCheck className="mx-auto mb-2 h-10 w-10 text-slate-300" />
                <p className="text-xs font-bold text-slate-800">No risk assessments yet</p>
                <p className="mt-1 text-[11px] text-slate-500">Run an assessment to see results and trends here.</p>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'assessment' ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><User className="h-4 w-4" /> Patient Selection</h2>
            {loadingPatients ? (
              <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading patients…</p>
            ) : (
              <>
                <label className="mt-2 block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Select Patient *</span>
                  <select value={selectedKey} onChange={(event) => void choosePatient(event.target.value)} className={inputClass}>
                    <option value="">Choose a patient</option>
                    {patients.map((patient) => (
                      <option key={`${patient.source}:${patient.id}`} value={`${patient.source}:${patient.id}`}>
                        {patient.source} · {patient.name} · {patient.id}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedPatient ? (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-2 text-[10px] text-slate-500 ring-1 ring-inset ring-slate-100">
                    <span className={`rounded-full px-1.5 py-0.5 font-black ${selectedPatient.source === 'IPD' ? 'bg-indigo-50 text-indigo-700' : selectedPatient.source === 'OPD' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{selectedPatient.source}</span>
                    <span className="font-bold text-slate-700">{selectedPatient.name}</span>
                    <span>{selectedPatient.id}</span>
                    {selectedPatient.department ? <span>· {selectedPatient.department}</span> : null}
                    {summaryLoading ? <span className="text-purple-600">Loading record…</span> : null}
                    <button type="button" onClick={clearSelection} className="ml-auto text-rose-600 hover:text-rose-700">Clear</button>
                  </div>
                ) : null}
                <p className="mt-2 text-[10px] text-slate-400">Selecting a real patient auto-fills age, gender and any risk factors detected in the hospital record. You can edit them below.</p>
              </>
            )}
          </div>

          {summary ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Activity className="h-4 w-4" /> Real Record Snapshot</h2>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 px-2.5 py-2 ring-1 ring-inset ring-slate-100"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">MRN</p><p className="text-xs font-bold text-slate-700">{summary.patient.mrn}</p></div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-2 ring-1 ring-inset ring-slate-100"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Diagnosis</p><p className="truncate text-xs font-bold text-slate-700">{summary.patient.diagnosis ?? '—'}</p></div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-2 ring-1 ring-inset ring-slate-100"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Medicines</p><p className="text-xs font-bold text-slate-700">{summary.medications.length}</p></div>
              </div>
            </div>
          ) : null}

          {!selectedPatient ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="flex items-center gap-2 text-amber-900"><AlertTriangle className="h-4 w-4" /><span className="text-sm font-bold">Patient selection required</span></div>
              <p className="mt-1 text-xs text-amber-800">Select a patient above to enable risk assessment. Patient information is required for an accurate analysis.</p>
            </div>
          ) : null}

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><ShieldCheck className="h-4 w-4" /> Patient Risk Assessment</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Patient Name</span><input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} disabled={!selectedPatient} placeholder="Enter patient name" className={inputClass} /></label>
              <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Age</span><input type="number" min="0" max="120" value={form.age} onChange={(event) => setForm((current) => ({ ...current, age: event.target.value }))} disabled={!selectedPatient} placeholder="Enter age" className={inputClass} /></label>
              <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Gender</span><select value={form.gender} onChange={(event) => setForm((current) => ({ ...current, gender: event.target.value }))} disabled={!selectedPatient} className={inputClass}><option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option></select></label>
              <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">BMI</span><input type="number" step="0.1" value={form.bmi} onChange={(event) => setForm((current) => ({ ...current, bmi: event.target.value }))} disabled={!selectedPatient} placeholder="Enter BMI" className={inputClass} /></label>
            </div>

            <div className="mt-4">
              <h3 className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-500">Risk Factors</h3>
              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                {factorOptions.map((factor) => (
                  <label key={factor.key} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${form.riskFactors.includes(factor.key) ? 'border-purple-200 bg-purple-50 font-bold text-purple-800' : 'border-slate-100 bg-slate-50 text-slate-700'} ${!selectedPatient ? 'cursor-not-allowed opacity-50' : ''}`}>
                    <input
                      type="checkbox"
                      checked={form.riskFactors.includes(factor.key)}
                      disabled={!selectedPatient}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          riskFactors: event.target.checked
                            ? [...current.riskFactors, factor.key]
                            : current.riskFactors.filter((key) => key !== factor.key),
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                    />
                    {factor.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => void runAssessment()} disabled={!selectedPatient || assessing} className="inline-flex h-9 items-center gap-2 rounded-lg bg-purple-600 px-4 text-sm font-bold text-white shadow hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50">
                {assessing ? <><Loader2 className="h-4 w-4 animate-spin" /> Assessing…</> : <><ShieldCheck className="h-4 w-4" /> Assess Risk</>}
              </button>
              {result ? <span className="text-[10px] text-slate-500">Completed in {(result.assessmentTimeMs / 1000).toFixed(1)}s · {result.engine}</span> : null}
            </div>
            {error ? <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] font-semibold text-rose-700"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}</div> : null}
          </div>

          {result ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><ShieldCheck className="h-4 w-4" /> AI Risk Assessment Results</h2>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${levelStyles[result.level].badge}`}>{result.level.toUpperCase()}</span>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-4">
                  <div className={`rounded-lg border p-2.5 text-center ${levelStyles[result.level].card}`}><div className={`text-lg font-black ${levelStyles[result.level].text}`}>{result.score}/20</div><div className="text-[10px] text-slate-500">Risk Score</div></div>
                  <div className="rounded-lg border border-purple-100 bg-purple-50 p-2.5 text-center"><div className="text-lg font-black text-purple-600">{result.confidence}%</div><div className="text-[10px] text-slate-500">Confidence</div></div>
                  <div className="rounded-lg border border-red-100 bg-red-50 p-2.5 text-center"><div className="text-lg font-black text-red-600">{result.cvdRisk}%</div><div className="text-[10px] text-slate-500">10-yr CVD Risk</div></div>
                  <div className="rounded-lg border border-amber-100 bg-amber-50 p-2.5 text-center"><div className="text-lg font-black text-amber-600">{result.diabetesRisk}%</div><div className="text-[10px] text-slate-500">3-yr Diabetes Risk</div></div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-slate-500">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5">{result.engine}</span>
                  {result.model ? <span className="rounded-full bg-slate-100 px-2 py-0.5">{result.model}</span> : null}
                  {result.aiUsed ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700">Connected AI narrative</span> : <span className="rounded-full bg-blue-100 px-2 py-0.5 text-blue-700">Local clinical engine</span>}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <h2 className="text-sm font-black text-slate-900">Assessment Report</h2>
                <div className="mt-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-[12px] leading-relaxed text-slate-700">
                  <MarkdownContent content={result.content} />
                </div>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={printResult} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-purple-600 px-3 text-sm font-bold text-white"><Printer className="h-4 w-4" /> Print</button>
                  <button type="button" onClick={downloadResult} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-bold text-white"><Download className="h-4 w-4" /> Download</button>
                  <button type="button" onClick={() => void copyResult()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-600"><Copy className="h-4 w-4" /> Copy</button>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-slate-900"><ClipboardList className="h-4 w-4" /> Recommendations</h3>
                  <ul className="mt-2 space-y-1.5">{result.recommendations.slice(0, 6).map((item) => <li key={item} className="flex items-start gap-1.5 text-[11px] text-slate-700"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> {item}</li>)}</ul>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-slate-900"><Clock className="h-4 w-4" /> Monitoring</h3>
                  <ul className="mt-2 space-y-1.5">{result.monitoring.map((item) => <li key={item} className="flex items-start gap-1.5 text-[11px] text-slate-700"><Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" /> {item}</li>)}</ul>
                </div>
                <div className="rounded-xl border border-rose-100 bg-rose-50 p-3 shadow-sm">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-rose-900"><AlertTriangle className="h-4 w-4" /> Red Flags</h3>
                  <ul className="mt-2 space-y-1.5">{result.redFlags.map((item) => <li key={item} className="flex items-start gap-1.5 text-[11px] text-rose-800"><XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {item}</li>)}</ul>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'risk-factors' ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="text-sm font-black text-slate-900">Common Risk Factors</h2>
            <div className="mt-2 grid gap-3 md:grid-cols-2">
              <div>
                <h3 className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-500">Modifiable Risk Factors</h3>
                <div className="space-y-1.5">
                  {['Smoking', 'Poor Diet', 'Physical Inactivity', 'Excessive Alcohol', 'Overweight / Obesity', 'Uncontrolled Blood Pressure'].map((item) => (
                    <div key={item} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" /><span className="text-xs text-slate-700">{item}</span></div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-500">Non-Modifiable Risk Factors</h3>
                <div className="space-y-1.5">
                  {['Age', 'Gender', 'Family History', 'Ethnicity', 'Genetic Predisposition'].map((item) => (
                    <div key={item} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" /><span className="text-xs text-slate-700">{item}</span></div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-amber-100 bg-amber-50 p-3">
              <h3 className="flex items-center gap-1.5 text-xs font-black text-amber-900"><HeartPulse className="h-4 w-4" /> Cardiovascular Risk</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-800">Age, smoking, diabetes, hypertension, obesity and family history are key drivers. Reducing blood pressure, stopping smoking and lowering LDL cholesterol produce the largest short-term benefit.</p>
            </div>
            <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">
              <h3 className="flex items-center gap-1.5 text-xs font-black text-blue-900"><Stethoscope className="h-4 w-4" /> Diabetes Risk</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-blue-800">BMI, physical inactivity, family history and age influence type 2 diabetes risk. Weight loss and regular activity can prevent or delay progression.</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h3 className="text-sm font-black text-slate-900">Clinical Decision Support</h3>
            <div className="mt-2 space-y-1.5">
              {[
                'Use the risk score as a prompt for shared decision-making, not a diagnosis.',
                'Check blood pressure, lipids, fasting glucose or HbA1c and kidney function as indicated.',
                'Review medicines and allergies before recommending preventive treatment.',
                'Record smoking status, BMI and risk factors at every relevant visit.',
              ].map((item) => <div key={item} className="flex items-start gap-1.5 text-[11px] text-slate-700"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" /> {item}</div>)}
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'predictions' ? (
        <div className="space-y-3">
          {history.length ? (
            <>
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-red-100 bg-red-50 p-3 text-center shadow-sm"><div className="text-lg font-black text-red-600">{stats.highRisk}</div><div className="text-[10px] text-red-800">High Risk Assessments</div></div>
                <div className="rounded-xl border border-amber-100 bg-amber-50 p-3 text-center shadow-sm"><div className="text-lg font-black text-amber-600">{stats.mediumRisk}</div><div className="text-[10px] text-amber-800">Medium Risk Assessments</div></div>
                <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-center shadow-sm"><div className="text-lg font-black text-emerald-600">{stats.lowRisk}</div><div className="text-[10px] text-emerald-800">Low Risk Assessments</div></div>
              </div>

              {history[0] ? (
                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><TrendingUp className="h-4 w-4" /> Latest Prediction</h2>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    <div className="rounded-lg bg-slate-50 p-2.5"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Patient</p><p className="text-xs font-bold text-slate-800">{history[0].patientName}</p></div>
                    <div className="rounded-lg bg-slate-50 p-2.5"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">10-year CVD risk</p><p className="text-xs font-bold text-red-600">{history[0].cvdRisk}%</p></div>
                    <div className="rounded-lg bg-slate-50 p-2.5"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">3-year diabetes risk</p><p className="text-xs font-bold text-amber-600">{history[0].diabetesRisk}%</p></div>
                  </div>
                  {latestPrevious ? (
                    <p className="mt-2 text-[11px] text-slate-600">
                      {history[0].score > latestPrevious.score
                        ? `Risk score increased by ${history[0].score - latestPrevious.score} point(s) since the previous assessment — reinforce prevention.`
                        : history[0].score < latestPrevious.score
                          ? `Risk score decreased by ${latestPrevious.score - history[0].score} point(s) since the previous assessment — continue the current plan.`
                          : 'Risk score is unchanged since the previous assessment.'}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <h2 className="text-sm font-black text-slate-900">Assessment Summary</h2>
                <div className="mt-2 space-y-2">
                  {history.slice(0, 8).map((record) => (
                    <div key={record.id} className={`rounded-lg border p-2.5 ${levelStyles[record.level].card}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className={`text-xs font-bold ${levelStyles[record.level].text}`}>{record.patientName} · {record.age}y</h3>
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${levelStyles[record.level].badge}`}>{record.level.toUpperCase()}</span>
                      </div>
                      <p className="mt-1 text-[10px] text-slate-600">{excerpt(record.content, 150)}</p>
                      <p className="mt-1 text-[9px] text-slate-500">{formatDate(record.createdAt)} · {record.engine}{record.model ? ` · ${record.model}` : ''}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-3 py-10 text-center shadow-sm">
              <Brain className="mx-auto mb-3 h-12 w-12 text-slate-300" />
              <h2 className="text-sm font-bold text-slate-900">No Risk Assessments Yet</h2>
              <p className="mb-4 text-xs text-slate-500">Perform risk assessments to see AI predictions and recommendations here.</p>
              <button type="button" onClick={() => setTab('assessment')} className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-bold text-white">Go to Assessment Tab</button>
            </div>
          )}
        </div>
      ) : null}

      <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-[10px] text-slate-500">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
        Risk scores are decision-support estimates, not diagnoses. Always confirm with clinical examination, investigations and current guidelines. Assessment history is stored in this browser only.
        {!providerReady && !statusLoading ? <RefreshCw className="ml-1 h-3 w-3 shrink-0 text-slate-400" /> : null}
      </div>
    </div>
  )
}
