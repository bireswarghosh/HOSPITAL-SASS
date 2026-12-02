import 'server-only'

import { callLlmChat } from '@/lib/ai/llm'

/**
 * Voice-assistant helpers: canonical command index, similarity-ranked
 * suggestions, and an optional LLM rewrite step.
 *
 * The LLM is used ONLY to rephrase a free-text admin question into one of the
 * canonical read-only commands below (intent classification). It never sees
 * patient data, never writes SQL, and every answer still comes from the live
 * database branches in `/api/ai/voice`. When no provider is connected, or the
 * call fails/times out, the deterministic keyword + similarity path stands.
 * Nothing here throws.
 */

export type IndexedCommand = { ex: string; section: string }

export const VOICE_COMMAND_INDEX: IndexedCommand[] = [
  { ex: 'Hospital overview', section: 'Live overview' },
  { ex: 'Hospital overview last 7 days', section: 'Live overview' },
  { ex: 'Hospital overview this month', section: 'Live overview' },
  { ex: 'Hospital overview last month', section: 'Live overview' },
  { ex: 'Hospital overview last 2 months', section: 'Live overview' },
  { ex: 'OPD dashboard', section: 'OPD' },
  { ex: 'OPD dashboard this month', section: 'OPD' },
  { ex: 'OPD queue today', section: 'OPD' },
  { ex: 'OPD queue last 7 days', section: 'OPD' },
  { ex: 'Visit entry today', section: 'OPD' },
  { ex: 'IPD dashboard', section: 'IPD' },
  { ex: 'IPD census', section: 'IPD' },
  { ex: 'Admissions today', section: 'IPD' },
  { ex: 'Admissions last 7 days', section: 'IPD' },
  { ex: 'Pending admissions', section: 'IPD' },
  { ex: 'Patient discharge list', section: 'IPD' },
  { ex: 'Free beds', section: 'IPD' },
  { ex: 'Ward occupancy', section: 'IPD' },
  { ex: 'ICU occupancy', section: 'IPD' },
  { ex: 'Find patient Sharma', section: 'Patients' },
  { ex: 'Patient registration list', section: 'Patients' },
  { ex: 'Laboratory query', section: 'Laboratory' },
  { ex: 'Lab reports pending', section: 'Laboratory' },
  { ex: 'Pending reports last 7 days', section: 'Laboratory' },
  { ex: 'Lab tests today', section: 'Laboratory' },
  { ex: 'Test status', section: 'Laboratory' },
  { ex: 'Diagnosis list', section: 'Laboratory' },
  { ex: 'Booking dashboard summary', section: 'Booking App' },
  { ex: 'Appointments today', section: 'Booking App' },
  { ex: 'Nursing bookings', section: 'Booking App' },
  { ex: 'Health packages', section: 'Booking App' },
  { ex: 'Doctor list', section: 'Doctors' },
  { ex: 'Doctor-wise appointments', section: 'Doctors' },
  { ex: 'Loyalty points', section: 'Cards & Loyalty' },
  { ex: 'Health cards', section: 'Cards & Loyalty' },
  { ex: 'WhatsApp broadcasts', section: 'Marketing' },
  { ex: 'Blood bank O+ve', section: 'Blood Bank' },
  { ex: 'Blood bank AB-ve', section: 'Blood Bank' },
  { ex: 'OT schedule', section: 'Operations' },
  { ex: 'OT occupancy', section: 'Operations' },
  { ex: 'Surgery schedule', section: 'Operations' },
  { ex: "Today's collections", section: 'Money' },
  { ex: 'Revenue this month', section: 'Money' },
  { ex: 'Revenue last month', section: 'Money' },
  { ex: 'Payments today', section: 'Money' },
  { ex: 'Compare revenue with last month', section: 'Money' },
  { ex: 'Unpaid final bills', section: 'Money' },
  { ex: 'Low stock medicines', section: 'Support' },
  { ex: 'Ambulance trips', section: 'Support' },
]

/** Fast-path triggers: any of these words means the deterministic matcher can cope. */
const TRIGGER_RE =
  /blood|icu|ccu|ipd|indoor|opd|outdoor|ward|bed|ot\b|theatre|surgery|operation|payment|receipt|revenue|income|money|collection|earning|stock|inventory|medicin|queue|visit|discharge|unpaid|bill|overdue|lab|test|diagnos|case\b|cases|ambulance|pickup|appointment|nurs|package|health|card|loyalty|doctor|specialist|broadcast|campaign|whatsapp|marketing|overview|dashboard|summary|census|regist|patient|admis|occupancy|help|month|week|days?|today|yesterday|last|financial|report/i

export function looksDeterministic(command: string): boolean {
  return TRIGGER_RE.test(command)
}

const STOP = new Set(
  'what,show,me,give,find,search,list,today,please,about,report,status,details,all,any,for,and,or,my,our,is,are,was,were,will,shall,can,could,would,should,there,their,them,then,than,that,this,these,those,with,from,into,over,under,have,has,had,do,does,did,not,no,yes,you,your,sir,madam,kindly,please'.split(',')
)

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s+]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
}

/** Rank canonical examples by word/bigram overlap with the admin's command. */
export function rankSuggestions(command: string, top = 5): string[] {
  const cmdTokens = new Set(tokens(command))
  if (!cmdTokens.size) return VOICE_COMMAND_INDEX.slice(0, top).map((c) => c.ex)
  const bigrams = new Set<string>()
  const arr = [...cmdTokens]
  for (let i = 0; i < arr.length - 1; i++) bigrams.add(`${arr[i]} ${arr[i + 1]}`)
  const scored = VOICE_COMMAND_INDEX.map((c) => {
    const exTokens = tokens(c.ex)
    let overlap = 0
    for (const t of exTokens) {
      if (cmdTokens.has(t)) overlap += 2
      else if ([...cmdTokens].some((ct) => ct.startsWith(t.slice(0, 4)) || t.startsWith(ct.slice(0, 4)))) overlap += 1
    }
    let bi = 0
    for (let i = 0; i < exTokens.length - 1; i++) {
      if (bigrams.has(`${exTokens[i]} ${exTokens[i + 1]}`)) bi += 2
    }
    const norm = overlap + bi + (c.ex.toLowerCase().includes(command.toLowerCase().trim()) ? 3 : 0)
    return { ex: c.ex, score: norm / Math.max(1, Math.sqrt(exTokens.length)) }
  })
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, top)
    .map((s) => s.ex)
}

const REWRITE_SYSTEM = [
  'You map a hospital admin voice/text query to ONE canonical read-only query from the list.',
  'Reply with ONLY JSON like {"command": "<exact string from the list, keeping any time range such as last 7 days / this month / last 2 months>"}',
  'If nothing in the list fits, reply ONLY {"command": null}.',
  'Never invent commands outside the list. Never add explanations.',
  'List:',
  ...VOICE_COMMAND_INDEX.map((c) => `- ${c.ex}`),
].join('\n')

/**
 * Ask the connected AI providers (free-first, with automatic fallback) to
 * rephrase free text into a canonical command. Returns null when unconfigured,
 * on any failure/timeout, or on no-fit.
 */
export async function rewriteVoiceCommand(raw: string): Promise<string | null> {
  try {
    const result = await callLlmChat({
      temperature: 0,
      maxTokens: 120,
      module: 'Voice AI',
      messages: [
        { role: 'system', content: REWRITE_SYSTEM },
        { role: 'user', content: raw.slice(0, 300) },
      ],
    })
    const match = result.content.match(/\{[\s\S]*\}/)
    if (!match) return null
    const parsed = JSON.parse(match[0]) as { command?: unknown }
    if (typeof parsed.command !== 'string') return null
    const cmd = parsed.command.trim().slice(0, 200)
    if (!cmd || cmd.toLowerCase() === 'null') return null
    return cmd
  } catch {
    return null
  }
}
