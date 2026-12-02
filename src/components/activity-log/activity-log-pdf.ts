import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

/**
 * PDF audit report for the Activity Log screen.
 *
 * Answers "who changed what, when, from where": every row carries the login
 * user (username + user id), IST timestamp, IP, location and device, and every
 * edit/update row with `fieldChanges` is additionally flattened into an
 * old-vs-new detail table so the exact change is visible without opening the
 * on-screen Diffs modal.
 */

export type AuditLogRow = {
  id: number
  userId: number | null
  username: string | null
  action: string | null
  page: string | null
  details: string | null
  ipAddress: string | null
  location: string | null
  userAgent: string | null
  createdAt: string | null
  reason: string | null
  fieldChanges: string | null
  snapshot: string | null
  patientId: string | null
}

export type AuditLoginRow = {
  id: number
  username: string | null
  ipAddress: string | null
  location: string | null
  userAgent: string | null
  createdAt: string | null
}

export type AuditReportMeta = {
  /** Filter values the export was generated with (for the cover block). */
  filters: { search: string; username: string; action: string; dateFrom: string; dateTo: string }
  /** Scope label, e.g. "All activity", "Security events only", "User: rahul". */
  scope: string
  generatedBy?: string | null
  totalMatching?: number | null
  truncated?: boolean
  /**
   * Letterhead details. These come from `/api/hospital-settings` at export
   * time; the defaults keep a report printable when that lookup fails.
   */
  hospital?: {
    hospitalName?: string
    address?: string
    phone?: string
    email?: string
    website?: string
    /** Pre-decoded PNG for the letterhead (jsPDF cannot await an <img>). */
    logoDataUrl?: string | null
  }
}

export type FieldDiff = { field: string; oldValue: string; newValue: string }

/** First IP when the stored value is a forwarded chain. */
export function cleanIp(ip: string | null | undefined): string {
  if (!ip) return '-'
  const first = ip.split(',')[0].trim()
  return first || '-'
}

/**
 * Mirrors the screen's IST rendering: naive timestamps are stored in IST, so a
 * value without a zone is parsed as +05:30 and then formatted for
 * Asia/Kolkata. Kept deterministic (2-digit parts) so PDF columns align.
 */
export function formatIST(value: string | null | undefined): string {
  if (!value) return '-'
  try {
    const raw = String(value)
    const date = new Date(
      raw.includes('Z') || /[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw.replace(' ', 'T')}+05:30`
    )
    if (Number.isNaN(date.getTime())) return raw
    const parts = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).formatToParts(date)
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
    return `${get('day')} ${get('month')} ${get('year')}, ${get('hour')}:${get('minute')}:${get('second')} ${get('dayPeriod').toUpperCase()} IST`
  } catch {
    return String(value)
  }
}

/** Short human device label from a raw user-agent string. */
export function deviceLabel(ua: string | null | undefined): string {
  if (!ua) return '-'
  const s = ua.toLowerCase()
  const browser = s.includes('edg/')
    ? 'Edge'
    : s.includes('opr/') || s.includes('opera')
      ? 'Opera'
      : s.includes('chrome/')
        ? 'Chrome'
        : s.includes('firefox/')
          ? 'Firefox'
          : s.includes('safari/') && s.includes('version/')
            ? 'Safari'
            : s.includes('msie') || s.includes('trident/')
              ? 'IE'
              : s.includes('mobile') && s.includes('safari/')
                ? 'Mobile browser'
                : 'Browser'
  const os = s.includes('windows nt')
    ? 'Windows'
    : s.includes('android')
      ? 'Android'
      : s.includes('iphone') || s.includes('ipad')
        ? 'iOS'
        : s.includes('mac os')
          ? 'macOS'
          : s.includes('linux')
            ? 'Linux'
            : ''
  const form = s.includes('mobile') ? 'Mobile' : s.includes('tablet') ? 'Tablet' : 'Desktop'
  return [browser, os, form].filter(Boolean).join(' | ')
}

/**
 * jsPDF's built-in fonts only cover WinAnsi, so anything outside it (arrows,
 * bullets, CJK) would come out as mojibake. Normalise the typographic
 * characters the app itself writes and replace the rest with '?' so a report
 * never contains garbage bytes.
 */
export function pdfSafe(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2022\u00B7]/g, '|')
    .replace(/[\u2190-\u21FF\u2700-\u27BF]/g, '->')
    .replace(/\u2026/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '?')
}

function str(v: unknown, max = 160): string {
  if (v === null || v === undefined) return '-'
  if (typeof v === 'string') return pdfSafe(v.length > max ? `${v.slice(0, max - 1)}...` : v || '-')
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  try {
    const j = JSON.stringify(v)
    return j.length > max ? `${j.slice(0, max - 1)}...` : j
  } catch {
    return String(v)
  }
}

/**
 * Normalises the many shapes `fieldChanges` has been written in over the
 * years into a flat old-vs-new list:
 * - `{ field: { old, new } }` / `{ oldValue, newValue }` / `{ before, after }`
 *   / `{ from, to }` / `{ previous, current }`
 * - `[old, new]` pairs, or `{ field, old, new }` entries in an array
 * - plain `{ field: newValue }` maps (old shown as `-`)
 * Falls back to a single "raw" entry so nothing is silently dropped.
 */
export function parseFieldDiffs(raw: string | null | undefined): FieldDiff[] {
  if (!raw) return []
  const text = String(raw).trim()
  if (!text) return []
  let parsed: unknown = null
  try {
    parsed = JSON.parse(text)
  } catch {
    return [{ field: 'change', oldValue: '-', newValue: str(text, 220) }]
  }
  const pick = (o: Record<string, unknown>): { old: unknown; next: unknown } => ({
    old: o.old ?? o.oldValue ?? o.before ?? o.from ?? o.previous ?? o.old_value,
    next: o.new ?? o.newValue ?? o.after ?? o.to ?? o.current ?? o.new_value ?? o.value,
  })
  const out: FieldDiff[] = []
  const pushPair = (field: string, oldV: unknown, newV: unknown) => {
    out.push({ field: str(field, 60), oldValue: str(oldV), newValue: str(newV) })
  }
  if (Array.isArray(parsed)) {
    for (const entry of parsed) {
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const o = entry as Record<string, unknown>
        const name = (o.field ?? o.column ?? o.key ?? o.name ?? '') as string
        if (name && ('old' in o || 'new' in o || 'oldValue' in o || 'newValue' in o || 'before' in o || 'after' in o || 'from' in o || 'to' in o)) {
          const { old, next } = pick(o)
          pushPair(String(name), old, next)
          continue
        }
        // `{ field: value }` single-key objects inside an array.
        const keys = Object.keys(o)
        if (keys.length === 1) {
          pushPair(keys[0], '-', o[keys[0]])
          continue
        }
        pushPair(keys.join('+') || 'change', '-', o)
      } else if (Array.isArray(entry) && entry.length >= 2) {
        pushPair('value', entry[0], entry[1])
      } else {
        pushPair('value', '-', entry)
      }
    }
    return out
  }
  if (parsed && typeof parsed === 'object') {
    const o = parsed as Record<string, unknown>
    // Single change object: `{ field, old, new }`.
    if (typeof o.field === 'string' && ('old' in o || 'new' in o || 'oldValue' in o || 'newValue' in o)) {
      const { old, next } = pick(o)
      return [{ field: str(o.field, 60), oldValue: str(old), newValue: str(next) }]
    }
    for (const [field, v] of Object.entries(o)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const inner = v as Record<string, unknown>
        if ('old' in inner || 'new' in inner || 'oldValue' in inner || 'newValue' in inner || 'before' in inner || 'after' in inner || 'from' in inner || 'to' in inner) {
          const { old, next } = pick(inner)
          pushPair(field, old, next)
          continue
        }
        pushPair(field, '-', inner)
      } else if (Array.isArray(v) && v.length >= 2 && (field.toLowerCase().includes('old') === false)) {
        pushPair(field, v[0], v[1])
      } else {
        pushPair(field, '-', v)
      }
    }
    return out
  }
  return [{ field: 'value', oldValue: '-', newValue: str(parsed) }]
}

/** Compact one-line old -> new summary for the main ledger table. */
export function diffSummary(row: AuditLogRow, max = 140): string {
  const diffs = parseFieldDiffs(row.fieldChanges)
  if (!diffs.length) return row.snapshot ? 'Snapshot attached' : '-'
  const s = diffs
    .slice(0, 3)
    .map((d) => `${d.field}: ${d.oldValue} -> ${d.newValue}`)
    .join(' | ')
  const more = diffs.length > 3 ? ` (+${diffs.length - 3} more)` : ''
  const full = `${s}${more}`
  const trimmed = full.length > max ? `${full.slice(0, max - 1)}...` : full
  return pdfSafe(trimmed)
}

function whoCell(row: AuditLogRow): string {
  const name = row.username || '-'
  const label =
    row.userId !== null && row.userId !== undefined ? `${name} (#${row.userId})` : name
  return pdfSafe(label)
}

export function generateActivityAuditPDF(
  rows: AuditLogRow[],
  meta: AuditReportMeta,
  logins: AuditLoginRow[] = []
): jsPDF {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const now = formatIST(new Date().toISOString())
  const f = meta.filters

  // -- Letterhead + report masthead --
  const headerEnd = drawAuditLetterhead(doc, meta, pageWidth)

  const filterBits = [
    f.search ? `Search: ${f.search}` : '',
    f.username ? `User: ${f.username}` : '',
    f.action ? `Action: ${f.action}` : '',
    f.dateFrom ? `From: ${f.dateFrom}` : '',
    f.dateTo ? `To: ${f.dateTo}` : '',
  ].filter(Boolean)

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.text(`Scope: ${pdfSafe(meta.scope)}`, 34, headerEnd + 14, { maxWidth: pageWidth - 68 })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  doc.text(
    `Records in report: ${rows.length}${meta.truncated ? ` (first ${rows.length} of ${meta.totalMatching ?? 'many'})` : ''}   |   Filters: ${
      filterBits.length ? filterBits.join('  |  ') : 'none (full window)'
    }   |   Generated: ${now}${meta.generatedBy ? `   |   By: ${pdfSafe(meta.generatedBy)}` : ''}`,
    34,
    headerEnd + 28,
    { maxWidth: pageWidth - 68 }
  )
  doc.setTextColor(0)

  // -- Action mix --
  const counts = new Map<string, number>()
  let editUpdate = 0
  let withDiffs = 0
  for (const r of rows) {
    const a = (r.action ?? 'unknown').toLowerCase()
    counts.set(a, (counts.get(a) ?? 0) + 1)
    if (a.includes('edit') || a.includes('update')) editUpdate += 1
    if (r.fieldChanges) withDiffs += 1
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  autoTable(doc, {
    startY: headerEnd + 40,
    head: [['Edit/Update events', 'Rows with old-vs-new diffs', 'Top actions in this report']],
    body: [
      [
        String(editUpdate),
        String(withDiffs),
        top.length ? top.map(([a, c]) => `${a} (${c})`).join('  |  ') : '-',
      ],
    ],
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [10, 23, 53], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { halign: 'center', cellWidth: 110 }, 1: { halign: 'center', cellWidth: 130 } },
  })

  // -- Main ledger: every row with who/when/where --
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(10, 23, 53)
  doc.text('A.  Audit ledger  -  login user, time, IP and what changed', 40, y)
  doc.setTextColor(0)
  y += 6

  autoTable(doc, {
    startY: y,
    head: [
      ['#', 'Time (IST)', 'Login user (id)', 'Action', 'Page / URL', 'IP | Location', 'Ref', 'Details | Reason', 'Old -> New (see Sec. B for full)'],
    ],
    body: rows.map((r, i) => [
      String(i + 1),
      formatIST(r.createdAt),
      whoCell(r),
      r.action ?? '-',
      str(r.page, 46),
      `${cleanIp(r.ipAddress)}${r.location ? ` | ${str(r.location, 30)}` : ''}`,
      r.patientId ?? '-',
      [str(r.details, 110), r.reason ? `Reason: ${str(r.reason, 80)}` : ''].filter((x) => x && x !== '-').join('\n') || '-',
      diffSummary(r),
    ]),
    styles: { fontSize: 7, cellPadding: 3.5, valign: 'top', overflow: 'linebreak' },
    headStyles: { fillColor: [10, 23, 53], textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 28 },
      1: { cellWidth: 118 },
      2: { cellWidth: 92 },
      3: { cellWidth: 62 },
      4: { cellWidth: 100 },
      5: { cellWidth: 92 },
      6: { cellWidth: 52 },
      7: { cellWidth: 130 },
    },
    // jspdf-autotable v5 hands hooks a HookData object, not the document; the
    // jsPDF instance lives on `d.doc`. Passing `d` itself used to throw
    // "doc.setFontSize is not a function" the moment a table started drawing.
    didDrawPage: (d) => {
      footer(d.doc as unknown as jsPDF, pageWidth, pageHeight, d.pageNumber)
    },
  })

  // -- Field-level detail for edit/update rows --
  const changed = rows.filter((r) => parseFieldDiffs(r.fieldChanges).length > 0)
  if (changed.length) {
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16
    if (y > pageHeight - 140) {
      doc.addPage()
      y = 40
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(10, 23, 53)
    doc.text(`B.  Field-level changes  -  old value vs new value (${changed.length} events)`, 40, y)
    doc.setTextColor(0)

    const body: string[][] = []
    changed.forEach((r, i) => {
      for (const d of parseFieldDiffs(r.fieldChanges)) {
        body.push([
          String(i + 1),
          formatIST(r.createdAt),
          whoCell(r),
          str(r.page, 40),
          d.field,
          d.oldValue,
          d.newValue,
        ])
      }
    })
    autoTable(doc, {
      startY: y + 6,
      head: [['#', 'Time (IST)', 'Changed by', 'Page / URL', 'Field', 'Old value', 'New value']],
      body,
      styles: { fontSize: 7.5, cellPadding: 3.5, valign: 'top', overflow: 'linebreak' },
      headStyles: { fillColor: [120, 53, 15], textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: [255, 251, 235] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 28 },
        1: { cellWidth: 118 },
        2: { cellWidth: 92 },
        3: { cellWidth: 96 },
        4: { cellWidth: 90 },
        5: { cellWidth: 150 },
        6: { cellWidth: 150 },
      },
      didDrawPage: (d) => {
        footer(d.doc as unknown as jsPDF, pageWidth, pageHeight, d.pageNumber)
      },
    })
  }

  // -- Login sessions appendix: who logged in, when, from where --
  if (logins.length) {
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16
    if (y > pageHeight - 140) {
      doc.addPage()
      y = 40
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(10, 23, 53)
    doc.text('C.  Login sessions in this window  -  user, time, IP, device', 40, y)
    doc.setTextColor(0)
    autoTable(doc, {
      startY: y + 6,
      head: [['#', 'Login time (IST)', 'User', 'IP address', 'Location', 'Device / browser']],
      body: logins.map((l, i) => [
        String(i + 1),
        formatIST(l.createdAt),
        l.username ?? '-',
        cleanIp(l.ipAddress),
        l.location ?? '-',
        `${deviceLabel(l.userAgent)}\n${str(l.userAgent, 90)}`,
      ]),
      styles: { fontSize: 7.5, cellPadding: 3.5, valign: 'top', overflow: 'linebreak' },
      headStyles: { fillColor: [6, 78, 59], textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: [236, 253, 245] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 30 },
        1: { cellWidth: 125 },
        2: { cellWidth: 110 },
        3: { cellWidth: 100 },
        4: { cellWidth: 110 },
      },
      didDrawPage: (d) => {
        footer(d.doc as unknown as jsPDF, pageWidth, pageHeight, d.pageNumber)
      },
    })
  }

  // -- How-to-trace note --
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14
  if (y > pageHeight - 90) {
    doc.addPage()
    y = 40
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(10, 23, 53)
  doc.text('How to trace who did a change', 40, y)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(60)
  const lines = [
    '1. Find the event in Sec. A by time / page / reference, note the Login user, IP and Ref columns.',
    '2. Read the exact old -> new values for that event in Sec. B (same serial number).',
    '3. Match the IP + device in Sec. C to confirm which login session the change came from.',
    '4. The on-screen Activity Log keeps the full user-agent, snapshot photo and untruncated details per row.',
  ]
  lines.forEach((line, i) => {
    doc.text(line, 40, y + 13 + i * 11, { maxWidth: pageWidth - 80 })
  })
  doc.setTextColor(0)

  return doc
}

function footer(doc: jsPDF, pageWidth: number, pageHeight: number, pageNumber?: number) {
  doc.setDrawColor(226, 232, 240)
  doc.setLineWidth(0.5)
  doc.line(34, pageHeight - 30, pageWidth - 34, pageHeight - 30)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(148, 163, 184)
  doc.text('Confidential  -  generated from the Activity Log audit trail', 34, pageHeight - 18)
  doc.text(
    `Page ${pageNumber ?? doc.getNumberOfPages()}`,
    pageWidth - 34,
    pageHeight - 18,
    { align: 'right' }
  )
  doc.setTextColor(0)
}

/**
 * Hospital letterhead band for the landscape audit report.
 *
 * Previously the report opened with a bare centred title, which is what a
 * printout handed to an administrator looked like: no letterhead, no hospital
 * contact and no way to tell whose audit trail it was. This paints the same
 * identity the other PDFs use (hospital name, address, phone/email/web, logo)
 * and returns the Y where the report body starts.
 */
function drawAuditLetterhead(doc: jsPDF, meta: AuditReportMeta, pageWidth: number): number {
  const hospital = meta.hospital ?? {}
  const name = pdfSafe((hospital.hospitalName || 'LORDS HEALTH CARE (NURSING HOME)').trim())
  const address = pdfSafe((hospital.address || '').replace(/\s*\n\s*/g, ' | ').trim())
  const contact = [
    hospital.phone ? `Phone: ${hospital.phone}` : '',
    hospital.email ? `Email: ${hospital.email}` : '',
    hospital.website ? `Web: ${hospital.website}` : '',
  ]
    .filter(Boolean)
    .join('   |   ')

  const bandHeight = 76
  doc.setFillColor(10, 23, 53)
  doc.rect(0, 0, pageWidth, bandHeight, 'F')
  // Accent rule under the band, matching the app's teal/indigo palette.
  doc.setFillColor(45, 212, 191)
  doc.rect(0, bandHeight, pageWidth, 2.5, 'F')

  let textX = 34
  if (hospital.logoDataUrl) {
    try {
      doc.addImage(hospital.logoDataUrl, 'PNG', 30, 13, 48, 48)
      textX = 92
    } catch {
      // A broken logo must never stop the report.
    }
  }

  const textWidth = Math.max(180, pageWidth - textX - 300)
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text(doc.splitTextToSize(name, textWidth).slice(0, 2), textX, 30)

  let y = 44
  if (address) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.6)
    doc.setTextColor(203, 213, 225)
    for (const line of (doc.splitTextToSize(address, textWidth) as string[]).slice(0, 2)) {
      doc.text(line, textX, y)
      y += 9
    }
  }
  if (contact) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.6)
    doc.setTextColor(148, 163, 184)
    doc.text((doc.splitTextToSize(contact, textWidth) as string[]).slice(0, 1)[0] ?? contact, textX, 66)
  }

  // Right-hand masthead.
  const rightX = pageWidth - 34
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('ACTIVITY AUDIT REPORT', rightX, 30, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.6)
  doc.setTextColor(147, 197, 253)
  doc.text('Who changed what  -  edits, updates and deletions', rightX, 44, { align: 'right' })
  doc.setTextColor(148, 163, 184)
  doc.text(
    `Confidential   |   ${formatIST(new Date().toISOString())}`,
    rightX,
    58,
    { align: 'right' }
  )

  doc.setTextColor(0)
  return bandHeight + 2.5
}

