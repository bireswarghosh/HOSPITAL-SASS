import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * Prepares a Final Bill for a given admission, ported from the legacy
 * `FinalBillingAddCopy.jsx` "add" flow.
 *
 * The legacy screen fired ~15 client calls (admission, bed history, other
 * charges, OT bills + details, doctor visits, diagnostic cases + test lines +
 * money receipts, less-advance receipts, masters) and folded them into one
 * bill through a series of stateful transforms. That whole pipeline is
 * reproduced here server-side and tenant-scoped, so the add screen makes a
 * single `GET /api/fb/prepare?admissionId=` call and gets back a complete bill
 * bundle (heads + itemized `finalbillalldtl` + bed details + computed totals).
 *
 * The head order and every calculation mirror legacy exactly, including its
 * quirks (e.g. the diagnostic head total uses the per-case `calculatedDue`
 * while the itemized log rows carry the case's `Amount`; the Service Charges
 * head is bed + other-charge service percentages; the "Less Advance Receipt"
 * head is the sum of the admission's receipts).
 */

export type PreparedBill = {
  admission: Record<string, unknown>
  heads: Array<{ SlNo: number; HeadName: string; Amount1: number; Amount2: number | null; Amount3: number }>
  alldtl: Array<Record<string, unknown>>
  beddtl: Array<Record<string, unknown>>
  itmdtl: Array<Record<string, unknown>>
  fbdtl: Array<Record<string, unknown>>
  serviceCharge: number
  serviceChrgCalculated: number
  packageAmt: number
  netBal: number
  grossCharges: number
  larAmt: number
}

const num = (v: unknown): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/** Local `YYYY-MM-DD`. */
function toLocalDateStr(iso: unknown): string {
  if (!iso) return ''
  const s = String(iso)
  if (s.includes('-') && !s.includes('T')) return s.slice(0, 10)
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return ''
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/** `"6:48 PM"` -> `"18:48"`. */
function convertTo24Hour(time12: string | null | undefined): string {
  if (!time12) return '00:00'
  const normalized = time12.trim().replace(/(\d)(AM|PM)/i, '$1 $2')
  const [time, modifier] = normalized.split(' ')
  const [hoursStr, minutesStr] = time.split(':')
  let hours = parseInt(hoursStr, 10)
  const minutes = minutesStr || '00'
  if (modifier?.toUpperCase() === 'PM' && hours !== 12) hours += 12
  if (modifier?.toUpperCase() === 'AM' && hours === 12) hours = 0
  return `${String(hours).padStart(2, '0')}:${minutes}`
}

function parseDay(value: unknown): Date | null {
  if (!value) return null
  const s = String(value).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const d = new Date(`${s}T00:00:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Mirrors legacy `getActivePackagesList`. */
function activePackages(adm: Record<string, unknown>): Array<Record<string, unknown>> {
  let list: Array<Record<string, unknown>> = []
  try {
    if (adm.PackagesList) {
      const parsed = JSON.parse(String(adm.PackagesList))
      if (Array.isArray(parsed)) list = parsed as Array<Record<string, unknown>>
    }
  } catch {
    // fall through to the legacy columns
  }
  if (list.length === 0) {
    const slots = [
      ['PackageId', 'PackageAmount', 'packagestart', 'packagevalid'],
      ['PackageId2', 'PackageAmount2', 'packagestart2', 'packagevalid2'],
      ['PackageId3', 'PackageAmount3', 'packagestart3', 'packagevalid3'],
      ['PackageId4', 'PackageAmount4', 'packagestart4', 'packagevalid4'],
    ] as const
    for (const [idKey, amtKey, startKey, endKey] of slots) {
      const id = adm[idKey]
      if (id != null && num(id) !== 0) {
        list.push({
          PackageId: id,
          PackageAmount: num(adm[amtKey]),
          packagestart: adm[startKey] ? String(adm[startKey]) : null,
          packagevalid: adm[endKey] ? String(adm[endKey]) : null,
        })
      }
    }
  }
  return list
}

/** Mirrors legacy `isBedPackageActive` (gate `optmediinc`). */
function isBedPackageActive(adm: Record<string, unknown>, bedDate: unknown): boolean {
  if (Number(adm.optmediinc) !== 1) return false
  const day = parseDay(bedDate)
  if (!day) return false
  for (const pkg of activePackages(adm)) {
    if (!pkg.PackageId || num(pkg.PackageId) === 0) continue
    const s = parseDay(pkg.packagestart)
    const e = parseDay(pkg.packagevalid)
    if (!s || !e) continue
    const from = s < e ? s : e
    const to = s > e ? s : e
    if (day >= from && day <= to) return true
  }
  return false
}

/**
 * Mirrors legacy `splitBedHistoryDateWise`: splits the bed history into
 * 12:00PM-to-11:59AM day windows, last transferred bed in a window wins.
 */
function splitBedHistoryDateWise(
  history: Array<Record<string, unknown>>,
  dischargeDate: string,
  dischargeTime: string
): Array<Record<string, unknown>> {
  const DAY_START_HOUR = 12
  if (!dischargeDate || !dischargeTime) return []
  const dischargeDT = new Date(`${toLocalDateStr(dischargeDate)}T${convertTo24Hour(dischargeTime)}`)
  if (Number.isNaN(dischargeDT.getTime())) return []

  const windowMap: Record<string, Record<string, unknown>> = {}
  const dayStart = (d: Date) => {
    const x = new Date(d)
    x.setHours(DAY_START_HOUR, 0, 0, 0)
    return x
  }
  const nextStart = (d: Date) => {
    const x = new Date(d)
    x.setDate(x.getDate() + 1)
    x.setHours(DAY_START_HOUR, 0, 0, 0)
    return x
  }

  const sorted = [...history].sort((a, b) => num(a.SlNo) - num(b.SlNo))
  for (const entry of sorted) {
    const admDateTime = new Date(`${toLocalDateStr(entry.AdmitionDate)}T${convertTo24Hour(String(entry.AdmitionTime ?? ''))}`)
    if (Number.isNaN(admDateTime.getTime())) continue
    let relDateTime =
      entry.Release === 'Y'
        ? new Date(`${toLocalDateStr(entry.ReleaseDate)}T${convertTo24Hour(String(entry.ReleaseTime ?? ''))}`)
        : dischargeDT
    if (Number.isNaN(relDateTime.getTime()) || relDateTime > dischargeDT) relDateTime = dischargeDT

    let currentWindowStart = dayStart(admDateTime)
    if (admDateTime < currentWindowStart) currentWindowStart.setDate(currentWindowStart.getDate() - 1)

    while (currentWindowStart <= relDateTime) {
      const next = nextStart(currentWindowStart)
      if (relDateTime > currentWindowStart) {
        const fmtYmd = (dt: Date) =>
          `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
        const fromDate = fmtYmd(currentWindowStart)
        const toDate = fmtYmd(next)
        windowMap[fromDate] = {
          MyDate: fromDate,
          MyDateFrom: fromDate,
          MyDateTo: toDate,
          ...entry,
          ServiceCh: entry.ServiceCh,
          BedRate: (entry.Rate && String(entry.Rate) !== 'NA' ? num(entry.Rate) : 0) || num(entry.BedRate) || num(entry.ToDayRate),
        }
      }
      currentWindowStart = next
    }
  }
  return Object.values(windowMap).sort((a, b) => String(a.MyDate).localeCompare(String(b.MyDate)))
}

const HEADS = [
  { SlNo: 1, HeadName: 'Bed Charges', Amount1: 0, Amount2: null, Amount3: 0 },
  { SlNo: 2, HeadName: 'Others Charges', Amount1: 0, Amount2: null, Amount3: 0 },
  { SlNo: 3, HeadName: 'O.T. Charges', Amount1: 0, Amount2: null, Amount3: 0 },
  { SlNo: 4, HeadName: 'Doctor Charges', Amount1: 0, Amount2: null, Amount3: 0 },
  { SlNo: 5, HeadName: 'Diagnostic Charges', Amount1: 0, Amount2: null, Amount3: 0 },
  { SlNo: 6, HeadName: 'Medicine Charges', Amount1: 0, Amount2: null, Amount3: 0 },
  { SlNo: 7, HeadName: 'Service Charges', Amount1: 0, Amount2: null, Amount3: 0 },
  { SlNo: 8, HeadName: 'GST Amount', Amount1: 0, Amount2: null, Amount3: 0 },
  { SlNo: 9, HeadName: 'Less Advance Receipt', Amount1: 0, Amount2: null, Amount3: 0 },
]

export async function prepareFinalBill(
  admissionId: string,
  hospitalId: number
): Promise<PreparedBill | null> {
  const admissions = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT a.*, d."Department" AS "DepartmentName", cl."Cashless" AS "CashlessName",
            doc1."Doctor" AS "Doctor1Name", doc2."Doctor" AS "Doctor2Name", doc3."Doctor" AS "Doctor3Name",
            bm."Bed" AS "BedName"
     FROM "admition" a
     LEFT JOIN "departmentindoor" d ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = a."hospital_id"
     LEFT JOIN "cashless" cl ON cl."CashlessId" = a."CashLessId" AND cl."hospital_id" = a."hospital_id"
     LEFT JOIN "doctormaster" doc1 ON doc1."DoctorId" = a."UCDoctor1Id" AND doc1."hospital_id" = a."hospital_id"
     LEFT JOIN "doctormaster" doc2 ON doc2."DoctorId" = a."UCDoctor2Id" AND doc2."hospital_id" = a."hospital_id"
     LEFT JOIN "doctormaster" doc3 ON doc3."DoctorId" = a."UCDoctor3Id" AND doc3."hospital_id" = a."hospital_id"
     LEFT JOIN "bedmaster" bm ON bm."BedId" = a."BedId" AND bm."hospital_id" = a."hospital_id"
     WHERE a."AdmitionId" = $1 AND a."hospital_id" = $2::integer
     LIMIT 1`,
    admissionId,
    hospitalId
  )
  const adm = admissions[0]
  if (!adm) return null

  // Service-charge percentage. Legacy read `DagP` from `/parameters`; the
  // migrated `dparamitersetup` has no DagP column, so it defaults to 0 (which
  // matches every existing final bill, all of which carry Service Charges 0).
  let serviceCharge = 0
  try {
    const params = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT "DagP" FROM "paramiterindoor" WHERE "hospital_id" = $1::integer LIMIT 1`,
      hospitalId
    )
    if (params[0] && params[0].DagP !== null && params[0].DagP !== undefined) {
      serviceCharge = num(params[0].DagP)
    }
  } catch {
    serviceCharge = 0
  }

  const heads = HEADS.map((h) => ({ ...h }))
  const alldtl: Array<Record<string, unknown>> = []
  const beddtl: Array<Record<string, unknown>> = []
  const now = new Date()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  const base = {
    PatientName: adm.PatientName ?? '',
    Diseasecode: adm.Diseasecode ?? '',
    Disease: '',
    Add1: adm.Add1 ?? '',
    Add2: adm.Add2 ?? '',
    Add3: adm.Add3 ?? '',
    Age: adm.Age ?? '',
    AgeType: adm.AgeType ?? '',
    Sex: adm.Sex ?? '',
  }

  // ---- Bed charges ---------------------------------------------------------
  let totalBedRate = 0
  let bedServiceChrg = 0
  const bedHistory = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT * FROM "admitionbed" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer ORDER BY "SlNo"`,
    admissionId,
    hospitalId
  )
  if (bedHistory.length > 0) {
    const bedIds = [...new Set(bedHistory.map((b) => num(b.BedId)))].filter((b) => b > 0)
    const bedPlh = bedIds.map((_, i) => `$${i + 2}`).join(',')
    const bedMasters = bedIds.length
      ? await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
          `SELECT "BedId", "Bed", "ServiceCh" FROM "bedmaster" WHERE "hospital_id" = $1::integer AND "BedId" IN (${bedPlh})`,
          hospitalId,
          ...bedIds
        )
      : []
    const bedMap = new Map(bedMasters.map((b) => [num(b.BedId), b]))

    const newBedArr: Array<Record<string, unknown>> = splitBedHistoryDateWise(bedHistory, todayStr, nowTime).map((item) => {
      const originalBedRate = num(item.BedRate)
      if (isBedPackageActive(adm, item.MyDate)) {
        return {
          ...item,
          NoofDays: 1,
          BedRate: 0,
          ToDayRate: 0,
          Rate: 0,
          RMOCh: 0,
          AtttndantCh: 0,
          originalRate: originalBedRate,
          originalRMOCh: num(item.RMOCh),
          originalAtttndantCh: num(item.AtttndantCh),
        }
      }
      return {
        ...item,
        NoofDays: 1,
        BedRate: originalBedRate,
        ToDayRate: originalBedRate,
        Rate: originalBedRate,
        originalRate: originalBedRate,
        RMOCh: num(item.RMOCh),
        AtttndantCh: num(item.AtttndantCh),
        originalRMOCh: num(item.RMOCh),
        originalAtttndantCh: num(item.AtttndantCh),
      }
    })
    beddtl.push(...newBedArr)
    totalBedRate = newBedArr.reduce((s, item) => s + num(item.ToDayRate), 0)
    for (const row of newBedArr) {
      bedServiceChrg += (bedMap.get(num(row.BedId))?.ServiceCh === 'Y' ? 1 : 0) * num(row.ToDayRate) * (serviceCharge / 100)
    }
    bedServiceChrg = Number(bedServiceChrg.toFixed(2))
    heads[0].Amount1 = totalBedRate
  }

  // ---- Other charges -------------------------------------------------------
  let totalOtherCharges = 0
  let ocServiceChrg = 0
  const ocLines = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT * FROM "admitionotherscharg" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer ORDER BY "EDate" NULLS LAST`,
    admissionId,
    hospitalId
  )
  if (ocLines.length > 0) {
    const ocMaster = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT "OtherChargesId", "OtherCharges", "ServiceCh" FROM "othercharges" WHERE "hospital_id" = $1::integer`,
      hospitalId
    )
    const ocMap = new Map(ocMaster.map((oc) => [num(oc.OtherChargesId), oc]))
    const isOcIncluded = num(adm.optotherchargeinc) === 1
    const transformed = ocLines.map((item, index) => {
      const matched = ocMap.get(num(item.OtherChargesId)) ?? {}
      const isCovered = item.Package === 'Y' && isOcIncluded
      const effectiveAmount = isCovered ? 0 : num(item.Amount)
      return {
        slno: index + 1,
        ...base,
        AdmitionDate: item.EDate || adm.AdmitionDate || '',
        PrintHead: ' ',
        SubHead: String(matched.OtherCharges ?? item.OtherCharges ?? item.SubHead ?? ''),
        Particular: `   ${num(item.Qty)} x Rs. ${num(item.Rate).toFixed(2)} `,
        Amount: effectiveAmount,
        originalAmount: num(item.Amount),
        Package: item.Package || 'N',
        TotAmount: 0,
        MyPic: '',
        scharge: isCovered ? 0 : matched.ServiceCh === 'Y' ? 1 : 0,
      }
    })
    alldtl.push(...transformed)
    totalOtherCharges = transformed.reduce((s, item) => s + num(item.Amount), 0)
    ocServiceChrg = transformed.reduce(
      (s, item) =>
        s +
        (item.scharge === 1 && item.Package !== 'Y'
          ? num(item.originalAmount ?? item.Amount) * (serviceCharge / 100)
          : 0),
      0
    )
    ocServiceChrg = Number(ocServiceChrg.toFixed(2))
    heads[1].Amount1 = totalOtherCharges
  }

  // ---- O.T. charges --------------------------------------------------------
  let totalOTCAmt = 0
  const otBills = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "OtBillId", "OtBillNo", "BillDate", "TotalAmt" FROM "otbill" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer ORDER BY "BillDate" NULLS LAST`,
    admissionId,
    hospitalId
  )
  if (otBills.length > 0) {
    const isOtIncluded = num(adm.optotinc) === 1
    const billIds = otBills.map((b) => String(b.OtBillId))
    // Placeholders start at $2: $1 is already hospital_id. Comparing the
    // varchar column to text keeps this working whether the legacy table
    // stores IDs as varchar or as numbers.
    const plh = billIds.map((_, i) => `$${i + 2}`).join(',')
    const allDetails = billIds.length
      ? await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
          `SELECT "OtBillId", "OtItemId", "Rate", "Qty", "Amount", "Package" FROM "otbilldtl" WHERE "hospital_id" = $1::integer AND "OtBillId"::text IN (${plh})`,
          hospitalId,
          ...billIds
        )
      : []
    const pkgCoveredByBill = new Map<string, number>()
    for (const d of allDetails) {
      if (d.Package === 'Y') {
        const billId = String(d.OtBillId)
        pkgCoveredByBill.set(billId, (pkgCoveredByBill.get(billId) ?? 0) + num(d.Amount))
      }
    }
    const newArr = otBills.map((item) => {
      const pkgCovered = isOtIncluded ? (pkgCoveredByBill.get(String(item.OtBillId)) ?? 0) : 0
      const effectiveAmt = num(item.TotalAmt) - pkgCovered
      return {
        slno: 400,
        ...base,
        AdmitionDate: item.BillDate,
        PrintHead: 'O.T. CHARGES',
        SubHead: item.OtBillNo,
        Particular: '',
        Amount: effectiveAmt,
        originalAmount: num(item.TotalAmt),
        packageCoveredAmt: pkgCovered,
        TotAmount: effectiveAmt,
        MyPic: '',
        scharge: 0,
      }
    })
    alldtl.push(...newArr)
    totalOTCAmt = newArr.reduce((s, item) => s + num(item.Amount), 0)
    heads[2].Amount1 = totalOTCAmt
  }

  // ---- Doctor visits -------------------------------------------------------
  let totalDOC = 0
  const docVisits = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "DoctorId", "Rate", "NoOfVisit", "Amount" FROM "doctorvisit" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`,
    admissionId,
    hospitalId
  )
  if (docVisits.length > 0) {
    const docIds = [...new Set(docVisits.map((d) => num(d.DoctorId)))].filter((d) => d > 0)
    const docPlh = docIds.map((_, i) => `$${i + 2}`).join(',')
    const doctors = docIds.length
      ? await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
          `SELECT "DoctorId", "Doctor" FROM "doctormaster" WHERE "hospital_id" = $1::integer AND "DoctorId" IN (${docPlh})`,
          hospitalId,
          ...docIds
        )
      : []
    const docMap = new Map(doctors.map((d) => [num(d.DoctorId), d]))
    const updatedDOC = docVisits.map((item, index) => ({
      slno: 500 + index,
      ...base,
      AdmitionDate: adm.AdmitionDate ?? '',
      PrintHead: 'DOCTOR VISIT',
      SubHead: String(docMap.get(num(item.DoctorId))?.Doctor ?? ''),
      Particular: `${num(item.NoOfVisit)}   /VISIT X Rs. ${num(item.Rate)}`,
      Amount: num(item.Amount),
      TotAmount: 0,
      MyPic: '',
      scharge: 0,
    }))
    alldtl.push(...updatedDOC)
    totalDOC = updatedDOC.reduce((s, item) => s + num(item.Amount), 0)
    heads[3].Amount1 = totalDOC
  }

  // ---- Diagnostic charges --------------------------------------------------
  let totalDiag = 0
  const cases = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT * FROM "case01" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer ORDER BY "CaseDate" NULLS LAST`,
    admissionId,
    hospitalId
  )
  if (cases.length > 0) {
    const caseIds = cases.map((c) => String(c.CaseId))
    const plh = caseIds.map((_, i) => `$${i + 2}`).join(',')
    const [caseDtlRows, mrRows] = await Promise.all([
      prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT * FROM "casedtl01" WHERE "hospital_id" = $1::integer AND "CaseId" IN (${plh})`,
        hospitalId,
        ...caseIds
      ),
      prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT "ReffId", "Amount", "DiscAmt" FROM "moneyreceipt01" WHERE "hospital_id" = $1::integer AND "ReffId" IN (${plh}) ORDER BY "ReceiptDate" ASC NULLS LAST, "ReceiptTime" ASC NULLS LAST, "ReceiptId" ASC`,
        hospitalId,
        ...caseIds
      ),
    ])
    const dtlByCase = new Map<string, Array<Record<string, unknown>>>()
    for (const d of caseDtlRows) {
      const key = String(d.CaseId)
      if (!dtlByCase.has(key)) dtlByCase.set(key, [])
      dtlByCase.get(key)!.push(d)
    }
    const mrByCase = new Map<string, Array<Record<string, unknown>>>()
    for (const m of mrRows) {
      const key = String(m.ReffId)
      if (!mrByCase.has(key)) mrByCase.set(key, [])
      mrByCase.get(key)!.push(m)
    }

    const isDiagIncluded = num(adm.optdiagoinc) === 1
    let totalPackageCoveredDiag = 0
    for (const d of caseDtlRows) {
      if (isDiagIncluded && d.ComYN === 'Y') totalPackageCoveredDiag += num(d.Rate)
    }

    const diagDataWithCalc = cases.map((item) => {
      const receipts = mrByCase.get(String(item.CaseId)) ?? []
      let posPaid = 0
      let refundAmt = 0
      let hasRefund = false
      for (const mr of receipts) {
        const amt = num(mr.Amount)
        if (amt > 0) posPaid += amt
        else if (amt < 0) {
          refundAmt += Math.abs(amt)
          hasRefund = true
        }
      }
      const netPaid = Math.max(0, posPaid - refundAmt)
      const caseDtls = dtlByCase.get(String(item.CaseId)) ?? []
      let activeTestsTotal = 0
      let cancelledTestsTotal = 0
      if (caseDtls.length > 0) {
        for (const dtl of caseDtls) {
          const r = num(dtl.Rate)
          const isCancelled =
            String(dtl.CancelTast) === '1' || String(dtl.CancelTast) === 'Y' || String(dtl.Cancel) === '1'
          if (isCancelled) cancelledTestsTotal += r
          else activeTestsTotal += r
        }
      } else {
        cancelledTestsTotal = num(item.CTestAmt)
        activeTestsTotal = Math.max(0, (num(item.GrossAmt) || num(item.Total)) - cancelledTestsTotal)
      }
      const allTestsCancelled = caseDtls.length > 0 && activeTestsTotal === 0 && cancelledTestsTotal > 0
      const isCaseCancelled =
        num(item.CancelTest) === 1 ||
        String(item.Cancel) === '1' ||
        String(item.Cancel) === 'Y' ||
        allTestsCancelled ||
        (num(item.CTestAmt) > 0 && num(item.GrossAmt) === 0)
      const effectiveTotal = isCaseCancelled ? 0 : activeTestsTotal
      const baseDisc = Math.max(num(item.DescAmt) || num(item.Desc), num(receipts[0]?.DiscAmt))
      const subDisc = receipts.slice(1).reduce((s, m) => s + num(m.DiscAmt), 0)
      const disc = baseDisc + subDisc
      const due =
        effectiveTotal === 0 || (hasRefund && netPaid === 0)
          ? 0
          : Math.max(0, effectiveTotal - netPaid - disc)
      return { ...item, calculatedDue: due }
    })

    totalDiag = diagDataWithCalc.reduce((s, item) => s + num(item.calculatedDue), 0)
    totalDiag = Math.max(0, totalDiag - totalPackageCoveredDiag)
    heads[4].Amount1 = totalDiag

    const newArr = cases.map((item) => ({
      AdmitionDate: item.CaseDate,
      PatientName: item.PatientName ?? '',
      Diseasecode: item.Diseasecode ?? '',
      Disease: item.Disease ?? '',
      Add1: item.Add1 ?? '',
      Add2: item.Add2 ?? '',
      Add3: item.Add3 ?? '',
      Age: item.Age ?? '',
      AgeType: item.AgeType ?? '',
      Sex: item.Sex ?? '',
      SubHead: String(item.CaseNo ?? ''),
      Amount: num(item.Amount),
      TotAmount: item.TotAmount ?? 0,
      MyPic: item.MyPic ?? '',
      scharge: item.scharge ?? 0,
      PrintHead: 'Diagnostic Charges',
    }))
    alldtl.push(...newArr)
  }

  // ---- Less advance receipts ----------------------------------------------
  // Indoor advances live in `indoormoneyreecipt` (keyed by RefferenceId =
  // AdmitionId or AdmitionNo), mirroring legacy `fetchLessAdv`, which reads
  // that table — not `moneyreceipt01` (OPD case receipts).
  let totalLessAdv = 0
  const PAY_LABEL: Record<string, string> = {
    '0': 'Cash',
    '1': 'Cheque',
    '2': 'Card',
    '3': 'UPI',
    '4': 'Online',
  }
  const lessAdv = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT * FROM "indoormoneyreecipt" WHERE "hospital_id" = $2::integer AND ("RefferenceId" = $1 OR "RefferenceId" = $3) ORDER BY "ReceiptDate" NULLS LAST`,
    admissionId,
    hospitalId,
    String(adm.AdmitionNo ?? '')
  )
  if (lessAdv.length > 0) {
    totalLessAdv = lessAdv.reduce((s, item) => s + num(item.Amount), 0)
    const baseSlno = alldtl.length
    alldtl.push(
      ...lessAdv.map((item, i) => ({
        ...item,
        slno: baseSlno + 1 + i,
        PrintHead: 'Less Advance Receipt',
        SubHead: String(item.MoneyreeciptNo ?? item.MoneyreeciptId ?? 'Advance'),
        Particular: PAY_LABEL[String(item.PaymentType)] ?? '',
        Amount: num(item.Amount),
        AdmitionDate: item.ReceiptDate ?? '',
        TotAmount: 0,
        MyPic: '',
        scharge: 0,
      }))
    )
    heads[8].Amount1 = totalLessAdv
  }

  // ---- Service charges -----------------------------------------------------
  const serviceChrgCalculated = Number((bedServiceChrg + ocServiceChrg).toFixed(2))
  heads[6].Amount1 = serviceChrgCalculated
  if (serviceChrgCalculated !== 0) {
    alldtl.push({
      slno: 999999999999999,
      ...base,
      AdmitionDate: adm.AdmitionDate ?? '',
      PrintHead: 'SERVICE CHARGES',
      SubHead: 'SERVICE CHARGES',
      Particular: '',
      Amount: serviceChrgCalculated,
      TotAmount: 0,
      MyPic: '',
      scharge: 0,
    })
  }

  // ---- Package amount ------------------------------------------------------
  const packageAmt = activePackages(adm).reduce((s, p) => s + num(p.PackageAmount), 0)

  const larAmt = totalLessAdv
  const total = heads.reduce((s, h) => s + num(h.Amount1), 0)
  const netBal = total - 2 * larAmt + packageAmt
  const grossCharges = total - larAmt + packageAmt

  return {
    admission: adm,
    heads,
    alldtl,
    beddtl,
    itmdtl: [],
    fbdtl: [],
    serviceCharge,
    serviceChrgCalculated,
    packageAmt,
    netBal,
    grossCharges,
    larAmt,
  }
}