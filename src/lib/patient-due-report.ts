import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * Patient-wise IPD due report - the data engine behind `/PatientWiseDueDetails`.
 *
 * Ported from the legacy `patientDueReport.controller.js` (MySQL). It builds
 * five censuses for a date window - patients currently in bed, admissions in
 * the period, discharges in the period, final bills raised in the period and
 * discharged patients still awaiting a final bill - and calculates, for every
 * admission, the exact bill that the final-billing screen would produce:
 *
 *   bed (12PM-11:59AM day windows) + other charges + O.T. + doctor visits +
 *   unpaid diagnostic dues + medicine/GST (from a saved final bill) +
 *   service charges + package amount, less indoor advance receipts.
 *
 * Saved final bills (`fb` + `finalbilldtl`) win over live recalculation, and
 * the saved daily `patient_daily_due.pharmacy_due` edits are merged in.
 *
 * Every query is tenant-scoped (`hospital_id`); the legacy code was
 * single-tenant.
 */

const IST_TIMEZONE = 'Asia/Kolkata'
const IST_OFFSET_MS = 330 * 60 * 1000
const IST_DATE_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: IST_TIMEZONE })
const IST_TIME_24_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

type Row = Record<string, unknown>

const num = (v: unknown): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/** Format a Date or date-string into YYYY-MM-DD in Asia/Kolkata. */
export function toISTDateStr(val: unknown): string {
  if (!val) return ''
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return ''
    return IST_DATE_FMT.format(val)
  }
  const str = String(val).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(str) && !str.includes('T')) return str.substring(0, 10)
  const d = new Date(str)
  if (Number.isNaN(d.getTime())) return ''
  return IST_DATE_FMT.format(d)
}

/** Current IST date/time in both 24h and 12h forms. */
export function getNowIST(): { dateStr: string; time24: string; time12: string } {
  const now = new Date()
  const dateStr = IST_DATE_FMT.format(now)
  const parts = IST_TIME_24_FMT.formatToParts(now)
  const hh = parts.find((p) => p.type === 'hour')?.value || '00'
  const mm = parts.find((p) => p.type === 'minute')?.value || '00'
  const time24 = `${hh === '24' ? '00' : hh}:${mm}`
  const time12 = now.toLocaleTimeString('en-US', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
  return { dateStr, time24, time12 }
}

/** `"6:48 PM"` -> `"18:48"`. */
export function convertTo24Hour(timeStr: unknown, fallback = '00:00'): string {
  if (!timeStr) return fallback
  const raw = String(timeStr).trim()
  if (!raw) return fallback
  const normalized = raw.replace(/(\d)(AM|PM)/i, '$1 $2')
  const [timePart, modifier] = normalized.split(/\s+/)
  if (!timePart || !timePart.includes(':')) return fallback
  const [hStr, mStr] = timePart.split(':')
  let hours = parseInt(hStr, 10)
  const minutes = parseInt(mStr, 10)
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return fallback
  if (modifier) {
    const mod = modifier.toUpperCase()
    if (mod === 'PM' && hours !== 12) hours += 12
    if (mod === 'AM' && hours === 12) hours = 0
  }
  hours = Math.max(0, Math.min(23, hours))
  const mins = Math.max(0, Math.min(59, minutes))
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

/** UTC ms representing an IST wall clock. */
function parseISTDateTimeMs(dateStr: string, time24 = '00:00'): number {
  if (!dateStr) return NaN
  const [y, m, d] = dateStr.split('-').map(Number)
  const [hh, mm] = (time24 || '00:00').split(':').map(Number)
  if (!y || !m || !d) return NaN
  return Date.UTC(y, m - 1, d, Number.isNaN(hh) ? 0 : hh, Number.isNaN(mm) ? 0 : mm, 0, 0) - IST_OFFSET_MS
}

function msToISTDateStr(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10)
}

function parseDateSafelyMs(dateVal: unknown): number | null {
  const s = toISTDateStr(dateVal)
  if (!s) return null
  const ms = parseISTDateTimeMs(s, '00:00')
  return Number.isNaN(ms) ? null : ms
}

/** Mirrors legacy `getActivePackagesList`. */
function getActivePackagesList(adm: Row | null | undefined): Row[] {
  if (!adm) return []
  let list: Row[] = []
  try {
    if (adm.PackagesList) {
      const parsed = typeof adm.PackagesList === 'string' ? JSON.parse(adm.PackagesList) : adm.PackagesList
      if (Array.isArray(parsed)) list = parsed as Row[]
    }
  } catch {
    list = []
  }
  if (list.length === 0) {
    const slots: Array<[string, string, string, string]> = [
      ['PackageId', 'PackageAmount', 'packagestart', 'packagevalid'],
      ['PackageId2', 'PackageAmount2', 'packagestart2', 'packagevalid2'],
      ['PackageId3', 'PackageAmount3', 'packagestart3', 'packagevalid3'],
      ['PackageId4', 'PackageAmount4', 'packagestart4', 'packagevalid4'],
    ]
    for (const [idKey, amtKey, startKey, endKey] of slots) {
      if (adm[idKey] && num(adm[idKey]) !== 0) {
        list.push({
          PackageId: adm[idKey],
          PackageAmount: adm[amtKey] || 0,
          packagestart: adm[startKey],
          packagevalid: adm[endKey],
        })
      }
    }
  }
  return list
}

/** Mirrors legacy `isBedPackageActive`. */
function isBedPackageActive(bedDateStr: string, adm: Row, packagesList: Row[]): boolean {
  if (!adm || num(adm.optmediinc) !== 1) return false
  const bedDateMs = parseDateSafelyMs(bedDateStr)
  if (bedDateMs === null) return false
  for (const pkg of packagesList) {
    if (pkg.PackageId && num(pkg.PackageId) !== 0) {
      const s = parseDateSafelyMs(pkg.packagestart)
      const e = parseDateSafelyMs(pkg.packagevalid)
      if (s !== null && e !== null) {
        const startMs = s < e ? s : e
        const endMs = s > e ? s : e
        if (bedDateMs >= startMs && bedDateMs <= endMs) return true
      }
    }
  }
  return false
}

/** Mirrors legacy `splitBedHistoryDateWise` (12PM -> 11:59AM windows). */
function splitBedHistoryDateWise(history: Row[], targetDateStr: string, targetTime24: string): Row[] {
  if (!history || history.length === 0 || !targetDateStr) return []
  const dischargeDT = parseISTDateTimeMs(targetDateStr, targetTime24 || '23:59')
  if (Number.isNaN(dischargeDT)) return []

  const ONE_DAY_MS = 24 * 60 * 60 * 1000
  const windowMap = new Map<string, Row>()

  const sorted = [...history].sort((a, b) => num(a.SlNo) - num(b.SlNo))
  for (const entry of sorted) {
    const admDateStr = toISTDateStr(entry.AdmitionDate)
    if (!admDateStr) continue
    const admDT = parseISTDateTimeMs(admDateStr, convertTo24Hour(entry.AdmitionTime, '00:00'))
    if (Number.isNaN(admDT)) continue

    let relDT = dischargeDT
    if (entry.Release === 'Y' && entry.ReleaseDate) {
      const parsedRel = parseISTDateTimeMs(
        toISTDateStr(entry.ReleaseDate),
        convertTo24Hour(entry.ReleaseTime, '23:59')
      )
      if (!Number.isNaN(parsedRel)) relDT = parsedRel
    }
    if (relDT > dischargeDT) relDT = dischargeDT

    let currentWindowStart = parseISTDateTimeMs(admDateStr, '12:00')
    if (admDT < currentWindowStart) currentWindowStart -= ONE_DAY_MS

    let safetyCounter = 0
    while (currentWindowStart <= relDT && safetyCounter < 730) {
      safetyCounter++
      const nextStart = currentWindowStart + ONE_DAY_MS
      if (relDT > currentWindowStart) {
        const fromDate = msToISTDateStr(currentWindowStart)
        const rate =
          (entry.Rate && entry.Rate !== 'NA' ? num(entry.Rate) : 0) ||
          num(entry.BedRate) ||
          num(entry.ToDayRate)
        windowMap.set(fromDate, {
          MyDate: fromDate,
          MyDateFrom: fromDate,
          MyDateTo: msToISTDateStr(nextStart),
          ...entry,
          BedRate: rate,
        })
      }
      currentWindowStart = nextStart
    }
  }

  return Array.from(windowMap.values()).sort((a, b) => String(a.MyDate).localeCompare(String(b.MyDate)))
}

function formatWardName(bedName = '', deptName = '', shortName = ''): string {
  const combined = `${bedName} ${deptName} ${shortName}`.toUpperCase()
  if (combined.includes('ICU') || combined.includes('IC-')) return 'ICU'
  if (combined.includes('FEMALE') || combined.includes('FW') || combined.includes('FWAC')) return 'F WARD'
  if (combined.includes('MALE') || combined.includes('MW') || combined.includes('MWAC')) return 'M WARD'
  if (combined.includes('DE CABIN') || combined.includes('DOUBLE') || combined.includes('D.BED'))
    return 'D.BED CABIN'
  if (combined.includes('CABIN')) return 'CABIN'
  if (combined.includes('DAY CARE') || combined.includes('DC BED') || combined.includes('DC-')) return 'DAY CARE'
  return shortName || bedName || deptName || 'IPD'
}

function formatDoctorName(doc1 = '', doc2 = '', doc3 = ''): string {
  const cleanDoc = (name: string) => {
    if (!name) return ''
    let trimmed = name.trim().toUpperCase()
    if (!trimmed.startsWith('DR.') && !trimmed.startsWith('DR ')) trimmed = `DR. ${trimmed}`
    return trimmed
  }
  const docs = [cleanDoc(doc1), cleanDoc(doc2), cleanDoc(doc3)].filter((v, i, a) => v && a.indexOf(v) === i)
  return docs.length > 0 ? docs.join(' & ') : 'N/A'
}

function parseNumericVal(val: unknown): number {
  if (typeof val === 'number') return Number.isNaN(val) ? 0 : val
  if (!val) return 0
  const m = String(val).replace(/,/g, '').match(/[-+]?[0-9]*\.?[0-9]+/)
  return m ? parseFloat(m[0]) || 0 : 0
}

const ADMISSION_SELECT = `
  SELECT a."AdmitionId", a."AdmitionNo", a."PatientName", a."PhoneNo", a."Age", a."AgeType", a."Sex",
         a."AdmitionDate", a."AdmitionTime", a."BedId", a."DepartmentId",
         a."Discharge", a."BillDone", a."CashLess", a."CashLessId",
         a."Package", a."PackageId", a."PackageAmount",
         a."PackageId2", a."PackageAmount2", a."packagestart2", a."packagevalid2",
         a."PackageId3", a."PackageAmount3", a."packagestart3", a."packagevalid3",
         a."PackageId4", a."PackageAmount4", a."packagestart4", a."packagevalid4",
         a."PackagesList", a."packagestart", a."packagevalid",
         a."optmediinc", a."optdiagoinc", a."optotherchargeinc", a."optotinc",
         a."DayCareYN", a."AdmType", a."InsComp", a."BedRate", a."PackageCHK",
         b."Bed" AS "AdmBedName", b."ShortName" AS "AdmBedShortName",
         dept."Department" AS "AdmDepartmentName",
         d1."Doctor" AS "Doctor1Name", d2."Doctor" AS "Doctor2Name", d3."Doctor" AS "Doctor3Name"
  FROM "admition" a
  LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = a."hospital_id"
  LEFT JOIN "departmentindoor" dept ON dept."DepartmentId" = a."DepartmentId" AND dept."hospital_id" = a."hospital_id"
  LEFT JOIN "doctormaster" d1 ON d1."DoctorId" = a."UCDoctor1Id" AND d1."hospital_id" = a."hospital_id"
  LEFT JOIN "doctormaster" d2 ON d2."DoctorId" = a."UCDoctor2Id" AND d2."hospital_id" = a."hospital_id"
  LEFT JOIN "doctormaster" d3 ON d3."DoctorId" = a."UCDoctor3Id" AND d3."hospital_id" = a."hospital_id"
`

type MasterLookups = {
  fetchedAt: number
  serviceChargePct: number
  bedMasterMap: Record<string, Row>
  deptMasterMap: Record<string, string>
  otherChargeMasterMap: Record<string, Row>
}

const MASTER_TTL_MS = 5 * 60 * 1000
const masterCache = new Map<number, MasterLookups>()

async function getMasterLookups(hospitalId: number): Promise<MasterLookups> {
  const cached = masterCache.get(hospitalId)
  if (cached && Date.now() - cached.fetchedAt < MASTER_TTL_MS) return cached

  const [paramRows, bedRows, deptRows, ocRows] = await Promise.all([
    prisma.$queryRawUnsafe<Row[]>(
      `SELECT "DagP" FROM "paramiterindoor" WHERE "hospital_id" = $1::integer LIMIT 1`,
      hospitalId
    ),
    prisma.$queryRawUnsafe<Row[]>(
      `SELECT "BedId", "Bed", "ShortName", "DepartmentId", "ServiceCh", "BedCh", "TotalCh"
       FROM "bedmaster" WHERE "hospital_id" = $1::integer`,
      hospitalId
    ),
    prisma.$queryRawUnsafe<Row[]>(
      `SELECT "DepartmentId", "Department" FROM "departmentindoor" WHERE "hospital_id" = $1::integer`,
      hospitalId
    ),
    prisma.$queryRawUnsafe<Row[]>(
      `SELECT "OtherChargesId", "OtherCharges", "ServiceCh" FROM "othercharges" WHERE "hospital_id" = $1::integer`,
      hospitalId
    ),
  ])

  const bedMasterMap: Record<string, Row> = {}
  for (const b of bedRows) bedMasterMap[String(b.BedId)] = b
  const deptMasterMap: Record<string, string> = {}
  for (const d of deptRows) deptMasterMap[String(d.DepartmentId)] = String(d.Department ?? '')
  const otherChargeMasterMap: Record<string, Row> = {}
  for (const oc of ocRows) otherChargeMasterMap[String(oc.OtherChargesId)] = oc

  const master: MasterLookups = {
    fetchedAt: Date.now(),
    serviceChargePct: num(paramRows[0]?.DagP),
    bedMasterMap,
    deptMasterMap,
    otherChargeMasterMap,
  }
  masterCache.set(hospitalId, master)
  return master
}

function buildSummaryAndSections(args: {
  startDate: string
  endDate: string
  filterMode: string
  time12: string
  serviceChargePct: number
  currentInBed: Row[]
  admissionsInPeriod: Row[]
  dischargedInPeriod: Row[]
  finalBilledInPeriod: Row[]
  dischargedPendingBill: Row[]
  savedList: Row[]
}) {
  const {
    startDate,
    endDate,
    filterMode,
    time12,
    serviceChargePct,
    currentInBed,
    admissionsInPeriod,
    dischargedInPeriod,
    finalBilledInPeriod,
    dischargedPendingBill,
    savedList,
  } = args

  const deptGroups: Record<string, {
    departmentId: unknown
    departmentName: string
    patientCount: number
    totalGrossBill: number
    totalAdvance: number
    totalHospitalDue: number
    totalPharmacyDue: number
    beds: Row[]
  }> = {}

  for (const p of currentInBed) {
    const deptName = String(p.currentDepartmentName || 'General')
    if (!deptGroups[deptName]) {
      deptGroups[deptName] = {
        departmentId: p.currentDepartmentId,
        departmentName: deptName,
        patientCount: 0,
        totalGrossBill: 0,
        totalAdvance: 0,
        totalHospitalDue: 0,
        totalPharmacyDue: 0,
        beds: [],
      }
    }
    const g = deptGroups[deptName]
    const pharm = parseNumericVal(p.pharmacyDue)
    g.patientCount += 1
    g.totalGrossBill += num(p.grossBill)
    g.totalAdvance += num(p.totalAdvance)
    g.totalHospitalDue += num(p.calculatedHospitalDue)
    g.totalPharmacyDue += pharm
    g.beds.push({
      bedId: p.currentBedId,
      bedName: p.currentBedName,
      admitionId: p.admitionId,
      admitionNo: p.admitionNo,
      patientName: p.patientName,
      underCareDoctor: p.underCareDoctor,
      type: p.type,
      admitionDate: p.admitionDate,
      daysStayed: p.daysStayed,
      grossBill: p.grossBill,
      lessAdvance: p.totalAdvance,
      netPayable: p.calculatedHospitalDue,
      pharmacyDue: pharm,
    })
  }

  const departmentBreakdown = Object.values(deptGroups)
    .map((g) => ({
      ...g,
      totalGrossBill: Number(g.totalGrossBill.toFixed(2)),
      totalAdvance: Number(g.totalAdvance.toFixed(2)),
      totalHospitalDue: Number(g.totalHospitalDue.toFixed(2)),
      totalPharmacyDue: Number(g.totalPharmacyDue.toFixed(2)),
    }))
    .sort((a, b) => b.patientCount - a.patientCount || a.departmentName.localeCompare(b.departmentName))

  const currentInBedGrossBill = currentInBed.reduce((s, p) => s + num(p.grossBill), 0)
  const currentInBedAdvance = currentInBed.reduce((s, p) => s + num(p.totalAdvance), 0)
  const currentInBedHospitalDue = currentInBed.reduce((s, p) => s + num(p.calculatedHospitalDue), 0)
  const currentInBedPharmacyDue = currentInBed.reduce((s, p) => s + parseNumericVal(p.pharmacyDue), 0)

  const summary = {
    currentInBedCount: currentInBed.length,
    currentInBedGrossBill: Number(currentInBedGrossBill.toFixed(2)),
    currentInBedAdvance: Number(currentInBedAdvance.toFixed(2)),
    currentInBedHospitalDue: Number(currentInBedHospitalDue.toFixed(2)),
    currentInBedPharmacyDue: Number(currentInBedPharmacyDue.toFixed(2)),
    currentInBedTotalDue: Number((currentInBedHospitalDue + currentInBedPharmacyDue).toFixed(2)),
    currentInBedCashCount: currentInBed.filter((p) => p.type === 'CASH').length,
    currentInBedTpaCount: currentInBed.filter((p) => p.type === 'TPA').length,

    admissionsCount: admissionsInPeriod.length,
    admissionsStillInBed: admissionsInPeriod.filter((p) => p.status === 'IN_BED').length,
    admissionsDischarged: admissionsInPeriod.filter((p) => p.status !== 'IN_BED').length,
    admissionsFinalBilled: admissionsInPeriod.filter((p) => p.status === 'FINAL_BILLED').length,

    dischargedCount: dischargedInPeriod.length,
    dischargedWithBill: dischargedInPeriod.filter((p) => p.status === 'FINAL_BILLED').length,
    dischargedPendingBill: dischargedInPeriod.filter((p) => p.status === 'DISCHARGED_BILL_PENDING').length,

    finalBilledCount: finalBilledInPeriod.length,
    finalBilledGrossTotal: Number(finalBilledInPeriod.reduce((s, p) => s + num(p.grossBill), 0).toFixed(2)),
    finalBilledNetTotal: Number(
      finalBilledInPeriod
        .reduce((s, p) => s + num((p.billBreakdown as Row | undefined)?.finalBill
          ? ((p.billBreakdown as Row).finalBill as Row).reciptAmt
          : p.calculatedHospitalDue), 0)
        .toFixed(2)
    ),
    finalBilledDiscountTotal: Number(
      finalBilledInPeriod
        .reduce((s, p) => s + num(((p.billBreakdown as Row | undefined)?.finalBill as Row | undefined)?.discount), 0)
        .toFixed(2)
    ),
    finalBilledApprovalTotal: Number(
      finalBilledInPeriod
        .reduce((s, p) => s + num(((p.billBreakdown as Row | undefined)?.finalBill as Row | undefined)?.approval), 0)
        .toFixed(2)
    ),

    pendingFinalBillDischargedCount: dischargedPendingBill.length,
  }

  let primaryData = currentInBed
  if (filterMode === 'dateRange') primaryData = admissionsInPeriod
  else if (filterMode === 'saved') primaryData = savedList || []

  return {
    success: true,
    data: primaryData,
    total: primaryData.length,
    date: { startDate, endDate },
    time: time12,
    serviceChargePct,
    summary,
    departmentBreakdown,
    sections: {
      currentInBed,
      admissionsInPeriod,
      dischargedInPeriod,
      finalBilledInPeriod,
      dischargedPendingBill,
    },
  }
}

function applySearchToPayload(payload: ReturnType<typeof buildSummaryAndSections>, search: string, time12: string) {
  const term = search.trim().toLowerCase()
  if (!term) return { ...payload, time: time12 || payload.time }
  const matches = (r: Row) =>
    String(r.patientName ?? '').toLowerCase().includes(term) ||
    String(r.patientNameWithWard ?? '').toLowerCase().includes(term) ||
    String(r.underCareDoctor ?? '').toLowerCase().includes(term) ||
    String(r.currentBedName ?? '').toLowerCase().includes(term) ||
    String(r.currentDepartmentName ?? '').toLowerCase().includes(term) ||
    String(r.admitionId ?? '').toLowerCase().includes(term) ||
    String(r.admitionNo ?? '').toLowerCase().includes(term) ||
    String(r.type ?? '').toLowerCase().includes(term)

  const filterList = (list: Row[] = []) =>
    list.filter(matches).map((item, idx) => ({ ...item, slNo: idx + 1 }))

  return buildSummaryAndSections({
    startDate: payload.date.startDate,
    endDate: payload.date.endDate,
    filterMode: 'active',
    time12: time12 || payload.time,
    serviceChargePct: payload.serviceChargePct,
    currentInBed: filterList(payload.sections.currentInBed),
    admissionsInPeriod: filterList(payload.sections.admissionsInPeriod),
    dischargedInPeriod: filterList(payload.sections.dischargedInPeriod),
    finalBilledInPeriod: filterList(payload.sections.finalBilledInPeriod),
    dischargedPendingBill: filterList(payload.sections.dischargedPendingBill),
    savedList: filterList(payload.data),
  })
}

export type PatientDueReportOptions = {
  hospitalId: number
  startDate: string
  endDate: string
  filterMode?: string
  search?: string
}

export async function buildPatientDueReport(opts: PatientDueReportOptions) {
  const nowIST = getNowIST()
  const startDate = opts.startDate || nowIST.dateStr
  const endDate = opts.endDate || startDate
  const filterMode = opts.filterMode || 'active'
  const isTargetTodayOrFuture = endDate >= nowIST.dateStr
  const hospitalId = opts.hospitalId

  const [master, savedDues] = await Promise.all([
    getMasterLookups(hospitalId),
    prisma
      .$queryRawUnsafe<Row[]>(
        `SELECT id, admition_id, due_date, pharmacy_due, hospital_due, payment_type, remarks
         FROM "patient_daily_due"
         WHERE "hospital_id" = $1::integer AND due_date BETWEEN $2::date AND $3::date
         ORDER BY id ASC`,
        hospitalId,
        startDate,
        endDate
      )
      .catch(() => [] as Row[]),
  ])

  const { serviceChargePct, bedMasterMap, deptMasterMap, otherChargeMasterMap } = master

  const savedMap: Record<string, Row> = {}
  const savedAdmIds: string[] = []
  for (const row of savedDues) {
    const admId = String(row.admition_id ?? '')
    if (!admId) continue
    savedMap[admId] = row
    if (!savedAdmIds.includes(admId)) savedAdmIds.push(admId)
  }

  const currentInBedFlagFilter = isTargetTodayOrFuture
    ? `AND COALESCE(a."Discharge", 'N') != 'Y' AND COALESCE(a."BillDone", 'N') != 'Y'`
    : ''

  const [currentInBedAdms, periodAdms, periodDiscRows, periodFbRows, discPendingFbRows] = await Promise.all([
    prisma.$queryRawUnsafe<Row[]>(
      `${ADMISSION_SELECT}
       WHERE a."hospital_id" = $1::integer
         AND a."AdmitionDate" < ($2::date + INTERVAL '1 day')
         ${currentInBedFlagFilter}
         AND NOT EXISTS (
           SELECT 1 FROM "fb" f
           WHERE f."ReffId" = a."AdmitionId" AND f."hospital_id" = a."hospital_id"
             AND f."BillDate" < ($2::date + INTERVAL '1 day')
         )
         AND NOT EXISTS (
           SELECT 1 FROM "discert" d
           WHERE d."AdmitionId" = a."AdmitionId" AND d."hospital_id" = a."hospital_id"
             AND d."DisCerDate" < ($2::date + INTERVAL '1 day')
         )
       ORDER BY a."AdmitionDate" DESC NULLS LAST, a."AdmitionTime" DESC NULLS LAST`,
      hospitalId,
      endDate
    ),
    prisma.$queryRawUnsafe<Row[]>(
      `${ADMISSION_SELECT}
       WHERE a."hospital_id" = $1::integer
         AND a."AdmitionDate" >= $2::date
         AND a."AdmitionDate" < ($3::date + INTERVAL '1 day')
       ORDER BY a."AdmitionDate" DESC NULLS LAST, a."AdmitionTime" DESC NULLS LAST`,
      hospitalId,
      startDate,
      endDate
    ),
    prisma.$queryRawUnsafe<Row[]>(
      `${ADMISSION_SELECT}
       INNER JOIN (
         SELECT "AdmitionId", MAX("DisCerDate") AS "MaxDiscDate"
         FROM "discert"
         WHERE "hospital_id" = $1::integer
           AND "DisCerDate" >= $2::date
           AND "DisCerDate" < ($3::date + INTERVAL '1 day')
         GROUP BY "AdmitionId"
       ) dc ON dc."AdmitionId" = a."AdmitionId"
       WHERE a."hospital_id" = $1::integer
       ORDER BY dc."MaxDiscDate" DESC, a."AdmitionDate" DESC NULLS LAST`,
      hospitalId,
      startDate,
      endDate
    ),
    prisma.$queryRawUnsafe<Row[]>(
      `${ADMISSION_SELECT}
       INNER JOIN "fb" f ON f."ReffId" = a."AdmitionId" AND f."hospital_id" = a."hospital_id"
       WHERE a."hospital_id" = $1::integer
         AND f."BillDate" >= $2::date
         AND f."BillDate" < ($3::date + INTERVAL '1 day')
       ORDER BY f."BillDate" DESC NULLS LAST, f."FinalBillId" DESC`,
      hospitalId,
      startDate,
      endDate
    ),
    prisma.$queryRawUnsafe<Row[]>(
      `${ADMISSION_SELECT}
       INNER JOIN (
         SELECT "AdmitionId", MAX("DisCerDate") AS "MaxDiscDate"
         FROM "discert"
         WHERE "hospital_id" = $1::integer
           AND "DisCerDate" < ($2::date + INTERVAL '1 day')
           AND "DisCerDate" >= ($2::date - INTERVAL '120 days')
         GROUP BY "AdmitionId"
       ) dc ON dc."AdmitionId" = a."AdmitionId"
       LEFT JOIN "fb" f ON f."ReffId" = a."AdmitionId" AND f."hospital_id" = a."hospital_id"
       WHERE a."hospital_id" = $1::integer
         AND f."FinalBillId" IS NULL
         AND COALESCE(a."BillDone", 'N') != 'Y'
       ORDER BY dc."MaxDiscDate" DESC`,
      hospitalId,
      endDate
    ),
  ])

  let savedOnlyAdms: Row[] = []
  if (filterMode === 'saved' && savedAdmIds.length > 0) {
    savedOnlyAdms = await prisma.$queryRawUnsafe<Row[]>(
      `${ADMISSION_SELECT}
       WHERE a."hospital_id" = $1::integer AND a."AdmitionId" = ANY($2::text[])`,
      hospitalId,
      savedAdmIds
    )
  }

  const admById = new Map<string, Row>()
  const registerAdm = (row: Row) => {
    const id = String(row?.AdmitionId ?? '')
    if (id && !admById.has(id)) admById.set(id, row)
  }
  currentInBedAdms.forEach(registerAdm)
  periodAdms.forEach(registerAdm)
  periodDiscRows.forEach(registerAdm)
  periodFbRows.forEach(registerAdm)
  discPendingFbRows.forEach(registerAdm)
  savedOnlyAdms.forEach(registerAdm)

  const allUniqueAdms = Array.from(admById.values())

  if (allUniqueAdms.length === 0) {
    return buildSummaryAndSections({
      startDate,
      endDate,
      filterMode,
      time12: nowIST.time12,
      serviceChargePct,
      currentInBed: [],
      admissionsInPeriod: [],
      dischargedInPeriod: [],
      finalBilledInPeriod: [],
      dischargedPendingBill: [],
      savedList: [],
    })
  }

  const admIds = allUniqueAdms.map((a) => String(a.AdmitionId))
  const refKeysSet = new Set<string>()
  for (const a of allUniqueAdms) {
    if (a.AdmitionId) refKeysSet.add(String(a.AdmitionId))
    if (a.AdmitionNo) refKeysSet.add(String(a.AdmitionNo))
  }
  const refKeys = Array.from(refKeysSet)

  const [bedHistRows, advSumRows, discRows, fbRows] = await Promise.all([
    prisma.$queryRawUnsafe<Row[]>(
      `SELECT "AdmitionId", "SlNo", "BedId", "AdmitionDate", "AdmitionTime", "ReleaseDate",
              "ReleaseTime", "Release", "Rate", "ToDayRate"
       FROM "admitionbed"
       WHERE "hospital_id" = $1::integer AND "AdmitionId" = ANY($2::text[])
       ORDER BY "AdmitionId", "SlNo" ASC`,
      hospitalId,
      admIds
    ),
    prisma.$queryRawUnsafe<Row[]>(
      `SELECT "RefferenceId", SUM("Amount") AS "TotalAmount"
       FROM "indoormoneyreecipt"
       WHERE "hospital_id" = $1::integer AND "RefferenceId" = ANY($2::text[])
       GROUP BY "RefferenceId"`,
      hospitalId,
      refKeys
    ),
    prisma.$queryRawUnsafe<Row[]>(
      `SELECT "AdmitionId", "DisCerId", "DisCerNo", "DisCerDate", "DisCerTime", "DiscType"
       FROM "discert"
       WHERE "hospital_id" = $1::integer AND "AdmitionId" = ANY($2::text[])
       ORDER BY "DisCerDate" DESC NULLS LAST, "DisCerId" DESC`,
      hospitalId,
      admIds
    ),
    prisma.$queryRawUnsafe<Row[]>(
      `SELECT "FinalBillId", "BillNo", "BillDate", "BillTime", "ReleaseTime", "ReffId",
              "Discount", "ReciptAmt", "BillAmt", "Approval", "PatiectPartyAmt", "Remarks"
       FROM "fb"
       WHERE "hospital_id" = $1::integer AND "ReffId" = ANY($2::text[])
       ORDER BY "BillDate" DESC NULLS LAST, "FinalBillId" DESC`,
      hospitalId,
      refKeys
    ),
  ])

  const discByAdm: Record<string, Row> = {}
  for (const r of discRows) {
    const id = String(r.AdmitionId ?? '')
    if (!id) continue
    const prev = discByAdm[id]
    if (
      !prev ||
      String(r.DisCerDate) > String(prev.DisCerDate) ||
      (r.DisCerDate === prev.DisCerDate && num(r.DisCerId) > num(prev.DisCerId))
    ) {
      discByAdm[id] = r
    }
  }

  const fbByRef: Record<string, Row> = {}
  for (const r of fbRows) {
    const key = String(r.ReffId ?? '')
    if (!key) continue
    const prev = fbByRef[key]
    if (
      !prev ||
      String(r.BillDate) > String(prev.BillDate) ||
      (r.BillDate === prev.BillDate && num(r.FinalBillId) > num(prev.FinalBillId))
    ) {
      fbByRef[key] = r
    }
  }

  const matchedFbIds = Array.from(
    new Set(Object.values(fbByRef).map((f) => String(f.FinalBillId ?? '')).filter(Boolean))
  )
  const fbDtlRows = matchedFbIds.length
    ? await prisma.$queryRawUnsafe<Row[]>(
        `SELECT "FinalBillId", "SlNo", "HeadName", "Amount1"
         FROM "finalbilldtl"
         WHERE "hospital_id" = $1::integer AND "FinalBillId" = ANY($2::text[])`,
        hospitalId,
        matchedFbIds
      )
    : []

  const fbDtlByBill: Record<string, Row[]> = {}
  for (const r of fbDtlRows) {
    const key = String(r.FinalBillId ?? '')
    if (!fbDtlByBill[key]) fbDtlByBill[key] = []
    fbDtlByBill[key].push(r)
  }

  // Live recalculation only for admissions with no saved final-bill lines.
  const liveCalcAdmIds: string[] = []
  const liveCalcRefKeysSet = new Set<string>()
  for (const a of allUniqueAdms) {
    const admId = String(a.AdmitionId)
    const admNo = a.AdmitionNo ? String(a.AdmitionNo) : ''
    const fbInfo = fbByRef[admId] || (admNo && admNo !== admId ? fbByRef[admNo] : null) || null
    const hasSavedDtl = Boolean(fbInfo && (fbDtlByBill[String(fbInfo.FinalBillId)]?.length || 0) > 0)
    if (!hasSavedDtl) {
      liveCalcAdmIds.push(admId)
      liveCalcRefKeysSet.add(admId)
      if (admNo) liveCalcRefKeysSet.add(admNo)
    }
  }
  const liveCalcRefKeys = Array.from(liveCalcRefKeysSet)

  let otherChargeSumRows: Row[] = []
  let otBillRows: Row[] = []
  let doctorVisitSumRows: Row[] = []
  let caseRows: Row[] = []

  if (liveCalcAdmIds.length > 0) {
    ;[otherChargeSumRows, otBillRows, doctorVisitSumRows, caseRows] = await Promise.all([
      prisma.$queryRawUnsafe<Row[]>(
        `SELECT "AdmitionId", "OtherChargesId", "Package", SUM("Amount") AS "TotalAmt"
         FROM "admitionotherscharg"
         WHERE "hospital_id" = $1::integer AND "AdmitionId" = ANY($2::text[])
         GROUP BY "AdmitionId", "OtherChargesId", "Package"`,
        hospitalId,
        liveCalcAdmIds
      ),
      prisma.$queryRawUnsafe<Row[]>(
        `SELECT "OtBillId", "AdmitionId", "TotalAmt"
         FROM "otbill"
         WHERE "hospital_id" = $1::integer AND "AdmitionId" = ANY($2::text[])`,
        hospitalId,
        liveCalcRefKeys
      ),
      prisma.$queryRawUnsafe<Row[]>(
        `SELECT "AdmitionId", SUM("Amount") AS "TotalAmount"
         FROM "doctorvisit"
         WHERE "hospital_id" = $1::integer AND "AdmitionId" = ANY($2::text[])
         GROUP BY "AdmitionId"`,
        hospitalId,
        liveCalcAdmIds
      ),
      prisma.$queryRawUnsafe<Row[]>(
        `SELECT "CaseId", "AdmitionId", "GrossAmt", "CTestAmt", "DescAmt", "CancelTest"
         FROM "case01"
         WHERE "hospital_id" = $1::integer AND "AdmitionId" = ANY($2::text[])`,
        hospitalId,
        liveCalcRefKeys
      ),
    ])
  }

  const otBillIds = otBillRows.map((r) => String(r.OtBillId ?? '')).filter(Boolean)
  const caseIds = caseRows.map((c) => String(c.CaseId ?? '')).filter(Boolean)

  const [otDtlSumRows, caseDtlRows, caseMrSumRows] = await Promise.all([
    otBillIds.length
      ? prisma.$queryRawUnsafe<Row[]>(
          `SELECT "OtBillId",
                  SUM(CASE WHEN "Package" = 'Y' THEN "Amount" ELSE 0 END) AS "PkgAmt"
           FROM "otbilldtl"
           WHERE "hospital_id" = $1::integer AND "OtBillId" = ANY($2::text[])
           GROUP BY "OtBillId"`,
          hospitalId,
          otBillIds
        )
      : Promise.resolve([] as Row[]),
    caseIds.length
      ? prisma.$queryRawUnsafe<Row[]>(
          `SELECT "CaseId", "Rate", "CancelTast", "ComYN"
           FROM "casedtl01"
           WHERE "hospital_id" = $1::integer AND "CaseId" = ANY($2::text[])`,
          hospitalId,
          caseIds
        )
      : Promise.resolve([] as Row[]),
    caseIds.length
      ? prisma.$queryRawUnsafe<Row[]>(
          `SELECT "ReffId",
                  SUM(CASE WHEN "Amount" > 0 THEN "Amount" ELSE 0 END) AS "posPaid",
                  SUM(CASE WHEN "Amount" < 0 THEN ABS("Amount") ELSE 0 END) AS "refundAmt",
                  MAX(CASE WHEN "Amount" < 0 THEN 1 ELSE 0 END) AS "hasRefund"
           FROM "moneyreceipt01"
           WHERE "hospital_id" = $1::integer AND "ReffId" = ANY($2::text[])
           GROUP BY "ReffId"`,
          hospitalId,
          caseIds
        )
      : Promise.resolve([] as Row[]),
  ])

  const bedHistByAdm: Record<string, Row[]> = {}
  for (const r of bedHistRows) {
    const key = String(r.AdmitionId ?? '')
    if (!bedHistByAdm[key]) bedHistByAdm[key] = []
    bedHistByAdm[key].push(r)
  }

  const ocByAdm: Record<string, Row[]> = {}
  for (const r of otherChargeSumRows) {
    const key = String(r.AdmitionId ?? '')
    if (!ocByAdm[key]) ocByAdm[key] = []
    ocByAdm[key].push(r)
  }

  const otPkgByBill: Record<string, number> = {}
  for (const r of otDtlSumRows) otPkgByBill[String(r.OtBillId ?? '')] = num(r.PkgAmt)

  const otByAdm: Record<string, Row[]> = {}
  for (const r of otBillRows) {
    const key = String(r.AdmitionId ?? '')
    if (!otByAdm[key]) otByAdm[key] = []
    otByAdm[key].push(r)
  }

  const docChargeByAdm: Record<string, number> = {}
  for (const r of doctorVisitSumRows) docChargeByAdm[String(r.AdmitionId ?? '')] = num(r.TotalAmount)

  const caseDtlByCase: Record<string, Row[]> = {}
  for (const r of caseDtlRows) {
    const key = String(r.CaseId ?? '')
    if (!caseDtlByCase[key]) caseDtlByCase[key] = []
    caseDtlByCase[key].push(r)
  }

  const caseMrByCase: Record<string, Row> = {}
  for (const r of caseMrSumRows) caseMrByCase[String(r.ReffId ?? '')] = r

  const casesByAdm: Record<string, Row[]> = {}
  for (const r of caseRows) {
    const key = String(r.AdmitionId ?? '')
    if (!casesByAdm[key]) casesByAdm[key] = []
    casesByAdm[key].push(r)
  }

  const advByRef: Record<string, number> = {}
  for (const r of advSumRows) advByRef[String(r.RefferenceId ?? '')] = num(r.TotalAmount)

  const enrichedByAdmId: Record<string, Row> = {}

  for (const adm of allUniqueAdms) {
    const admId = String(adm.AdmitionId)
    const admNo = adm.AdmitionNo ? String(adm.AdmitionNo) : ''
    const saved = savedMap[admId] || null

    const discInfo = discByAdm[admId] || null
    const fbInfo = fbByRef[admId] || (admNo && admNo !== admId ? fbByRef[admNo] : null) || null
    const fbDtls = fbInfo ? fbDtlByBill[String(fbInfo.FinalBillId)] || [] : []
    const hasSavedFbDtl = fbDtls.length > 0

    const bedHist = bedHistByAdm[admId] || []
    let activeBedEntry = bedHist.find((b) => b.Release === 'N')
    if (!activeBedEntry && bedHist.length > 0) activeBedEntry = bedHist[bedHist.length - 1]

    const currentBedId = activeBedEntry?.BedId ?? adm.BedId
    const currentBedMaster = bedMasterMap[String(currentBedId)] || {}
    const currentBedName = String(currentBedMaster.Bed || adm.AdmBedName || 'N/A')
    const currentBedShortName = String(currentBedMaster.ShortName || adm.AdmBedShortName || '')
    const currentDeptId = currentBedMaster.DepartmentId || adm.DepartmentId || null
    const currentDeptName = String(
      (currentDeptId && deptMasterMap[String(currentDeptId)]) || adm.AdmDepartmentName || 'General'
    )

    const wardLabel = formatWardName(currentBedName, currentDeptName, currentBedShortName)
    const patientNameWithWard = `${adm.PatientName || 'PATIENT'} (${wardLabel})`
    const doctorName = formatDoctorName(
      String(adm.Doctor1Name ?? ''),
      String(adm.Doctor2Name ?? ''),
      String(adm.Doctor3Name ?? '')
    )

    let pType = 'CASH'
    if (saved?.payment_type) pType = String(saved.payment_type)
    else if (adm.CashLess === 'Y' || num(adm.CashLessId) > 0 || adm.InsComp) pType = 'TPA'

    const packagesList = getActivePackagesList(adm)
    const packageCharges = packagesList.reduce((sum, p) => sum + num(p.PackageAmount), 0)

    let cutoffDateStr = isTargetTodayOrFuture ? nowIST.dateStr : endDate
    let cutoffTime24 = isTargetTodayOrFuture ? nowIST.time24 : '23:59'

    if (fbInfo) {
      cutoffDateStr = toISTDateStr(fbInfo.BillDate) || cutoffDateStr
      cutoffTime24 = convertTo24Hour(fbInfo.ReleaseTime || fbInfo.BillTime, '23:59')
    } else if (discInfo && discInfo.DisCerDate) {
      const discDateStr = toISTDateStr(discInfo.DisCerDate)
      if (discDateStr) {
        cutoffDateStr = discDateStr
        cutoffTime24 = convertTo24Hour(
          discInfo.DisCerTime,
          isTargetTodayOrFuture && discDateStr === nowIST.dateStr ? nowIST.time24 : '23:59'
        )
      }
    }

    const effectiveBedHist: Row[] =
      bedHist.length > 0
        ? bedHist
        : [
            {
              SlNo: 1,
              AdmitionId: admId,
              BedId: adm.BedId,
              AdmitionDate: adm.AdmitionDate,
              AdmitionTime: adm.AdmitionTime,
              Release: 'N',
              Rate: adm.BedRate || currentBedMaster.TotalCh || 0,
              BedRate: adm.BedRate || currentBedMaster.TotalCh || 0,
              ToDayRate: adm.BedRate || currentBedMaster.TotalCh || 0,
            },
          ]

    const bedDaysArr = splitBedHistoryDateWise(effectiveBedHist, cutoffDateStr, cutoffTime24).map((item): Row => {
      const activePkg = isBedPackageActive(String(item.MyDate), adm, packagesList)
      const effectiveRate = activePkg ? 0 : num(item.BedRate)
      return { ...item, ToDayRate: effectiveRate, BedRate: effectiveRate }
    })

    const bedCharges = bedDaysArr.reduce((sum, item) => sum + num(item.ToDayRate), 0)
    const bedDays = bedDaysArr.length

    let othersCharges = 0
    let otCharges = 0
    let doctorCharges = 0
    let diagnosticCharges = 0
    let serviceCharges = 0

    if (!hasSavedFbDtl) {
      let bedServiceCharge = 0
      for (const item of bedDaysArr) {
        if (bedMasterMap[String(item.BedId)]?.ServiceCh === 'Y') {
          bedServiceCharge += num(item.ToDayRate) * (serviceChargePct / 100)
        }
      }

      const ocList = ocByAdm[admId] || []
      let ocServiceCharge = 0
      for (const item of ocList) {
        const matchedOc = otherChargeMasterMap[String(item.OtherChargesId)] || {}
        const isPackageCovered = item.Package === 'Y' && num(adm.optotherchargeinc) === 1
        const amt = isPackageCovered ? 0 : num(item.TotalAmt)
        othersCharges += amt
        if (!isPackageCovered && matchedOc.ServiceCh === 'Y') {
          ocServiceCharge += amt * (serviceChargePct / 100)
        }
      }

      const otBills = [
        ...(otByAdm[admId] || []),
        ...(admNo && admNo !== admId ? otByAdm[admNo] || [] : []),
      ]
      const isOtIncluded = num(adm.optotinc) === 1
      for (const bill of otBills) {
        const pkgCovered = isOtIncluded ? otPkgByBill[String(bill.OtBillId)] || 0 : 0
        otCharges += Math.max(0, num(bill.TotalAmt) - pkgCovered)
      }

      doctorCharges = docChargeByAdm[admId] || 0

      const patientCases = [
        ...(casesByAdm[admId] || []),
        ...(admNo && admNo !== admId ? casesByAdm[admNo] || [] : []),
      ]
      const isDiagIncluded = num(adm.optdiagoinc) === 1
      let totalDiagDue = 0
      let totalPackageCoveredDiag = 0

      for (const c of patientCases) {
        const cDtls = caseDtlByCase[String(c.CaseId)] || []
        const mrSum = caseMrByCase[String(c.CaseId)] || {}
        const posPaid = num(mrSum.posPaid)
        const refundAmt = num(mrSum.refundAmt)
        const hasRefund = num(mrSum.hasRefund) === 1
        const netPaid = Math.max(0, posPaid - refundAmt)

        let activeTestsTotal = 0
        if (cDtls.length > 0) {
          for (const dtl of cDtls) {
            const r = num(dtl.Rate)
            const isCancelled =
              String(dtl.CancelTast) === '1' || String(dtl.CancelTast) === 'Y'
            if (!isCancelled) activeTestsTotal += r
            if (isDiagIncluded && dtl.ComYN === 'Y') totalPackageCoveredDiag += r
          }
        } else {
          activeTestsTotal = Math.max(0, num(c.GrossAmt) - num(c.CTestAmt))
        }

        const isCaseCancelled = num(c.CancelTest) === 1
        const effectiveTotal = isCaseCancelled ? 0 : activeTestsTotal
        const disc = num(c.DescAmt)
        const due =
          effectiveTotal === 0 || (hasRefund && netPaid === 0)
            ? 0
            : Math.max(0, effectiveTotal - netPaid - disc)

        totalDiagDue += due
      }

      diagnosticCharges = Math.max(0, totalDiagDue - totalPackageCoveredDiag)
      serviceCharges = Number((bedServiceCharge + ocServiceCharge).toFixed(2))
    }

    let medicineCharges = 0
    let gstAmount = 0

    const lessAdvance =
      admNo && admNo !== admId
        ? (advByRef[admId] || 0) + (advByRef[admNo] || 0)
        : advByRef[admId] || 0

    let finalBillSummary: Row | null = null
    let finalBed = bedCharges
    let finalOthers = othersCharges
    let finalOt = otCharges
    let finalDoc = doctorCharges
    let finalDiag = diagnosticCharges
    let finalSc = serviceCharges

    if (fbInfo) {
      const findHead = (slNo: number) => fbDtls.find((d) => num(d.SlNo) === slNo)
      if (hasSavedFbDtl) {
        finalBed = num(findHead(1)?.Amount1 ?? bedCharges)
        finalOthers = num(findHead(2)?.Amount1 ?? othersCharges)
        finalOt = num(findHead(3)?.Amount1 ?? otCharges)
        finalDoc = num(findHead(4)?.Amount1 ?? doctorCharges)
        finalDiag = num(findHead(5)?.Amount1 ?? diagnosticCharges)
        medicineCharges = num(findHead(6)?.Amount1 ?? 0)
        finalSc = num(findHead(7)?.Amount1 ?? serviceCharges)
        gstAmount = num(findHead(8)?.Amount1 ?? 0)
      }
      const savedGross =
        finalBed + finalOthers + finalOt + finalDoc + finalDiag + medicineCharges + finalSc + gstAmount + packageCharges
      finalBillSummary = {
        finalBillId: fbInfo.FinalBillId,
        billNo: fbInfo.BillNo,
        billDate: toISTDateStr(fbInfo.BillDate),
        discount: num(fbInfo.Discount),
        approval: num(fbInfo.Approval),
        reciptAmt: num(fbInfo.ReciptAmt),
        patientPartyAmt: num(fbInfo.PatiectPartyAmt),
        savedGross: Number(savedGross.toFixed(2)),
      }
    }

    const grossBill = Number(
      (
        finalBed +
        finalOthers +
        finalOt +
        finalDoc +
        finalDiag +
        medicineCharges +
        finalSc +
        gstAmount +
        packageCharges
      ).toFixed(2)
    )

    const netPayable = Number((grossBill - lessAdvance).toFixed(2))

    const hasFb = Boolean(fbInfo) || adm.BillDone === 'Y'
    const hasDisc = Boolean(discInfo) || adm.Discharge === 'Y'
    let status = 'IN_BED'
    if (hasFb) status = 'FINAL_BILLED'
    else if (hasDisc) status = 'DISCHARGED_BILL_PENDING'

    const pharmacyDue = saved?.pharmacy_due !== undefined && saved?.pharmacy_due !== null ? saved.pharmacy_due : ''

    enrichedByAdmId[admId] = {
      admitionId: admId,
      admitionNo: admNo,
      dueDate: endDate,
      patientName: adm.PatientName,
      phoneNo: adm.PhoneNo || '',
      age: adm.Age,
      ageType: adm.AgeType,
      sex: adm.Sex,
      patientNameWithWard,
      wardLabel,
      bedName: currentBedName,
      departmentName: currentDeptName,
      currentBedId,
      currentBedName,
      currentDepartmentId: currentDeptId,
      currentDepartmentName: currentDeptName,
      underCareDoctor: doctorName,
      type: pType,
      status,
      daysStayed: bedDays,
      hospitalDue: netPayable.toFixed(2),
      calculatedHospitalDue: netPayable,
      pharmacyDue,
      totalAdvance: Number(lessAdvance.toFixed(2)),
      grossBill,
      isPackage: adm.Package === 'Y' || packageCharges > 0,
      isDayCare: adm.DayCareYN === 'Y',
      discharge: adm.Discharge,
      billDone: adm.BillDone,
      admitionDate: toISTDateStr(adm.AdmitionDate),
      admitionTime: adm.AdmitionTime || '',
      isSaved: Boolean(saved),
      dischargeInfo: discInfo
        ? {
            disCerId: discInfo.DisCerId,
            disCerNo: discInfo.DisCerNo,
            disCerDate: toISTDateStr(discInfo.DisCerDate),
            disCerTime: discInfo.DisCerTime || '',
            discType: discInfo.DiscType,
          }
        : null,
      billBreakdown: {
        bedCharges: Number(finalBed.toFixed(2)),
        bedDays,
        othersCharges: Number(finalOthers.toFixed(2)),
        otCharges: Number(finalOt.toFixed(2)),
        doctorCharges: Number(finalDoc.toFixed(2)),
        diagnosticCharges: Number(finalDiag.toFixed(2)),
        medicineCharges: Number(medicineCharges.toFixed(2)),
        serviceCharges: Number(finalSc.toFixed(2)),
        serviceChargePct,
        gstAmount: Number(gstAmount.toFixed(2)),
        packageCharges: Number(packageCharges.toFixed(2)),
        grossBill,
        lessAdvance: Number(lessAdvance.toFixed(2)),
        netPayable,
        finalBill: finalBillSummary,
      },
    }
  }

  const mapList = (rows: Row[]) =>
    rows
      .map((r) => enrichedByAdmId[String(r.AdmitionId)])
      .filter(Boolean)
      .map((item, idx) => ({ ...item, slNo: idx + 1 }))

  const payload = buildSummaryAndSections({
    startDate,
    endDate,
    filterMode,
    time12: nowIST.time12,
    serviceChargePct,
    currentInBed: mapList(currentInBedAdms),
    admissionsInPeriod: mapList(periodAdms),
    dischargedInPeriod: mapList(periodDiscRows),
    finalBilledInPeriod: mapList(periodFbRows),
    dischargedPendingBill: mapList(discPendingFbRows),
    savedList: mapList(savedOnlyAdms),
  })

  return applySearchToPayload(payload, opts.search ?? '', nowIST.time12)
}
