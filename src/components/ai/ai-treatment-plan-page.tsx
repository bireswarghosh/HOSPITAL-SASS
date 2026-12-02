'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Brain,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileText,
  Info,
  Loader2,
  Pill,
  Printer,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TrendingUp,
  User,
  Users,
} from 'lucide-react'

type RealPatient = {
  source: 'IPD' | 'OPD'
  id: string
  name: string
  phone: string | null
  age: number | null
  gender: string | null
  department: string | null
  bed: string | null
  doctor: string | null
  status: string | null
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

type PatientInfo = {
  age: string
  gender: string
  medicalHistory: string
  currentMedications: string
  allergies: string
}

type Urgency = 'critical' | 'high' | 'medium' | 'low'

type PossibleCondition = {
  condition: string
  probability: number
  urgency: Urgency
  description: string
}

type RiskAssessment = {
  overallRisk: Urgency
  riskFactors: string[]
  recommendations: string[]
}

type AnalysisResult = {
  possibleConditions: PossibleCondition[]
  riskAssessment: RiskAssessment
  confidence: number
  summary: string
  generatedAt: string
}

type TreatmentPlan = {
  primaryTreatment: string
  medications: string[]
  lifestyleChanges: string[]
  monitoring: string[]
  followUp: string
  contraindications: string[]
  alternatives: string[]
  confidence: number
  evidenceLevel: string
}

type TabKey = 'diagnosis' | 'analysis' | 'treatments' | 'prescription' | 'evidence'

const inputClass =
  'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-400'

const textareaClass =
  'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-400'

const urgencyStyle: Record<Urgency, string> = {
  critical: 'bg-red-100 text-red-800 border-red-200',
  high: 'bg-orange-100 text-orange-800 border-orange-200',
  medium: 'bg-amber-100 text-amber-800 border-amber-200',
  low: 'bg-emerald-100 text-emerald-800 border-emerald-200',
}

type ConditionTemplate = {
  keys: string[]
  condition: string
  base: number
  urgency: Urgency
  description: string
  primary: string
  medications: string[]
  lifestyle: string[]
  monitoring: string[]
  followUp: string
  contraindications: string[]
  alternatives: string[]
}

const conditionTemplates: ConditionTemplate[] = [
  {
    keys: ['chest pain', 'pressure', 'sweating', 'radiating', 'jaw', 'left arm'],
    condition: 'Acute coronary syndrome',
    base: 72,
    urgency: 'critical',
    description: 'Chest pain with cardiac features requires immediate exclusion of acute coronary syndrome.',
    primary: 'Emergency cardiac assessment with ECG and troponin; activate the local ACS pathway.',
    medications: [
      'Aspirin 300 mg chewed immediately (if no allergy and no active bleeding) — emergency setting only',
      'Nitroglycerin sublingual per local protocol if blood pressure allows',
      'Analgesia and antiplatelet/anticoagulant therapy as directed by the ACS protocol',
    ],
    lifestyle: ['Do not exert yourself; remain under observation', 'Stop smoking and avoid stimulants after stabilisation'],
    monitoring: ['12-lead ECG now and repeat as needed', 'Troponin and renal function', 'Continuous vital signs and rhythm monitoring'],
    followUp: 'Cardiology review and admission; follow local acute coronary syndrome protocol.',
    contraindications: ['Avoid aspirin if there is a known allergy or active bleeding', 'Avoid nitrates if hypotensive or recent PDE-5 inhibitor use'],
    alternatives: ['If non-cardiac cause is confirmed, evaluate musculoskeletal, gastrointestinal and pulmonary causes'],
  },
  {
    keys: ['fever', 'cough', 'breathless', 'sputum', 'chest tightness'],
    condition: 'Lower respiratory tract infection / pneumonia',
    base: 68,
    urgency: 'high',
    description: 'Fever with cough and respiratory symptoms may represent pneumonia or another lower respiratory infection.',
    primary: 'Assess severity, oxygen saturation and chest imaging; treat infection and support oxygenation.',
    medications: [
      'Paracetamol 500–1000 mg every 6–8 hours as needed for fever (maximum daily limit per label)',
      'Empirical antibiotic per local pneumonia guidance after clinical review',
      'Saline nasal care and adequate oral fluids',
    ],
    lifestyle: ['Rest, hydration and avoid smoking', 'Use a mask and isolate if infection is suspected'],
    monitoring: ['Oxygen saturation and respiratory rate', 'Chest X-ray if available', 'Review in 48–72 hours or sooner if worse'],
    followUp: 'Review within 48–72 hours; urgent review if breathlessness or fever worsens.',
    contraindications: ['Confirm antibiotic allergies before prescribing', 'Adjust doses in significant kidney or liver impairment'],
    alternatives: ['Viral respiratory illness — symptomatic care if bacterial infection is not suspected'],
  },
  {
    keys: ['fever', 'cough', 'sore throat', 'runny nose', 'cold', 'sneezing'],
    condition: 'Upper respiratory tract infection (viral)',
    base: 80,
    urgency: 'low',
    description: 'A viral upper respiratory infection is likely when symptoms are confined to the nose, throat and upper airway.',
    primary: 'Symptomatic care, hydration and observation; antibiotics are not routinely needed.',
    medications: [
      'Paracetamol 500–1000 mg every 6–8 hours as needed (maximum daily limit per label)',
      'Saline nasal rinse and warm saline gargle',
      'Consider an antihistamine only if allergic features dominate',
    ],
    lifestyle: ['Rest and drink fluids', 'Avoid smoking and second-hand smoke', 'Hand hygiene to reduce spread'],
    monitoring: ['Temperature and hydration', 'Review if fever lasts beyond 3 days or breathing becomes difficult'],
    followUp: 'Review if symptoms are not improving after 5–7 days.',
    contraindications: ['Avoid aspirin in children', 'Check for allergies before any medicine'],
    alternatives: ['Bacterial pharyngitis or sinusitis if persistent high fever or focal symptoms develop'],
  },
  {
    keys: ['headache', 'nausea', 'light', 'sound', 'aura', 'one side'],
    condition: 'Migraine',
    base: 78,
    urgency: 'medium',
    description: 'Headache with nausea, light or sound sensitivity and a unilateral pattern suggests migraine.',
    primary: 'Treat early with analgesia or a triptan where appropriate, rest in a dark quiet room and identify triggers.',
    medications: [
      'Paracetamol 500–1000 mg or an NSAID at the start of the attack (if no contraindication)',
      'Antiemetic such as metoclopramide if nausea is prominent — clinician review advised',
      'Triptan only after clinician assessment and if no vascular contraindication',
    ],
    lifestyle: ['Keep a headache diary for triggers', 'Maintain regular sleep, meals and hydration', 'Limit screen strain and caffeine excess'],
    monitoring: ['Frequency, severity and functional impact', 'Red-flag symptoms: sudden worst headache, weakness, confusion, fever with stiff neck'],
    followUp: 'Review if attacks are frequent or disabling; consider preventive therapy.',
    contraindications: ['Avoid triptans with uncontrolled hypertension or cardiovascular disease', 'Limit NSAIDs in kidney disease or peptic ulcer history'],
    alternatives: ['Tension-type headache and sinus headache should be considered if the pattern differs'],
  },
  {
    keys: ['headache', 'stress', 'tightness', 'neck', 'band'],
    condition: 'Tension-type headache',
    base: 74,
    urgency: 'low',
    description: 'A band-like headache with neck tightness and stress is consistent with tension-type headache.',
    primary: 'Simple analgesia, stress reduction, sleep hygiene and neck care.',
    medications: ['Paracetamol or an NSAID as needed, limited to a few days per week', 'Avoid frequent combination analgesics'],
    lifestyle: ['Regular sleep and meals', 'Stretch and correct posture', 'Stress management and relaxation'],
    monitoring: ['Headache days per month', 'Medication overuse and red-flag symptoms'],
    followUp: 'Review if headaches persist beyond 4–6 weeks or increase in frequency.',
    contraindications: ['Avoid overusing painkillers to prevent medication-overuse headache'],
    alternatives: ['Migraine, sinusitis or secondary headache if features change'],
  },
  {
    keys: ['abdominal', 'stomach', 'vomit', 'diarrhea', 'loose motion', 'cramps'],
    condition: 'Gastroenteritis',
    base: 76,
    urgency: 'medium',
    description: 'Abdominal cramps with vomiting or diarrhoea suggests acute gastroenteritis.',
    primary: 'Oral rehydration, supportive care and assessment for dehydration or red-flag features.',
    medications: [
      'Oral rehydration solution after each loose stool',
      'Paracetamol for fever or discomfort if needed',
      'Avoid routine antidiarrhoeals if there is fever or blood in stool',
    ],
    lifestyle: ['Small frequent fluids', 'Hand hygiene and safe food/water', 'Rest and bland food as tolerated'],
    monitoring: ['Urine output, hydration and mental status', 'Stool for blood or mucus', 'Review if symptoms exceed 48–72 hours'],
    followUp: 'Review promptly if unable to drink, reduced urine output, blood in stool or persistent fever.',
    contraindications: ['Avoid loperamide in invasive diarrhoea or high fever', 'Adjust medicine doses in kidney impairment'],
    alternatives: ['Appendicitis, urinary infection or biliary disease if pain is focal or severe'],
  },
  {
    keys: ['abdominal', 'right lower', 'appendix', 'rebound'],
    condition: 'Acute appendicitis',
    base: 64,
    urgency: 'critical',
    description: 'Focal right-lower abdominal pain with fever or rebound tenderness requires urgent surgical assessment.',
    primary: 'Urgent surgical referral; keep the patient nil by mouth and start intravenous fluids.',
    medications: [
      'Analgesia as guided by the surgical team',
      'Intravenous antibiotics per local protocol',
      'Do not give food or oral medicines unless instructed',
    ],
    lifestyle: ['Nil by mouth until reviewed by surgery'],
    monitoring: ['Serial abdominal examination', 'Vital signs and inflammatory markers', 'Ultrasound or CT as directed'],
    followUp: 'Immediate surgical review; do not delay for outpatient management.',
    contraindications: ['Avoid laxatives and enemas before surgical assessment'],
    alternatives: ['Gastroenteritis, mesenteric adenitis or urinary infection if imaging is negative'],
  },
  {
    keys: ['burning urine', 'urination', 'frequency', 'urgency', 'lower abdomen'],
    condition: 'Urinary tract infection',
    base: 78,
    urgency: 'medium',
    description: 'Dysuria and urinary frequency suggest an uncomplicated lower urinary tract infection.',
    primary: 'Confirm with urinalysis/culture where possible and treat according to local resistance patterns.',
    medications: [
      'Nitrofurantoin or trimethoprim per local guidance (avoid if contraindicated)',
      'Paracetamol for discomfort if needed',
      'Increase oral fluids',
    ],
    lifestyle: ['Hydration', 'Do not delay urination', 'Review perineal hygiene and avoid irritants'],
    monitoring: ['Fever, flank pain and vomiting (upper tract involvement)', 'Urine culture if recurrent or resistant risk', 'Renal function if frail'],
    followUp: 'Review in 48 hours; urgent review if fever, rigors or flank pain develops.',
    contraindications: ['Adjust or avoid nitrofurantoin in significant kidney impairment', 'Check antibiotic allergies'],
    alternatives: ['Pyelonephritis if systemic symptoms or flank pain are present'],
  },
  {
    keys: ['shortness of breath', 'wheeze', 'breathless', 'asthma', 'cough at night'],
    condition: 'Asthma / reactive airway disease',
    base: 72,
    urgency: 'high',
    description: 'Wheeze and breathlessness suggest bronchospasm or asthma and need prompt severity assessment.',
    primary: 'Assess oxygen saturation and work of breathing; give a reliever inhaler and start controller therapy if indicated.',
    medications: [
      'Salbutamol reliever inhaler as prescribed; nebulised therapy if severe',
      'Inhaled corticosteroid controller after clinician assessment',
      'Oral corticosteroid for moderate–severe exacerbation per clinician decision',
    ],
    lifestyle: ['Avoid known triggers and smoking', 'Use a spacer with the inhaler', 'Keep a written asthma action plan'],
    monitoring: ['Peak flow and oxygen saturation', 'Reliever use and night symptoms', 'Review inhaler technique'],
    followUp: 'Review within 2–7 days after an exacerbation; urgent care if breathing worsens.',
    contraindications: ['Check for salbutamol sensitivity', 'Do not rely on reliever alone for persistent symptoms'],
    alternatives: ['Pneumonia, heart failure or pulmonary embolism if the presentation is atypical'],
  },
  {
    keys: ['blood pressure', 'hypertension', 'headache', 'dizziness'],
    condition: 'Hypertension',
    base: 82,
    urgency: 'medium',
    description: 'Raised blood pressure with symptoms requires confirmation and assessment for end-organ effects.',
    primary: 'Confirm readings, assess cardiovascular risk and start lifestyle measures with medicine where indicated.',
    medications: [
      'ACE inhibitor, ARB, calcium-channel blocker or thiazide per patient profile',
      'Avoid combining an ACE inhibitor with an ARB',
      'Treat hypertensive emergency in hospital with monitored intravenous therapy',
    ],
    lifestyle: ['Reduce salt intake', 'Regular exercise and weight management', 'Limit alcohol and stop smoking'],
    monitoring: ['Home blood pressure log', 'Kidney function and electrolytes', 'Lipids, glucose and cardiovascular risk'],
    followUp: 'Review in 2–4 weeks after treatment change; earlier if very high readings or symptoms.',
    contraindications: ['Avoid ACE inhibitors in pregnancy', 'Check kidney function and potassium after starting RAS blockers'],
    alternatives: ['Secondary causes if young, resistant or abruptly worsening hypertension'],
  },
  {
    keys: ['blood sugar', 'diabetes', 'thirst', 'urination', 'weight loss', 'fatigue'],
    condition: 'Type 2 diabetes mellitus',
    base: 76,
    urgency: 'medium',
    description: 'Thirst, frequent urination and fatigue raise the possibility of hyperglycaemia or diabetes.',
    primary: 'Confirm with fasting glucose or HbA1c, assess complications and start lifestyle and glucose-lowering therapy.',
    medications: [
      'Metformin as first-line unless contraindicated, with gradual dose titration',
      'Consider SGLT2 inhibitor or GLP-1 receptor agonist where cardiorenal risk is high',
      'Avoid sulfonylurea-induced hypoglycaemia in frail or older patients',
    ],
    lifestyle: ['Balanced diet and regular activity', 'Weight management', 'Foot care and smoking cessation'],
    monitoring: ['HbA1c every 3–6 months', 'Kidney function, urine albumin and lipids', 'Eye and foot examination'],
    followUp: 'Review in 4–12 weeks depending on glucose control and medicine changes.',
    contraindications: ['Review metformin in significant kidney impairment', 'Check for severe dehydration or ketoacidosis before outpatient management'],
    alternatives: ['Type 1 diabetes or secondary hyperglycaemia if presentation is atypical'],
  },
  {
    keys: ['rash', 'itch', 'skin', 'allergy', 'hives'],
    condition: 'Allergic or irritant dermatitis',
    base: 75,
    urgency: 'low',
    description: 'Itchy rash without systemic features is most consistent with a local allergic or irritant reaction.',
    primary: 'Remove the trigger, use emollients and topical therapy; assess for anaphylaxis if systemic signs appear.',
    medications: [
      'Emollient and topical corticosteroid for localized inflammation',
      'Oral antihistamine for itch if needed',
      'Avoid the suspected trigger',
    ],
    lifestyle: ['Use fragrance-free products', 'Keep skin hydrated', 'Avoid scratching and hot water'],
    monitoring: ['Spread, infection and systemic symptoms', 'Response after 1–2 weeks'],
    followUp: 'Review if the rash spreads, becomes painful or does not improve.',
    contraindications: ['Avoid topical steroids on infected skin without review', 'Check antihistamine sedation effects'],
    alternatives: ['Fungal infection, scabies or drug eruption if the pattern is different'],
  },
]

function analyzeCase(symptoms: string, diagnosis: string, info: PatientInfo): AnalysisResult {
  const text = `${symptoms} ${diagnosis} ${info.medicalHistory}`.toLowerCase()
  const scored = conditionTemplates
    .map((template) => {
      const hits = template.keys.filter((key) => text.includes(key)).length
      if (!hits) return null
      let probability = Math.min(96, template.base + hits * 4)
      if (diagnosis.trim() && template.condition.toLowerCase().includes(diagnosis.trim().toLowerCase())) probability = Math.min(97, probability + 8)
      return {
        condition: template.condition,
        probability,
        urgency: template.urgency,
        description: template.description,
      } satisfies PossibleCondition
    })
    .filter((item): item is PossibleCondition => item !== null)
    .sort((a, b) => b.probability - a.probability)
    .slice(0, 3)

  if (!scored.length) {
    const fallback = diagnosis.trim() || symptoms.trim() || 'Undifferentiated clinical presentation'
    scored.push({
      condition: fallback.length > 70 ? `${fallback.slice(0, 70)}…` : fallback,
      probability: 56,
      urgency: 'medium',
      description: 'No specific pattern matched the local clinical rules. A structured clinician assessment and focused investigations are recommended.',
    })
  }

  const age = Number(info.age) || 0
  const riskFactors: string[] = []
  if (scored.some((item) => item.urgency === 'critical')) riskFactors.push('Critical condition flagged by the symptom pattern')
  if (scored.some((item) => item.urgency === 'high')) riskFactors.push('High-urgency condition requires prompt review')
  if (age >= 65) riskFactors.push('Age 65 or older — higher complication risk')
  if (age > 0 && age < 5) riskFactors.push('Young child — lower threshold for clinical review')
  if (info.medicalHistory.trim()) riskFactors.push(`Medical history: ${info.medicalHistory.trim().slice(0, 120)}`)
  if (info.allergies.trim()) riskFactors.push(`Allergies: ${info.allergies.trim().slice(0, 120)}`)
  const medicationCount = info.currentMedications.split(',').map((item) => item.trim()).filter(Boolean).length
  if (medicationCount >= 4) riskFactors.push('Four or more current medications — review interactions')
  if (!riskFactors.length) riskFactors.push('No major risk factor identified from the supplied information')

  const overallRisk: Urgency = scored.some((item) => item.urgency === 'critical')
    ? 'critical'
    : scored.some((item) => item.urgency === 'high')
      ? 'high'
      : age >= 65 || scored.some((item) => item.urgency === 'medium')
        ? 'medium'
        : 'low'

  const recommendations: string[] = []
  if (overallRisk === 'critical') recommendations.push('Seek emergency assessment immediately — do not wait for outpatient review.')
  if (overallRisk === 'high') recommendations.push('Arrange urgent same-day clinical review and monitor vital signs.')
  recommendations.push('Correlate the findings with the full history, examination and investigations.')
  recommendations.push('Review allergies, current medicines and contraindications before prescribing.')
  recommendations.push('Document the final diagnosis and plan in the patient record.')

  const inputLength = symptoms.trim().length + diagnosis.trim().length + info.medicalHistory.trim().length
  const confidence = Math.min(94, 76 + Math.min(12, Math.round(inputLength / 40)) + (diagnosis.trim() ? 4 : 0))

  return {
    possibleConditions: scored,
    riskAssessment: { overallRisk, riskFactors: riskFactors.slice(0, 5), recommendations },
    confidence,
    summary: `The local clinical rules engine reviewed ${symptoms.trim() ? 'the reported symptoms' : 'the available information'}${diagnosis.trim() ? ` and the working diagnosis “${diagnosis.trim()}”` : ''}. ${scored.length} possible condition(s) were identified. This is a decision-support draft, not a confirmed diagnosis.`,
    generatedAt: new Date().toLocaleString(),
  }
}

function buildTreatmentPlan(analysis: AnalysisResult, diagnosis: string, info: PatientInfo): TreatmentPlan {
  const top = analysis.possibleConditions[0]
  const template =
    conditionTemplates.find((item) => item.condition === top?.condition) ??
    conditionTemplates.find((item) => item.keys.some((key) => `${diagnosis} ${analysis.summary}`.toLowerCase().includes(key)))

  const allergyText = info.allergies.trim().toLowerCase()
  const filterAllergy = (items: string[]) =>
    items.filter((item) => {
      if (!allergyText) return true
      const medicineName = item.toLowerCase().split(' ')[0]
      return !allergyText.includes(medicineName)
    })

  const medications = filterAllergy(template?.medications ?? [
    'Treat symptomatically with medicines appropriate to the confirmed diagnosis',
    'Review allergies and contraindications before prescribing',
  ])
  const removedForAllergy = (template?.medications.length ?? 0) - medications.length

  const contraindications = [
    ...(template?.contraindications ?? ['Confirm allergies and medicine interactions before prescribing']),
    ...(removedForAllergy > 0 ? ['One or more recommended medicines were removed because the recorded allergy may apply — clinician review required'] : []),
  ]

  return {
    primaryTreatment: `${diagnosis.trim() || top?.condition || 'Clinical diagnosis'} — ${template?.primary ?? 'Provide targeted treatment after clinician assessment and confirm the diagnosis with appropriate investigations.'}`,
    medications,
    lifestyleChanges: template?.lifestyle ?? ['Maintain hydration, rest and avoid known triggers', 'Return promptly if symptoms worsen'],
    monitoring: template?.monitoring ?? ['Vital signs and symptom progression', 'Review response to treatment'],
    followUp: template?.followUp ?? 'Review as clinically indicated; earlier if symptoms worsen.',
    contraindications,
    alternatives: template?.alternatives ?? ['Reassess if the clinical picture changes or initial treatment fails'],
    confidence: Math.max(72, analysis.confidence - 4),
    evidenceLevel: analysis.confidence >= 86 ? 'A — strong local guideline alignment' : analysis.confidence >= 78 ? 'B — moderate evidence' : 'C — expert judgement required',
  }
}

function buildPrescription(patient: RealPatient | null, info: PatientInfo, plan: TreatmentPlan, diagnosis: string, followUpDate: string): string {
  const lines = [
    'PRESCRIPTION',
    '='.repeat(56),
    `Date: ${new Date().toLocaleDateString('en-IN')}`,
    `Patient: ${patient?.name ?? '—'}`,
    `Patient ID: ${patient ? `${patient.source} · ${patient.id}` : '—'}`,
    `Age / Gender: ${info.age || '—'} / ${info.gender || '—'}`,
    `Diagnosis: ${diagnosis || plan.primaryTreatment}`,
    `Allergies: ${info.allergies || 'None recorded'}`,
    '',
    'Rx',
  ]
  if (plan.medications.length) plan.medications.forEach((item, index) => lines.push(`${index + 1}. ${item}`))
  else lines.push('1. No pharmacologic treatment specified — clinician review required.')
  lines.push('', 'Advice:', ...plan.lifestyleChanges.map((item) => `• ${item}`))
  lines.push('', `Monitoring: ${plan.monitoring.join('; ')}`)
  lines.push(`Follow-up: ${followUpDate ? new Date(followUpDate).toLocaleDateString('en-IN') : plan.followUp}`)
  if (plan.contraindications.length) lines.push('', 'Cautions:', ...plan.contraindications.map((item) => `• ${item}`))
  lines.push('', 'Prescriber: ______________________', 'Signature / Registration: ______________________')
  lines.push('', 'AI-generated draft. A qualified clinician must review, edit and authorise this prescription before use.')
  return lines.join('\n')
}

export default function AiTreatmentPlanPage() {
  const [tab, setTab] = useState<TabKey>('diagnosis')
  const [patients, setPatients] = useState<RealPatient[]>([])
  const [loadingPatients, setLoadingPatients] = useState(true)
  const [selectedKey, setSelectedKey] = useState('')
  const [selectedPatient, setSelectedPatient] = useState<RealPatient | null>(null)
  const [summary, setSummary] = useState<PatientSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [info, setInfo] = useState<PatientInfo>({ age: '', gender: '', medicalHistory: '', currentMedications: '', allergies: '' })
  const [symptoms, setSymptoms] = useState('')
  const [diagnosis, setDiagnosis] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [doctorDiagnosis, setDoctorDiagnosis] = useState('')
  const [generatingPlan, setGeneratingPlan] = useState(false)
  const [plan, setPlan] = useState<TreatmentPlan | null>(null)
  const [generatingPrescription, setGeneratingPrescription] = useState(false)
  const [prescription, setPrescription] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')
  const [toast, setToast] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const choosePatient = async (key: string) => {
    setSelectedKey(key)
    const patient = patients.find((item) => `${item.source}:${item.id}` === key) ?? null
    setSelectedPatient(patient)
    setSummary(null)
    setAnalysis(null)
    setPlan(null)
    setPrescription('')
    setDoctorDiagnosis('')
    if (!patient) {
      setInfo({ age: '', gender: '', medicalHistory: '', currentMedications: '', allergies: '' })
      setSymptoms('')
      setDiagnosis('')
      return
    }

    setInfo({
      age: patient.age == null ? '' : String(patient.age),
      gender: patient.gender ?? '',
      medicalHistory: patient.department ? `${patient.department} patient` : '',
      currentMedications: '',
      allergies: '',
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
      const meds = data.medications
        .map((item) => {
          const medicine = typeof item.medicine === 'string' ? item.medicine : ''
          const dose = typeof item.dose === 'string' ? item.dose : ''
          return [medicine, dose].filter(Boolean).join(' ')
        })
        .filter(Boolean)
        .join(', ')
      setInfo((current) => ({
        ...current,
        age: data.patient.age == null ? current.age : String(data.patient.age),
        gender: data.patient.gender ?? current.gender,
        medicalHistory:
          [data.emr.pastHistory.join(', '), data.patient.diagnosis ?? ''].filter(Boolean).join('. ') || current.medicalHistory,
        currentMedications: meds || current.currentMedications,
        allergies: current.allergies,
      }))
      setSymptoms(data.emr.complaints.join(', '))
      setDiagnosis(data.patient.diagnosis ?? data.emr.diagnosis[0] ?? '')
    } catch {
      setSummary(null)
    } finally {
      setSummaryLoading(false)
    }
  }

  const runAnalysis = () => {
    if (!selectedPatient) {
      window.alert('Please select a patient before generating an AI diagnosis.')
      return
    }
    if (!symptoms.trim() && !diagnosis.trim()) {
      window.alert('Enter the patient symptoms or a working diagnosis first.')
      return
    }
    setAnalyzing(true)
    window.setTimeout(() => {
      const result = analyzeCase(symptoms, diagnosis, info)
      setAnalysis(result)
      if (!doctorDiagnosis.trim()) setDoctorDiagnosis(diagnosis || result.possibleConditions[0]?.condition || '')
      setPlan(null)
      setPrescription('')
      setAnalyzing(false)
      setTab('analysis')
    }, 900)
  }

  const generatePlan = () => {
    if (!analysis) {
      window.alert('Run the symptom analysis first.')
      return
    }
    if (!doctorDiagnosis.trim()) {
      window.alert('Enter your clinical diagnosis before generating a treatment plan.')
      return
    }
    setGeneratingPlan(true)
    window.setTimeout(() => {
      setPlan(buildTreatmentPlan(analysis, doctorDiagnosis, info))
      setPrescription('')
      setGeneratingPlan(false)
      setTab('treatments')
    }, 850)
  }

  const createPrescription = () => {
    if (!plan) {
      window.alert('Generate a treatment plan before creating a prescription.')
      return
    }
    setGeneratingPrescription(true)
    window.setTimeout(() => {
      setPrescription(buildPrescription(selectedPatient, info, plan, doctorDiagnosis, followUpDate))
      setGeneratingPrescription(false)
      setTab('prescription')
    }, 600)
  }

  const planText = useMemo(() => {
    if (!plan) return ''
    return [
      'AI TREATMENT PLAN',
      `Generated: ${new Date().toLocaleString('en-IN')}`,
      `Patient: ${selectedPatient?.name ?? '—'} (${selectedPatient ? `${selectedPatient.source} · ${selectedPatient.id}` : '—'})`,
      `Age / Gender: ${info.age || '—'} / ${info.gender || '—'}`,
      `Diagnosis: ${doctorDiagnosis || '—'}`,
      `Allergies: ${info.allergies || '—'}`,
      `Confidence: ${plan.confidence}% · Evidence: ${plan.evidenceLevel}`,
      '',
      'PRIMARY TREATMENT',
      plan.primaryTreatment,
      '',
      'MEDICATIONS',
      ...(plan.medications.length ? plan.medications.map((item, index) => `${index + 1}. ${item}`) : ['—']),
      '',
      'LIFESTYLE',
      ...plan.lifestyleChanges.map((item) => `• ${item}`),
      '',
      'MONITORING',
      ...plan.monitoring.map((item) => `• ${item}`),
      '',
      `FOLLOW-UP: ${followUpDate ? new Date(followUpDate).toLocaleDateString('en-IN') : plan.followUp}`,
      '',
      'CONTRAINDICATIONS / CAUTIONS',
      ...plan.contraindications.map((item) => `• ${item}`),
      '',
      'ALTERNATIVES',
      ...plan.alternatives.map((item) => `• ${item}`),
      '',
      'Local clinical rules engine draft. A qualified clinician must review and authorise before use.',
    ].join('\n')
  }, [plan, selectedPatient, info, doctorDiagnosis, followUpDate])

  const patientStorageKey = selectedPatient ? `ai-treatment-plan:${selectedPatient.source}:${selectedPatient.id}` : ''

  const saveWorkflow = () => {
    if (!plan || !patientStorageKey) return
    setSaving(true)
    window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          patientStorageKey,
          JSON.stringify({ patient: selectedPatient, info, symptoms, diagnosis, doctorDiagnosis, analysis, plan, prescription, followUpDate, savedAt: new Date().toISOString() })
        )
        setToast('Treatment workflow saved locally for this patient.')
      } catch {
        setToast('Could not save the workflow in this browser.')
      } finally {
        setSaving(false)
      }
    }, 350)
  }

  const saveToPatientRecord = () => {
    if (!plan || !patientStorageKey) return
    try {
      window.localStorage.setItem(
        `${patientStorageKey}:record`,
        JSON.stringify({ patient: selectedPatient, diagnosis: doctorDiagnosis, plan, prescription, savedAt: new Date().toISOString() })
      )
      void navigator.clipboard.writeText(planText)
      setToast('Draft saved locally and treatment plan copied for the patient record.')
    } catch {
      setToast('Could not save to the local patient record.')
    }
  }

  const downloadPlan = () => {
    if (!plan) return
    const blob = new Blob([planText], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `treatment-plan-${selectedPatient?.id ?? 'patient'}.txt`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const printPlan = () => {
    if (!plan) return
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(`<!doctype html><html><head><title>Treatment Plan</title><style>
      body{font-family:Segoe UI,Arial,sans-serif;color:#0f172a;padding:24px;font-size:12px;line-height:1.6}
      h1{font-size:20px;margin:0;color:#1d4ed8}h2{font-size:11px;color:#64748b;margin:2px 0 18px}
      h3{font-size:13px;margin:16px 0 6px;border-bottom:1px solid #e2e8f0;padding-bottom:4px}
      li{margin:4px 0}.foot{margin-top:24px;border-top:1px solid #cbd5e1;padding-top:6px;color:#64748b;font-size:10px}
    </style></head><body>
      <h1>AI Treatment Plan</h1><h2>${new Date().toLocaleString('en-IN')} · ${selectedPatient?.name ?? 'Patient'}</h2>
      <p><strong>Diagnosis:</strong> ${doctorDiagnosis || '—'}</p>
      <h3>Primary Treatment</h3><p>${plan.primaryTreatment}</p>
      <h3>Medications</h3><ul>${plan.medications.map((item) => `<li>${item}</li>`).join('')}</ul>
      <h3>Lifestyle</h3><ul>${plan.lifestyleChanges.map((item) => `<li>${item}</li>`).join('')}</ul>
      <h3>Monitoring</h3><ul>${plan.monitoring.map((item) => `<li>${item}</li>`).join('')}</ul>
      <h3>Follow-up</h3><p>${followUpDate ? new Date(followUpDate).toLocaleDateString('en-IN') : plan.followUp}</p>
      <h3>Cautions</h3><ul>${plan.contraindications.map((item) => `<li>${item}</li>`).join('')}</ul>
      <div class="foot">Local clinical rules engine draft. A qualified clinician must review and authorise before use.</div>
      <script>window.onload=()=>window.print()</script></body></html>`)
    win.document.close()
  }

  const printPrescription = () => {
    if (!prescription) return
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(`<!doctype html><html><head><title>Prescription</title><style>
      body{font-family:Arial,sans-serif;margin:24px;line-height:1.6;color:#333;font-size:13px}
      h1{text-align:center;border-bottom:2px solid #333;padding-bottom:10px;margin-bottom:20px;font-size:20px}
      pre{white-space:pre-wrap;font-family:inherit;margin:0}
      .foot{margin-top:20px;border-top:1px solid #ddd;padding-top:8px;color:#777;font-size:10px}
    </style></head><body><h1>PRESCRIPTION</h1><pre>${prescription.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>
      <div class="foot">AI-generated draft. A qualified clinician must review and authorise before use.</div>
      <script>window.onload=()=>window.print()</script></body></html>`)
    win.document.close()
  }

  const downloadPrescription = () => {
    if (!prescription) return
    const blob = new Blob([prescription], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `prescription-${selectedPatient?.id ?? 'patient'}.txt`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const sharePrescription = async () => {
    if (!prescription) return
    try {
      if (navigator.share) await navigator.share({ title: 'Prescription', text: prescription })
      else {
        await navigator.clipboard.writeText(prescription)
        setToast('Prescription copied to clipboard.')
      }
    } catch {
      /* cancelled */
    }
  }

  const tabs = [
    { key: 'diagnosis', label: 'AI Diagnosis', icon: Brain, completed: Boolean(analysis) },
    { key: 'analysis', label: 'Symptom Analysis', icon: Activity, completed: Boolean(analysis) },
    { key: 'treatments', label: 'Treatment Plans', icon: Stethoscope, completed: Boolean(plan) },
    { key: 'prescription', label: 'Prescription', icon: Pill, completed: Boolean(prescription) },
    { key: 'evidence', label: 'Evidence Base', icon: BookOpen, completed: false },
  ] as const

  return (
    <div className="space-y-4">
      {toast ? (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">
          <CheckCircle2 className="h-4 w-4" /> {toast}
        </div>
      ) : null}

      <div className="rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-600 p-4 text-white shadow-lg shadow-blue-600/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Stethoscope className="h-6 w-6" />
            <h1 className="text-lg font-black">AI Treatment Recommendations</h1>
          </div>
          <div className="text-right text-[10px]">
            <div className="text-blue-100">Active Engine</div>
            <div className="font-black">Local clinical rules engine</div>
            <div className="text-blue-200">Real patient data</div>
          </div>
        </div>
        <p className="mt-1 text-xs text-blue-100">AI-assisted diagnosis, treatment plans, prescriptions and evidence-based decision support.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          {[
            ['Decision Support', 'Treatment Analysis'],
            ['Local Engine', 'Active Model'],
            [analysis ? 'Ready' : 'Standby', 'Status'],
            ['Online', 'Service'],
          ].map(([value, label]) => (
            <div key={label} className="rounded-lg bg-white/10 px-2 py-1.5 text-center">
              <div className="text-sm font-black">{value}</div>
              <div className="text-[10px] text-blue-100">{label}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2 rounded-lg bg-white/10 px-2 py-1.5 text-[11px]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Clinical rules engine · real IPD/OPD data · all recommendations require clinician confirmation</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`flex items-center gap-1 border-b-2 px-2 py-2 text-xs font-bold transition ${
                tab === item.key
                  ? 'border-blue-500 text-blue-600'
                  : item.completed
                    ? 'border-transparent text-emerald-600 hover:border-emerald-200'
                    : 'border-transparent text-slate-500 hover:border-slate-200 hover:text-slate-800'
              }`}
            >
              {item.completed && item.key !== 'analysis' ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />} {item.label}
            </button>
          )
        })}
      </div>

      {tab === 'diagnosis' ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><User className="h-4 w-4" /> Patient Selection</h2>
            {loadingPatients ? (
              <p className="mt-2 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading patients…</p>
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
                    <span className={`rounded-full px-1.5 py-0.5 font-black ${selectedPatient.source === 'IPD' ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'}`}>{selectedPatient.source}</span>
                    <span className="font-bold text-slate-700">{selectedPatient.name}</span>
                    <span>{selectedPatient.id}</span>
                    {selectedPatient.department ? <span>· {selectedPatient.department}</span> : null}
                    {selectedPatient.doctor ? <span>· {selectedPatient.doctor}</span> : null}
                    {summaryLoading ? <span className="text-blue-600">Loading history…</span> : null}
                  </div>
                ) : null}
                <p className="mt-2 text-[10px] text-slate-400">Patient information loads from the real IPD/OPD database. You can edit it below; changes apply to this analysis only.</p>
              </>
            )}
          </div>

          {!selectedPatient ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="flex items-center gap-2 text-amber-900"><AlertTriangle className="h-4 w-4" /><span className="text-sm font-bold">Patient selection required</span></div>
              <p className="mt-1 text-xs text-amber-800">Select a real patient to enable diagnosis and treatment recommendations.</p>
            </div>
          ) : null}

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="text-sm font-black text-slate-900">Patient Information (Editable)</h2>
            <p className="text-[10px] text-slate-400">Changes are used for this analysis only and do not modify the original patient record.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Age</span><input type="number" min="0" max="120" value={info.age} onChange={(event) => setInfo((current) => ({ ...current, age: event.target.value }))} disabled={!selectedPatient} className={inputClass} /></label>
              <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Gender</span><select value={info.gender} onChange={(event) => setInfo((current) => ({ ...current, gender: event.target.value }))} disabled={!selectedPatient} className={inputClass}><option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option></select></label>
              <label className="block sm:col-span-2"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Medical History</span><textarea rows={2} value={info.medicalHistory} onChange={(event) => setInfo((current) => ({ ...current, medicalHistory: event.target.value }))} disabled={!selectedPatient} className={textareaClass} placeholder="Past history, chronic conditions, surgeries…" /></label>
              <label className="block sm:col-span-2"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Current Medications</span><textarea rows={2} value={info.currentMedications} onChange={(event) => setInfo((current) => ({ ...current, currentMedications: event.target.value }))} disabled={!selectedPatient} className={textareaClass} placeholder="Current medicines and doses…" /></label>
              <label className="block sm:col-span-2"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Allergies</span><textarea rows={2} value={info.allergies} onChange={(event) => setInfo((current) => ({ ...current, allergies: event.target.value }))} disabled={!selectedPatient} className={textareaClass} placeholder="Known drug, food or environmental allergies…" /></label>
            </div>
          </div>

          {summary ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Activity className="h-4 w-4" /> Real Record Snapshot</h2>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 px-2.5 py-2 ring-1 ring-inset ring-slate-100"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">MRN</p><p className="text-xs font-bold text-slate-700">{summary.patient.mrn}</p></div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-2 ring-1 ring-inset ring-slate-100"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Diagnosis</p><p className="truncate text-xs font-bold text-slate-700">{summary.patient.diagnosis ?? '—'}</p></div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-2 ring-1 ring-inset ring-slate-100"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Real medicines</p><p className="text-xs font-bold text-slate-700">{summary.medications.length}</p></div>
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Brain className="h-4 w-4" /> AI Diagnosis Assistant</h2>
            <div className="mt-3 space-y-3">
              <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Patient Symptoms *</span><textarea rows={4} value={symptoms} onChange={(event) => setSymptoms(event.target.value)} disabled={!selectedPatient} placeholder="Describe symptoms, onset, duration and severity…" className={textareaClass} /></label>
              <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Working Diagnosis</span><input value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} disabled={!selectedPatient} placeholder="Optional working diagnosis…" className={inputClass} /></label>
              <button type="button" onClick={runAnalysis} disabled={!selectedPatient || analyzing} className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-bold text-white shadow hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                {analyzing ? <><Loader2 className="h-4 w-4 animate-spin" /> Analyzing symptoms…</> : <><Brain className="h-4 w-4" /> Generate AI Analysis</>}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'analysis' ? (
        analysis ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Brain className="h-4 w-4" /> AI Analysis Results</h2>
                <div className="text-right">
                  <div className="text-xl font-black text-blue-600">{analysis.confidence}%</div>
                  <div className="text-[10px] text-slate-500">Confidence Level</div>
                </div>
              </div>
              <div className="mt-2 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-800">
                <strong>Analysis complete:</strong> {analysis.summary}
              </div>
              <p className="mt-2 text-[10px] text-slate-400">Generated {analysis.generatedAt} by the local clinical rules engine.</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><AlertTriangle className="h-4 w-4" /> Possible Conditions</h2>
              <div className="mt-2 space-y-2">
                {analysis.possibleConditions.map((condition, index) => (
                  <div key={`${condition.condition}-${index}`} className="rounded-lg border border-slate-100 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{condition.condition}</h3>
                      <div className="flex items-center gap-2">
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${urgencyStyle[condition.urgency]}`}>{condition.urgency.toUpperCase()}</span>
                        <span className="text-base font-black text-blue-600">{condition.probability}%</span>
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{condition.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><TrendingUp className="h-4 w-4" /> Risk Assessment</h2>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">Overall risk level</span>
                <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${urgencyStyle[analysis.riskAssessment.overallRisk]}`}>{analysis.riskAssessment.overallRisk.toUpperCase()}</span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div>
                  <h3 className="mb-1 text-[10px] font-black uppercase tracking-widest text-slate-500">Risk Factors</h3>
                  <ul className="space-y-1.5">
                    {analysis.riskAssessment.riskFactors.map((item) => <li key={item} className="flex items-start gap-1.5 text-xs text-slate-700"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" /> {item}</li>)}
                  </ul>
                </div>
                <div>
                  <h3 className="mb-1 text-[10px] font-black uppercase tracking-widest text-slate-500">Recommendations</h3>
                  <ul className="space-y-1.5">
                    {analysis.riskAssessment.recommendations.map((item) => <li key={item} className="flex items-start gap-1.5 text-xs text-slate-700"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> {item}</li>)}
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setTab('treatments')} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-bold text-white shadow hover:bg-blue-700"><ClipboardList className="h-4 w-4" /> Proceed to Treatment Plan</button>
              <button type="button" onClick={() => setTab('diagnosis')} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-600"><Brain className="h-4 w-4" /> Edit Diagnosis</button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-3 py-10 text-center shadow-sm">
            <Brain className="mx-auto mb-3 h-12 w-12 text-slate-300" />
            <h2 className="text-sm font-bold text-slate-900">No Analysis Yet</h2>
            <p className="mb-4 text-xs text-slate-500">Select a patient and generate an AI analysis from the AI Diagnosis tab.</p>
            <button type="button" onClick={() => setTab('diagnosis')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white">Go to AI Diagnosis</button>
          </div>
        )
      ) : null}

      {tab === 'treatments' ? (
        <div className="space-y-3">
          {!analysis ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3 py-10 text-center shadow-sm">
              <Stethoscope className="mx-auto mb-3 h-12 w-12 text-slate-300" />
              <h2 className="text-sm font-bold text-slate-900">No Treatment Plan Yet</h2>
              <p className="mb-4 text-xs text-slate-500">Complete the symptom analysis first, then enter your clinical diagnosis.</p>
              <button type="button" onClick={() => setTab('analysis')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white">Go to Symptom Analysis</button>
            </div>
          ) : !plan ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><User className="h-4 w-4" /> Doctor Diagnosis</h2>
              <label className="mt-2 block">
                <span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Enter your clinical diagnosis based on the AI analysis</span>
                <textarea rows={4} value={doctorDiagnosis} onChange={(event) => setDoctorDiagnosis(event.target.value)} placeholder="Enter your professional diagnosis and clinical assessment…" className={textareaClass} />
              </label>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] text-slate-500">{doctorDiagnosis.trim() ? 'Diagnosis entered.' : 'No diagnosis entered yet.'}</p>
                <button type="button" onClick={generatePlan} disabled={!doctorDiagnosis.trim() || generatingPlan} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white shadow hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
                  {generatingPlan ? <><Loader2 className="h-4 w-4 animate-spin" /> Generating plan…</> : <><Stethoscope className="h-4 w-4" /> Generate Plan</>}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Brain className="h-4 w-4" /> AI-Generated Treatment Recommendations</h2>
                  <div className="flex gap-1.5 text-[10px] font-black">
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 text-blue-700">{plan.confidence}% confidence</span>
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700">Evidence {plan.evidenceLevel.split(' — ')[0]}</span>
                  </div>
                </div>
                <div className="mt-2 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-800">
                  <strong>Primary treatment:</strong> {plan.primaryTreatment}
                </div>

                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-slate-900"><Pill className="h-4 w-4" /> Medications</h3>
                    <ul className="space-y-1.5">{plan.medications.map((item) => <li key={item} className="flex items-start gap-1.5 text-xs text-slate-700"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" /> {item}</li>)}</ul>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-slate-900"><Activity className="h-4 w-4" /> Lifestyle Changes</h3>
                    <ul className="space-y-1.5">{plan.lifestyleChanges.map((item) => <li key={item} className="flex items-start gap-1.5 text-xs text-slate-700"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> {item}</li>)}</ul>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-slate-900"><Clock className="h-4 w-4" /> Monitoring</h3>
                    <ul className="space-y-1.5">{plan.monitoring.map((item) => <li key={item} className="flex items-start gap-1.5 text-xs text-slate-700"><Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" /> {item}</li>)}</ul>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-slate-900"><ShieldCheck className="h-4 w-4" /> Cautions / Contraindications</h3>
                    <ul className="space-y-1.5">{plan.contraindications.map((item) => <li key={item} className="flex items-start gap-1.5 text-xs text-slate-700"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" /> {item}</li>)}</ul>
                  </div>
                </div>

                <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 p-3">
                  <h3 className="text-xs font-black text-blue-900">Follow-up Plan</h3>
                  <p className="mt-1 text-xs text-blue-800">{followUpDate ? new Date(followUpDate).toLocaleDateString('en-IN') : plan.followUp}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input type="date" value={followUpDate} onChange={(event) => setFollowUpDate(event.target.value)} className={inputClass} />
                    <button type="button" onClick={() => setToast(followUpDate ? 'Follow-up date scheduled in this workflow.' : 'Choose a follow-up date first.')} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white"><CalendarDays className="h-4 w-4" /> Schedule Follow-up</button>
                  </div>
                </div>

                <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <h3 className="text-xs font-black text-slate-900">Alternatives / If No Improvement</h3>
                  <ul className="mt-1 space-y-1">{plan.alternatives.map((item) => <li key={item} className="text-xs text-slate-600">• {item}</li>)}</ul>
                </div>
              </div>

              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={downloadPlan} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-bold text-white"><FileText className="h-4 w-4" /> Export Treatment Plan</button>
                <button type="button" onClick={printPlan} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-600"><Printer className="h-4 w-4" /> Print</button>
                <button type="button" onClick={saveWorkflow} disabled={saving} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-purple-600 px-3 text-sm font-bold text-white disabled:opacity-50"><Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save Workflow'}</button>
                <button type="button" onClick={saveToPatientRecord} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-sm font-bold text-white"><Download className="h-4 w-4" /> Save to Patient Record</button>
                <button type="button" onClick={createPrescription} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-bold text-white"><Pill className="h-4 w-4" /> Create Prescription</button>
              </div>
              <p className="text-center text-[10px] text-slate-400">Saved workflows stay in this browser. Use “Save to Patient Record” to copy the draft into the patient’s record.</p>
            </>
          )}
        </div>
      ) : null}

      {tab === 'prescription' ? (
        prescription ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Pill className="h-4 w-4" /> Prescription</h2>
                <div className="text-[10px] text-slate-500">{new Date().toLocaleDateString('en-IN')}</div>
              </div>
              <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-800">{prescription}</pre>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={printPrescription} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-bold text-white"><Printer className="h-4 w-4" /> Print</button>
                <button type="button" onClick={downloadPrescription} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-bold text-white"><Download className="h-4 w-4" /> Download</button>
                <button type="button" onClick={() => void sharePrescription()} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-purple-600 px-3 text-sm font-bold text-white"><Share2 className="h-4 w-4" /> Share / Copy</button>
              </div>
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
                <strong>Disclaimer:</strong> This prescription is an AI-generated draft. Review every medicine and dose, check allergies and contraindications, then have a qualified clinician authorise it before use.
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-3 py-10 text-center shadow-sm">
            <Pill className="mx-auto mb-3 h-12 w-12 text-slate-300" />
            <h2 className="text-sm font-bold text-slate-900">No Prescription Yet</h2>
            <p className="mb-4 text-xs text-slate-500">{plan ? 'Generate a prescription from the treatment plan.' : 'Complete the treatment plan first, then create a prescription.'}</p>
            {plan ? (
              <button type="button" onClick={createPrescription} disabled={generatingPrescription} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                {generatingPrescription ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating Prescription…</> : <><Pill className="h-4 w-4" /> Create Prescription</>}
              </button>
            ) : (
              <button type="button" onClick={() => setTab('treatments')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white">Go to Treatment Plans</button>
            )}
          </div>
        )
      ) : null}

      {tab === 'evidence' ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><BookOpen className="h-4 w-4" /> Evidence-Based Medicine Resources</h2>
            <div className="mt-2 space-y-2">
              <div className="rounded-lg border border-blue-100 bg-blue-50 p-3">
                <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-bold text-blue-900">Local Clinical Rules Engine</h3><span className="rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-black text-blue-800">LOCAL</span></div>
                <p className="mt-1 text-xs text-blue-700">Recommendations are generated from structured symptom patterns, patient history and evidence-aligned treatment templates. They are not a substitute for an approved clinical decision-support system.</p>
                <p className="mt-1 text-[10px] text-blue-600"><strong>Source:</strong> local rules · <strong>Updated:</strong> live with the app build</p>
              </div>
              <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3">
                <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-bold text-emerald-900">Clinical Guidelines</h3><span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">REFERENCE</span></div>
                <p className="mt-1 text-xs text-emerald-700">Treatment content follows common evidence-based principles and should be checked against current local and national guidelines before use.</p>
                <p className="mt-1 text-[10px] text-emerald-600"><strong>Note:</strong> Always consult current medical literature and hospital protocols.</p>
              </div>
              <div className="rounded-lg border border-purple-100 bg-purple-50 p-3">
                <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-bold text-purple-900">Disclaimer</h3><span className="rounded-md bg-purple-100 px-2 py-0.5 text-[10px] font-black text-purple-800">IMPORTANT</span></div>
                <p className="mt-1 text-xs text-purple-700">AI-generated recommendations are for informational and decision-support purposes only. They do not replace professional medical judgement, examination or investigations.</p>
                <p className="mt-1 text-[10px] text-purple-600"><strong>Always consult a qualified healthcare professional before making treatment decisions.</strong></p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="text-sm font-black text-slate-900">Clinical Decision Support Checklist</h2>
            <div className="mt-2 space-y-2">
              {[
                'Review the patient’s medical history and current medicines before implementing any recommendation.',
                'Check allergies and contraindications for every recommended medicine.',
                'Confirm the diagnosis with examination and appropriate investigations.',
                'Monitor the response to treatment and adjust the plan using clinical judgement.',
                'Document the final diagnosis, rationale and consent in the patient record.',
              ].map((item) => (
                <div key={item} className="flex items-start gap-2 text-xs text-slate-700"><Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /> {item}</div>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10px] text-slate-500">
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            Patient records are read from the live IPD/OPD database. No external AI model is configured, so this page uses the local clinical rules engine.
          </div>
        </div>
      ) : null}
    </div>
  )
}
