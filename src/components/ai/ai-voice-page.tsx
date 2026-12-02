'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BedDouble,
  CalendarCheck,
  ChartBar,
  Clock,
  DoorOpen,
  FileText,
  FlaskConical,
  Globe2,
  HeartPulse,
  IndianRupee,
  Languages,
  Lightbulb,
  ListChecks,
  Mic,
  MicOff,
  Pill,
  Play,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { AiStats } from './ai-ui'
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

type BloodVoiceBank = {
  name: string
  phone: string | null
  available: boolean
  availabilityText: string
  updatedAt: string | null
  address: string | null
}

type VoiceResult = { title: string; text: string; tableData: TableData | null; bloodBanks?: BloodVoiceBank[]; groupLabel?: string; suggestions?: string[] }

type HistoryItem = {
  id?: number
  original: string
  translated: string
  lang: string
  time: string
  confidence: string
  title?: string | null
}

type ServerHistoryRow = {
  id: number
  original: string
  translated: string
  lang: string
  confidence: string
  title: string
  createdAt: string | null
}

function formatHistoryTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

const romanizedMap: Record<string, string> = {
  baki: 'pending',
  aaj: 'today',
  aajke: 'today',
  ajke: 'today',
  dikhao: 'show',
  dikhau: 'show',
  dekhau: 'show',
  dekhao: 'show',
  batao: 'show',
  bolo: 'show',
  paisa: 'revenue',
  paise: 'revenue',
  taka: 'revenue',
  kamra: 'ward',
  operation: 'surgery',
  chutti: 'discharge',
  chhuti: 'discharge',
  chuti: 'discharge',
  khoon: 'blood',
  rokto: 'blood',
  rocto: 'blood',
  karmchari: 'staff',
  dawa: 'pharmacy',
  oshudh: 'pharmacy',
  osudh: 'medicine',
  sehat: 'health',
  bistar: 'bed',
  kam: 'low',
  kom: 'low',
  jaanch: 'lab',
  porikkha: 'lab',
  pariksha: 'lab',
  rapat: 'report',
  mareez: 'patient',
  mariz: 'patient',
  rogi: 'patient',
  rugi: 'patient',
  'doctor sahab': 'doctor',
  daactar: 'doctor',
  daktar: 'doctor',
  dakter: 'doctor',
  booking: 'booking dashboard',
  bhorti: 'admission',
  bharti: 'admission',
  bahar: 'outdoor',
  andar: 'indoor',
  card: 'loyalty',
  khoonjaanch: 'blood bank',
  mahina: 'month',
  maas: 'month',
  mahine: 'month',
  din: 'days',
  hafta: 'week',
  saptaah: 'week',
  saal: 'year',
  pichhle: 'last',
  pichhe: 'last',
  goto: 'last',
}

const mixedPhrases: Record<string, string> = {
  'baki bill': 'unpaid bills',
  'baki bills': 'unpaid bills',
  'pending bill': 'unpaid bills',
  'aaj ka revenue': 'today revenue',
  'ajka revenue': 'today revenue',
  'aaj ka paisa': 'today revenue',
  'icu bed': 'ICU occupancy',
  'icu occupancy': 'ICU occupancy',
  'ward bed': 'ward occupancy',
  'ward occupancy': 'ward occupancy',
  'discharge list': 'discharge list',
  'staff attendance': 'staff attendance',
  'low stock': 'low stock medicines',
  'blood bank': 'blood bank status',
  'surgery schedule': 'surgery schedule',
  'pending admission': 'pending admissions',
  'booking dashboard': 'booking dashboard summary',
  'booking status': 'booking dashboard summary',
  'doctor list': 'doctor list',
  'doctor appointments': 'doctor-wise appointments',
  'opd dashboard': 'OPD dashboard',
  'ipd dashboard': 'IPD dashboard',
  'lab query': 'laboratory query',
  'laboratory': 'laboratory query',
  'overview': 'hospital overview',
  'daily summary': 'hospital overview',
  'command center': 'hospital overview',
  'opd queue': 'OPD queue today',
  'visit entry': 'visit entry today',
  'patient list': 'patient registration list',
  'find patient': 'find patient',
  'diagnosis list': 'diagnosis list',
  'loyalty points': 'loyalty points',
  'health card': 'health cards',
  'whatsapp broadcast': 'WhatsApp broadcasts',
  'blood availability': 'blood bank status',
}

function translateInput(text: string): string {
  let result = text.toLowerCase().trim()
  for (const [local, english] of Object.entries(romanizedMap)) {
    result = result.replace(new RegExp(`\\b${local}\\b`, 'gi'), english)
  }
  for (const [phrase, query] of Object.entries(mixedPhrases)) {
    if (result.includes(phrase)) result = result.replace(phrase, query)
  }
  return result
}

/**
 * Detects vague commands where the AI should ask a spoken follow-up question
 * before running the query (mic is off while it speaks, so no echo).
 */function needsClarification(translated: string): { question: string; context: string } | null {
  const lower = translated.toLowerCase()
  if (
    /\bblood\b/.test(lower) &&
    !/(test|report|lab|cbc)/.test(lower) &&
    !/(a\+|a-|b\+|b-|o\+|o-|ab\+|ab-|positive|negative|\bpos\b|\bneg\b|all groups|bank status)/.test(lower)
  ) {
    return {
      question: 'Which blood group do you need? For example, say O positive, B negative, or all groups.',
      context: translated,
    }
  }
  if (/find patient|search patient|patient search/.test(lower)) {
    const stripped = lower
      .replace(/find patient|search patient|patient search|patient|please|for me|for|me|the/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (!stripped) {
      return {
        question: 'Please say the patient name, phone number, or registration ID.',
        context: 'find patient',
      }
    }
  }
  return null
}

const FEMALE_HINTS = [
  'female', 'zira', 'samantha', 'veena', 'lekha', 'neerja', 'kajal', 'kalpana',
  'aria', 'jenny', 'sonia', 'natasha', 'sara', 'emma', 'olivia', 'ava', 'pallavi',
  'priya', 'divya', 'anjali', 'swara', 'aishwarya',
]

/** Prefers feminine, natural/neural Indian voices (Edge Natural > Google > default). */
function scoreVoice(voice: { name: string; lang: string }): number {
  const name = voice.name.toLowerCase()
  const lang = voice.lang.toLowerCase()
  let score = 0
  if (lang.startsWith('en-in') || lang.startsWith('hi-in') || lang.startsWith('bn-in')) score += 5
  else if (lang.startsWith('bn')) score += 4
  else if (/^en/i.test(lang)) score += 2
  else if (/^hi/i.test(lang)) score += 2
  if (FEMALE_HINTS.some((hint) => name.includes(hint))) score += 5
  if (name.includes('natural') || name.includes('neural')) score += 4
  else if (name.includes('online') || name.includes('wavenet')) score += 2
  if (name.includes('google')) score += 1
  return score
}

const VOICE_LANG_RE = /^(en|hi|bn)/i

const MIC_LANGS = [
  ['en-IN', 'English (India)', 'EN-IN'],
  ['hi-IN', 'Hindi · हिन्दी', 'HI'],
  ['bn-IN', 'Bengali · বাংলা', 'BN'],
  ['en-US', 'English (US)', 'EN-US'],
] as const

const REPLY_LANGS = [
  ['en', 'English', 'EN'],
  ['hi', 'Hindi · हिन्दी', 'HI'],
  ['bn', 'Bengali · বাংলা', 'BN'],
] as const

function stored(key: string, fallback: string): string {
  try {
    if (typeof window === 'undefined') return fallback
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

const translationCache = new Map<string, string>()

/** Translates the English report summary so replies speak Hindi/Bengali. Falls back to English. */
async function translateSummary(text: string, target: string): Promise<string> {
  if (target === 'en' || !text.trim()) return text
  const key = `${target}::${text}`
  const hit = translationCache.get(key)
  if (hit) return hit
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${target}&dt=t&q=${encodeURIComponent(text)}`
    const res = await fetch(url)
    if (!res.ok) throw new Error('translate failed')
    const data = await res.json()
    const out = Array.isArray(data?.[0])
      ? data[0].map((seg: unknown) => (Array.isArray(seg) ? String(seg[0] ?? '') : '')).join('')
      : ''
    if (out.trim()) {
      translationCache.set(key, out)
      return out
    }
    return text
  } catch {
    return text
  }
}

const commandGroups: { category: string; icon: LucideIcon; commands: { en: string; hi: string; bn: string; icon: LucideIcon; color: string }[] }[] = [
  {
    category: 'Clinical',
    icon: Stethoscope,
    commands: [
      { en: 'Analyze patient vitals', hi: 'मरीज़ के वाइटल्स जांचें', bn: 'রোগীর ভাইটাল দেখুন', icon: HeartPulse, color: '#e74a3b' },
      { en: 'Review lab reports', hi: 'लैब रिपोर्ट देखें', bn: 'ল্যাব রিপোর্ট দেখুন', icon: FlaskConical, color: '#36b9cc' },
      { en: 'Check medications', hi: 'दवाइयां जांचें', bn: 'ওষুধ পরীক্ষা করুন', icon: Pill, color: '#8956d6' },
      { en: 'Detect risks', hi: 'जोखिम पहचानें', bn: 'ঝুঁকি শনাক্ত করুন', icon: AlertTriangle, color: '#f6c23e' },
      { en: 'Generate health score', hi: 'हेल्थ स्कोर बनाएं', bn: 'হেলথ স্কোর তৈরি করুন', icon: Activity, color: '#1cc88a' },
      { en: 'Generate discharge summary', hi: 'डिस्चार्ज सारांश बनाएं', bn: 'ডিসচার্জ সারাংশ তৈরি করুন', icon: FileText, color: '#4e73df' },
      { en: 'Nursing shift handover', hi: 'नर्सिंग शिफ्ट हैंडओवर', bn: 'নার্সিং শিফট হ্যান্ডওভার', icon: UserRound, color: '#1cc88a' },
    ],
  },
  {
    category: 'Hospital ERP',
    icon: DoorOpen,
    commands: [
      { en: 'Show ICU occupancy', hi: 'ICU बेड दिखाएं', bn: 'ICU শয্যা দেখান', icon: BedDouble, color: '#4e73df' },
      { en: 'Department occupancy', hi: 'विभाग अधिभोग', bn: 'বিভাগীয় দখল', icon: DoorOpen, color: '#36b9cc' },
      { en: 'OT occupancy', hi: 'OT अधिभोग', bn: 'OT দখল', icon: Activity, color: '#8956d6' },
      { en: "Today's collections", hi: 'आज का संग्रह', bn: 'আজকের আদায়', icon: IndianRupee, color: '#1cc88a' },
      { en: 'Surgery schedule', hi: 'सर्जरी शेड्यूल', bn: 'সার্জারি সময়সূচি', icon: CalendarCheck, color: '#8956d6' },
      { en: 'Low stock medicines', hi: 'कम स्टॉक दवाइयां', bn: 'কম স্টক ওষুধ', icon: ListChecks, color: '#e74a3b' },
      { en: 'Pending admissions', hi: 'लंबित भर्तियां', bn: 'অপেক্ষমাণ ভর্তি', icon: Users, color: '#f6c23e' },
      { en: 'Patient discharge list', hi: 'मरीज़ डिस्चार्ज सूची', bn: 'রোগী ডিসচার্জ তালিকা', icon: FileText, color: '#f6c23e' },
      { en: 'Compare revenue with last month', hi: 'पिछले महीने से आय तुलना', bn: 'গত মাসের সাথে আয় তুলনা', icon: TrendingUp, color: '#36b9cc' },
      { en: 'Unpaid final bills', hi: 'बकाया फाइनल बिल', bn: 'বাকি ফাইনাল বিল', icon: FileText, color: '#e74a3b' },
      { en: 'Lab tests today', hi: 'आज की लैब जांच', bn: 'আজকের ল্যাব পরীক্ষা', icon: FlaskConical, color: '#36b9cc' },
    ],
  },
  {
    category: 'Dashboards & Lab',
    icon: ChartBar,
    commands: [
      { en: 'Hospital overview', hi: 'अस्पताल अवलोकन', bn: 'হাসপাতাল সারসংক্ষেপ', icon: ChartBar, color: '#4e73df' },
      { en: 'OPD dashboard', hi: 'OPD डैशबोर्ड', bn: 'OPD ড্যাশবোর্ড', icon: Users, color: '#36b9cc' },
      { en: 'IPD dashboard', hi: 'IPD डैशबोर्ड', bn: 'IPD ড্যাশবোর্ড', icon: DoorOpen, color: '#8956d6' },
      { en: 'Laboratory query', hi: 'प्रयोगशाला क्वेरी', bn: 'ল্যাবরেটরি কোয়েরি', icon: FlaskConical, color: '#1cc88a' },
      { en: 'Test status', hi: 'जांच स्थिति', bn: 'পরীক্ষার অবস্থা', icon: FileText, color: '#f6c23e' },
      { en: 'OPD last 7 days', hi: 'पिछले 7 दिन OPD', bn: 'গত ৭ দিন OPD', icon: Users, color: '#36b9cc' },
      { en: 'Pending reports last 7 days', hi: 'पिछले 7 दिन लंबित रिपोर्ट', bn: 'গত ৭ দিনের বাকি রিপোর্ট', icon: FileText, color: '#e74a3b' },
      { en: 'Revenue this month', hi: 'इस महीने की आय', bn: 'এই মাসের আয়', icon: IndianRupee, color: '#1cc88a' },
    ],
  },
  {
    category: 'Booking App',
    icon: CalendarCheck,
    commands: [
      { en: 'Booking dashboard summary', hi: 'बुकिंग डैशबोर्ड', bn: 'বুকিং ড্যাশবোর্ড', icon: CalendarCheck, color: '#4e73df' },
      { en: 'Appointments today', hi: 'आज की अपॉइंटमेंट', bn: 'আজকের অ্যাপয়েন্টমেন্ট', icon: Users, color: '#36b9cc' },
      { en: 'Nursing bookings', hi: 'नर्सिंग बुकिंग', bn: 'নার্সিং বুকিং', icon: UserRound, color: '#1cc88a' },
      { en: 'Health packages', hi: 'हेल्थ पैकेज', bn: 'হেলথ প্যাকেজ', icon: HeartPulse, color: '#8956d6' },
    ],
  },
  {
    category: 'Outdoor / Indoor / Diagnosis',
    icon: Stethoscope,
    commands: [
      { en: 'OPD queue today', hi: 'आज की OPD कतार', bn: 'আজকের OPD লাইন', icon: Users, color: '#36b9cc' },
      { en: 'Visit entry today', hi: 'आज की विज़िट एंट्री', bn: 'আজকের ভিজিট এন্ট্রি', icon: FileText, color: '#4e73df' },
      { en: 'Find patient Sharma', hi: 'मरीज़ खोजें', bn: 'রোগী খুঁজুন', icon: UserRound, color: '#1cc88a' },
      { en: 'Diagnosis list', hi: 'डायग्नोसिस सूची', bn: 'ডায়াগনোসিস তালিকা', icon: FlaskConical, color: '#8956d6' },
      { en: 'Lab reports pending', hi: 'लंबित लैब रिपोर्ट', bn: 'অপেক্ষমাণ ল্যাব রিপোর্ট', icon: FileText, color: '#f6c23e' },
    ],
  },
  {
    category: 'Doctors',
    icon: UserRound,
    commands: [
      { en: 'Doctor list', hi: 'डॉक्टर सूची', bn: 'ডাক্তার তালিকা', icon: UserRound, color: '#4e73df' },
      { en: 'Doctor-wise appointments', hi: 'डॉक्टर वाइज़ अपॉइंटमेंट', bn: 'ডাক্তার অনুযায়ী অ্যাপয়েন্টমেন্ট', icon: CalendarCheck, color: '#36b9cc' },
    ],
  },
  {
    category: 'Cards, Loyalty & Marketing',
    icon: ChartBar,
    commands: [
      { en: 'Loyalty points', hi: 'लॉयल्टी पॉइंट्स', bn: 'লয়্যালটি পয়েন্ট', icon: HeartPulse, color: '#e74a3b' },
      { en: 'Health cards', hi: 'हेल्थ कार्ड', bn: 'হেলথ কার্ড', icon: ListChecks, color: '#1cc88a' },
      { en: 'WhatsApp broadcasts', hi: 'व्हाट्सऐप ब्रॉडकास्ट', bn: 'হোয়াটসঅ্যাপ ব্রডকাস্ট', icon: Globe2, color: '#1cc88a' },
      { en: 'Blood bank O+ve', hi: 'ब्लड बैंक O+ve', bn: 'ব্লাড ব্যাংক O+ve', icon: HeartPulse, color: '#e74a3b' },
    ],
  },
  {
    category: 'Ask Anything',
    icon: Lightbulb,
    commands: [
      { en: 'Help — what can you answer?', hi: 'मदद — क्या पूछ सकते हैं', bn: 'সাহায্য — কী জিজ্ঞাসা করব', icon: Lightbulb, color: '#4e73df' },
    ],
  },
  {
    category: 'Reports',
    icon: ChartBar,
    commands: [
      { en: 'Unpaid final bills', hi: 'बकाया फाइनल बिल', bn: 'বাকি ফাইনাল বিল', icon: FileText, color: '#f6c23e' },
      { en: 'Lab tests today', hi: 'आज की लैब जांच', bn: 'আজকের ল্যাব পরীক্ষা', icon: FlaskConical, color: '#36b9cc' },
      { en: 'Ward occupancy', hi: 'वार्ड अधिभोग', bn: 'ওয়ার্ড দখল', icon: DoorOpen, color: '#4e73df' },
      { en: 'Pending admissions', hi: 'लंबित भर्तियां', bn: 'অপেক্ষমাণ ভর্তি', icon: Users, color: '#8956d6' },
    ],
  },
]

const howTo = [
  { step: 1, title: 'Tap the Microphone', desc: 'Click the big mic button or press the Space key to start listening.', icon: Mic, color: '#36b9cc' },
  { step: 2, title: 'Speak Any Language', desc: 'Mix Hindi, Bengali and English freely — for example “baki bill dikha” or “aaj ka revenue”.', icon: Languages, color: '#4e73df' },
  { step: 3, title: 'AI Asks Back If Needed', desc: 'If your question is vague — e.g. just “blood” — the AI asks a spoken follow-up and listens for your answer.', icon: ShieldCheck, color: '#f6c23e' },
  { step: 4, title: 'Report + Spoken Summary', desc: 'Results appear in a popup with live tables, and the AI reads out the summary. Replay it with “Explain again”.', icon: Play, color: '#8956d6' },
]

const faqs = [
  ['Which browsers support voice commands?', 'Chrome works best. Edge and Safari have partial support; Firefox support is limited.', Globe2],
  ['Can I mix Hindi and English?', 'Yes — pick the mic language first (English India, Hindi or Bengali), then speak freely. Roman Hindi/Bengali words like “baki bill dikha”, “rokto bank”, “daktar list”, “aajke revenue” are translated to the matching command.', Languages],
  ['How do I hear replies in Hindi or Bengali?', 'Set “Reply language” to Hindi or Bengali — the report summary is translated and spoken in that language. Then pick a matching girl\'s voice from the dropdown. If no Bengali voice is listed, your device has none installed: use Edge (built-in Bengali Natural voices) or install one in OS speech settings.', Volume2],
  ['Can I ask for last 7 days, this month or last month?', 'Yes — add a time range to almost any query: “OPD queue last 7 days”, “pending reports last 7 days”, “revenue this month”, “admissions last month”, “discharge yesterday”. Results show tables plus bar charts, and the AI reads the summary aloud.', Lightbulb],
  ['What commands are backed by real data?', 'Live overview, OPD/IPD dashboards, laboratory query, booking dashboard, OPD queue / visit entry, patient registration search, diagnosis list, lab reports, doctor list, doctor-wise appointments, loyalty points, health cards, WhatsApp broadcasts, ICU/ward/OT occupancy, revenue, low stock, pending admissions, surgery schedule, discharge list, unpaid bills and blood-bank stock.', Activity],
  ['Can I ask anything, not just fixed commands?', 'Yes. Type or speak any admin question — e.g. "find patient Sharma", "doctor list", "loyalty points". The AI searches live patients, doctors and bookings and, if nothing matches, suggests the closest questions to try.', Lightbulb],
  ['Does the AI speak back?', 'Yes, in a natural girl\'s voice with English, Hindi and Bengali voices to pick from. After every report the AI reads out the summary — press Stop anytime to cut it off, or Replay to hear it again. If your question is vague it asks a spoken follow-up first. For the most natural sound use Edge, which offers neural Natural voices.', Volume2],
  ['Which commands are not yet available?', 'Staff attendance and equipment status are not in the current database schema.', AlertTriangle],
  ['Does it work offline?', 'No. Browser speech recognition needs an internet connection.', Globe2],
  ['Is my voice data stored?', 'No voice audio is stored. Only the recognized command text is kept in the in-page history.', ShieldCheck],
] as const

export default function AiVoicePage() {
  const [isListening, setIsListening] = useState(false)
  const [interimText, setInterimText] = useState('')
  const [finalText, setFinalText] = useState('')
  const [error, setError] = useState('')
  const [supported, setSupported] = useState(false)
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [historyUser, setHistoryUser] = useState<string | null>(null)
  const [historyLoading, setHistoryLoading] = useState(true)
  const [confirmClear, setConfirmClear] = useState(false)
  const [tab, setTab] = useState<'try' | 'history' | 'tips'>('try')
  const [resultModal, setResultModal] = useState<VoiceResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [voiceReply, setVoiceReply] = useState(true)
  const [speaking, setSpeaking] = useState(false)
  const [aiSaid, setAiSaid] = useState('')
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [voiceURI, setVoiceURI] = useState<string | null>(null)
  const [micLang, setMicLang] = useState(() => stored('ai-mic-lang', 'en-IN'))
  const [replyLang, setReplyLang] = useState(() => stored('ai-reply-lang', 'en'))
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const listeningRef = useRef(false)
  const pendingContextRef = useRef<string | null>(null)
  const lastSpokenRef = useRef('')
  const speakSeq = useRef(0)

  /**
   * Speaks text in a natural feminine voice, translated to the reply language
   * (English/Hindi/Bengali). The mic is stopped first: with continuous
   * listening the speaker output would otherwise be transcribed as a new
   * command, looping popups forever.
   */
  const speak = useCallback((englishText: string, onDone?: () => void) => {
    listeningRef.current = false
    try {
      recognitionRef.current?.stop()
    } catch { /* already stopped */ }
    setIsListening(false)
    setInterimText('')
    const seq = ++speakSeq.current
    const alive = () => seq === speakSeq.current
    void (async () => {
      const text = await translateSummary(englishText, replyLang)
      if (!alive()) return
      try {
        const synth = window.speechSynthesis
        synth.cancel()
        const utterance = new SpeechSynthesisUtterance(text)
        const list = synth.getVoices()
        const langPool = list.filter((v) => v.lang.toLowerCase().startsWith(replyLang))
        const fallbackPool = list.filter((v) => VOICE_LANG_RE.test(v.lang))
        const pool = langPool.length ? langPool : fallbackPool.length ? fallbackPool : list
        const chosen =
          pool.find((v) => v.voiceURI === voiceURI) ??
          [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0]
        if (chosen) {
          utterance.voice = chosen
          utterance.lang = chosen.lang
        } else {
          utterance.lang = replyLang === 'hi' ? 'hi-IN' : replyLang === 'bn' ? 'bn-IN' : 'en-IN'
        }
        utterance.rate = 0.98
        utterance.pitch = 1.05
        setSpeaking(true)
        utterance.onend = () => {
          if (!alive()) return
          setSpeaking(false)
          onDone?.()
        }
        utterance.onerror = () => {
          if (!alive()) return
          setSpeaking(false)
          onDone?.()
        }
        synth.speak(utterance)
      } catch {
        onDone?.()
      }
    })()
  }, [voiceURI, replyLang])

  const startListening = useCallback(() => {
    if (!recognitionRef.current) {
      setError('Voice recognition is not supported in this browser.')
      return
    }
    setError('')
    speakSeq.current += 1
    try {
      window.speechSynthesis?.cancel()
    } catch { /* no TTS */ }
    setSpeaking(false)
    try {
      recognitionRef.current.lang = micLang
      recognitionRef.current.start()
      listeningRef.current = true
      setIsListening(true)
    } catch {
      setError('Could not start voice recognition.')
    }
  }, [micLang])

  const stopListening = useCallback(() => {
    listeningRef.current = false
    recognitionRef.current?.stop()
    setIsListening(false)
    setInterimText('')
  }, [])

  const runCommand = useCallback(async (rawCommand: string, confidence = '100%', language = 'Example') => {
    // Answer to a spoken follow-up question: combine with the pending context.
    const pending = pendingContextRef.current
    pendingContextRef.current = null
    const combined = pending ? `${pending} ${rawCommand}` : rawCommand
    const translated = translateInput(combined)
    setFinalText(translated)

    // Vague command → AI asks a spoken follow-up, then listens for the answer.
    const clarify = pending ? null : needsClarification(translated)
    if (clarify) {
      setAiSaid(clarify.question)
      setHistory((prev) => [
        ...prev,
        { original: rawCommand, translated, lang: language, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), confidence, title: 'Follow-up question' },
      ])
      logVoiceHistory({ original: rawCommand, translated, lang: language, confidence, resultTitle: 'Follow-up question', success: true })
      if (voiceReply) {
        speak(clarify.question, () => {
          pendingContextRef.current = clarify.context
          startListening()
        })
      } else {
        setError(`${clarify.question} (Turn on AI voice replies to answer by voice, or type it.)`)
        pendingContextRef.current = clarify.context
      }
      return
    }

    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/ai/voice?command=${encodeURIComponent(translated)}`, { cache: 'no-store' }).then((res) => res.json())
      if (!response.success) throw new Error(response.message ?? 'Command failed')
      const data = response.data as VoiceResult
      setResultModal(data)
      setHistory((prev) => [
        ...prev,
        { original: rawCommand, translated, lang: language, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), confidence, title: data.title },
      ])
      logVoiceHistory({ original: rawCommand, translated, lang: language, confidence, resultTitle: data.title, success: true })
      // AI explains the report summary in voice.
      const spoken = [
        data.title,
        data.text,
        data.tableData?.summary,
        data.tableData?.alerts ? `Alert. ${data.tableData.alerts}` : '',
      ]
        .filter(Boolean)
        .join('. ')
        .slice(0, 600)
      lastSpokenRef.current = spoken
      setAiSaid(spoken)
      if (voiceReply && spoken) speak(spoken)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Command failed')
      logVoiceHistory({ original: rawCommand, translated, lang: language, confidence, resultTitle: null, success: false })
    } finally {
      setLoading(false)
    }
  }, [speak, startListening, voiceReply])

  // Load this user's own voice history (server-side, per hospital user).
  useEffect(() => {
    let cancelled = false
    fetch('/api/ai/voice-history', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled || !response.success) return
        const rows = (response.data ?? []) as ServerHistoryRow[]
        setHistory(
          rows.map((row) => ({
            id: row.id,
            original: row.original,
            translated: row.translated,
            lang: row.lang,
            time: formatHistoryTime(row.createdAt),
            confidence: row.confidence,
            title: row.title || null,
          }))
        )
        setHistoryUser(String(response.user?.userName ?? ''))
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setHistoryLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const clearHistory = useCallback(async () => {
    try {
      const response = await fetch('/api/ai/voice-history', { method: 'DELETE' }).then((res) => res.json())
      if (!response.success) throw new Error(response.message ?? 'Clear failed')
      setHistory([])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clear failed')
    } finally {
      setConfirmClear(false)
    }
  }, [])

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!Ctor) return
    const recognition = new Ctor()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    recognition.lang = stored('ai-mic-lang', 'en-IN')
    recognition.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const item = event.results[i]
        const transcript = item[0]?.transcript ?? ''
        if (item.isFinal) {
          const text = transcript.trim()
          const confidence = item[0]?.confidence
          // Noise gate: room chatter transcribes at low confidence and as
          // fragments. Only real commands (all multi-word phrases) run.
          // Missing confidence (some engines omit it) is not held against
          // the speaker. One press handles one command — the mic stops here
          // and the spoken follow-up flow re-arms it explicitly.
          if (text.length < 6 || (typeof confidence === 'number' && confidence < 0.65)) {
            setInterimText('')
            continue
          }
          const translated = translateInput(transcript)
          setFinalText(translated)
          setInterimText('')
          void runCommand(transcript, `${Math.round((confidence ?? 0.95) * 100)}%`, 'Auto-detect')
          stopListening()
        } else {
          interim += transcript
          setInterimText(interim)
        }
      }
    }
    recognition.onerror = (event) => {
      const messages: Record<string, string> = {
        'no-speech': 'No speech detected. Please try again.',
        'audio-capture': 'Microphone not found. Check your device.',
        'not-allowed': 'Microphone access denied. Allow mic in browser settings.',
        network: 'Network error. Check your connection.',
      }
      setError(messages[event.error] ?? 'Voice recognition error')
      if (event.error !== 'no-speech') {
        setIsListening(false)
        listeningRef.current = false
      }
      setInterimText('')
    }
    recognition.onend = () => {
      setInterimText('')
      if (listeningRef.current) {
        try {
          recognition.start()
        } catch {
          setIsListening(false)
          listeningRef.current = false
        }
      } else {
        setIsListening(false)
      }
    }
    recognitionRef.current = recognition
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(true)
    return () => {
      listeningRef.current = false
      recognition.abort()
      try {
        window.speechSynthesis?.cancel()
      } catch { /* no TTS */ }
    }
  }, [runCommand, stopListening])

  // Toggling voice replies off stops any in-progress speech.
  const toggleVoiceReply = useCallback(() => {
    speakSeq.current += 1
    try {
      window.speechSynthesis?.cancel()
    } catch { /* no TTS */ }
    setSpeaking(false)
    setVoiceReply((v) => !v)
  }, [])

  /** Admin can stop a spoken explanation at any time. */
  const stopExplanation = useCallback(() => {
    speakSeq.current += 1
    try {
      window.speechSynthesis?.cancel()
    } catch { /* no TTS */ }
    setSpeaking(false)
  }, [])

  const closeModal = useCallback(() => {
    speakSeq.current += 1
    try {
      window.speechSynthesis?.cancel()
    } catch { /* no TTS */ }
    setSpeaking(false)
    setResultModal(null)
  }, [])

  const changeMicLang = useCallback((lang: string) => {
    setMicLang(lang)
    try {
      localStorage.setItem('ai-mic-lang', lang)
    } catch { /* private mode */ }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.lang = lang
      } catch { /* engine will pick it up on next start */ }
    }
  }, [])

  const changeReplyLang = useCallback((lang: string) => {
    speakSeq.current += 1
    try {
      window.speechSynthesis?.cancel()
    } catch { /* no TTS */ }
    setSpeaking(false)
    setReplyLang(lang)
    try {
      localStorage.setItem('ai-reply-lang', lang)
    } catch { /* private mode */ }
  }, [])

  // Load TTS voices (async in Chrome/Edge) and auto-pick the most
  // feminine, natural Indian-English voice unless the admin chose one.
  useEffect(() => {
    try {
      const synth = window.speechSynthesis
      const load = () => {
        const list = synth.getVoices()
        if (!list.length) return
        setVoices(list)
        const saved = localStorage.getItem('ai-voice-uri')
        if (saved && list.some((v) => v.voiceURI === saved)) {
          setVoiceURI(saved)
        } else {
          const pool = list.filter((v) => VOICE_LANG_RE.test(v.lang))
          const best = [...(pool.length ? pool : list)].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0]
          if (best) {
            setVoiceURI(best.voiceURI)
            localStorage.setItem('ai-voice-uri', best.voiceURI)
          }
        }
      }
      load()
      synth.addEventListener('voiceschanged', load)
      return () => synth.removeEventListener('voiceschanged', load)
    } catch {
      return
    }
  }, [])

  const previewVoice = useCallback(() => {
    speak('Namaste! I am your hospital voice assistant. I will read every report for you.')
  }, [speak])

  const chooseVoice = useCallback((uri: string) => {
    setVoiceURI(uri)
    try {
      localStorage.setItem('ai-voice-uri', uri)
    } catch { /* private mode */ }
  }, [])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (event.code !== 'Space' || target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT') return
      event.preventDefault()
      if (isListening) stopListening()
      else startListening()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [isListening, startListening, stopListening])

  const stats = [
    { label: 'My Voice Commands', value: history.length, hint: historyUser ? `${historyUser} · saved` : 'Saved per user', icon: Mic, tone: 'from-cyan-500 to-sky-600' },
    { label: 'Languages Supported', value: '20+', hint: 'Browser speech engine', icon: Languages, tone: 'from-indigo-500 to-violet-600' },
    { label: 'Active Language', value: MIC_LANGS.find(([code]) => code === micLang)?.[2] ?? micLang, hint: 'Mic input language', icon: Globe2, tone: 'from-emerald-500 to-teal-600' },
    { label: 'Voice Status', value: isListening ? 'Listening' : 'Ready', hint: supported ? 'Microphone available' : 'Not supported', icon: isListening ? Activity : ShieldCheck, tone: isListening ? 'from-rose-500 to-red-600' : 'from-emerald-500 to-teal-600' },
  ]

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-cyan-950 via-blue-950 to-violet-950 p-6 text-white shadow-xl shadow-blue-950/25">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
              <Mic className="h-7 w-7 text-cyan-200" />
            </span>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-cyan-200">AI Intelligence</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight">Voice AI Command Center</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">Speak Hindi, Bengali or English. AI asks follow-up questions in voice and reads out every report summary.</p>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                <span className="rounded-full bg-white/10 px-3 py-1 font-bold text-cyan-100 ring-1 ring-white/15">Browser speech recognition</span>
                <span className="rounded-full bg-emerald-400/15 px-3 py-1 font-bold text-emerald-200 ring-1 ring-emerald-300/20">Live database results</span>
              </div>
            </div>
          </div>
          <Link href="/ai/dashboard" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20">
            <ArrowLeft className="h-3.5 w-3.5" /> AI Dashboard
          </Link>
        </div>
      </div>

      <AiStats items={stats} />

      <div className="grid gap-4 xl:grid-cols-4">
        <div className="space-y-4 xl:col-span-1">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Mic className="h-4 w-4 text-cyan-600" /> Live Voice Command</h2>

            {!supported ? (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-center">
                <AlertTriangle className="mx-auto h-8 w-8 text-rose-500" />
                <p className="mt-2 text-xs font-bold text-rose-700">Voice commands not supported</p>
                <p className="text-[10px] text-rose-500">Use Chrome or Edge for browser speech recognition.</p>
              </div>
            ) : (
              <>
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3 py-2">
                  <span className="flex shrink-0 items-center gap-1.5 text-[10px] font-bold text-indigo-700"><Globe2 className="h-3.5 w-3.5" /> Mic language</span>
                  <select
                    value={micLang}
                    onChange={(e) => changeMicLang(e.target.value)}
                    className="h-7 min-w-0 flex-1 rounded-lg border border-indigo-200 bg-white px-1.5 text-[10px] font-bold text-indigo-700 outline-none"
                  >
                    {MIC_LANGS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                  </select>
                </div>

                <div className="mt-5 text-center">
                  <button
                    type="button"
                    onClick={isListening ? stopListening : startListening}
                    className={`mx-auto flex h-24 w-24 items-center justify-center rounded-full text-white shadow-xl transition-all duration-300 ${isListening ? 'animate-pulse bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-500/40' : 'bg-gradient-to-br from-cyan-500 to-blue-600 shadow-blue-500/30'}`}
                  >
                    {isListening ? <MicOff className="h-10 w-10" /> : <Mic className="h-10 w-10" />}
                  </button>
                  <div className="mt-3">
                    {isListening ? (
                      <div className="flex flex-col items-center">
                        <div className="flex h-5 items-center gap-1">
                          {[0, 1, 2, 3, 4, 5, 6].map((index) => <span key={index} className="w-0.5 rounded-full bg-rose-500" style={{ height: `${6 + (index % 3) * 4}px`, animation: `voiceBar .8s ease-in-out ${index * 0.1}s infinite alternate` }} />)}
                        </div>
                        <p className="mt-1 text-xs font-black text-rose-600">Listening…</p>
                        {interimText ? <p className="mt-1 text-[10px] italic text-slate-500">“{interimText}”</p> : null}
                      </div>
                    ) : <p className="text-xs text-slate-400">Tap to start speaking</p>}
                  </div>
                </div>

                {error ? <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-center text-[10px] font-semibold text-rose-600">{error}</p> : null}
                {finalText && !isListening ? (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center">
                    <p className="text-[9px] font-black uppercase tracking-widest text-emerald-600">Last command</p>
                    <p className="mt-0.5 text-xs font-bold text-emerald-700">“{finalText}”</p>
                  </div>
                ) : null}
                {loading ? <p className="mt-2 text-center text-[10px] font-semibold text-indigo-600">Fetching live result…</p> : null}
                {speaking ? <p className="mt-2 animate-pulse text-center text-[10px] font-black text-cyan-600">AI is speaking…</p> : null}
                {aiSaid ? (
                  <div className="mt-3 rounded-xl border border-cyan-200 bg-cyan-50 p-3">
                    <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-cyan-700">
                      {speaking ? <Volume2 className="h-3 w-3 animate-pulse" /> : <Volume2 className="h-3 w-3" />} AI said
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-cyan-900">“{aiSaid}”</p>
                    <div className="mt-1.5 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => { if (lastSpokenRef.current && voiceReply) speak(lastSpokenRef.current) }}
                        disabled={!voiceReply || speaking}
                        className="rounded-lg bg-cyan-600 px-2.5 py-1 text-[10px] font-black text-white disabled:opacity-40"
                      >
                        Replay explanation
                      </button>
                      <button
                        type="button"
                        onClick={stopExplanation}
                        disabled={!speaking}
                        className="rounded-lg bg-rose-500 px-2.5 py-1 text-[10px] font-black text-white disabled:opacity-40"
                      >
                        Stop
                      </button>
                    </div>
                  </div>
                ) : null}
              </>
            )}

            <div className="mt-3 flex items-center justify-between rounded-xl border border-cyan-100 bg-cyan-50/60 px-3 py-2">
              <span className="flex items-center gap-1.5 text-[10px] font-bold text-cyan-800">
                {voiceReply ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />} AI voice replies
              </span>
              <button
                type="button"
                onClick={toggleVoiceReply}
                className={`relative h-6 w-11 rounded-full transition ${voiceReply ? 'bg-cyan-500' : 'bg-slate-300'}`}
                aria-label="Toggle AI voice replies"
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${voiceReply ? 'left-[22px]' : 'left-0.5'}`} />
              </button>
            </div>
            {voices.length ? (
              <div className="mt-2 rounded-xl border border-pink-100 bg-pink-50/60 p-2.5">
                <p className="text-[9px] font-black uppercase tracking-widest text-pink-700">Girl&apos;s voice · reply language</p>
                <select
                  value={replyLang}
                  onChange={(e) => changeReplyLang(e.target.value)}
                  className="mt-1.5 h-8 w-full rounded-lg border border-pink-200 bg-white px-2 text-[10px] font-bold text-pink-700 outline-none"
                >
                  {REPLY_LANGS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
                {voices.filter((v) => v.lang.toLowerCase().startsWith(replyLang)).length ? (
                  <select
                    value={voiceURI ?? ''}
                    onChange={(e) => chooseVoice(e.target.value)}
                    className="mt-1.5 h-8 w-full rounded-lg border border-pink-200 bg-white px-2 text-[10px] font-semibold text-slate-700 outline-none"
                  >
                    {[...voices]
                      .filter((v) => v.lang.toLowerCase().startsWith(replyLang))
                      .sort((a, b) => scoreVoice(b) - scoreVoice(a))
                      .map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                  </select>
                ) : (
                  <p className="mt-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-[9px] leading-relaxed text-amber-700 ring-1 ring-inset ring-amber-200">
                    No {replyLang === 'bn' ? 'Bengali' : replyLang === 'hi' ? 'Hindi' : 'English'} voice installed on this device.
                    Use Edge (built-in Natural voices) or install one in OS speech settings, then reopen this page.
                  </p>
                )}
                <button
                  type="button"
                  onClick={previewVoice}
                  disabled={!voiceReply}
                  className="mt-1.5 w-full rounded-lg bg-pink-500 px-2 py-1.5 text-[10px] font-black text-white disabled:opacity-40"
                >
                  <Play className="mr-1 inline h-3 w-3" /> Preview voice
                </button>
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Lightbulb className="h-4 w-4 text-amber-500" /> How to Use Voice AI</h2>
            <div className="mt-3 space-y-2">
              {howTo.map((item) => {
                const Icon = item.icon
                return (
                  <div key={item.step} className="flex gap-2.5 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-inset ring-slate-100">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${item.color}18`, color: item.color }}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[11px] font-bold text-slate-700">{item.step}. {item.title}</p>
                      <p className="text-[9px] leading-relaxed text-slate-400">{item.desc}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className="space-y-3 xl:col-span-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              ['try', 'Try Commands', Play],
              ['history', 'Voice History', Clock],
              ['tips', 'Tips & FAQ', Lightbulb],
            ].map(([key, label, Icon]) => (
              <button key={String(key)} type="button" onClick={() => setTab(key as typeof tab)} className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-black transition ${tab === key ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow' : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                {(() => { const I = Icon as LucideIcon; return <I className="h-3.5 w-3.5" /> })()} {String(label)}
              </button>
            ))}
          </div>

          {tab === 'try' ? commandGroups.map((group) => {
            const GroupIcon = group.icon
            return (
              <div key={group.category} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="flex items-center gap-2 text-xs font-black text-slate-900"><GroupIcon className="h-4 w-4 text-indigo-500" /> {group.category}</h3>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2 2xl:grid-cols-3">
                  {group.commands.map((command) => {
                    const Icon = command.icon
                    return (
                      <div key={command.en} className="flex flex-col gap-1.5 rounded-xl bg-slate-50/70 px-2.5 py-2 ring-1 ring-inset ring-slate-100">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${command.color}18`, color: command.color }}><Icon className="h-4 w-4" /></span>
                          <p className="min-w-0 flex-1 text-[11px] font-bold leading-tight text-slate-700">{command.en}</p>
                        </div>
                        <p className="truncate text-[9px] text-slate-400">{command.hi} · {command.bn}</p>
                        <button type="button" onClick={() => void runCommand(command.en)} disabled={loading} className="rounded-lg px-2.5 py-1.5 text-[10px] font-black disabled:opacity-50" style={{ background: `${command.color}18`, color: command.color }}>
                          <Play className="mr-1 inline h-3 w-3" /> Try
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          }) : null}

          {tab === 'history' ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Clock className="h-4 w-4 text-cyan-600" /> My Voice History</h2>
                {history.length ? (
                  confirmClear ? (
                    <span className="flex gap-1.5">
                      <button type="button" onClick={() => void clearHistory()} className="rounded-lg bg-rose-500 px-2.5 py-1 text-[10px] font-black text-white">Confirm clear</button>
                      <button type="button" onClick={() => setConfirmClear(false)} className="rounded-lg bg-slate-100 px-2.5 py-1 text-[10px] font-black text-slate-500">Keep</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirmClear(true)} className="rounded-lg bg-slate-100 px-2.5 py-1 text-[10px] font-black text-slate-500 hover:bg-rose-50 hover:text-rose-600">Clear my history</button>
                  )
                ) : null}
              </div>
              <p className="mt-1 text-[10px] text-slate-400">
                {historyUser ? <>Showing usage for <span className="font-black text-slate-600">{historyUser}</span> — no other user can see these.</> : 'Private to your login — no other user can see these.'}
              </p>
              {historyLoading ? (
                <p className="py-10 text-center text-xs font-semibold text-slate-400">Loading your history…</p>
              ) : history.length === 0 ? (
                <div className="py-10 text-center"><MicOff className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-2 text-xs font-bold text-slate-500">No voice commands yet.</p><p className="text-[10px] text-slate-400">Tap the mic or try a command to start.</p></div>
              ) : (
                <div className="mt-3 space-y-2">
                  {history.slice().reverse().map((item, index) => (
                    <div key={`${item.id ?? item.time}-${index}`} className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-inset ring-slate-100">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-50 text-cyan-600"><Mic className="h-3.5 w-3.5" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-slate-700">“{item.original}”</p>
                        {item.title ? <p className="text-[9px] font-bold text-emerald-700">{item.title}</p> : null}
                        {item.original !== item.translated ? <p className="text-[9px] text-indigo-600">Translated: “{item.translated}”</p> : null}
                        <p className="mt-0.5 text-[9px] text-slate-400">{item.time} · {item.lang} · {item.confidence}</p>
                      </div>
                      <Link href="/ai/chat" className="rounded-lg bg-indigo-50 px-2 py-1 text-[9px] font-black text-indigo-600">Open chat</Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {tab === 'tips' ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Lightbulb className="h-4 w-4 text-amber-500" /> Tips &amp; FAQ</h2>
              <div className="mt-3 space-y-2">
                {faqs.map(([question, answer, Icon]) => (
                  <div key={question} className="rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-inset ring-slate-100">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700"><Icon className="h-3.5 w-3.5 text-amber-500" /> {question}</p>
                    <p className="mt-0.5 pl-5 text-[9px] leading-relaxed text-slate-400">{answer}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {resultModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className={`flex items-center justify-between gap-2 px-5 py-4 text-white ${resultModal.suggestions?.length ? 'bg-gradient-to-r from-amber-500 to-orange-600' : 'bg-gradient-to-r from-cyan-600 to-blue-600'}`}>
              <h2 className="flex items-center gap-2 text-sm font-black"><ChartBar className="h-4 w-4" /> {resultModal.title}</h2>
              <button type="button" onClick={closeModal} className="rounded-lg p-1.5 hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {resultModal.text ? <p className="mb-3 text-xs leading-relaxed text-slate-600">{resultModal.text}</p> : null}
              {resultModal.suggestions?.length ? (
                <div className="mb-3 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 p-3 ring-1 ring-inset ring-amber-200">
                  <p className="flex items-center gap-1.5 text-[11px] font-black text-amber-800"><Lightbulb className="h-4 w-4" /> Did you mean? Tap to run</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {resultModal.suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void runCommand(s)}
                        disabled={loading}
                        className="rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-amber-700 shadow-sm ring-1 ring-amber-200 transition hover:bg-amber-500 hover:text-white disabled:opacity-50"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {resultModal.bloodBanks?.length ? (
                <>
                  <BloodResultCards banks={resultModal.bloodBanks} groupLabel={resultModal.groupLabel ?? 'All groups'} />
                  {resultModal.tableData?.alerts ? <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-[10px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-100"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {resultModal.tableData.alerts}</p> : null}
                </>
              ) : resultModal.tableData ? (
                <>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[520px] text-left text-[11px]">
                      <thead>
                        <tr className="bg-gradient-to-r from-cyan-500 to-blue-600 text-white">
                          {resultModal.tableData.columns.map((column) => <th key={column} className="whitespace-nowrap px-3 py-2 font-black">{column}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {resultModal.tableData.rows.map((row, rowIndex) => (
                          <tr key={rowIndex} className={rowIndex % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                            {row.map((cell, cellIndex) => {
                              const value = String(cell)
                              const tone = /critical|overdue|critical/i.test(value) ? 'text-rose-600 font-bold' : /high|low|abnormal/i.test(value) ? 'text-amber-600' : 'text-slate-600'
                              return <td key={cellIndex} className={`whitespace-nowrap border-b border-slate-100 px-3 py-2 ${tone}`}>{value}</td>
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {resultModal.tableData.chart ? <ChartBars chart={resultModal.tableData.chart} /> : null}
                  {resultModal.tableData.summary ? <p className="mt-2 rounded-xl bg-indigo-50 px-3 py-2 text-[10px] text-indigo-700 ring-1 ring-inset ring-indigo-100">{resultModal.tableData.summary}</p> : null}
                  {resultModal.tableData.alerts ? <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-[10px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-100"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {resultModal.tableData.alerts}</p> : null}
                </>
              ) : null}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-3">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => { if (lastSpokenRef.current && voiceReply) speak(lastSpokenRef.current) }}
                  disabled={!voiceReply}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-50 px-4 py-2 text-xs font-black text-cyan-700 ring-1 ring-cyan-200 disabled:opacity-40"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Explain again
                </button>
                <button
                  type="button"
                  onClick={stopExplanation}
                  disabled={!speaking}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-4 py-2 text-xs font-black text-rose-700 ring-1 ring-rose-200 disabled:opacity-40"
                >
                  <VolumeX className="h-3.5 w-3.5" /> Stop
                </button>
              </div>
              <button type="button" onClick={closeModal} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-black text-white">Close</button>
            </div>
          </div>
        </div>
      ) : null}

      <style>{`
        @keyframes voiceBar {
          0% { transform: scaleY(.25); }
          100% { transform: scaleY(1); }
        }
      `}</style>
    </div>
  )
}
