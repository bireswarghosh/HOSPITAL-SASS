/**
 * Bed-day windows shared by the final-bill screens and the bed-preview API.
 *
 * Mirrors legacy `splitBedHistoryDateWise` (FinalBillingAddCopy.jsx): one
 * window per 12:00 PM-to-12:00 PM day, the last transferred bed winning
 * overlaps, clamped at the discharge datetime from the form — which may be
 * in the future, so an admin can project what the bill would be.
 */

export type BedHistoryEntry = Record<string, unknown>

export type BedWindow = {
  /** Window start date `yyyy-mm-dd` (12:00 PM). */
  MyDate: string
  /** Window end date `yyyy-mm-dd` (next 12:00 PM). */
  MyDateTo: string
  BedId: number | null
  Bed: string
  /** Effective per-day rate after master resolution (0 when package-covered). */
  BedRate: number
  Attendant: number
  Rmo: number
  covered: boolean
}

const num = (v: unknown): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function toLocalDateStr(value: unknown): string {
  if (!value) return ''
  const s = String(value)
  if (s.includes('-') && !s.includes('T')) return s.slice(0, 10)
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return ''
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function convertTo24Hour(time12: string | null | undefined): string {
  if (!time12) return ''
  const normalized = String(time12).trim().replace(/(\d)(AM|PM)/i, '$1 $2')
  const [time, modifier] = normalized.split(' ')
  const [hoursStr, minutesStr] = (time || '').split(':')
  let hours = parseInt(hoursStr, 10) || 0
  const minutes = minutesStr || '00'
  if (modifier?.toUpperCase() === 'PM' && hours !== 12) hours += 12
  if (modifier?.toUpperCase() === 'AM' && hours === 12) hours = 0
  return `${String(hours).padStart(2, '0')}:${minutes}`
}

function parseDay(value: unknown): Date | null {
  const s = toLocalDateStr(value)
  if (!s) return null
  const d = new Date(`${s}T00:00:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

export type PackageWindow = {
  PackageId?: unknown
  packagestart?: unknown
  packagevalid?: unknown
}

/** Mirrors legacy `isBedPackageActive` (gated on `optmediinc`). */
export function isPackageBedDate(
  packages: PackageWindow[],
  optMediInc: boolean,
  isoDate: string
): boolean {
  if (!optMediInc) return false
  const day = parseDay(isoDate)
  if (!day) return false
  for (const p of packages) {
    if (p.PackageId == null || num(p.PackageId) === 0) continue
    const s = parseDay(p.packagestart)
    const e = parseDay(p.packagevalid)
    if (!s || !e) continue
    const from = s < e ? s : e
    const to = s > e ? s : e
    if (day >= from && day <= to) return true
  }
  return false
}

/** "22/09/2026 12PM → 23/09/2026 12PM" for the itemized log. */
export function windowRangeLabel(fromIso: string, toIso: string): string {
  const fmt = (iso: string) => {
    const parts = iso.split('-')
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]} 12PM` : iso
  }
  return `${fmt(fromIso)} → ${fmt(toIso)}`
}

export type BedPreviewRow = {
  date: string
  isoDate: string
  toDate: string
  bed: string
  bedId: number | null
  amount: number
  attendant: number
  rmo: number
  covered: boolean
}

async function readPreviewJson(res: Response) {
  try {
    return await res.json()
  } catch {
    return { success: false, message: `Unexpected response (${res.status})` }
  }
}

export interface BedPreviewMeta {
  rows: BedPreviewRow[]
  total: number
  dagP: number
  bedServiceCharge: number
}

/** Bed-day windows from `GET /api/fb/bed-preview` including DagP & bed service charge. */
export async function fetchBedPreviewWithMeta(
  admissionId: string,
  billDate: string,
  releaseTime: string
): Promise<BedPreviewMeta> {
  const j = await readPreviewJson(
    await fetch(
      `/api/fb/bed-preview?admissionId=${encodeURIComponent(admissionId)}&billDate=${encodeURIComponent(billDate)}&releaseTime=${encodeURIComponent(releaseTime)}`
    )
  )
  if (!j.success || !Array.isArray(j.windows)) {
    throw new Error(j.message ?? 'Could not preview bed charges.')
  }
  const rows: BedPreviewRow[] = (j.windows as Array<Record<string, unknown>>).map((w) => ({
    date: windowRangeLabel(String(w.from ?? ''), String(w.to ?? '')),
    isoDate: String(w.from ?? ''),
    toDate: String(w.to ?? ''),
    bed: String(w.bed ?? 'Bed'),
    bedId: w.bedId != null ? num(w.bedId) : null,
    amount: num(w.rate),
    attendant: num(w.attendant),
    rmo: num(w.rmo),
    covered: Boolean(w.covered),
  }))
  return {
    rows,
    total: rows.reduce((s, r) => s + r.amount, 0),
    dagP: num(j.dagP),
    bedServiceCharge: num(j.bedServiceCharge),
  }
}

/** Bed-day windows from `GET /api/fb/bed-preview` (names, rates, attendant/RMO). */
export async function fetchBedPreview(
  admissionId: string,
  billDate: string,
  releaseTime: string
): Promise<BedPreviewRow[]> {
  const meta = await fetchBedPreviewWithMeta(admissionId, billDate, releaseTime)
  return meta.rows
}

export function splitBedHistoryDateWise(
  history: BedHistoryEntry[],
  dischargeDate: string,
  dischargeTime: string
): BedWindow[] {
  if (!dischargeDate || !dischargeTime) return []
  const dischargeDT = new Date(`${toLocalDateStr(dischargeDate)}T${convertTo24Hour(dischargeTime)}`)
  if (Number.isNaN(dischargeDT.getTime())) return []

  const dayStart = (d: Date) => {
    const c = new Date(d)
    c.setHours(12, 0, 0, 0)
    return c
  }
  const nextStart = (d: Date) => {
    const c = new Date(d)
    c.setDate(c.getDate() + 1)
    c.setHours(12, 0, 0, 0)
    return c
  }
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

  const sorted = [...history].sort((a, b) => num(a.SlNo) - num(b.SlNo))
  const windowMap: Record<string, BedWindow> = {}

  for (const entry of sorted) {
    const admDT = new Date(
      `${toLocalDateStr(entry.AdmitionDate)}T${convertTo24Hour(String(entry.AdmitionTime ?? ''))}`
    )
    if (Number.isNaN(admDT.getTime())) continue
    let relDT =
      String(entry.Release ?? '') === 'Y'
        ? new Date(
            `${toLocalDateStr(entry.ReleaseDate)}T${convertTo24Hour(String(entry.ReleaseTime ?? ''))}`
          )
        : dischargeDT
    if (Number.isNaN(relDT.getTime())) relDT = dischargeDT
    if (relDT > dischargeDT) relDT = dischargeDT

    // Master rate wins (legacy overwrote the row rate with the bed-master
    // rate); the joined bedmaster columns carry the same numbers.
    const rateRaw = entry.Rate
    const rate =
      (rateRaw && String(rateRaw) !== 'NA' ? num(rateRaw) : 0) ||
      num(entry.BedCh) ||
      num(entry.TotalCh) ||
      num(entry.ToDayRate)
    const bedName = String(
      entry.Bed ?? entry.BedShortName ?? (entry.BedId != null ? `Bed #${entry.BedId}` : 'Bed')
    )
    const bedId = entry.BedId != null ? num(entry.BedId) : null
    const attendant = num(entry.AtttndantCh ?? entry.BedAtttndantCh)
    const rmo = num(entry.RMOCh ?? entry.BedRMOCh)

    let cur = dayStart(admDT)
    if (admDT < cur) cur.setDate(cur.getDate() - 1)
    while (cur <= relDT) {
      const nxt = nextStart(cur)
      if (relDT > cur) {
        const key = iso(cur)
        windowMap[key] = {
          MyDate: key,
          MyDateTo: iso(nxt),
          BedId: bedId,
          Bed: bedName,
          BedRate: rate,
          Attendant: attendant,
          Rmo: rmo,
          covered: false,
        }
      }
      cur = nxt
    }
  }

  return Object.values(windowMap).sort((a, b) => a.MyDate.localeCompare(b.MyDate))
}
