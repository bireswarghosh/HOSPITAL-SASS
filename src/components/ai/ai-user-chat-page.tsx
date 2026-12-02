'use client'

import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Bot,
  ChevronRight,
  HeartPulse,
  Info,
  Loader2,
  MessageSquare,
  Pill,
  Search,
  Send,
  Sparkles,
  Stethoscope,
  Trash2,
  User,
} from 'lucide-react'

type ChatRole = 'user' | 'assistant'

type ChatMessage = {
  id: string
  role: ChatRole
  content: string
  timestamp: Date
}

type PatientHit = {
  source: 'IPD' | 'OPD' | 'APP'
  id: string
  name: string
  phone: string | null
  age: number | null
  gender: string | null
  department: string | null
  bed: string | null
  doctor: string | null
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
  visits: Array<{
    PVisitId: number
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
  medications: Array<{ medicine?: string | null; dose?: string | null; unit?: string | null; days?: string | number | null }>
  tests: Array<{
    CaseNo?: string | null
    CaseDate?: string | null
    test_name?: string | null
    cancelled?: string | null
    ReportDate?: string | null
    Approve?: string | null
  }>
  emr: {
    diagnosis: string[]
    complaints: string[]
    pastHistory: string[]
    investigations: string[]
  }
  discharge: Record<string, unknown> | null
}

type Appointment = {
  id: number
  patient_id: number
  patient_name: string | null
  doctor_name: string | null
  appointment_type: string
  date: string
  time: string
  problem: string | null
  status: string | null
}

const quickPrompts = [
  {
    title: 'Symptom Check',
    prompt: 'I have a headache and mild fever. What should I do?',
    icon: Stethoscope,
    tone: 'bg-blue-50 text-blue-700 border-blue-100',
  },
  {
    title: 'Treatment Info',
    prompt: 'What is the general treatment approach for hypertension?',
    icon: HeartPulse,
    tone: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  },
  {
    title: 'Lifestyle Tips',
    prompt: 'Give me lifestyle tips for a healthy heart.',
    icon: Sparkles,
    tone: 'bg-violet-50 text-violet-700 border-violet-100',
  },
  {
    title: 'Medication Info',
    prompt: 'Tell me about metformin and its common side effects.',
    icon: Pill,
    tone: 'bg-amber-50 text-amber-700 border-amber-100',
  },
]

const initialMessage: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content: [
    '**Hello! I am your Medical AI Assistant.**',
    '',
    'I can help with general medical guidance, symptom information, treatment education and medication questions. I can also look up real hospital records — just mention a patient name, patient ID or phone number.',
    '',
    'Try:',
    '• “Tell me about patient Ramesh Kumar”',
    '• “Show the latest prescription for Ramesh Kumar”',
    '• “What are the lab reports for patient 10245?”',
    '• “Today’s appointments”',
    '',
    '_I provide general information only and cannot replace professional medical advice._',
  ].join('\n'),
  timestamp: new Date(),
}

const stopWords = new Set([
  'i', 'me', 'my', 'we', 'our', 'you', 'your', 'he', 'she', 'they', 'it', 'the', 'a', 'an',
  'what', 'which', 'who', 'whom', 'whose', 'when', 'where', 'why', 'how', 'is', 'are', 'was',
  'were', 'be', 'been', 'can', 'could', 'should', 'would', 'will', 'shall', 'may', 'might',
  'tell', 'show', 'give', 'please', 'about', 'for', 'of', 'to', 'in', 'on', 'at', 'with',
  'patient', 'patients', 'medical', 'doctor', 'hospital', 'history', 'details', 'information',
  'latest', 'last', 'recent', 'prescription', 'prescriptions', 'medication', 'medications',
  'medicine', 'medicines', 'appointment', 'appointments', 'report', 'reports', 'test', 'tests',
  'lab', 'labs', 'allergy', 'allergies', 'diagnosis', 'treatment', 'symptom', 'symptoms',
  'today', 'todays', 'this', 'that', 'there', 'here', 'have', 'has', 'had', 'do', 'does', 'did',
  'not', 'and', 'or', 'but', 'if', 'then', 'so', 'very', 'mild', 'severe', 'general', 'healthy',
])

function extractPatientQuery(question: string): string {
  const digits = question.match(/\b\d{5,}\b/)
  if (digits) return digits[0]

  const proper = question.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/g) ?? []
  for (const candidate of proper) {
    const words = candidate.split(/\s+/)
    if (!stopWords.has(words[0].toLowerCase())) return candidate
  }

  const after = question.match(/(?:patient|about|of|for)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+){0,2})/i)
  if (after) {
    const words = after[1].split(/\s+/).filter((word) => !stopWords.has(word.toLowerCase()))
    if (words.length) return words.slice(0, 2).join(' ')
  }

  return ''
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function patientContext(summary: PatientSummary, mode: 'profile' | 'prescription' | 'lab' | 'history'): string {
  const p = summary.patient
  const lines: string[] = []

  if (mode === 'profile') {
    lines.push(`**Patient profile — ${p.name}**`)
    lines.push(`• Source: ${summary.source} · ID: ${p.id}${p.mrn && p.mrn !== p.id ? ` · MRN: ${p.mrn}` : ''}`)
    lines.push(`• Age / Gender: ${p.age ?? '—'} / ${p.gender ?? '—'}`)
    if (p.phone) lines.push(`• Phone: ${p.phone}`)
    if (p.department) lines.push(`• Department: ${p.department}`)
    if (p.bed) lines.push(`• Bed: ${p.bed}`)
    if (p.doctor) lines.push(`• Doctor: ${p.doctor}`)
    if (p.bloodGroup) lines.push(`• Blood group: ${p.bloodGroup}`)
    if (p.diagnosis) lines.push(`• Diagnosis: ${p.diagnosis}`)
    lines.push(`• Record date: ${formatDate(p.admitted)} · Status: ${p.status ?? '—'}`)
    if (summary.discharge) {
      const dischargeDate = summary.discharge.DisCerDate ?? summary.discharge.dischargeDate
      if (dischargeDate) lines.push(`• Discharged: ${formatDate(String(dischargeDate))}`)
    }
  }

  if (mode === 'profile' || mode === 'history') {
    const latest = summary.visits[0]
    if (latest) {
      lines.push('', '**Most recent visit**')
      lines.push(`• Date: ${formatDate(latest.PVisitDate)}${latest.vTime ? ` ${latest.vTime}` : ''}`)
      if (latest.DoctorName) lines.push(`• Doctor: ${latest.DoctorName}`)
      if (latest.VisitTypeName) lines.push(`• Visit type: ${latest.VisitTypeName}`)
      if (latest.BpMax || latest.BpMin) lines.push(`• BP: ${latest.BpMax ?? '—'}/${latest.BpMin ?? '—'} mmHg`)
      if (latest.Temperatare) lines.push(`• Temperature: ${latest.Temperatare} °F`)
      if (latest.Weight) lines.push(`• Weight: ${latest.Weight} kg`)
      if (latest.Remarks) lines.push(`• Notes: ${latest.Remarks}`)
    }

    const emrParts = [
      summary.emr.complaints.length ? `**Complaints:** ${summary.emr.complaints.join('; ')}` : '',
      summary.emr.pastHistory.length ? `**Past history:** ${summary.emr.pastHistory.join('; ')}` : '',
      summary.emr.diagnosis.length ? `**Recorded diagnosis:** ${summary.emr.diagnosis.join('; ')}` : '',
    ].filter(Boolean)
    if (emrParts.length) {
      lines.push('', '**Clinical history**')
      emrParts.forEach((part) => lines.push(`• ${part}`))
    }
  }

  if (mode === 'profile' || mode === 'prescription') {
    lines.push('', `**Prescribed medications (${summary.medications.length})**`)
    if (summary.medications.length) {
      summary.medications.slice(0, 12).forEach((med, index) => {
        const parts = [med.medicine, med.dose, med.unit, med.days ? `${med.days} day(s)` : ''].filter(Boolean)
        lines.push(`${index + 1}. ${parts.join(' · ') || 'Medication record'}`)
      })
      if (summary.medications.length > 12) lines.push(`• …and ${summary.medications.length - 12} more record(s).`)
    } else {
      lines.push('• No prescribed medication is linked to this record.')
    }
  }

  if (mode === 'profile' || mode === 'lab') {
    lines.push('', `**Diagnostic tests / reports (${summary.tests.length})**`)
    if (summary.tests.length) {
      summary.tests.slice(0, 12).forEach((test, index) => {
        const status = test.cancelled === '1' ? 'cancelled' : test.Approve ? 'approved' : test.ReportDate ? 'reported' : 'pending'
        lines.push(`${index + 1}. ${test.test_name ?? 'Test'} · Case ${test.CaseNo ?? '—'} · ${formatDate(test.CaseDate)} · ${status}`)
      })
      if (summary.tests.length > 12) lines.push(`• …and ${summary.tests.length - 12} more test(s).`)
    } else {
      lines.push('• No diagnostic test is linked to this record.')
    }
  }

  lines.push('', '_Source: your hospital database. Confirm clinical decisions with the treating clinician._')
  return lines.join('\n')
}

async function lookupPatient(query: string): Promise<PatientHit | null> {
  const response = await fetch(`/api/ai/patients?q=${encodeURIComponent(query)}&limit=5`, { cache: 'no-store' })
  if (!response.ok) return null
  const json = await response.json()
  if (!json.success || !Array.isArray(json.data) || !json.data.length) return null
  return json.data[0] as PatientHit
}

async function fetchSummary(patient: PatientHit): Promise<PatientSummary | null> {
  const response = await fetch(
    `/api/ai/patient-summary?source=${encodeURIComponent(patient.source)}&id=${encodeURIComponent(patient.id)}`,
    { cache: 'no-store' }
  )
  if (!response.ok) return null
  const json = await response.json()
  return json.success ? (json.data as PatientSummary) : null
}

async function appointmentsAnswer(question: string, patient: PatientHit | null): Promise<string | null> {
  try {
    const response = await fetch('/api/appointments', { cache: 'no-store' })
    if (!response.ok) return null
    const json = await response.json()
    const rows: Appointment[] = Array.isArray(json.appointments) ? json.appointments : []
    const today = new Date().toISOString().slice(0, 10)

    if (patient) {
      const matches = rows.filter(
        (row) =>
          row.patient_name?.toLowerCase().includes(patient.name.toLowerCase()) ||
          String(row.patient_id) === patient.id
      )
      const lines = [`**Appointments — ${patient.name}**`]
      if (!matches.length) {
        lines.push('• No Booking App appointment is linked to this patient.')
      } else {
        matches.slice(0, 8).forEach((appointment, index) => {
          lines.push(
            `${index + 1}. ${formatDate(appointment.date)} ${appointment.time} · ${appointment.doctor_name ?? 'Doctor'} · ${appointment.status ?? 'pending'}${appointment.problem ? ` · ${appointment.problem}` : ''}`
          )
        })
      }
      lines.push('', '_Source: Booking App appointment records._')
      return lines.join('\n')
    }

    if (/\btoday\b/i.test(question)) {
      const todays = rows.filter((row) => String(row.date).slice(0, 10) === today)
      const lines = [`**Today’s appointments — ${todays.length}**`]
      if (!todays.length) lines.push('• No appointment is scheduled for today.')
      else {
        todays.slice(0, 10).forEach((appointment, index) => {
          lines.push(
            `${index + 1}. ${appointment.time} · ${appointment.patient_name ?? 'Patient'} · ${appointment.doctor_name ?? 'Doctor'} · ${appointment.status ?? 'pending'}`
          )
        })
        if (todays.length > 10) lines.push(`• …and ${todays.length - 10} more.`)
      }
      lines.push('', '_Source: Booking App appointment records._')
      return lines.join('\n')
    }
  } catch {
    return null
  }
  return null
}

function generalMedicalAnswer(question: string): string {
  const lower = question.toLowerCase()

  if (/\b(chest pain|heart attack|shortness of breath|breathing difficulty)\b/.test(lower)) {
    return [
      '**Chest pain needs urgent assessment.**',
      '',
      '• If the pain is severe, crushing, radiates to the arm or jaw, or comes with sweating or breathlessness, seek emergency care immediately.',
      '• Do not drive yourself to hospital if you feel unwell.',
      '• A clinician should assess blood pressure, ECG and cardiac risk without delay.',
      '• Mild muscular chest pain can also occur, but it is safer to rule out cardiac causes first.',
      '',
      '_This is general information, not a diagnosis. Please consult a qualified clinician urgently._',
    ].join('\n')
  }

  if (/\b(fever|temperature)\b/.test(lower)) {
    return [
      '**Fever — general guidance**',
      '',
      '• Rest, drink fluids and monitor the temperature.',
      '• Paracetamol may help with discomfort in most adults; follow the label and avoid combining products that contain the same ingredient.',
      '• Seek medical review if fever is above 39 °C, lasts more than 3 days, or comes with confusion, breathlessness, rash, stiff neck or low urine output.',
      '• Children, pregnant patients and people with weak immunity should be reviewed earlier.',
      '',
      '_Please consult a clinician for a proper examination and diagnosis._',
    ].join('\n')
  }

  if (/\b(headache|migraine)\b/.test(lower)) {
    return [
      '**Headache — general guidance**',
      '',
      '• Rest in a quiet room, stay hydrated and avoid skipping meals.',
      '• Note triggers such as sleep loss, screen strain, caffeine or stress.',
      '• Seek urgent care for a sudden “worst-ever” headache, weakness, confusion, fever with stiff neck, or headache after head injury.',
      '• Recurrent headaches should be reviewed by a clinician, especially if they wake you from sleep.',
      '',
      '_This is general information and does not replace examination by a clinician._',
    ].join('\n')
  }

  if (/\b(hypertension|high blood pressure|blood pressure)\b/.test(lower)) {
    return [
      '**Hypertension — general treatment approach**',
      '',
      '• Confirm the diagnosis with repeated, correctly measured readings.',
      '• Lifestyle: reduce salt, maintain a healthy weight, exercise regularly, limit alcohol and stop smoking.',
      '• Clinicians commonly consider medicines such as ACE inhibitors, ARBs, calcium-channel blockers or thiazides based on age and other conditions.',
      '• Monitor blood pressure at home and review kidney function, electrolytes and lipids.',
      '• Do not start or stop prescription medicine without medical advice.',
      '',
      '_Treatment must be individualised by the treating clinician._',
    ].join('\n')
  }

  if (/\b(diabetes|blood sugar|sugar)\b/.test(lower)) {
    return [
      '**Diabetes — general guidance**',
      '',
      '• Diagnosis is based on fasting glucose, HbA1c or an oral glucose tolerance test.',
      '• Management combines diet, activity, weight control and medicines where needed.',
      '• Metformin is commonly used first-line; other options depend on kidney function, heart health and weight goals.',
      '• Watch for low blood sugar if you take insulin or sulfonylureas.',
      '• Regular eye, kidney, foot and blood-pressure checks are important.',
      '',
      '_Please discuss targets and medicines with your treating clinician._',
    ].join('\n')
  }

  if (/\b(metformin)\b/.test(lower)) {
    return [
      '**Metformin — medication information**',
      '',
      '• Commonly used for type 2 diabetes and sometimes in prediabetes or PCOS.',
      '• Take it with food to reduce stomach upset; use the dose your clinician prescribed.',
      '• Common side effects: nausea, loose stools, abdominal discomfort; these often improve over time.',
      '• Rare but serious: lactic acidosis — seek urgent help for severe weakness, breathing difficulty or persistent vomiting.',
      '• It may need review if kidney function is reduced or before contrast imaging.',
      '',
      '_This is general information. Follow your prescription and clinician’s advice._',
    ].join('\n')
  }

  if (/\b(paracetamol|acetaminophen|dolo)\b/.test(lower)) {
    return [
      '**Paracetamol — medication information**',
      '',
      '• Used for mild-to-moderate pain and fever.',
      '• Do not exceed the labelled daily dose; check other cold or pain products for hidden paracetamol.',
      '• Take care with liver disease or long-term alcohol use.',
      '• Overdose can be serious even without immediate symptoms — seek urgent help.',
      '',
      '_Always follow the product label or your clinician’s instructions._',
    ].join('\n')
  }

  if (/\b(ibuprofen|nsaid|diclofenac)\b/.test(lower)) {
    return [
      '**Ibuprofen / NSAID — medication information**',
      '',
      '• Used for pain and inflammation.',
      '• Take with food and use the lowest effective dose for the shortest time.',
      '• Avoid or use with caution in stomach ulcers, kidney disease, heart failure and late pregnancy.',
      '• Do not combine multiple NSAIDs.',
      '• Seek review for black stools, severe stomach pain or reduced urine output.',
      '',
      '_Ask a clinician or pharmacist whether it is safe for you._',
    ].join('\n')
  }

  if (/\b(antibiotic|amoxicillin|azithromycin)\b/.test(lower)) {
    return [
      '**Antibiotics — important information**',
      '',
      '• Antibiotics treat bacterial infections, not viral colds or flu.',
      '• Complete the prescribed course unless your clinician tells you otherwise.',
      '• Do not share or reuse leftover antibiotics.',
      '• Common side effects include nausea, diarrhoea and rash; seek urgent help for facial swelling or breathing difficulty.',
      '• Resistance is a serious risk from unnecessary use.',
      '',
      '_A clinician should decide whether an antibiotic is needed._',
    ].join('\n')
  }

  if (/\b(diet|nutrition|exercise|lifestyle|healthy heart|weight)\b/.test(lower)) {
    return [
      '**Lifestyle guidance for a healthy heart**',
      '',
      '• Aim for at least 150 minutes of moderate activity per week.',
      '• Eat vegetables, fruit, whole grains, legumes and nuts; limit salt, sugar and processed fat.',
      '• Maintain a healthy weight and waist circumference.',
      '• Avoid tobacco and limit alcohol.',
      '• Sleep 7–9 hours and manage stress.',
      '• Check blood pressure, cholesterol and blood sugar regularly.',
      '',
      '_Lifestyle advice should be adapted to your medical conditions and medicines._',
    ].join('\n')
  }

  if (/\b(cough|cold|sore throat)\b/.test(lower)) {
    return [
      '**Cough / cold — general guidance**',
      '',
      '• Rest, drink warm fluids and use steam if it helps.',
      '• Most viral colds improve within 7–10 days without antibiotics.',
      '• Seek review for breathlessness, chest pain, high fever, coughing blood or symptoms lasting more than 2–3 weeks.',
      '• Children or elderly patients with breathing difficulty should be reviewed promptly.',
      '',
      '_Consult a clinician if symptoms are severe or not improving._',
    ].join('\n')
  }

  if (/\b(appointment|appointments)\b/.test(lower)) {
    return [
      '**Appointment lookup**',
      '',
      'I can check Booking App appointments when you give me a patient name, phone number or patient ID.',
      'For example: “Show appointments for patient Ramesh Kumar” or “Today’s appointments”.',
      '',
      '_I can only show records that exist in this hospital’s database._',
    ].join('\n')
  }

  return [
    '**I can help with that.**',
    '',
    'To give a useful answer, tell me a little more:',
    '• For symptoms: what you feel, for how long, and any fever or warning signs.',
    '• For a hospital record: the patient’s name, patient ID or phone number.',
    '• For medicines: the medicine name and what you want to know.',
    '',
    'General reminders: do not start prescription medicines without medical advice, and seek emergency care for severe chest pain, breathing difficulty, confusion, or sudden weakness.',
    '',
    '_This assistant provides general information and does not replace a clinician._',
  ].join('\n')
}

async function answerQuestion(question: string): Promise<string> {
  const lower = question.toLowerCase()
  const patientIntent = /\b(patient|history|details|information|diagnosis|allergy|allergies|profile|record)\b/.test(lower)
  const prescriptionIntent = /\b(prescription|prescribed|medication|medications|medicine|medicines|drug|drugs|dose|dosage)\b/.test(lower)
  const labIntent = /\b(lab|labs|test|tests|report|reports|diagnostic|investigation)\b/.test(lower)
  const appointmentIntent = /\b(appointment|appointments|booking)\b/.test(lower)
  const query = extractPatientQuery(question)

  if (appointmentIntent && !query) {
    const answer = await appointmentsAnswer(question, null)
    if (answer) return answer
  }

  if (query) {
    const patient = await lookupPatient(query)
    if (patient) {
      if (appointmentIntent) {
        const answer = await appointmentsAnswer(question, patient)
        if (answer) return answer
      }

      const summary = await fetchSummary(patient)
      if (summary) {
        if (prescriptionIntent) return patientContext(summary, 'prescription')
        if (labIntent) return patientContext(summary, 'lab')
        if (/\b(history|past|visit|complaint|diagnosis)\b/.test(lower) && !patientIntent) {
          return patientContext(summary, 'history')
        }
        return patientContext(summary, 'profile')
      }

      return [
        `**Patient found — ${patient.name}**`,
        `• Source: ${patient.source} · ID: ${patient.id}`,
        `• Age / Gender: ${patient.age ?? '—'} / ${patient.gender ?? '—'}`,
        patient.department ? `• Department: ${patient.department}` : '',
        patient.doctor ? `• Doctor: ${patient.doctor}` : '',
        '',
        'The full clinical summary could not be loaded, but the patient record exists. Try again or open the patient record directly.',
      ]
        .filter(Boolean)
        .join('\n')
    }

    if (patientIntent || prescriptionIntent || labIntent || appointmentIntent) {
      return [
        `**No patient matched “${query}”.**`,
        '',
        'Please check the spelling, or give me one of these:',
        '• Full patient name',
        '• Patient ID / registration number',
        '• Mobile number',
        '',
        'Example: “Tell me about patient Ramesh Kumar” or “Prescription for patient 10245”.',
      ].join('\n')
    }
  }

  if (patientIntent || prescriptionIntent || labIntent) {
    return [
      '**I need a patient identifier to look up hospital records.**',
      '',
      'Please include the patient’s name, patient ID or phone number. For example:',
      '• “Tell me about patient Ramesh Kumar”',
      '• “Show the prescription for patient 10245”',
      '• “Lab reports for 9876543210”',
      '',
      'I will only show records that exist in your hospital database.',
    ].join('\n')
  }

  return generalMedicalAnswer(question)
}

function renderInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={index}>{part.slice(2, -2)}</strong> : <span key={index}>{part}</span>
  )
}

function MessageContent({ content }: { content: string }) {
  return (
    <div className="space-y-1">
      {content.split('\n').map((line, index) => {
        if (!line.trim()) return <div key={index} className="h-0.5" />
        if (line.startsWith('• ')) {
          return (
            <div key={index} className="flex gap-1.5">
              <span className="mt-[1px] shrink-0">•</span>
              <span>{renderInline(line.slice(2))}</span>
            </div>
          )
        }
        const numbered = line.match(/^(\d+)\.\s+(.*)$/)
        if (numbered) {
          return (
            <div key={index} className="flex gap-1.5">
              <span className="min-w-3 shrink-0 font-bold">{numbered[1]}.</span>
              <span>{renderInline(numbered[2])}</span>
            </div>
          )
        }
        return <p key={index}>{renderInline(line)}</p>
      })}
    </div>
  )
}

let messageCounter = 0
function nextId() {
  messageCounter += 1
  return `msg-${Date.now()}-${messageCounter}`
}

export default function AiUserChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([initialMessage])
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [error, setError] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = scrollRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages, typing])

  const send = async (text?: string) => {
    const content = (text ?? input).trim()
    if (!content || typing) return
    setError('')
    setInput('')
    setMessages((current) => [
      ...current,
      { id: nextId(), role: 'user', content, timestamp: new Date() },
    ])
    setTyping(true)
    try {
      const answer = await answerQuestion(content)
      setMessages((current) => [
        ...current,
        { id: nextId(), role: 'assistant', content: answer, timestamp: new Date() },
      ])
    } catch {
      setError('The assistant could not complete that request. Please try again.')
      setMessages((current) => [
        ...current,
        {
          id: nextId(),
          role: 'assistant',
          content:
            'I encountered an error while processing your request. Please try again, or contact support if the issue continues.',
          timestamp: new Date(),
        },
      ])
    } finally {
      setTyping(false)
    }
  }

  const clearChat = () => {
    if (typing) return
    setMessages([{ ...initialMessage, id: nextId(), timestamp: new Date() }])
    setInput('')
    setError('')
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 p-4 text-white shadow-lg shadow-indigo-600/20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><Bot className="h-6 w-6" /></span>
            <div>
              <h1 className="text-lg font-black">Medical AI Assistant</h1>
              <p className="text-xs text-blue-100">Chat with AI for medical assistance and guidance</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-[10px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-1 text-emerald-100">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Online · Ready to help
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-blue-100">Live hospital records</span>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-blue-100">Local guidance engine</span>
          </div>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {[
            [Stethoscope, 'Symptom guidance', 'General information and red flags'],
            [User, 'Patient lookup', 'Real IPD, OPD and Booking App records'],
            [Pill, 'Medication education', 'Uses, cautions and side effects'],
          ].map(([Icon, title, subtitle]) => {
            const I = Icon as typeof Stethoscope
            return (
              <div key={String(title)} className="flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-2">
                <I className="h-4 w-4 shrink-0 text-blue-100" />
                <div className="min-w-0">
                  <div className="text-xs font-black">{String(title)}</div>
                  <div className="truncate text-[10px] text-blue-100">{String(subtitle)}</div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
              <Bot className="h-5 w-5" />
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
            </span>
            <div>
              <div className="text-sm font-black text-slate-900">Medical AI Assistant</div>
              <div className="flex items-center gap-1 text-[10px] text-emerald-600"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Online · Ready to help</div>
            </div>
          </div>
          <button type="button" onClick={clearChat} disabled={typing} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
            <Trash2 className="h-3.5 w-3.5" /> Clear Chat
          </button>
        </div>

        <div ref={scrollRef} className="h-[430px] space-y-3 overflow-y-auto bg-slate-50/60 p-3">
          {messages.map((message) => {
            const isUser = message.role === 'user'
            return (
              <div key={message.id} className={`flex gap-2 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${isUser ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200'}`}>
                  {isUser ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                </span>
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-[12px] leading-relaxed shadow-sm ${isUser ? 'rounded-tr-sm bg-indigo-600 text-white' : 'rounded-tl-sm border border-slate-100 bg-white text-slate-700'}`}>
                  <MessageContent content={message.content} />
                  <div className={`mt-1 text-[9px] ${isUser ? 'text-indigo-200' : 'text-slate-400'}`}>
                    {message.timestamp.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
            )
          })}
          {typing ? (
            <div className="flex gap-2">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200"><Bot className="h-3.5 w-3.5" /></span>
              <div className="rounded-2xl rounded-tl-sm border border-slate-100 bg-white px-3 py-2 text-slate-500 shadow-sm">
                <span className="flex items-center gap-1.5 text-[11px]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> AI is thinking…
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="flex items-center gap-1.5 border-t border-rose-100 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700">
            <AlertTriangle className="h-3.5 w-3.5" /> {error}
          </div>
        ) : null}

        <div className="border-t border-slate-100 p-2.5">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {['Tell me about patient Ramesh Kumar', 'Today’s appointments', 'What is hypertension?', 'Metformin side effects'].map((suggestion) => (
              <button key={suggestion} type="button" onClick={() => void send(suggestion)} disabled={typing} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-600 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50">
                {suggestion} <ChevronRight className="h-3 w-3" />
              </button>
            ))}
          </div>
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
              rows={2}
              placeholder="Ask a medical question or mention a patient name, ID or phone number…"
              className="min-h-[44px] flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
            <button type="button" onClick={() => void send()} disabled={!input.trim() || typing} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-sm font-bold text-white shadow hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40">
              <Send className="h-4 w-4" /> Send
            </button>
          </div>
          <p className="mt-1 text-[9px] text-slate-400">Press Enter to send · Shift+Enter for a new line · Patient records are read from your hospital database.</p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {quickPrompts.map((item) => {
          const Icon = item.icon
          return (
            <button key={item.title} type="button" onClick={() => void send(item.prompt)} disabled={typing} className={`rounded-xl border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50 ${item.tone}`}>
              <Icon className="mb-1.5 h-4 w-4" />
              <div className="text-xs font-black">{item.title}</div>
              <div className="mt-0.5 line-clamp-2 text-[10px] opacity-80">{item.prompt}</div>
            </button>
          )
        })}
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <h2 className="text-xs font-black text-amber-900">Important Disclaimer</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
              This AI assistant provides general medical information and should not replace professional medical advice, diagnosis or treatment.
              Always consult qualified healthcare providers for medical concerns. In an emergency, contact local emergency services immediately.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[10px] text-slate-500">
        <span className="inline-flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5 text-indigo-500" /> General guidance + live record lookup</span>
        <span className="inline-flex items-center gap-1"><Search className="h-3.5 w-3.5 text-indigo-500" /> Ask by patient name, ID or phone</span>
        <span className="inline-flex items-center gap-1"><Info className="h-3.5 w-3.5 text-indigo-500" /> No external AI model is configured; this is a local assistant engine</span>
      </div>
    </div>
  )
}
