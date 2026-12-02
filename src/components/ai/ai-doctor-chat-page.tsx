'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Activity,
  AlertTriangle,
  Bot,
  Brain,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileText,
  Info,
  Loader2,
  MessageSquare,
  Pill,
  RefreshCw,
  Send,
  Sparkles,
  Stethoscope,
  Trash2,
  User,
} from 'lucide-react'

type ChatRole = 'user' | 'assistant'

type UiMessage = {
  id: string
  role: ChatRole
  content: string
  at: Date
  model?: string
}

type ProviderStatus = {
  configured: boolean
  model: string | null
  message: string
}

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
    phone: string | null
    department: string | null
    bed: string | null
    doctor: string | null
    diagnosis: string | null
    admitted: string | null
    status: string | null
    bloodGroup: string | null
  }
  visits: Array<{
    PVisitDate: string | null
    vTime: string | null
    BpMax: number | null
    BpMin: number | null
    Weight: number | null
    Temperatare: number | null
    Remarks: string | null
    DoctorName: string | null
    VisitTypeName: string | null
  }>
  medications: Array<{ medicine?: unknown; dose?: unknown; unit?: unknown; days?: unknown }>
  tests: Array<{ test_name?: unknown; CaseNo?: unknown; CaseDate?: unknown; cancelled?: unknown; ReportDate?: unknown; Approve?: unknown }>
  emr: { diagnosis: string[]; complaints: string[]; pastHistory: string[]; investigations: string[] }
}

const quickPrompts = [
  'Differential diagnosis for a 55-year-old with central chest pain.',
  'Review the selected patient’s medications for safety concerns.',
  'Draft a discharge summary for the selected patient.',
  'Explain current guidelines for community-acquired pneumonia.',
  'Interpret these lab results and flag abnormal values.',
  'Write patient education for newly diagnosed hypertension.',
]

const welcome: UiMessage = {
  id: 'welcome',
  role: 'assistant',
  content: [
    '**Welcome, Doctor.**',
    '',
    'I am connected to your hospital AI provider and can help with anything you ask:',
    '• Clinical reasoning, differential diagnosis and treatment options',
    '• Drug doses, interactions, contraindications and monitoring',
    '• Lab and imaging interpretation',
    '• Discharge summaries, patient education and clinical documentation',
    '• General medical or non-medical questions',
    '',
    'Attach a patient from the right panel to ground the answer in their real hospital record.',
    '',
    '_Final clinical decisions always remain with the treating doctor._',
  ].join('\n'),
  at: new Date(),
}

type SectionTone = 'red' | 'violet' | 'emerald' | 'amber' | 'blue' | 'indigo' | 'slate'

const sectionStyles: Record<
  SectionTone,
  { heading: string; icon: string; bullet: string; text: string; Icon: typeof AlertTriangle }
> = {
  red: {
    heading: 'border-red-200 bg-red-50 text-red-700',
    icon: 'text-red-600',
    bullet: 'text-red-500',
    text: 'font-semibold text-red-800',
    Icon: AlertTriangle,
  },
  violet: {
    heading: 'border-violet-200 bg-violet-50 text-violet-700',
    icon: 'text-violet-600',
    bullet: 'text-violet-500',
    text: 'text-violet-900',
    Icon: Pill,
  },
  emerald: {
    heading: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    icon: 'text-emerald-600',
    bullet: 'text-emerald-500',
    text: 'text-emerald-900',
    Icon: CheckCircle2,
  },
  amber: {
    heading: 'border-amber-200 bg-amber-50 text-amber-800',
    icon: 'text-amber-600',
    bullet: 'text-amber-500',
    text: 'text-amber-900',
    Icon: Activity,
  },
  blue: {
    heading: 'border-blue-200 bg-blue-50 text-blue-700',
    icon: 'text-blue-600',
    bullet: 'text-blue-500',
    text: 'text-blue-900',
    Icon: Stethoscope,
  },
  indigo: {
    heading: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    icon: 'text-indigo-600',
    bullet: 'text-indigo-500',
    text: 'text-indigo-900',
    Icon: Brain,
  },
  slate: {
    heading: 'border-slate-200 bg-slate-50 text-slate-700',
    icon: 'text-slate-500',
    bullet: 'text-slate-400',
    text: 'text-slate-700',
    Icon: Info,
  },
}

function detectSection(title: string): SectionTone {
  const text = title.toLowerCase().replace(/[_*:#]/g, ' ')
  if (/red\s*[- ]?flag|warning|urgent|critical|contraindicat|emergency|alert/.test(text)) return 'red'
  if (/drug|medication|medicine|dose|dosage|prescription|interaction|pharmac/.test(text)) return 'violet'
  if (/recommend|treatment|management|plan|next step|advice|action/.test(text)) return 'emerald'
  if (/monitor|follow|test|investigat|lab|check|screening/.test(text)) return 'amber'
  if (/diagnos|differential|assessment|impression|clinical|finding/.test(text)) return 'blue'
  if (/summary|key|overview|answer|conclusion|note/.test(text)) return 'indigo'
  return 'slate'
}

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={index} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-indigo-700">{part.slice(1, -1)}</code>
    }
    return <span key={index}>{part}</span>
  })
}

function MarkdownMessage({ content }: { content: string }) {
  const blocks = content.split(/```/)
  const output: ReactNode[] = []

  blocks.forEach((block, blockIndex) => {
    if (blockIndex % 2 === 1) {
      const lines = block.split('\n')
      if (lines.length > 1 && /^[a-zA-Z0-9+#-]+\s*$/.test(lines[0])) lines.shift()
      output.push(
        <pre key={`code-${blockIndex}`} className="overflow-x-auto rounded-lg bg-slate-900 p-2.5 font-mono text-[11px] leading-relaxed text-slate-100">
          {lines.join('\n').trim()}
        </pre>
      )
      return
    }

    let tone: SectionTone = 'slate'
    block.split('\n').forEach((raw, lineIndex) => {
      const line = raw.trimEnd()
      const key = `${blockIndex}-${lineIndex}`
      if (!line.trim()) {
        output.push(<div key={key} className="h-1" />)
        return
      }

      const hashed = line.match(/^(#{1,4})\s+(.*)$/)
      const boldHeading = line.match(/^\*\*([^*]+)\*\*\s*:?\s*$/)
      const bareHeading = line.match(/^([A-Z][^:]{2,60}):$/)
      const headingTitle = hashed
        ? hashed[2].replace(/\*\*/g, '').trim()
        : boldHeading
          ? boldHeading[1].trim()
          : bareHeading
            ? bareHeading[1].trim()
            : null

      if (headingTitle) {
        const nextTone = detectSection(headingTitle)
        if (hashed || boldHeading || nextTone !== 'slate') {
          tone = nextTone
          const style = sectionStyles[tone]
          const Icon = style.Icon
          output.push(
            <div key={key} className={`mt-2 flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-black first:mt-0 ${style.heading}`}>
              <Icon className={`h-4 w-4 shrink-0 ${style.icon}`} />
              <span>{headingTitle}</span>
            </div>
          )
          return
        }
      }

      const bullet = line.match(/^[-*•]\s+(.*)$/)
      if (bullet) {
        const text = bullet[1]
        const bulletTone = /red\s*[- ]?flag|warning|contraindicat|urgent|critical|emergency|alert/i.test(text)
          ? 'red'
          : tone
        const style = sectionStyles[bulletTone]
        output.push(
          <div key={key} className="flex gap-1.5 pl-0.5">
            <span className={`mt-[1px] shrink-0 text-[13px] leading-4 ${style.bullet}`}>•</span>
            <span className={`text-[12px] leading-relaxed ${style.text}`}>{inline(text)}</span>
          </div>
        )
        return
      }

      const numbered = line.match(/^(\d+)\.\s+(.*)$/)
      if (numbered) {
        const style = sectionStyles[tone]
        output.push(
          <div key={key} className="flex gap-1.5 pl-0.5">
            <span className={`min-w-3 shrink-0 text-[11px] font-black ${style.bullet}`}>{numbered[1]}.</span>
            <span className={`text-[12px] leading-relaxed ${style.text}`}>{inline(numbered[2])}</span>
          </div>
        )
        return
      }

      if (line.startsWith('> ')) {
        output.push(
          <blockquote key={key} className="rounded-r-lg border-l-2 border-cyan-300 bg-cyan-50/50 px-2 py-1 text-[11px] italic text-slate-600">
            {inline(line.slice(2))}
          </blockquote>
        )
        return
      }

      if (line.startsWith('|')) {
        output.push(
          <div key={key} className="overflow-x-auto whitespace-pre rounded bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-600">
            {line}
          </div>
        )
        return
      }

      const style = sectionStyles[tone]
      output.push(
        <p key={key} className={`text-[12px] leading-relaxed ${style.text}`}>
          {inline(line)}
        </p>
      )
    })
  })

  return <div className="space-y-1.5">{output}</div>
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

let messageSeq = 0
function nextMessageId(): string {
  messageSeq += 1
  return `doctor-chat-${Date.now()}-${messageSeq}`
}

export default function AiDoctorChatPage() {
  const [messages, setMessages] = useState<UiMessage[]>([welcome])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [status, setStatus] = useState<ProviderStatus | null>(null)
  const [statusLoading, setStatusLoading] = useState(true)
  const [statusError, setStatusError] = useState('')
  const [patients, setPatients] = useState<RealPatient[]>([])
  const [loadingPatients, setLoadingPatients] = useState(true)
  const [selectedKey, setSelectedKey] = useState('')
  const [selectedPatient, setSelectedPatient] = useState<RealPatient | null>(null)
  const [summary, setSummary] = useState<PatientSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const loadStatus = async () => {
    setStatusLoading(true)
    setStatusError('')
    try {
      const response = await fetch('/api/ai/doctor-chat', { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not read AI provider status')
      setStatus(json.data as ProviderStatus)
    } catch (err) {
      setStatus(null)
      setStatusError(err instanceof Error ? err.message : 'Could not read AI provider status')
    } finally {
      setStatusLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadStatus()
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
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const element = scrollRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages, sending])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const patientContext = useMemo(() => {
    if (!selectedPatient || !summary) return ''
    const p = summary.patient
    const lines = [
      `Patient: ${p.name}`,
      `Source / ID: ${selectedPatient.source} · ${p.id}${p.mrn && p.mrn !== p.id ? ` · MRN ${p.mrn}` : ''}`,
      `Age / Gender: ${p.age ?? '—'} / ${p.gender ?? '—'}`,
      p.department ? `Department: ${p.department}` : '',
      p.bed ? `Bed: ${p.bed}` : '',
      p.doctor ? `Treating doctor: ${p.doctor}` : '',
      p.bloodGroup ? `Blood group: ${p.bloodGroup}` : '',
      p.diagnosis ? `Recorded diagnosis: ${p.diagnosis}` : '',
      p.status ? `Status: ${p.status}` : '',
      p.admitted ? `Record date: ${formatDate(p.admitted)}` : '',
    ].filter(Boolean)

    const meds = summary.medications
      .slice(0, 25)
      .map((med) => [med.medicine, med.dose, med.unit, med.days ? `${med.days} day(s)` : ''].filter((value) => typeof value === 'string' && value).join(' '))
      .filter(Boolean)
    if (meds.length) lines.push(`Current / recorded medicines: ${meds.join('; ')}`)
    if (summary.emr.complaints.length) lines.push(`Complaints: ${summary.emr.complaints.join('; ')}`)
    if (summary.emr.pastHistory.length) lines.push(`Past history: ${summary.emr.pastHistory.join('; ')}`)
    if (summary.emr.diagnosis.length) lines.push(`EMR diagnosis: ${summary.emr.diagnosis.join('; ')}`)

    const latest = summary.visits[0]
    if (latest) {
      const vitals = [
        latest.BpMax || latest.BpMin ? `BP ${latest.BpMax ?? '—'}/${latest.BpMin ?? '—'}` : '',
        latest.Temperatare ? `Temp ${latest.Temperatare}` : '',
        latest.Weight ? `Weight ${latest.Weight} kg` : '',
      ].filter(Boolean)
      lines.push(`Latest visit: ${formatDate(latest.PVisitDate)}${latest.DoctorName ? ` with ${latest.DoctorName}` : ''}${vitals.length ? ` · ${vitals.join(', ')}` : ''}`)
      if (latest.Remarks) lines.push(`Visit notes: ${latest.Remarks}`)
    }

    const tests = summary.tests.slice(0, 12).map((test) => {
      const status = test.cancelled === '1' ? 'cancelled' : test.Approve ? 'approved' : test.ReportDate ? 'reported' : 'pending'
      return `${String(test.test_name ?? 'Test')} (${formatDate(String(test.CaseDate ?? ''))}, ${status})`
    })
    if (tests.length) lines.push(`Diagnostic tests: ${tests.join('; ')}`)
    lines.push('Allergies: not recorded in this summary — verify separately before prescribing.')

    return lines.join('\n').slice(0, 6000)
  }, [selectedPatient, summary])

  const choosePatient = async (key: string) => {
    setSelectedKey(key)
    const patient = patients.find((item) => `${item.source}:${item.id}` === key) ?? null
    setSelectedPatient(patient)
    setSummary(null)
    if (!patient) return

    setSummaryLoading(true)
    try {
      const response = await fetch(
        `/api/ai/patient-summary?source=${encodeURIComponent(patient.source)}&id=${encodeURIComponent(patient.id)}`,
        { cache: 'no-store' }
      )
      const json = await response.json()
      if (response.ok && json.success) setSummary(json.data as PatientSummary)
    } catch {
      setSummary(null)
    } finally {
      setSummaryLoading(false)
    }
  }

  const send = async (override?: string) => {
    const text = (override ?? input).trim()
    if (!text || sending) return
    if (!status?.configured) {
      setError('No connected AI provider is available. Ask your platform administrator to enable one in Platform Settings → AI.')
      return
    }

    const userMessage: UiMessage = { id: nextMessageId(), role: 'user', content: text, at: new Date() }
    const apiMessages = [...messages.filter((message) => message.id !== 'welcome'), userMessage].map((message) => ({
      role: message.role,
      content: message.content,
    }))

    setMessages((current) => [...current, userMessage])
    setInput('')
    setSending(true)
    setError('')

    try {
      const response = await fetch('/api/ai/doctor-chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages, patientContext }),
      })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'The AI provider could not answer that request.')
      setMessages((current) => [
        ...current,
        {
          id: nextMessageId(),
          role: 'assistant',
          content: String(json.data.content),
          model: typeof json.data.model === 'string' ? json.data.model : undefined,
          at: new Date(),
        },
      ])
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The AI provider could not answer that request.'
      setError(message)
      setMessages((current) => [
        ...current,
        {
          id: nextMessageId(),
          role: 'assistant',
          content: `**The AI request failed.**\n\n${message}\n\nCheck the connected provider in Platform Settings → AI, then try again.`,
          at: new Date(),
        },
      ])
    } finally {
      setSending(false)
    }
  }

  const clearChat = () => {
    if (sending) return
    setMessages([{ ...welcome, id: nextMessageId(), at: new Date() }])
    setInput('')
    setError('')
  }

  const copyMessage = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content)
      setToast('Answer copied to clipboard.')
    } catch {
      setToast('Could not copy the answer.')
    }
  }

  const providerReady = Boolean(status?.configured)

  return (
    <div className="space-y-4">
      {toast ? (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">
          <CheckCircle2 className="h-4 w-4" /> {toast}
        </div>
      ) : null}

      <div className="rounded-2xl bg-gradient-to-r from-teal-600 via-cyan-600 to-blue-600 p-4 text-white shadow-lg shadow-cyan-600/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><Stethoscope className="h-6 w-6" /></span>
            <div>
              <h1 className="text-lg font-black">AI Doctor Chat</h1>
              <p className="text-xs text-cyan-100">A clinical copilot for doctors — ask anything, grounded in your connected AI.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${providerReady ? 'bg-emerald-400/20 text-emerald-100' : 'bg-amber-300/20 text-amber-100'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${providerReady ? 'bg-emerald-300' : 'bg-amber-300'}`} />
              {statusLoading ? 'Checking provider…' : providerReady ? `Connected · ${status?.model ?? 'AI model'}` : 'No provider connected'}
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-cyan-100">Any topic</span>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-cyan-100">Patient context optional</span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          {[
            [providerReady ? 'Connected' : 'Offline', 'AI Status'],
            [status?.model ?? '—', 'Active Model'],
            [selectedPatient ? selectedPatient.name : 'None', 'Patient Context'],
            [String(messages.length - 1), 'Messages'],
          ].map(([value, label]) => (
            <div key={label} className="min-w-0 rounded-lg bg-white/10 px-2 py-1.5 text-center">
              <div className="truncate text-sm font-black" title={String(value)}>{value}</div>
              <div className="text-[10px] text-cyan-100">{label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-3 xl:h-[calc(100dvh-220px)] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 xl:min-h-0">
          <div className="flex h-[72dvh] min-h-[540px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:h-full xl:min-h-0">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-white to-cyan-50/60 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-cyan-100 text-cyan-700">
                  <Bot className="h-5 w-5" />
                  <span className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white ${providerReady ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                </span>
                <div>
                  <div className="text-sm font-black text-slate-900">Doctor AI Chat</div>
                  <div className={`text-[10px] ${providerReady ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {statusLoading ? 'Checking AI provider…' : providerReady ? `Connected · ${status?.model ?? 'AI model'} · Any question allowed` : 'Connect an AI provider to start'}
                  </div>
                </div>
              </div>
              <button type="button" onClick={clearChat} disabled={sending} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
                <Trash2 className="h-3.5 w-3.5" /> Clear
              </button>
            </div>

            {!providerReady && !statusLoading ? (
              <div className="border-b border-amber-100 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {statusError || status?.message || 'No connected AI provider is available. Ask your platform administrator to enable and test a provider in Platform Settings → AI.'}
                  </span>
                </div>
              </div>
            ) : null}

            <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-gradient-to-b from-slate-50/80 to-cyan-50/30 p-3 [scrollbar-width:thin]">
              {messages.map((message) => {
                const isUser = message.role === 'user'
                return (
                  <div key={message.id} className={`flex gap-2 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${isUser ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm' : 'bg-gradient-to-br from-cyan-50 to-cyan-100 text-cyan-700 ring-1 ring-cyan-200'}`}>
                      {isUser ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                    </span>
                    <div className={`max-w-[88%] rounded-2xl px-3 py-2 text-[12px] leading-relaxed shadow-sm ${isUser ? 'rounded-tr-sm bg-gradient-to-br from-indigo-600 to-violet-600 text-white' : 'rounded-tl-sm border border-cyan-100/80 bg-gradient-to-br from-white via-white to-cyan-50/40 text-slate-700'}`}>
                      <MarkdownMessage content={message.content} />
                      <div className={`mt-2 flex items-center gap-2 border-t pt-1.5 text-[9px] ${isUser ? 'border-white/15 text-indigo-200' : 'border-slate-100 text-slate-400'}`}>
                        <span>{message.at.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                        {message.model ? <span>· {message.model}</span> : null}
                        {!isUser ? (
                          <button type="button" onClick={() => void copyMessage(message.content)} className="ml-auto inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                            <Copy className="h-3 w-3" /> Copy
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                )
              })}
              {sending ? (
                <div className="flex gap-2">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cyan-100 text-cyan-700 ring-1 ring-cyan-200"><Bot className="h-3.5 w-3.5" /></span>
                  <div className="rounded-2xl rounded-tl-sm border border-cyan-100 bg-white px-3 py-2 text-slate-500 shadow-sm">
                    <span className="flex items-center gap-2 text-[11px]">
                      AI is thinking
                      <span className="flex items-center gap-0.5">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-500" style={{ animationDelay: '0ms' }} />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-500" style={{ animationDelay: '120ms' }} />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-500" style={{ animationDelay: '240ms' }} />
                      </span>
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            {error ? (
              <div className="flex items-start gap-1.5 border-t border-rose-100 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
              </div>
            ) : null}

            <div className="shrink-0 border-t border-slate-100 bg-white/95 p-2.5 backdrop-blur">
              <div className="flex items-end gap-2">
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      void send()
                    }
                  }}
                  rows={3}
                  disabled={!providerReady || sending}
                  placeholder={providerReady ? 'Ask anything — clinical, documentation, medication, labs, operations or general questions…' : 'Connect an AI provider in Platform Settings → AI to start chatting.'}
                  className="min-h-[56px] flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-400"
                />
                <button type="button" onClick={() => void send()} disabled={!input.trim() || sending || !providerReady} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-3.5 text-sm font-bold text-white shadow-md shadow-cyan-600/20 hover:from-cyan-700 hover:to-blue-700 disabled:cursor-not-allowed disabled:opacity-40">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send
                </button>
              </div>
              <p className="mt-1 text-[9px] text-slate-400">
                Enter to send · Shift+Enter for a new line · Replies come from the connected AI provider{patientContext ? ' · patient context will be attached' : ''}.
              </p>
            </div>
          </div>

        </div>

        <aside className="min-h-0 space-y-3 xl:overflow-y-auto xl:pr-1">
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><User className="h-4 w-4" /> Patient Context</h2>
              {selectedPatient ? (
                <button type="button" onClick={() => { setSelectedKey(''); setSelectedPatient(null); setSummary(null) }} className="text-[10px] font-bold text-rose-600 hover:text-rose-700">Remove</button>
              ) : null}
            </div>
            {loadingPatients ? (
              <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading real patients…</p>
            ) : (
              <select value={selectedKey} onChange={(event) => void choosePatient(event.target.value)} className="mt-2 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100">
                <option value="">No patient context</option>
                {patients.map((patient) => (
                  <option key={`${patient.source}:${patient.id}`} value={`${patient.source}:${patient.id}`}>
                    {patient.source} · {patient.name} · {patient.id}
                  </option>
                ))}
              </select>
            )}
            {selectedPatient ? (
              <div className="mt-2 rounded-lg bg-slate-50 p-2 ring-1 ring-inset ring-slate-100">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className={`rounded-full px-1.5 py-0.5 font-black ${selectedPatient.source === 'IPD' ? 'bg-indigo-50 text-indigo-700' : selectedPatient.source === 'OPD' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{selectedPatient.source}</span>
                  <span className="font-bold text-slate-800">{selectedPatient.name}</span>
                  <span className="text-slate-500">{selectedPatient.id}</span>
                </div>
                {summaryLoading ? <p className="mt-1 flex items-center gap-1 text-[10px] text-cyan-700"><Loader2 className="h-3 w-3 animate-spin" /> Loading record…</p> : null}
                {summary ? (
                  <div className="mt-1 space-y-0.5 text-[10px] text-slate-600">
                    <p><strong>Age / Gender:</strong> {summary.patient.age ?? '—'} / {summary.patient.gender ?? '—'}</p>
                    {summary.patient.diagnosis ? <p className="line-clamp-2"><strong>Diagnosis:</strong> {summary.patient.diagnosis}</p> : null}
                    <p><strong>Medicines:</strong> {summary.medications.length} · <strong>Tests:</strong> {summary.tests.length}</p>
                  </div>
                ) : null}
                {patientContext ? <p className="mt-1 text-[9px] text-emerald-600">Context will be sent with your next message.</p> : null}
              </div>
            ) : (
              <p className="mt-2 text-[10px] text-slate-400">Optional. Attach a real IPD, OPD or Booking App patient to ground the AI’s answer in their record.</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Brain className="h-4 w-4" /> AI Provider</h2>
              <button type="button" onClick={() => void loadStatus()} disabled={statusLoading} className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 px-2 text-[10px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
                <RefreshCw className={`h-3 w-3 ${statusLoading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
            <div className="mt-2 flex items-start gap-2 rounded-lg bg-slate-50 p-2 ring-1 ring-inset ring-slate-100">
              <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${providerReady ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-800">{statusLoading ? 'Checking…' : providerReady ? status?.model ?? 'Connected AI model' : 'No provider connected'}</p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {providerReady ? 'Using the connected provider from Platform Settings → AI.' : status?.message || statusError || 'Connect and test a provider in Platform Settings → AI.'}
                </p>
              </div>
            </div>
            <p className="mt-2 text-[9px] text-slate-400">API keys stay on the server and are never sent to this page.</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Sparkles className="h-4 w-4" /> Suggested Questions</h2>
            <div className="mt-2 space-y-1.5">
              {quickPrompts.map((prompt) => (
                <button key={prompt} type="button" onClick={() => void send(prompt)} disabled={!providerReady || sending} className="flex w-full items-start gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5 text-left text-[10px] font-semibold text-slate-600 transition hover:border-cyan-200 hover:bg-cyan-50 hover:text-cyan-800 disabled:opacity-50">
                  <MessageSquare className="mt-0.5 h-3 w-3 shrink-0" /> {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-xs font-black text-slate-900"><Info className="h-4 w-4" /> Capabilities</h2>
            <div className="mt-2 space-y-1.5 text-[10px] text-slate-600">
              {[
                [Stethoscope, 'Clinical reasoning and differential diagnosis'],
                [Brain, 'Any general or specialist question'],
                [ClipboardList, 'Discharge summaries and documentation'],
                [FileText, 'Patient education and reports'],
              ].map(([Icon, label]) => {
                const I = Icon as typeof Stethoscope
                return <div key={String(label)} className="flex items-center gap-1.5"><I className="h-3.5 w-3.5 shrink-0 text-cyan-600" /> {String(label)}</div>
              })}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <h2 className="text-xs font-black text-amber-900">Clinical Safety Notice</h2>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
                  AI answers may be incomplete or incorrect. Verify every diagnosis, dose, interaction and recommendation against current guidelines and the patient’s actual record.
                  In an emergency, escalate immediately to the clinical team.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
