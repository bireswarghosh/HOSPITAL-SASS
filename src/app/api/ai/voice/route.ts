import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { looksDeterministic, rankSuggestions, rewriteVoiceCommand } from '@/lib/ai/voice-assist'

export const dynamic = 'force-dynamic'

type AnyRow = Record<string, unknown>
type ChartData = {
  title?: string
  labels: string[]
  values: number[]
}
type TableData = {
  title: string
  columns: string[]
  rows: (string | number)[][]
  summary?: string | null
  alerts?: string | null
  chart?: ChartData | null
}

type VoiceResult = { title: string; text: string; tableData: TableData | null; bloodBanks?: BloodVoiceBank[]; groupLabel?: string; suggestions?: string[] }

type BloodVoiceBank = {
  name: string
  phone: string | null
  available: boolean
  availabilityText: string
  updatedAt: string | null
  address: string | null
}

function result(title: string, text: string, tableData: TableData | null = null): VoiceResult {
  return { title, text, tableData }
}

function money(value: unknown): string {
  const n = Number(value ?? 0)
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)
}

function fuzzy(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase()
  return keywords.some((keyword) => {
    const words = keyword.split(' ')
    if (words.length === 1) return lower.includes(words[0]) || lower.includes(words[0].slice(0, Math.max(3, words[0].length - 1)))
    return words.every((word) => lower.includes(word))
  })
}

/**
 * Time-window parsing for queries like "OPD queue last 7 days",
 * "revenue this month", "pending reports last month", "admissions yesterday".
 * Returns a label plus a SQL condition builder for a timestamptz/date column.
 * Only built-in constants are interpolated — never user text.
 */
type Window = { label: string; cond: (col: string) => string; explicit: boolean }

function parseWindow(command: string): Window {
  const numberWords: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12' }
  const lower = command.toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b\s+(months?|days?|weeks?)/g, (mm, num, unit) => `${numberWords[num]} ${unit}`).replace(/\ba month\b/g, '1 month')
  if (/last month|pichhle mahina|pichhle maas|goto maas|last mon\b/.test(lower)) {
    return {
      label: 'last month',
      cond: (c) => `${c} >= date_trunc('month', CURRENT_DATE) - INTERVAL '1 month' AND ${c} < date_trunc('month', CURRENT_DATE)`,
      explicit: true,
    }
  }
  if (/this month|is mahina|ei maas|this mon\b/.test(lower)) {
    return {
      label: 'this month',
      cond: (c) => `${c} >= date_trunc('month', CURRENT_DATE)`,
      explicit: true,
    }
  }
  const monthMatch = lower.match(/(?:last|past) (\d+) months?|(\d+)\s+months?/)
  if (monthMatch) {
    const n = Math.min(12, Math.max(1, parseInt(monthMatch[1] ?? monthMatch[2] ?? '1', 10) || 1))
    const days = n * 30
    return {
      label: n === 1 ? 'last 30 days' : `last ${n} months`,
      cond: (c) => `${c} >= CURRENT_DATE - INTERVAL '${days - 1} days'`,
      explicit: true,
    }
  }
  const weekCountMatch = lower.match(/(?:last|past) (\d+) weeks?|(\d+)\s+weeks?/)
  if (weekCountMatch) {
    const n = Math.min(12, Math.max(1, parseInt(weekCountMatch[1] ?? weekCountMatch[2] ?? '1', 10) || 1))
    return {
      label: n === 1 ? 'last 7 days' : `last ${n} weeks`,
      cond: (c) => `${c} >= CURRENT_DATE - INTERVAL '${n * 7 - 1} days'`,
      explicit: true,
    }
  }
  const dayMatch = lower.match(/(?:last|past|pichhle) (\d+) days?|(\d+) days?/)
  if (dayMatch) {
    const n = Math.min(90, Math.max(2, parseInt(dayMatch[1] ?? dayMatch[2] ?? '7', 10) || 7))
    return {
      label: `last ${n} days`,
      cond: (c) => `${c} >= CURRENT_DATE - INTERVAL '${n - 1} days'`,
      explicit: true,
    }
  }
  if (/this week|is hafta|ei saptaah|this wee\b/.test(lower)) {
    return {
      label: 'this week',
      cond: (c) => `${c} >= date_trunc('week', CURRENT_DATE)`,
      explicit: true,
    }
  }
  if (/last week|pichhle hafta|goto saptaah|last wee\b/.test(lower)) {
    return {
      label: 'last week',
      cond: (c) => `${c} >= date_trunc('week', CURRENT_DATE) - INTERVAL '7 days' AND ${c} < date_trunc('week', CURRENT_DATE)`,
      explicit: true,
    }
  }
  if (/seven days|hafta|saptaah|\bweek\b/.test(lower)) {
    return {
      label: 'last 7 days',
      cond: (c) => `${c} >= CURRENT_DATE - INTERVAL '6 days'`,
      explicit: true,
    }
  }
  if (/yesterday|gotokal/.test(lower) || /(^|\s)kal(\s|$)/.test(lower)) {
    return {
      label: 'yesterday',
      cond: (c) => `${c} >= CURRENT_DATE - INTERVAL '1 day' AND ${c} < CURRENT_DATE`,
      explicit: true,
    }
  }
  return { label: 'today', cond: (c) => `${c} >= CURRENT_DATE`, explicit: false }
}

/** Days-window variant used by lab/diagnosis branches (default 30 days). */
function labWindow(command: string, fallbackDays: number): { label: string; interval: string; explicit: boolean } {
  const w = parseWindow(command)
  if (w.explicit) {
    const m = w.label.match(/last (\d+) days/)
    if (m) return { label: w.label, interval: `${parseInt(m[1], 10) - 1} days`, explicit: true }
    if (w.label === 'last 7 days') return { label: w.label, interval: '6 days', explicit: true }
    if (w.label === 'today') return { label: w.label, interval: '0 days', explicit: true }
    if (w.label === 'last month') return { label: w.label, interval: '30 days', explicit: true }
    if (w.label === 'this month') return { label: w.label, interval: '31 days', explicit: true }
    if (w.label === 'this week') return { label: w.label, interval: '6 days', explicit: true }
    if (w.label === 'last week') return { label: w.label, interval: '13 days', explicit: true }
    const mm = w.label.match(/last (\d+) months?/)
    if (mm) return { label: w.label, interval: `${parseInt(mm[1], 10) * 30 - 1} days`, explicit: true }
    const wm = w.label.match(/last (\d+) weeks?/)
    if (wm) return { label: w.label, interval: `${parseInt(wm[1], 10) * 7 - 1} days`, explicit: true }
    return { label: w.label, interval: `${fallbackDays} days`, explicit: true }
  }
  return { label: `last ${fallbackDays} days`, interval: `${fallbackDays} days`, explicit: false }
}

function capLabel(label: string): string {
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function toChart(title: string, rows: AnyRow[], labelKey: string, valueKey: string, limit = 8): ChartData | null {
  const labels: string[] = []
  const values: number[] = []
  for (const row of rows.slice(0, limit)) {
    labels.push(String(row[labelKey] ?? '—').slice(0, 24))
    values.push(Number(row[valueKey] ?? 0))
  }
  if (!labels.length) return null
  return { title, labels, values }
}

/** Blood-group mentions like O+, AB-ve, "O positive" inside a free-text query. */
const BLOOD_GROUP_RE = /\b(AB|A|B|O|OH)\s*[+-]|(AB|A|B|O|OH)\s*positives?|(AB|A|B|O|OH)\s*negatives?/i

/**
 * True for blood-bank/stock/donor intents ("blood bank O+ve", "need blood",
 * "khoon chahiye") but never for lab intents ("blood test", "blood report",
 * "CBC") — those fall through to the lab branches.
 */
function isBloodQuery(command: string): boolean {
  const lower = command.toLowerCase()
  if (!lower.includes('blood') && !lower.includes('eraktkosh')) return false
  if (/\b(tests?|reports?|results?|lab|cbc|hemoglobin|\bhb\b|culture|biopsy|counts?|pressure|sugar|diabetes|cholesterol|thyroid)\b/.test(lower)) return false
  if (lower.includes('eraktkosh')) return true
  if (BLOOD_GROUP_RE.test(command)) return true
  if (/(bank|stock|availab|requir|need|donor|donat|group|transfus|units?)\b/i.test(lower)) return true
  const bare = lower.replace(/\b(please|show|me|give|want|the|a|an|for|about|info|information)\b/g, '').replace(/[^a-z]/g, '')
  return bare === 'blood'
}

/**
 * GET /api/ai/voice?command=...
 *
 * Executes Operations/ERP/AI voice commands against the live tenant database.
 * READ-ONLY by construction: this route only serves GET and every branch below
 * issues SELECT queries (plus one read-only call to the in-house
 * `/api/blood-availability` proxy for eRaktKosh stock). Nothing here inserts,
 * updates or deletes any record — the chat UI has no write path at all.
 *
 * Covered: help, live hospital overview (home), OPD/IPD dashboards,
 * laboratory query, IPD/indoor census, today's admissions, OPD queue / visit
 * entry, patient registration search, lab reports (case pipeline) +
 * diagnostic bookings + diagnosis list, payments/receipts by mode,
 * free/vacant beds, ward + ICU occupancy, OT status/schedule, revenue today
 * and month compare, low stock, pending IPD bookings, discharge list, unpaid
 * bills, booking-dashboard status buckets, doctor roster, doctor-wise
 * appointments, loyalty points + health cards, WhatsApp broadcasts /
 * marketing, ambulance trips, appointments, nursing bookings, health packages
 * and cards, blood-bank stock (eRaktKosh, read-only proxy), plus a generic
 * smart-search fallback for any free-text admin question.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  let command = (request.nextUrl.searchParams.get('command') ?? '').trim()
  if (!command) return NextResponse.json({ success: false, message: 'Command is required' }, { status: 400 })

  const hospitalId = session.hospitalId

  try {
    if (/^(help|commands|options|menu|what can you do)(\b|[?!.\s])/i.test(command.trim()) || fuzzy(command, ['help me', 'what can you do', 'list commands'])) {
      const groups: [string, string][] = [
        ['Live Overview (home)', 'Hospital overview, live overview, daily summary, command center'],
        ['OPD Dashboard', 'OPD dashboard, OPD summary, OPD collection, OPD queue today, visit entry today'],
        ['IPD Dashboard', 'IPD dashboard, IPD census, admissions today, pending admissions, discharge list, free beds, ward occupancy, ICU occupancy'],
        ['Laboratory', 'Laboratory query, lab query, lab cases, test status, lab reports pending/reported, lab tests today, diagnosis list'],
        ['Money', 'Payments by mode today, unpaid final bills'],
        ['Operations', 'OT schedule and occupancy, surgery list'],
        ['Booking App', 'Booking dashboard, booking status, appointments today, nursing bookings, health packages'],
        ['Doctors (hospital + app)', 'Doctor list, doctor roster, doctor-wise appointments today, OPD appointments'],
        ['Cards & Loyalty', 'Loyalty points, loyalty tiers, health cards active / expiring, membership cards'],
        ['Marketing (WhatsApp)', 'WhatsApp broadcasts, campaign status, recent messages sent'],
        ['Support', 'Ambulance trips, low stock medicines'],
        ['Blood Bank', 'Blood stock (eRaktKosh) — e.g. "blood bank O+ve", "blood stock AB+ve"'],
        ['Anything else', 'Ask any admin question in plain words — I will search patients, doctors and bills and suggest matching queries.'],
      ]
      return NextResponse.json({
        success: true,
        data: result(
          'What I Can Answer',
          'I read live hospital data and never modify records. Ask me anything below in plain words or voice.',
          {
            title: 'AI Capabilities — Read-Only',
            columns: ['Area', 'Example Queries'],
            rows: groups.map(([area, examples]) => [area, examples]),
            summary: 'Everything is read from the live database; nothing is created, edited or deleted.',
            alerts: null,
          }
        ),
      })
    }

    // AI understanding: novel phrasing is rephrased into a canonical read-only
    // command via the connected provider (Platform Settings → AI). The fast
    // deterministic path above/below is untouched; failures fall through.
    const rawCommand = command
    let understoodAs: string | null = null
    if (command && !looksDeterministic(command)) {
      const rewritten = await rewriteVoiceCommand(command)
      if (rewritten) {
        understoodAs = rewritten
        command = rewritten
      }
    }

    if (isBloodQuery(command)) {
      const groupMap: Record<string, string> = {
        'a+': '11', 'a positive': '11', 'a pos': '11',
        'a-': '12', 'a negative': '12', 'a neg': '12',
        'b+': '13', 'b positive': '13', 'b pos': '13',
        'b-': '14', 'b negative': '14', 'b neg': '14',
        'o+': '15', 'o positive': '15', 'o pos': '15',
        'o-': '16', 'o negative': '16', 'o neg': '16',
        'ab+': '17', 'ab positive': '17', 'ab pos': '17',
        'ab-': '18', 'ab negative': '18', 'ab neg': '18',
      }
      const lower = command.toLowerCase()
      let bloodGroup = 'all'
      const groupHit = lower.match(/\b(ab|a|b|o|oh)\s*([+-])|((ab|a|b|o|oh)\s*(positive|negative|pos|neg))\b/)
      if (groupHit) {
        const base = (groupHit[1] || groupHit[4] || '').toLowerCase()
        const sign = groupHit[2] || (/neg/.test(groupHit[5] || '') ? '-' : '+')
        bloodGroup = groupMap[`${base}${sign}`] ?? 'all'
      } else {
        for (const [label, code] of Object.entries(groupMap)) {
          if (lower.includes(label)) {
            bloodGroup = code
            break
          }
        }
      }
      try {
        const url = new URL('/api/blood-availability', request.nextUrl.origin)
        url.searchParams.set('stateCode', '19')
        url.searchParams.set('districtCode', '-1')
        url.searchParams.set('bloodGroup', bloodGroup)
        url.searchParams.set('bloodComponent', '11')
        const res = await fetch(url, { headers: { cookie: request.headers.get('cookie') ?? '' }, cache: 'no-store' })
        const payload = await res.json()
        if (!payload?.success) throw new Error(payload?.message ?? 'Blood stock lookup failed')
        const banks = (payload.data ?? []) as { name: string; address?: string | null; phone: string | null; available: boolean; availabilityText: string; updatedAt: string | null }[]
        const available = banks.filter((bank) => bank.available)
        const groupLabelMap: Record<string, string> = { all: 'All groups', '11': 'A+Ve', '12': 'A-Ve', '13': 'B+Ve', '14': 'B-Ve', '15': 'O+Ve', '16': 'O-Ve', '17': 'AB+Ve', '18': 'AB-Ve' }
        const groupLabel = groupLabelMap[bloodGroup] ?? 'All groups'
        return NextResponse.json({
          success: true,
          data: {
            ...result(
              `Blood Bank Stock — ${groupLabel} (eRaktKosh, West Bengal)`,
              `${available.length} of ${banks.length} blood banks report stock${bloodGroup === 'all' ? '' : ` for ${groupLabel}`}. Portal data is indicative — tap a phone number to call, or share the result on WhatsApp as PDF.`,
              {
                title: 'Blood Banks — Stock',
                columns: ['Blood Bank', 'Phone', 'Status', 'Availability', 'Address', 'Updated'],
                rows: banks.slice(0, 15).map((bank) => [bank.name, bank.phone ?? '—', bank.available ? 'Available' : 'Check', String(bank.availabilityText ?? '').slice(0, 80), String(bank.address ?? '—').slice(0, 80), bank.updatedAt ?? '—']),
                summary: `${available.length}/${banks.length} banks reporting stock. Source: eRaktKosh (live).`,
                alerts: available.length === 0 ? 'No bank reports stock right now — broaden the group or check the Blood Availability page.' : null,
              }
            ),
            bloodBanks: banks.slice(0, 15).map((bank) => ({ name: bank.name, phone: bank.phone, available: bank.available, availabilityText: bank.availabilityText, updatedAt: bank.updatedAt, address: bank.address ?? null })),
            groupLabel,
          },
        })
      } catch {
        return NextResponse.json({
          success: true,
          data: result(
            'Blood Bank Stock',
            'The live eRaktKosh lookup did not respond. Open the Blood Availability page and search by district and group.',
            null
          ),
        })
      }
    }

    if (fuzzy(command, ['icu', 'intensive care', 'critical care'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT d."Department",
                COUNT(DISTINCT b."BedId")::int AS total,
                COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NOT NULL THEN b."BedId" END)::int AS occupied
           FROM "bedmaster" b
           JOIN "departmentindoor" d ON d."DepartmentId" = b."DepartmentId" AND d."hospital_id" = $1::integer
           LEFT JOIN "admitionbed" cur ON cur."BedId" = b."BedId" AND cur."Release" = 'N' AND cur."hospital_id" = $1::integer
          WHERE b."BedCh" > 0 AND b."hospital_id" = $1::integer
          GROUP BY d."Department"
          ORDER BY d."Department" ASC`,
        hospitalId
      )
      const icu = rows.filter((row) => /icu|ccu|critical|intensive/i.test(String(row.Department)))
      const source = icu.length ? icu : rows.slice(0, 6)
      const total = source.reduce((sum, row) => sum + Number(row.total ?? 0), 0)
      const occupied = source.reduce((sum, row) => sum + Number(row.occupied ?? 0), 0)
      return NextResponse.json({
        success: true,
        data: result(
          'ICU / Critical Occupancy',
          `${occupied}/${total} critical-care beds occupied. ${total - occupied} available.`,
          {
            title: 'ICU Occupancy',
            columns: ['Department', 'Beds', 'Occupied', 'Vacant', 'Utilization'],
            rows: source.map((row) => [String(row.Department), Number(row.total ?? 0), Number(row.occupied ?? 0), Number(row.total ?? 0) - Number(row.occupied ?? 0), `${total ? Math.round((Number(row.occupied ?? 0) / Number(row.total ?? 1)) * 100) : 0}%`]),
            summary: `${occupied}/${total} critical-care beds occupied.`,
            alerts: total - occupied <= 2 ? 'Critical-care availability is low. Review step-down candidates.' : null,
          }
        ),
      })
    }

    const isOtCommand = /(^|\s)ot(\s|$)/i.test(command) || /operation theatre|theatre/i.test(command)
    const isIcuCommand = /icu|intensive|critical care/i.test(command)

    if (fuzzy(command, ['indoor census', 'ipd census', 'admitted patients', 'inpatients', 'indoor patients', 'ipd patients', 'current admissions'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT a."PatientName" AS patient, a."AdmitionId" AS admission, a."AdmitionDate" AS admitted,
                COALESCE(d."Department", '—') AS department, COALESCE(b."Bed", '—') AS bed,
                COALESCE(dm."Doctor", '—') AS doctor, a."Age" AS age, a."Sex" AS gender,
                (CURRENT_DATE - a."AdmitionDate"::date)::int AS days
           FROM admition a
           LEFT JOIN "departmentindoor" d ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = $1::integer
           LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = $1::integer
           LEFT JOIN doctormaster dm ON dm."DoctorId" = a."UCDoctor1Id"
          WHERE a."hospital_id" = $1::integer AND (a."Discharge" IS NULL OR a."Discharge" <> 'Y')
          ORDER BY a."AdmitionDate" ASC NULLS LAST
          LIMIT 25`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          'IPD Census — Currently Admitted',
          `${rows.length} open admission${rows.length === 1 ? '' : 's'} shown (oldest first).`,
          {
            title: 'Indoor Census',
            columns: ['Patient', 'Admission', 'Since', 'Days', 'Department', 'Bed', 'Doctor'],
            rows: rows.map((row) => [String(row.patient ?? '—'), String(row.admission ?? '—'), row.admitted ? new Date(String(row.admitted)).toLocaleDateString() : '—', Number(row.days ?? 0), String(row.department), String(row.bed), String(row.doctor)]),
            summary: `${rows.length} open admission(s), oldest first.`,
            alerts: rows.some((row) => Number(row.days ?? 0) >= 14) ? 'Some patients have stayed 14+ days — review discharge plans.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['admissions today', 'admitted today', "today's admissions", 'new admissions', 'admissions'])) {
      const admWin = parseWindow(command)
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT a."PatientName" AS patient, a."AdmitionId" AS admission, a."AdmitionTime" AS time,
                COALESCE(d."Department", '—') AS department, COALESCE(b."Bed", '—') AS bed,
                COALESCE(dm."Doctor", '—') AS doctor, a."Age" AS age, a."Sex" AS gender
           FROM admition a
           LEFT JOIN "departmentindoor" d ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = $1::integer
           LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = $1::integer
           LEFT JOIN doctormaster dm ON dm."DoctorId" = a."UCDoctor1Id"
          WHERE a."hospital_id" = $1::integer AND ${admWin.cond('a."AdmitionDate"')}
           ORDER BY a."AdmitionId" DESC
          LIMIT 25`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          `Admissions — ${capLabel(admWin.label)}`,
          `${rows.length} admission${rows.length === 1 ? '' : 's'} recorded ${admWin.label}.`,
          {
            title: `Admissions — ${capLabel(admWin.label)}`,
            columns: ['Patient', 'Admission', 'Time', 'Department', 'Bed', 'Doctor'],
            rows: rows.map((row) => [String(row.patient ?? '—'), String(row.admission ?? '—'), String(row.time ?? '—'), String(row.department), String(row.bed), String(row.doctor)]),
            summary: `${rows.length} admission(s) ${admWin.label}.`,
            alerts: null,
          }
        ),
      })
    }
    if (!isOtCommand && !isIcuCommand && fuzzy(command, ['ward', 'bed occupancy', 'room', 'occupancy'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT d."Department",
                COUNT(DISTINCT b."BedId")::int AS total,
                COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NOT NULL THEN b."BedId" END)::int AS occupied
           FROM "bedmaster" b
           JOIN "departmentindoor" d ON d."DepartmentId" = b."DepartmentId" AND d."hospital_id" = $1::integer
           LEFT JOIN "admitionbed" cur ON cur."BedId" = b."BedId" AND cur."Release" = 'N' AND cur."hospital_id" = $1::integer
          WHERE b."BedCh" > 0 AND b."hospital_id" = $1::integer
          GROUP BY d."Department"
          ORDER BY d."Department" ASC`,
        hospitalId
      )
      const total = rows.reduce((sum, row) => sum + Number(row.total ?? 0), 0)
      const occupied = rows.reduce((sum, row) => sum + Number(row.occupied ?? 0), 0)
      return NextResponse.json({
        success: true,
        data: result(
          'Ward Occupancy',
          `Hospital-wide occupancy is ${total ? Math.round((occupied / total) * 100) : 0}% (${occupied}/${total} beds).`,
          {
            title: 'Ward Occupancy',
            columns: ['Department', 'Beds', 'Occupied', 'Vacant', 'Utilization'],
            rows: rows.map((row) => [String(row.Department), Number(row.total ?? 0), Number(row.occupied ?? 0), Number(row.total ?? 0) - Number(row.occupied ?? 0), `${Number(row.total ?? 0) ? Math.round((Number(row.occupied ?? 0) / Number(row.total ?? 1)) * 100) : 0}%`]),
            summary: `${occupied}/${total} beds occupied hospital-wide.`,
            alerts: total - occupied <= 5 ? 'Only a few beds are available hospital-wide.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['free beds', 'vacant beds', 'available beds', 'bed availability', 'bed status', 'empty beds'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT d."Department" AS department,
                COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NULL THEN b."BedId" END)::int AS vacant,
                COUNT(DISTINCT b."BedId")::int AS total
           FROM "bedmaster" b
           JOIN "departmentindoor" d ON d."DepartmentId" = b."DepartmentId" AND d."hospital_id" = $1::integer
           LEFT JOIN "admitionbed" cur ON cur."BedId" = b."BedId" AND cur."Release" = 'N' AND cur."hospital_id" = $1::integer
          WHERE b."BedCh" > 0 AND b."hospital_id" = $1::integer
          GROUP BY d."Department"
          ORDER BY vacant DESC, d."Department" ASC`,
        hospitalId
      )
      const vacant = rows.reduce((sum, row) => sum + Number(row.vacant ?? 0), 0)
      return NextResponse.json({
        success: true,
        data: result(
          'Free Beds by Ward',
          `${vacant} bed${vacant === 1 ? '' : 's'} currently vacant hospital-wide.`,
          {
            title: 'Vacant Beds',
            columns: ['Department', 'Vacant', 'Total'],
            rows: rows.map((row) => [String(row.department), Number(row.vacant ?? 0), Number(row.total ?? 0)]),
            summary: `${vacant} vacant bed(s).`,
            alerts: vacant <= 5 ? 'Bed availability is critical — review discharges and step-downs.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['ot occupancy', 'operation theatre', 'theatre', 'ot status', 'ot last', 'ot 7 days', 'ot month', 'ot yesterday'])) {
      const otWin = parseWindow(command)
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT o."OtBillNo", COALESCE(a."PatientName", '—') AS patient,
                COALESCE(om."OtMaster", 'OT') AS room, o."OTType",
                COALESCE(o."TotalAmt", 0)::float8 AS amount, o."BillDate"
           FROM "otbill" o
           LEFT JOIN "admition" a ON a."AdmitionId" = o."AdmitionId" AND a."hospital_id" = $1::integer
           LEFT JOIN "otmaster" om ON om."OtMasterId" = o."OTId" AND om."hospital_id" = $1::integer
          WHERE o."hospital_id" = $1::integer AND ${otWin.cond('o."BillDate"')}
           ORDER BY o."BillDate" DESC, o."OtBillNo" DESC
          LIMIT 20`,
        hospitalId
      )
      const capacity = await prisma.$queryRawUnsafe<{ n: number }[]>(
        `SELECT COUNT(*)::int AS n FROM "otmaster" WHERE "hospital_id" = $1::integer AND COALESCE("Active",1)=1`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          `OT Occupancy — ${capLabel(otWin.label)}`,
          `${rows.length} OT procedure${rows.length === 1 ? '' : 's'} recorded ${otWin.label} across ${capacity[0]?.n ?? 0} active OT rooms.`,
          {
            title: `OT Status — ${capLabel(otWin.label)}`,
            columns: ['OT Bill', 'Patient', 'Room', 'Type', 'Amount', 'Time'],
            rows: rows.map((row) => [String(row.OtBillNo ?? '—'), String(row.patient), String(row.room), String(row.OTType ?? '—'), money(row.amount), row.BillDate ? new Date(String(row.BillDate)).toLocaleTimeString() : '—']),
            summary: `${rows.length} procedure(s) ${otWin.label}.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['payment', 'payments', 'payment mode', 'pay mode', 'receipts', 'receipt', 'paid today', 'payment received', 'collections by mode', 'how paid', 'cash received'])) {
      const payWin = parseWindow(command)
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT mode, COUNT(*)::int AS receipts, COALESCE(SUM(amount), 0)::float8 AS amount FROM (
           SELECT COALESCE(NULLIF("paymentMethods", ''), NULLIF("TypeofReceipt"::text, ''), 'Cash') AS mode, "Amount" AS amount
             FROM moneyreceipt01 WHERE "hospital_id" = $1::integer AND ${payWin.cond('"ReceiptDate"')}
           UNION ALL
           SELECT COALESCE(NULLIF("TypeofReceipt"::text, ''), 'Cash') AS mode, "Amount" AS amount
             FROM opdmoneyreceipt WHERE "hospital_id" = $1::integer AND ${payWin.cond('"ReceiptDate"')}
         ) s GROUP BY 1 ORDER BY amount DESC`,
        hospitalId
      )
      const total = rows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0)
      const count = rows.reduce((sum, row) => sum + Number(row.receipts ?? 0), 0)
      return NextResponse.json({
        success: true,
        data: result(
          `Payments by Mode — ${capLabel(payWin.label)}`,
          `${money(total)} collected ${payWin.label} across ${count} receipt${count === 1 ? '' : 's'}.`,
          {
            title: `Payments — ${capLabel(payWin.label)}`,
            columns: ['Mode', 'Receipts', 'Amount'],
            rows: rows.map((row) => [String(row.mode ?? '—'), Number(row.receipts ?? 0), money(row.amount)]),
            chart: toChart('Payments by mode', rows, 'mode', 'amount'),
            summary: `Total: ${money(total)}.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['compare revenue', 'last month', 'monthly compare', 'revenue compare'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT date_trunc('month', "ReceiptDate") AS month,
                COALESCE(SUM("Amount"),0)::float8 AS amount,
                COUNT(*)::int AS receipts
           FROM "moneyreceipt01"
          WHERE "hospital_id" = $1::integer
            AND "ReceiptDate" >= date_trunc('month', CURRENT_DATE) - INTERVAL '1 month'
          GROUP BY 1
          ORDER BY 1 ASC`,
        hospitalId
      )
      const current = rows[rows.length - 1]
      const previous = rows[rows.length - 2]
      const currentAmount = Number(current?.amount ?? 0)
      const previousAmount = Number(previous?.amount ?? 0)
      const change = previousAmount ? ((currentAmount - previousAmount) / previousAmount) * 100 : 0
      return NextResponse.json({
        success: true,
        data: result(
          'Revenue Comparison',
          `Current month collections are ${money(currentAmount)} versus ${money(previousAmount)} last month (${change >= 0 ? '+' : ''}${change.toFixed(1)}%).`,
          {
            title: 'Revenue — This Month vs Last Month',
            columns: ['Period', 'Revenue', 'Receipts'],
            rows: rows.map((row) => [new Date(String(row.month)).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }), money(row.amount), Number(row.receipts ?? 0)]),
            summary: `Change: ${change >= 0 ? '+' : ''}${change.toFixed(1)}%.`,
            alerts: change < -5 ? 'Collections are down more than 5% versus last month.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['revenue', 'income', 'earning', 'money', 'collection', 'today revenue'])) {
      const revWin = parseWindow(command)
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT COALESCE(NULLIF("MRType",''),'General') AS category,
                COALESCE(SUM("Amount"),0)::float8 AS amount,
                COUNT(*)::int AS receipts
           FROM "moneyreceipt01"
          WHERE "hospital_id" = $1::integer AND ${revWin.cond('"ReceiptDate"')}
           GROUP BY 1
          ORDER BY amount DESC`,
        hospitalId
      )
      const total = rows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0)
      const receipts = rows.reduce((sum, row) => sum + Number(row.receipts ?? 0), 0)
      return NextResponse.json({
        success: true,
        data: result(
          `Revenue — ${capLabel(revWin.label)}`,
          `Collections ${revWin.label} are ${money(total)} across ${receipts} receipts.`,
          {
            title: `Collections — ${capLabel(revWin.label)}`,
            columns: ['Category', 'Amount', 'Receipts'],
            rows: rows.map((row) => [String(row.category), money(row.amount), Number(row.receipts ?? 0)]),
            chart: toChart('Collections by category', rows, 'category', 'amount'),
            summary: `Total: ${money(total)} · ${receipts} receipts.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['low stock', 'stock', 'inventory', 'medicines', 'medicine stock', 'out of stock'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT i."Item",
                COALESCE(i."ReOrLebel",0)::float8 AS reorder,
                COALESCE(SUM(m."Qty"),0)::float8 AS stock
           FROM "itemmst" i
           LEFT JOIN "medstock" m ON m."ItemId" = i."ItemId" AND m."hospital_id" = $1::integer
          WHERE i."hospital_id" = $1::integer AND COALESCE(i."ReOrLebel",0) > 0
          GROUP BY i."ItemId", i."Item", i."ReOrLebel"
         HAVING COALESCE(SUM(m."Qty"),0) <= COALESCE(i."ReOrLebel",0)
          ORDER BY stock ASC
          LIMIT 15`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          'Low Stock Medicines',
          `${rows.length} item${rows.length === 1 ? '' : 's'} at or below reorder level.`,
          {
            title: 'Low Stock',
            columns: ['Item', 'Stock', 'Reorder', 'Status'],
            rows: rows.map((row) => [String(row.Item), Number(row.stock ?? 0), Number(row.reorder ?? 0), Number(row.stock ?? 0) <= 0 ? 'Critical' : 'Low']),
            summary: `${rows.length} low-stock item(s).`,
            alerts: rows.some((row) => Number(row.stock ?? 0) <= 0) ? 'Some items are out of stock.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['opd queue', 'today opd', 'opd visits', 'opd patients', 'outdoor patients', 'opd list', 'opd today', 'outdoor queue', 'opd last', 'opd 7 days', 'opd month', 'opd yesterday'])) {
      const opdWin = parseWindow(command)
      const [today, list] = await Promise.all([
        prisma.$queryRawUnsafe<{ n: number }[]>(
          `SELECT COUNT(*)::int AS n FROM patientvisit WHERE "hospital_id" = $1::integer AND ${opdWin.cond('"PVisitDate"')}`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT pv."PVisitDate" AS date, pv."vTime" AS time, pv."Rate" AS rate,
                  COALESCE(pr."PatientName", '—') AS patient, COALESCE(pr."PhoneNo", '—') AS phone,
                  COALESCE(sp."Speciality", '—') AS speciality, COALESCE(dm."Doctor", '—') AS doctor,
                  COALESCE(vt."VisitType", '—') AS visit_type
             FROM patientvisit pv
             LEFT JOIN patientregistration pr ON pr."RegistrationId" = pv."RegistrationId" AND pr."hospital_id" = $1::integer
             LEFT JOIN speciality sp ON sp."SpecialityId" = pv."SpecialityId"
             LEFT JOIN doctormaster dm ON dm."DoctorId" = pv."DoctorId"
             LEFT JOIN visittype vt ON vt."VisitTypeId" = pv."VisitTypeId"
             WHERE pv."hospital_id" = $1::integer AND ${opdWin.cond('pv."PVisitDate"')}
            ORDER BY pv."PVisitDate" DESC, pv."PVisitId" DESC
            LIMIT 25`,
          hospitalId
        ),
      ])
      return NextResponse.json({
        success: true,
        data: result(
          `OPD Queue — ${capLabel(opdWin.label)}`,
          `${Number(today[0]?.n ?? 0)} OPD visit${Number(today[0]?.n ?? 0) === 1 ? '' : 's'} recorded ${opdWin.label}.`,
          {
            title: `OPD Queue — ${capLabel(opdWin.label)}`,
            columns: ['Time', 'Patient', 'Phone', 'Speciality', 'Doctor', 'Type', 'Fee'],
            rows: list.map((row) => [String(row.time ?? '—'), String(row.patient), String(row.phone), String(row.speciality), String(row.doctor), String(row.visit_type), money(row.rate)]),
            summary: `${Number(today[0]?.n ?? 0)} visit(s) ${opdWin.label}.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['pending admission', 'pending admissions', 'admission', 'waiting patient', 'new patient'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT "BookingNo", "PatientName", "PhoneNo", "BookingFor", COALESCE("Amount",0)::float8 AS amount
           FROM "ipdbooking"
          WHERE "hospital_id" = $1::integer
            AND ("AdmitionId" IS NULL OR "AdmitionId" = '')
          ORDER BY "BookingFor" DESC NULLS LAST, "BookingDate" DESC NULLS LAST
          LIMIT 15`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          'Pending Admissions',
          `${rows.length} IPD booking${rows.length === 1 ? '' : 's'} waiting for admission.`,
          {
            title: 'Pending IPD Bookings',
            columns: ['Booking', 'Patient', 'Phone', 'Booking For', 'Amount'],
            rows: rows.map((row) => [String(row.BookingNo ?? '—'), String(row.PatientName ?? '—'), String(row.PhoneNo ?? '—'), row.BookingFor ? new Date(String(row.BookingFor)).toLocaleDateString() : '—', money(row.amount)]),
            summary: `${rows.length} pending booking(s).`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['surgery', 'operation', 'surgery schedule'])) {
      const surgWin = parseWindow(command)
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT o."OtBillNo", COALESCE(a."PatientName",'—') AS patient,
                COALESCE(om."OtMaster",'OT') AS room, o."OTType",
                COALESCE(o."TotalAmt",0)::float8 AS amount, o."BillDate"
           FROM "otbill" o
           LEFT JOIN "admition" a ON a."AdmitionId" = o."AdmitionId" AND a."hospital_id" = $1::integer
           LEFT JOIN "otmaster" om ON om."OtMasterId" = o."OTId" AND om."hospital_id" = $1::integer
          WHERE o."hospital_id" = $1::integer AND ${surgWin.cond('o."BillDate"')}
           ORDER BY o."BillDate" DESC
           LIMIT 20`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          `Surgery Schedule — ${capLabel(surgWin.label)}`,
          `${rows.length} OT procedure${rows.length === 1 ? '' : 's'} recorded ${surgWin.label}.`,
          {
            title: `OT Procedures — ${capLabel(surgWin.label)}`,
            columns: ['Bill', 'Patient', 'Room', 'Type', 'Amount'],
            rows: rows.map((row) => [String(row.OtBillNo ?? '—'), String(row.patient), String(row.room), String(row.OTType ?? '—'), money(row.amount)]),
            summary: `${rows.length} procedure(s) ${surgWin.label}.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['discharge list', 'discharged patient', 'discharge'])) {
      const disWin = parseWindow(command)
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT d."DisCerNo", COALESCE(a."PatientName",'—') AS patient,
                COALESCE(dep."Department",'—') AS department, d."DisCerDate", d."DiscType"
           FROM "discert" d
           LEFT JOIN "admition" a ON a."AdmitionId" = d."AdmitionId" AND a."hospital_id" = $1::integer
           LEFT JOIN "departmentindoor" dep ON dep."DepartmentId" = a."DepartmentId" AND dep."hospital_id" = $1::integer
          WHERE d."hospital_id" = $1::integer AND ${disWin.cond('d."DisCerDate"')}
          ORDER BY d."DisCerDate" DESC
          LIMIT 20`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          `Discharge List — ${capLabel(disWin.label)}`,
          `${rows.length} discharge${rows.length === 1 ? '' : 's'} recorded ${disWin.label}.`,
          {
            title: `Discharges — ${capLabel(disWin.label)}`,
            columns: ['Certificate', 'Patient', 'Department', 'Date', 'Type'],
            rows: rows.map((row) => [String(row.DisCerNo ?? '—'), String(row.patient), String(row.department), row.DisCerDate ? new Date(String(row.DisCerDate)).toLocaleDateString() : '—', String(row.DiscType ?? '—')]),
            summary: `${rows.length} discharge(s) ${disWin.label}.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['unpaid', 'bill', 'pending bill', 'overdue'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT f."BillNo", COALESCE(a."PatientName",'—') AS patient,
                COALESCE(f."BillAmt",0)::float8 AS bill,
                COALESCE(f."ReciptAmt",0)::float8 AS paid,
                (COALESCE(f."BillAmt",0) - COALESCE(f."ReciptAmt",0))::float8 AS balance,
                f."BillDate"
           FROM "finalbill" f
           LEFT JOIN "admition" a ON a."AdmitionId" = f."ReffId" AND a."hospital_id" = $1::integer
          WHERE f."hospital_id" = $1::integer
            AND COALESCE(f."BillAmt",0) > COALESCE(f."ReciptAmt",0)
          ORDER BY balance DESC
          LIMIT 15`,
        hospitalId
      )
      const total = rows.reduce((sum, row) => sum + Number(row.balance ?? 0), 0)
      return NextResponse.json({
        success: true,
        data: result(
          'Unpaid Bills',
          `${rows.length} unpaid final bill${rows.length === 1 ? '' : 's'} totalling ${money(total)}.`,
          {
            title: 'Unpaid Final Bills',
            columns: ['Bill', 'Patient', 'Bill Amount', 'Paid', 'Balance', 'Date'],
            rows: rows.map((row) => [String(row.BillNo ?? '—'), String(row.patient), money(row.bill), money(row.paid), money(row.balance), row.BillDate ? new Date(String(row.BillDate)).toLocaleDateString() : '—']),
            summary: `Total outstanding: ${money(total)}.`,
            alerts: rows.length ? 'Follow up the highest-balance accounts.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['hospital overview', 'live overview', 'today overview', 'daily summary', 'hospital summary', 'command center', 'at a glance', 'hospital status', 'overall status', 'overview'])) {
      const ovWin = parseWindow(command)
      const [opd, ipd, lab, beds, dues] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(*)::int AS n, COALESCE(SUM("FinalRecAmt"),0)::float8 AS amt FROM patientvisit WHERE "hospital_id" = $1::integer AND ${ovWin.cond('"PVisitDate"')}`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(*)::int AS n FROM admition WHERE "hospital_id" = $1::integer AND ${ovWin.cond('"AdmitionDate"')}`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(*)::int AS n FROM case01 WHERE "hospital_id" = $1::integer AND ${ovWin.cond('"CaseDate"')}`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(DISTINCT b."BedId")::int AS total,
                  COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NOT NULL THEN b."BedId" END)::int AS occupied
             FROM "bedmaster" b
             LEFT JOIN "admitionbed" cur ON cur."BedId" = b."BedId" AND cur."Release" = 'N' AND cur."hospital_id" = $1::integer
            WHERE b."BedCh" > 0 AND b."hospital_id" = $1::integer`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(*)::int AS n, COALESCE(SUM(COALESCE("BillAmt",0) - COALESCE("ReciptAmt",0)),0)::float8 AS amt
             FROM "finalbill" WHERE "hospital_id" = $1::integer AND COALESCE("BillAmt",0) > COALESCE("ReciptAmt",0)`,
          hospitalId
        ),
      ])
      const bedTotal = Number(beds[0]?.total ?? 0)
      const bedOcc = Number(beds[0]?.occupied ?? 0)
      return NextResponse.json({
        success: true,
        data: result(
          `Live Hospital Overview — ${capLabel(ovWin.label)}`,
          `${Number(opd[0]?.n ?? 0)} OPD visits (${money(opd[0]?.amt)}), ${Number(ipd[0]?.n ?? 0)} admissions, ${Number(lab[0]?.n ?? 0)} lab cases ${ovWin.label}. Beds ${bedOcc}/${bedTotal} occupied. Same numbers as the home command center.`,
          {
            title: `Hospital at a Glance — ${capLabel(ovWin.label)}`,
            columns: ['Metric', 'Today', 'Detail'],
            rows: [
              ['OPD visits', Number(opd[0]?.n ?? 0), `Collection ${money(opd[0]?.amt)}`],
              ['Admissions (IPD)', Number(ipd[0]?.n ?? 0), 'See IPD dashboard'],
              ['Lab cases', Number(lab[0]?.n ?? 0), 'See laboratory query'],
              ['Bed occupancy', `${bedOcc}/${bedTotal}`, `${bedTotal ? Math.round((bedOcc / bedTotal) * 100) : 0}% occupied`],
              ['Unpaid bills', Number(dues[0]?.n ?? 0), `Outstanding ${money(dues[0]?.amt)}`],
            ],
            chart: {
              title: 'At a glance',
              labels: ['OPD visits', 'Admissions', 'Lab cases', 'Beds occupied'],
              values: [Number(opd[0]?.n ?? 0), Number(ipd[0]?.n ?? 0), Number(lab[0]?.n ?? 0), bedOcc],
            },
            summary: `Mirrors the / home command center (${ovWin.label}).`,
            alerts: bedTotal - bedOcc <= 5 && bedTotal > 0 ? 'Beds are nearly full — review discharges.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['opd dashboard', 'opd summary', 'opd collection', 'opd performance', 'opd report', 'outdoor summary'])) {
      const odWin = parseWindow(command)
      const [totals, specs, docs] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(*)::int AS n, COALESCE(SUM("FinalRecAmt"),0)::float8 AS amt FROM patientvisit WHERE "hospital_id" = $1::integer AND ${odWin.cond('"PVisitDate"')}`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COALESCE(sp."Speciality",'—') AS speciality, COUNT(*)::int AS n
             FROM patientvisit pv LEFT JOIN speciality sp ON sp."SpecialityId" = pv."SpecialityId"
            WHERE pv."hospital_id" = $1::integer AND ${odWin.cond('pv."PVisitDate"')}
            GROUP BY 1 ORDER BY n DESC LIMIT 5`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COALESCE(dm."Doctor",'—') AS doctor, COUNT(*)::int AS n
             FROM patientvisit pv LEFT JOIN doctormaster dm ON dm."DoctorId" = pv."DoctorId"
            WHERE pv."hospital_id" = $1::integer AND ${odWin.cond('pv."PVisitDate"')}
            GROUP BY 1 ORDER BY n DESC LIMIT 5`,
          hospitalId
        ),
      ])
      return NextResponse.json({
        success: true,
        data: result(
          `OPD Dashboard — ${capLabel(odWin.label)}`,
          `${Number(totals[0]?.n ?? 0)} visits, ${money(totals[0]?.amt)} collected ${odWin.label}. Full trends on /OpdDashboard.`,
          {
            title: `OPD Summary — ${capLabel(odWin.label)}`,
            columns: ['Section', 'Name', 'Visits'],
            rows: [
              ['Total', 'All specialities', Number(totals[0]?.n ?? 0)],
              ...specs.map((r) => ['Speciality', String(r.speciality), Number(r.n ?? 0)] as (string | number)[]),
              ...docs.map((r) => ['Doctor traffic', String(r.doctor), Number(r.n ?? 0)] as (string | number)[]),
            ],
            chart: toChart('Visits by speciality', specs, 'speciality', 'n'),
            summary: `Collection ${odWin.label}: ${money(totals[0]?.amt)}.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['ipd dashboard', 'ipd summary', 'admission summary', 'inpatient summary', 'insured patients', 'indoor summary'])) {
      const idWin = parseWindow(command)
      const [stats, depts, areas] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE "OPD" = 'Y')::int AS from_opd,
                  COUNT(*) FILTER (WHERE "Company" = 'Y')::int AS insured,
                  COUNT(*) FILTER (WHERE "Sex" = 'F')::int AS female,
                  COUNT(*) FILTER (WHERE "Sex" = 'M')::int AS male
             FROM admition WHERE "hospital_id" = $1::integer AND ${idWin.cond('"AdmitionDate"')}`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT d."Department" AS department, COUNT(*)::int AS n
             FROM admition a INNER JOIN departmentindoor d ON a."DepartmentId" = d."DepartmentId" AND d."hospital_id" = $1::integer
            WHERE a."hospital_id" = $1::integer AND ${idWin.cond('a."AdmitionDate"')}
            GROUP BY 1 ORDER BY n DESC LIMIT 5`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT ar."Area" AS area, COUNT(*)::int AS n
             FROM admition ad JOIN area ar ON ad."AreaId" = ar."AreaId"
            WHERE ad."hospital_id" = $1::integer AND ${idWin.cond('ad."AdmitionDate"')}
            GROUP BY 1 ORDER BY n DESC LIMIT 5`,
          hospitalId
        ),
      ])
      const s = stats[0] ?? {}
      return NextResponse.json({
        success: true,
        data: result(
          `IPD Dashboard — ${capLabel(idWin.label)}`,
          `${Number(s.total ?? 0)} admissions ${idWin.label} (${Number(s.from_opd ?? 0)} from OPD, ${Number(s.insured ?? 0)} insured, ${Number(s.female ?? 0)}F/${Number(s.male ?? 0)}M). Detail on /IpdDashboard.`,
          {
            title: 'IPD Summary — Today',
            columns: ['Section', 'Name', 'Count'],
            rows: [
              ['Total', 'Admissions', Number(s.total ?? 0)],
              ['Source', 'From OPD', Number(s.from_opd ?? 0)],
              ['Cover', 'Insured', Number(s.insured ?? 0)],
              ...depts.map((r) => ['Department', String(r.department), Number(r.n ?? 0)] as (string | number)[]),
              ...areas.map((r) => ['Area', String(r.area), Number(r.n ?? 0)] as (string | number)[]),
            ],
            chart: toChart('Admissions by department', depts, 'department', 'n'),
            summary: `${Number(s.total ?? 0)} admission(s) ${idWin.label}.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['laboratory query', 'lab query', 'lab cases', 'lab summary', 'test status', 'case status', 'lab register', 'laboratory'])) {
      const lqWin = parseWindow(command)
      const [counts, tests, recent] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(DISTINCT c."CaseId")::int AS cases,
                  COUNT(*) FILTER (WHERE cdt."CancelTast" = '2')::int AS pending,
                  COUNT(*) FILTER (WHERE cdt."ReportDate" IS NOT NULL)::int AS reported
             FROM case01 c LEFT JOIN casedtl01 cdt ON cdt."CaseId" = c."CaseId"
            WHERE c."hospital_id" = $1::integer AND ${lqWin.cond('c."CaseDate"')}`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COALESCE(t."Test", cdt."TestId") AS test_name, COUNT(*)::int AS n
             FROM casedtl01 cdt JOIN case01 c ON c."CaseId" = cdt."CaseId"
             LEFT JOIN test t ON t."TestId"::text = cdt."TestId"
            WHERE c."hospital_id" = $1::integer AND ${lqWin.cond('c."CaseDate"')}
            GROUP BY 1 ORDER BY n DESC LIMIT 8`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT c."CaseNo" AS case_no, c."PatientName" AS patient, c."CaseDate" AS date,
                  COUNT(cdt."CaseId")::int AS tests
             FROM case01 c LEFT JOIN casedtl01 cdt ON cdt."CaseId" = c."CaseId"
            WHERE c."hospital_id" = $1::integer AND ${lqWin.cond('c."CaseDate"')}
            GROUP BY c."CaseId", c."CaseNo", c."PatientName", c."CaseDate"
            ORDER BY c."CaseDate" DESC NULLS LAST LIMIT 10`,
          hospitalId
        ),
      ])
      const c = counts[0] ?? {}
      return NextResponse.json({
        success: true,
        data: result(
          `Laboratory Query — ${capLabel(lqWin.label)}`,
          `${Number(c.cases ?? 0)} lab cases ${lqWin.label}: ${Number(c.reported ?? 0)} reported, ${Number(c.pending ?? 0)} pending lines. Search any case on /LaboratoryQuery.`,
          {
            title: `Lab Summary — ${capLabel(lqWin.label)}`,
            columns: ['Section', 'Name', 'Count'],
            rows: [
              ['Total', 'Cases today', Number(c.cases ?? 0)],
              ...tests.map((r) => ['Top test', String(r.test_name), Number(r.n ?? 0)] as (string | number)[]),
              ...recent.map((r) => ['Recent case', `${String(r.case_no ?? '—')} · ${String(r.patient ?? '—')}`, Number(r.tests ?? 0)] as (string | number)[]),
            ],
            chart: toChart('Top tests', tests, 'test_name', 'n'),
            summary: `${Number(c.pending ?? 0)} pending test line(s) ${lqWin.label}.`,
            alerts: Number(c.pending ?? 0) > 10 ? 'Lab reporting backlog is building — check with the lab.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['lab report', 'test report', 'case report', 'pending report', 'report status', 'lab result', 'test result', 'reported test', 'blood test', 'blood report', 'lab backlog'])) {
      const repWin = labWindow(command, 30)
      const [counts, pending] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(*) FILTER (WHERE cdt."CancelTast" = '2')::int AS pending,
                  COUNT(*) FILTER (WHERE cdt."CancelTast" IN ('1', 'Y'))::int AS cancelled,
                  COUNT(*) FILTER (WHERE cdt."ReportDate" IS NOT NULL)::int AS reported,
                  COUNT(*)::int AS total
             FROM casedtl01 cdt
             JOIN case01 c ON c."CaseId" = cdt."CaseId"
            WHERE c."hospital_id" = $1::integer AND c."CaseDate" >= CURRENT_DATE - INTERVAL '${repWin.interval}'`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT c."CaseNo" AS case_no, COALESCE(t."Test", cdt."TestId") AS test_name,
                  c."CaseDate" AS ordered, c."PatientName" AS patient
             FROM casedtl01 cdt
             JOIN case01 c ON c."CaseId" = cdt."CaseId"
             LEFT JOIN test t ON t."TestId"::text = cdt."TestId"
            WHERE c."hospital_id" = $1::integer AND cdt."CancelTast" = '2'
             AND c."CaseDate" >= CURRENT_DATE - INTERVAL '${repWin.interval}'
            ORDER BY c."CaseDate" DESC NULLS LAST
            LIMIT 20`,
          hospitalId
        ),
      ])
      const c = counts[0] ?? {}
      return NextResponse.json({
        success: true,
        data: result(
          `Lab Reports Pipeline — ${capLabel(repWin.label)}`,
          `${Number(c.pending ?? 0)} pending, ${Number(c.reported ?? 0)} reported, ${Number(c.cancelled ?? 0)} cancelled (${repWin.label}).`,
          {
            title: `Pending Lab Reports — ${capLabel(repWin.label)}`,
            columns: ['Case', 'Test', 'Ordered', 'Patient'],
            rows: pending.map((row) => [String(row.case_no ?? '—'), String(row.test_name), row.ordered ? new Date(String(row.ordered)).toLocaleDateString() : '—', String(row.patient ?? '—')]),
            chart: {
              title: 'Pipeline',
              labels: ['Pending', 'Reported', 'Cancelled'],
              values: [Number(c.pending ?? 0), Number(c.reported ?? 0), Number(c.cancelled ?? 0)],
            },
            summary: `${Number(c.pending ?? 0)} pending · ${Number(c.reported ?? 0)} reported · ${Number(c.cancelled ?? 0)} cancelled (${repWin.label}).`,
            alerts: Number(c.pending ?? 0) > 20 ? 'Report backlog is high — check with the lab.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['lab test', 'lab today', 'tests', 'diagnostic'])) {
      const dgWin = parseWindow(command)
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT b."name", COALESCE(t."Test", CONCAT('Test #', b."test_id")) AS test_name,
                b."status", b."booking_date"
           FROM "diagnostic_bookings" b
           LEFT JOIN "test" t ON t."TestId" = b."test_id"
          WHERE b."hospital_id" = $1::integer
            AND ${dgWin.cond('b."booking_date"')}
          ORDER BY b."booking_date" DESC
          LIMIT 25`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          `Lab Tests — ${capLabel(dgWin.label)}`,
          `${rows.length} diagnostic booking${rows.length === 1 ? '' : 's'} recorded ${dgWin.label}.`,
          {
            title: `Diagnostic Bookings — ${capLabel(dgWin.label)}`,
            columns: ['Patient', 'Test', 'Status', 'Booking Date'],
            rows: rows.map((row) => [String(row.name ?? '—'), String(row.test_name), String(row.status ?? 'pending'), row.booking_date ? new Date(String(row.booking_date)).toLocaleString() : '—']),
            summary: `${rows.length} booking(s) ${dgWin.label}.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['ambulance', 'pickup', 'emergency pickup', 'ambulance trip', 'ambulance status'])) {
      const [counts, rows] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COUNT(*) FILTER (WHERE COALESCE("status", 'pending') = 'pending')::int AS pending,
                  COUNT(*) FILTER (WHERE "createdAt" >= CURRENT_DATE)::int AS today,
                  COUNT(*)::int AS total
             FROM appointment_booking_app_ambulance_pickup`,
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT p."name", p."phone_number" AS phone, p."pickup_area", p."destination_area",
                  p."status", COALESCE(a."name", '—') AS ambulance, COALESCE(p."driver_name", '—') AS driver,
                  p."fare_amount" AS fare, p."createdAt" AS created
             FROM appointment_booking_app_ambulance_pickup p
             LEFT JOIN appointment_booking_app_ambulance a ON a."id" = p."ambulance_id"
            ORDER BY p."id" DESC LIMIT 15`,
        ),
      ])
      const c = counts[0] ?? {}
      return NextResponse.json({
        success: true,
        data: result(
          'Ambulance Trips',
          `${Number(c.pending ?? 0)} pending, ${Number(c.today ?? 0)} requested today (${Number(c.total ?? 0)} all time).`,
          {
            title: 'Ambulance Pickups — Latest',
            columns: ['Caller', 'Phone', 'Pickup', 'Drop', 'Status', 'Ambulance', 'Driver', 'Fare'],
            rows: rows.map((row) => [String(row.name ?? '—'), String(row.phone ?? '—'), String(row.pickup_area ?? '—'), String(row.destination_area ?? '—'), String(row.status ?? 'pending'), String(row.ambulance), String(row.driver), row.fare == null ? '—' : money(row.fare)]),
            summary: `${Number(c.pending ?? 0)} pending pickup(s).`,
            alerts: Number(c.pending ?? 0) > 0 ? 'Dispatch the pending pickups from the Ambulance list.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['appointment today', 'booked appointment', 'opd appointment', 'clinic appointment', 'appointments today', 'appointment list'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT a."date", a."time", a."appointment_type" AS type, a."status",
                COALESCE(p."fullName", 'Walk-in') AS patient, COALESCE(p."mobileNo", '—') AS phone,
                COALESCE(dm."Doctor", '—') AS doctor
           FROM appointment_booking_app_appointments a
           LEFT JOIN appointment_booking_app_patient p ON p."id" = a."patient_id"
           LEFT JOIN doctormaster dm ON dm."DoctorId" = a."doctor_id"
          WHERE a."date" >= CURRENT_DATE
          ORDER BY a."date" ASC, a."id" ASC
          LIMIT 25`,
      )
      void hospitalId
      return NextResponse.json({
        success: true,
        data: result(
          'Appointments — Upcoming',
          `${rows.length} upcoming appointment${rows.length === 1 ? '' : 's'} on the books.`,
          {
            title: 'Booked Appointments',
            columns: ['Date', 'Time', 'Patient', 'Phone', 'Doctor', 'Type', 'Status'],
            rows: rows.map((row) => [row.date ? new Date(String(row.date)).toLocaleDateString() : '—', String(row.time ?? '—'), String(row.patient), String(row.phone), String(row.doctor), String(row.type ?? '—'), String(row.status ?? 'pending')]),
            summary: `${rows.length} upcoming appointment(s).`,
            alerts: rows.some((row) => String(row.status ?? '').toLowerCase() === 'pending') ? 'Some appointments are still pending confirmation.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['nursing booking', 'home care', 'nurse booking', 'nursing package', 'nursing request'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT b."id", COALESCE(p."package_name", '—') AS package, b."patient_name" AS patient,
                b."phone_number" AS phone, b."start_date" AS from, b."end_date" AS till, b."status"
           FROM appointment_booking_app_nursing_bookings b
           LEFT JOIN appointment_booking_app_nursing_packages p ON p."id" = b."nursing_package_id"
          ORDER BY b."id" DESC LIMIT 15`,
      )
      const pending = rows.filter((row) => String(row.status ?? '').toLowerCase() === 'pending').length
      return NextResponse.json({
        success: true,
        data: result(
          'Nursing Bookings',
          `${rows.length} recent booking${rows.length === 1 ? '' : 's'}, ${pending} pending confirmation.`,
          {
            title: 'Nursing / Home Care — Latest',
            columns: ['Package', 'Patient', 'Phone', 'From', 'To', 'Status'],
            rows: rows.map((row) => [String(row.package), String(row.patient ?? '—'), String(row.phone ?? '—'), row.from ? new Date(String(row.from)).toLocaleDateString() : '—', row.till ? new Date(String(row.till)).toLocaleDateString() : '—', String(row.status ?? 'pending')]),
            summary: `${pending} pending booking(s).`,
            alerts: pending > 0 ? 'Confirm pending nursing bookings from the nursing list.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['booking dashboard', 'booking status', 'booking summary', 'booking app', 'online booking'])) {
      const [appt, nursing, pkg] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COALESCE("status",'pending') AS status, COUNT(*)::int AS n FROM appointment_booking_app_appointments GROUP BY 1 ORDER BY n DESC`,
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COALESCE("status",'pending') AS status, COUNT(*)::int AS n FROM appointment_booking_app_nursing_bookings GROUP BY 1 ORDER BY n DESC`,
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT COALESCE("paymentStatus",'pending') AS status, COUNT(*)::int AS n, COALESCE(SUM("purchaseAmount"),0)::float8 AS amount FROM appointment_booking_app_package_purchases GROUP BY 1 ORDER BY n DESC`,
        ),
      ])
      const total = (rows: AnyRow[]) => rows.reduce((s, r) => s + Number(r.n ?? 0), 0)
      return NextResponse.json({
        success: true,
        data: result(
          'Booking Dashboard — Status Buckets',
          `Appointments: ${total(appt)} total. Nursing: ${total(nursing)} total. Packages: ${total(pkg)} total. Matches the /booking-dashboard cockpit.`,
          {
            title: 'Booking App — Summary',
            columns: ['Service', 'Status', 'Count', 'Amount'],
            rows: [
              ...appt.map((r) => ['Appointments', String(r.status), Number(r.n ?? 0), '—' as string | number]),
              ...nursing.map((r) => ['Nursing', String(r.status), Number(r.n ?? 0), '—' as string | number]),
              ...pkg.map((r) => ['Packages', String(r.status), Number(r.n ?? 0), money(r.amount)]),
            ],
            summary: 'Open /booking-dashboard to confirm or cancel pending items. This voice view is read-only.',
            alerts: [...appt, ...nursing].some((r) => String(r.status).toLowerCase() === 'pending' && Number(r.n ?? 0) > 0) ? 'Pending bookings need confirmation on the Booking Dashboard.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['doctor list', 'doctor roster', 'doctors', 'doctor on duty', 'specialist', 'speciality doctors', 'find doctor', 'doctor directory'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT dm."Doctor", COALESCE(sp."Speciality",'—') AS speciality, dm."Qualification",
                dm."Phone", COALESCE(dm."Status",'off') AS status,
                COALESCE(dm."OPDYN",'N') AS opd, COALESCE(dm."IndoorYN",'N') AS ipd
           FROM doctormaster dm
           LEFT JOIN speciality sp ON sp."SpecialityId" = dm."SpecialityId"
          WHERE dm."hospital_id" = $1::integer
          ORDER BY dm."Doctor" ASC
          LIMIT 25`,
        hospitalId
      )
      const active = rows.filter((r) => String(r.status).toLowerCase() === 'on').length
      return NextResponse.json({
        success: true,
        data: result(
          'Doctors — Roster',
          `${rows.length} doctor(s) shown (${active} marked on). Full list lives on /doctor.`,
          {
            title: 'Doctor Roster',
            columns: ['Doctor', 'Speciality', 'Qualification', 'Phone', 'Status', 'OPD/IPD'],
            rows: rows.map((r) => [String(r.Doctor ?? '—'), String(r.speciality), String(r.Qualification ?? '—'), String(r.Phone ?? '—'), String(r.status), `${String(r.opd)}/${String(r.ipd)}`]),
            summary: `${active}/${rows.length} shown as on-duty.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['doctor wise', 'doctor-wise', 'doctor appointment', 'appointments by doctor', 'opd appointment', 'clinic appointment', 'hospital appointment'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT a."date", a."time", COALESCE(a."status",'pending') AS status,
                COALESCE(p."fullName",'Walk-in') AS patient, COALESCE(p."mobileNo",'—') AS phone,
                COALESCE(dm."Doctor",'—') AS doctor, a."appointment_type" AS type
           FROM appointment_booking_app_appointments a
           LEFT JOIN appointment_booking_app_patient p ON p."id" = a."patient_id"
           LEFT JOIN doctormaster dm ON dm."DoctorId" = a."doctor_id"
          WHERE (dm."hospital_id" = $1::integer OR dm."DoctorId" IS NULL)
            AND a."date" >= CURRENT_DATE - INTERVAL '1 day'
          ORDER BY a."date" ASC, a."id" ASC
          LIMIT 25`,
        hospitalId
      )
      const pending = rows.filter((r) => String(r.status).toLowerCase() === 'pending').length
      return NextResponse.json({
        success: true,
        data: result(
          'Doctor-wise Appointments',
          `${rows.length} appointment(s) around today, ${pending} pending. Manage on /doctor-wise-appointments.`,
          {
            title: 'Appointments by Doctor',
            columns: ['Date', 'Time', 'Doctor', 'Patient', 'Phone', 'Type', 'Status'],
            rows: rows.map((r) => [r.date ? new Date(String(r.date)).toLocaleDateString() : '—', String(r.time ?? '—'), String(r.doctor), String(r.patient), String(r.phone), String(r.type ?? '—'), String(r.status)]),
            summary: `${pending} pending confirmation(s).`,
            alerts: pending > 0 ? 'Confirm pending appointments on the Doctor-wise Appointments page.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['registration list', 'patient registration', 'registered patient', 'new registration', 'find patient', 'search patient', 'patient list'])) {
      const q = command.replace(/(find|search|show|list|today|new|patient|patients|registration|registrations|list|for|me|the|please)/gi, ' ').trim()
      if (q.length >= 2 && /[a-z0-9]{2,}/i.test(q)) {
        const like = `%${q.replace(/[%_]/g, '')}%`
        const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT "RegistrationId", "PatientName", "PhoneNo", "Age", "Sex", "RegistrationDate"
             FROM patientregistration
            WHERE "hospital_id" = $1::integer
              AND ("PatientName" ILIKE $2 OR "PhoneNo" ILIKE $2 OR "RegistrationId" ILIKE $2)
            ORDER BY "RegistrationDate" DESC NULLS LAST
            LIMIT 15`,
          hospitalId, like
        )
        if (rows.length === 1) {
          const one = rows[0]
          const regId = String(one.RegistrationId ?? '')
          const phone = String(one.PhoneNo ?? '')
          const hasPhone = phone.length >= 4 && phone !== '—'
          const [vRows, aRows, cRows] = await Promise.all([
            prisma.$queryRawUnsafe<AnyRow[]>(
              `SELECT COUNT(*)::int AS n, MAX("PVisitDate") AS last_visit, COALESCE(SUM("FinalRecAmt"),0)::float8 AS paid FROM patientvisit WHERE "hospital_id" = $1::integer AND "RegistrationId" = $2`,
              hospitalId, regId
            ),
            hasPhone ? prisma.$queryRawUnsafe<AnyRow[]>(
              `SELECT COUNT(*)::int AS n, MAX("AdmitionDate") AS last_admit FROM admition WHERE "hospital_id" = $1::integer AND "PhoneNo" = $2`,
              hospitalId, phone
            ) : Promise.resolve([{ n: 0, last_admit: null }] as AnyRow[]),
            hasPhone ? prisma.$queryRawUnsafe<AnyRow[]>(
              `SELECT COUNT(DISTINCT c."CaseId")::int AS n, COUNT(*) FILTER (WHERE cdt."CancelTast" = '2')::int AS pending FROM case01 c LEFT JOIN casedtl01 cdt ON cdt."CaseId" = c."CaseId" WHERE c."hospital_id" = $1::integer AND c."Phone" = $2`,
              hospitalId, phone
            ) : Promise.resolve([{ n: 0, pending: 0 }] as AnyRow[]),
          ])
          const vv = vRows[0] ?? {}
          const aa = aRows[0] ?? {}
          const cc = cRows[0] ?? {}
          return NextResponse.json({
            success: true,
            data: result(
              `Patient Details — ${String(one.PatientName ?? '—')}`,
              `${String(one.PatientName ?? '—')} · ${String(one.Age ?? '—')}y ${String(one.Sex ?? '')} · ${Number(vv.n ?? 0)} OPD visit(s), ${Number(aa.n ?? 0)} admission(s), ${Number(cc.n ?? 0)} lab case(s). Full history on /PatientRegistrationList.`,
              {
                title: 'Patient Details',
                columns: ['Field', 'Value'],
                rows: [
                  ['Name', String(one.PatientName ?? '—')],
                  ['Reg ID', String(one.RegistrationId ?? '—')],
                  ['Phone', String(one.PhoneNo ?? '—')],
                  ['Age / Sex', `${String(one.Age ?? '—')} / ${String(one.Sex ?? '—')}`],
                  ['Registered', one.RegistrationDate ? new Date(String(one.RegistrationDate)).toLocaleDateString() : '—'],
                  ['OPD visits', Number(vv.n ?? 0)],
                  ['Last visit', vv.last_visit ? new Date(String(vv.last_visit)).toLocaleDateString() : '—'],
                  ['OPD paid total', money(vv.paid)],
                  ['Admissions (IPD)', Number(aa.n ?? 0)],
                  ['Last admission', aa.last_admit ? new Date(String(aa.last_admit)).toLocaleDateString() : '—'],
                  ['Lab cases', Number(cc.n ?? 0)],
                  ['Lab tests pending', Number(cc.pending ?? 0)],
                ],
                summary: `${Number(vv.n ?? 0)} visit(s) · ${Number(aa.n ?? 0)} admission(s) · ${Number(cc.n ?? 0)} lab case(s).`,
                alerts: Number(cc.pending ?? 0) > 0 ? `${Number(cc.pending ?? 0)} lab test(s) still pending for this patient.` : null,
              }
            ),
          })
        }
        if (rows.length) {
          return NextResponse.json({
            success: true,
            data: result(
              `Patient Search — "${q}"`,
              `${rows.length} matching registration(s). Open /PatientRegistrationList for full history.`,
              {
                title: 'Matching Patients',
                columns: ['Reg ID', 'Name', 'Phone', 'Age', 'Sex', 'Registered'],
                rows: rows.map((r) => [String(r.RegistrationId ?? '—'), String(r.PatientName ?? '—'), String(r.PhoneNo ?? '—'), String(r.Age ?? '—'), String(r.Sex ?? '—'), r.RegistrationDate ? new Date(String(r.RegistrationDate)).toLocaleDateString() : '—']),
                summary: `${rows.length} match(es) for "${q}". Say the full name for a detailed view.`,
                alerts: null,
              }
            ),
          })
        }
      }
      const [today, list] = await Promise.all([
        prisma.$queryRawUnsafe<{ n: number }[]>(
          `SELECT COUNT(*)::int AS n FROM patientregistration WHERE "hospital_id" = $1::integer AND "RegistrationDate" >= CURRENT_DATE`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT "RegistrationId", "PatientName", "PhoneNo", "Age", "Sex", "RegistrationTime"
             FROM patientregistration
            WHERE "hospital_id" = $1::integer AND "RegistrationDate" >= CURRENT_DATE - INTERVAL '7 days'
            ORDER BY "RegistrationDate" DESC NULLS LAST LIMIT 20`,
          hospitalId
        ),
      ])
      return NextResponse.json({
        success: true,
        data: result(
          'Patient Registrations',
          `${Number(today[0]?.n ?? 0)} new registration(s) today. Latest 7-day list below — see /PatientRegistrationList.`,
          {
            title: 'Recent Registrations',
            columns: ['Reg ID', 'Name', 'Phone', 'Age', 'Sex', 'Time'],
            rows: list.map((r) => [String(r.RegistrationId ?? '—'), String(r.PatientName ?? '—'), String(r.PhoneNo ?? '—'), String(r.Age ?? '—'), String(r.Sex ?? '—'), String(r.RegistrationTime ?? '—')]),
            summary: `${Number(today[0]?.n ?? 0)} registered today.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['visit entry', 'visit today', 'outdoor visit', 'opd visit'])) {
      const veWin = parseWindow(command)
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT COALESCE(pr."PatientName",'—') AS patient, COALESCE(pr."PhoneNo",'—') AS phone,
                COALESCE(sp."Speciality",'—') AS speciality, COALESCE(dm."Doctor",'—') AS doctor,
                pv."PVisitDate" AS date, pv."vTime" AS time, pv."Rate" AS rate
           FROM patientvisit pv
           LEFT JOIN patientregistration pr ON pr."RegistrationId" = pv."RegistrationId" AND pr."hospital_id" = $1::integer
           LEFT JOIN speciality sp ON sp."SpecialityId" = pv."SpecialityId"
           LEFT JOIN doctormaster dm ON dm."DoctorId" = pv."DoctorId"
           WHERE pv."hospital_id" = $1::integer AND ${veWin.cond('pv."PVisitDate"')}
           ORDER BY pv."PVisitId" DESC LIMIT 20`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          `Visit Entry — ${capLabel(veWin.label)} (Outdoor)`,
          `${rows.length} OPD visit(s) entered ${veWin.label}. Full editor lives on /visit_entry.`,
          {
            title: `Outdoor Visits — ${capLabel(veWin.label)}`,
            columns: ['Time', 'Patient', 'Phone', 'Speciality', 'Doctor', 'Fee'],
            rows: rows.map((r) => [String(r.time ?? '—'), String(r.patient), String(r.phone), String(r.speciality), String(r.doctor), money(r.rate)]),
            summary: `${rows.length} visit(s) ${veWin.label}.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['diagnosis', 'diagnoses', 'dia report', 'diagnostic report', 'case list'])) {
      const diaWin = labWindow(command, 14)
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT c."CaseNo", c."PatientName" AS patient, c."CaseDate" AS date,
                COUNT(cdt."CaseId")::int AS tests,
                COUNT(*) FILTER (WHERE cdt."ReportDate" IS NOT NULL)::int AS reported
           FROM case01 c
           LEFT JOIN casedtl01 cdt ON cdt."CaseId" = c."CaseId"
          WHERE c."hospital_id" = $1::integer AND c."CaseDate" >= CURRENT_DATE - INTERVAL '${diaWin.interval}'
          GROUP BY c."CaseId", c."CaseNo", c."PatientName", c."CaseDate"
          ORDER BY c."CaseDate" DESC NULLS LAST LIMIT 20`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          `Diagnosis / Cases — ${capLabel(diaWin.label)}`,
          `${rows.length} recent case(s) (${diaWin.label}). Pending vs reported counts below; detail on the Diagnosis pages.`,
          {
            title: `Diagnosis Cases — ${capLabel(diaWin.label)}`,
            columns: ['Case No', 'Patient', 'Date', 'Tests', 'Reported'],
            rows: rows.map((r) => [String(r.CaseNo ?? '—'), String(r.patient ?? '—'), r.date ? new Date(String(r.date)).toLocaleDateString() : '—', Number(r.tests ?? 0), Number(r.reported ?? 0)]),
            summary: `${rows.length} case(s) (${diaWin.label}).`,
            alerts: rows.some((r) => Number(r.tests ?? 0) > Number(r.reported ?? 0)) ? 'Some cases still have unreported tests.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['loyalty', 'loyalty points', 'reward points', 'membership tier', 'silver', 'gold tier', 'platinum'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT "card_number", "patient_name", "phone_no",
                COALESCE("current_points_balance",0)::float8 AS points,
                COALESCE("current_tier",'SILVER') AS tier, COALESCE("status",'ACTIVE') AS status
           FROM loyalty_accounts
          WHERE "hospital_id" = $1::integer OR "hospital_id" IS NULL
          ORDER BY "current_points_balance" DESC NULLS LAST
          LIMIT 15`,
        hospitalId
      )
      return NextResponse.json({
        success: true,
        data: result(
          'Cards & Loyalty — Points',
          `${rows.length} top loyalty account(s). Manage earn/redeem on /cards/loyalty.`,
          {
            title: 'Loyalty Accounts — Top Balances',
            columns: ['Card', 'Patient', 'Phone', 'Points', 'Tier', 'Status'],
            rows: rows.map((r) => [String(r.card_number ?? '—'), String(r.patient_name ?? '—'), String(r.phone_no ?? '—'), Number(r.points ?? 0), String(r.tier), String(r.status)]),
            summary: `${rows.length} account(s) shown by balance.`,
            alerts: null,
          }
        ),
      })
    }

    if (fuzzy(command, ['health card list', 'health cards', 'card expiry', 'expiring card', 'active card'])) {
      const rows = await prisma.$queryRawUnsafe<AnyRow[]>(
        `SELECT "card_number", "primary_holder_name" AS holder, "primary_phone_no" AS phone,
                "status", "expiry_date" AS expiry, COALESCE("remaining_coverage_balance",0)::float8 AS balance
           FROM health_cards
          WHERE "hospital_id" = $1::integer OR "hospital_id" IS NULL
          ORDER BY "expiry_date" ASC LIMIT 15`,
        hospitalId
      )
      const expiring = rows.filter((r) => r.expiry && new Date(String(r.expiry)).getTime() - Date.now() < 30 * 864e5).length
      return NextResponse.json({
        success: true,
        data: result(
          'Health Cards',
          `${rows.length} card(s) listed, ${expiring} expiring within 30 days. Renew on the health-cards page.`,
          {
            title: 'Health Cards — Expiry Watch',
            columns: ['Card', 'Holder', 'Phone', 'Status', 'Expiry', 'Balance'],
            rows: rows.map((r) => [String(r.card_number ?? '—'), String(r.holder ?? '—'), String(r.phone ?? '—'), String(r.status ?? '—'), r.expiry ? new Date(String(r.expiry)).toLocaleDateString() : '—', money(r.balance)]),
            summary: `${expiring} expiring soon.`,
            alerts: expiring > 0 ? 'Some cards expire within 30 days — trigger renewal reminders.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['whatsapp', 'broadcast', 'campaign', 'marketing', 'message sent', 'message log'])) {
      const [campaigns, logs] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT "campaign_name", "template_name", COALESCE("status",'—') AS status,
                  COALESCE("total_recipients",0)::int AS total, COALESCE("sent_count",0)::int AS sent,
                  COALESCE("failed_count",0)::int AS failed, "created_at" AS created
             FROM whatsapp_campaigns
            WHERE "hospital_id" = $1::integer OR "hospital_id" IS NULL
            ORDER BY "id" DESC LIMIT 10`,
          hospitalId
        ),
        prisma.$queryRawUnsafe<{ n: number; today: number }[]>(
          `SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE "created_at" >= CURRENT_DATE)::int AS today FROM whatsapp_logs WHERE "hospital_id" = $1::integer OR "hospital_id" IS NULL`,
          hospitalId
        ),
      ])
      return NextResponse.json({
        success: true,
        data: result(
          'Marketing — WhatsApp Broadcasts',
          `${campaigns.length} recent campaign(s); ${Number(logs[0]?.today ?? 0)} message(s) logged today (${Number(logs[0]?.n ?? 0)} all time). Detail on /whatsapp-broadcast.`,
          {
            title: 'WhatsApp Campaigns — Latest',
            columns: ['Campaign', 'Template', 'Status', 'Recipients', 'Sent', 'Failed', 'Created'],
            rows: campaigns.map((r) => [String(r.campaign_name ?? '—'), String(r.template_name ?? '—'), String(r.status), Number(r.total ?? 0), Number(r.sent ?? 0), Number(r.failed ?? 0), r.created ? new Date(String(r.created)).toLocaleDateString() : '—']),
            summary: `${Number(logs[0]?.today ?? 0)} message(s) today.`,
            alerts: campaigns.some((r) => /fail/i.test(String(r.status))) ? 'A campaign shows failures — check the broadcast log.' : null,
          }
        ),
      })
    }

    if (fuzzy(command, ['health package', 'package purchase', 'health card', 'membership card', ' package booking'])) {
      const [purchases, cards] = await Promise.all([
        prisma.$queryRawUnsafe<AnyRow[]>(
          `SELECT hp."packageName" AS package, COALESCE(pt."fullName", '—') AS patient,
                  p."purchaseAmount" AS amount, p."paymentStatus" AS status, p."purchaseDate" AS date
             FROM appointment_booking_app_package_purchases p
             LEFT JOIN appointment_booking_app_health_packages hp ON hp."id" = p."packageId"
             LEFT JOIN appointment_booking_app_patient pt ON pt."id" = p."patientId"
            ORDER BY p."id" DESC LIMIT 15`,
        ),
        prisma.$queryRawUnsafe<{ n: number; active: number }[]>(
          `SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE "status" = 'ACTIVE')::int AS active FROM health_cards`,
        ),
      ])
      return NextResponse.json({
        success: true,
        data: result(
          'Health Packages & Cards',
          `${purchases.length} recent package purchase${purchases.length === 1 ? '' : 's'}; ${Number(cards[0]?.active ?? 0)} active health card${Number(cards[0]?.active ?? 0) === 1 ? '' : 's'} (${Number(cards[0]?.n ?? 0)} total).`,
          {
            title: 'Package Purchases — Latest',
            columns: ['Package', 'Patient', 'Amount', 'Status', 'Date'],
            rows: purchases.map((row) => [String(row.package ?? '—'), String(row.patient), money(row.amount), String(row.status ?? '—'), row.date ? new Date(String(row.date)).toLocaleDateString() : '—']),
            summary: `${Number(cards[0]?.active ?? 0)} active card(s) in total.`,
            alerts: purchases.some((row) => String(row.status ?? '').toLowerCase() === 'pending') ? 'Some package purchases are unpaid — follow up at the front desk.' : null,
          }
        ),
      })
    }

    const unsupported: Record<string, string> = {
      staff: 'Staff attendance is not stored in the current hospital database. Use the HR analysis page for staff analytics.',
      attendance: 'Staff attendance is not stored in the current hospital database.',
      equipment: 'Equipment status is not stored in the current hospital database.',
      pharmacy: 'Pharmacy sales are not exposed through the current database schema. Use Inventory AI for stock data and the low-stock query here.',
    }
    for (const [key, message] of Object.entries(unsupported)) {
      if (command.toLowerCase().includes(key)) {
        return NextResponse.json({ success: true, data: result('Command Not Available', message) })
      }
    }

    // Generic smart-search fallback: admin may ask anything. Try a bounded
    // patient / doctor / bill lookup from the free text, else suggest queries.
    const digits = rawCommand.replace(/\D/g, '')
    const words = rawCommand.toLowerCase().replace(/[^a-z0-9\s+]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !['what', 'show', 'give', 'find', 'search', 'list', 'today', 'please', 'about', 'report', 'status', 'details'].includes(w))
    if (digits.length >= 4 || words.length) {
      try {
        const likeParts: string[] = []
        if (digits.length >= 4) likeParts.push(`%${digits.slice(-10)}%`)
        for (const w of words.slice(0, 3)) likeParts.push(`%${w}%`)
        const like = likeParts[0] ?? '% %'
        const [pats, docs] = await Promise.all([
          prisma.$queryRawUnsafe<AnyRow[]>(
            `SELECT "RegistrationId", "PatientName", "PhoneNo", "RegistrationDate" FROM patientregistration
              WHERE "hospital_id" = $1::integer AND ("PatientName" ILIKE $2 OR "PhoneNo" ILIKE $2 OR "RegistrationId" ILIKE $2)
              ORDER BY "RegistrationDate" DESC NULLS LAST LIMIT 5`,
            hospitalId, like
          ).catch(() => [] as AnyRow[]),
          prisma.$queryRawUnsafe<AnyRow[]>(
            `SELECT dm."Doctor", COALESCE(sp."Speciality",'—') AS speciality, dm."Phone" FROM doctormaster dm
              LEFT JOIN speciality sp ON sp."SpecialityId" = dm."SpecialityId"
              WHERE dm."hospital_id" = $1::integer AND (dm."Doctor" ILIKE $2 OR dm."Phone" ILIKE $2)
              ORDER BY dm."Doctor" ASC LIMIT 5`,
            hospitalId, like
          ).catch(() => [] as AnyRow[]),
        ])
        if (pats.length || docs.length) {
          return NextResponse.json({
            success: true,
            data: result(
              'Smart Search — Best Matches',
              `I searched live patients and doctors for "${rawCommand.slice(0, 60)}". Ask a follow-up like "find patient <name>" or "doctor list" for more.`,
              {
                title: 'Best Matches',
                columns: ['Type', 'Name', 'Phone / ID', 'Extra'],
                rows: [
                  ...pats.map((r) => ['Patient', String(r.PatientName ?? '—'), String(r.PhoneNo ?? r.RegistrationId ?? '—'), r.RegistrationDate ? new Date(String(r.RegistrationDate)).toLocaleDateString() : '—' as string | number]),
                  ...docs.map((r) => ['Doctor', String(r.Doctor ?? '—'), String(r.Phone ?? '—'), String(r.speciality)]),
                ],
                summary: `${pats.length} patient(s), ${docs.length} doctor(s) matched.`,
                alerts: null,
              }
            ),
          })
        }
      } catch { /* fall through to suggestions */ }
    }

    const suggestions = rankSuggestions(rawCommand)
    return NextResponse.json({
      success: true,
      data: {
        ...result(
          'No Direct Match Found',
        `I couldn't find live data for "${rawCommand}"${understoodAs ? ` (understood as "${understoodAs}")` : ''}. Try one of the closest matching questions below — tap one and I'll run it right away.`,
        {
          title: 'Suggested Questions',
          columns: ['Section', 'Ask Me'],
          rows: [
            ['Live overview', 'Hospital overview'],
            ['OPD', 'OPD dashboard'],
            ['IPD', 'IPD dashboard'],
            ['Lab', 'Laboratory query'],
            ['Time ranges', 'Add: today, yesterday, last 7 days, this month, last month'],
            ['Booking App', 'Booking dashboard summary'],
            ['Outdoor', 'OPD queue today'],
            ['Outdoor', 'Visit entry today'],
            ['Indoor', 'IPD census'],
            ['Patients', 'Find patient <name or phone>'],
            ['Diagnosis', 'Lab reports pending'],
            ['Diagnosis', 'Diagnosis list'],
            ['Doctors', 'Doctor list'],
            ['Doctors', 'Doctor-wise appointments'],
            ['Cards & Loyalty', 'Loyalty points'],
            ['Marketing', 'WhatsApp broadcasts'],
            ['Blood', 'Blood bank O+ve'],
            ['Money', 'Unpaid final bills'],
          ],
          summary: 'Tap a suggestion above, or add a time range ("last 7 days", "this month", "last 2 months") or a name ("find patient Sharma").',
          alerts: null,
        }
        ),
        suggestions,
      },
    })
  } catch (error) {
    console.error('AI voice command error:', error)
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Failed to execute command' },
      { status: 500 }
    )
  }
}
