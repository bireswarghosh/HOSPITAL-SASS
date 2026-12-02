/**
 * Adapter: builds the legacy print-function inputs (`billData1`,
 * `defaultInvoiceData`, OT detail objects) from the saved Next.js
 * `BillBundle` + the settlement numbers the detail screen already computes.
 *
 * Row shapes mirror `FinalBillingAddCopy.jsx` exactly:
 *   bedCharges    [date, bed, "1", rate, rate]
 *   otCharges     [date, otBillNo, total]
 *   doctorVisits  [date, subHead, particular/0, particularX1, amount]
 *   services      [date, subHead, particularx0, particularx1, amount]
 *   investigations[date, caseNo, amount]
 *   serviceCharges[date, subHead, "1", amount, amount]
 */

export type ReportDtlRow = {
  AdmitionDate?: string | null
  SubHead?: string | null
  Particular?: string | null
  Amount?: number | null
}

export type ReportItmRow = {
  ItemId?: number | null
  BillAmt?: number | null
  DiscAmt?: number | null
  RefAmt?: number | null
  BalAmt?: number | null
}

export type ReportBedRow = {
  MyDate?: string | null
  BedId?: number | null
  BedRate?: number | null
  ToDayRate?: number | null
}

export type ReportPackage = {
  name: string
  startDate: string
  endDate: string
  amount: number
}

export type ReportBillSource = {
  BillNo?: string | null
  BillDate?: string | null
  BillTime?: string | null
  ReleaseTime?: string | null
  ReffId?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  AdmitionNo?: string | null
  AdmitionDate?: string | null
  AdmitionTime?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  Doctor1Name?: string | null
  CashlessName?: string | null
  headTotals: Array<{ name: string; amount: number }>
  packages: ReportPackage[]
  bedRows: ReportDtlRow[]
  bedDtl: ReportBedRow[]
  otRows: ReportDtlRow[]
  doctorRows: ReportDtlRow[]
  othersRows: ReportDtlRow[]
  diagRows: ReportDtlRow[]
  serviceRows: ReportDtlRow[]
  larAmt: number
  grossCharges: number
  approval: number
  discount: number
  netDue: number
}

export type ReportOptions = {
  showServiceChg: boolean
  showPackageDetail: boolean
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/** dd/mm/yyyy for print rows (legacy `toLocalFormattedDateStr` equivalent). */
export function printDate(value: unknown): string {
  if (!value) return ''
  const s = String(value).trim()
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`
  if (s.includes('/')) return s.split('T')[0]
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return ''
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${day}/${m}/${d.getFullYear()}`
}

const money2 = (n: number) =>
  num(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function headTotal(src: ReportBillSource, name: string): number {
  return num(src.headTotals.find((h) => h.name === name)?.amount)
}

const HOSPITAL = {
  hospitalName: 'LORDS HEALTH CARE (NURSING HOME)',
  address: '13/3, Circular 2nd Bye Lane, Kona Expressway, Shibpur, Howrah-711 102, W.B.',
  phone: '8272904444',
  helpline: '7003378414',
  tollFree: '1800-309-0895',
  email: 'patientdesk@lordshealthcare.org',
  website: 'www.lordshealthcare.org',
}

/** Legacy `billData1` shape for handlePrint1/3/4/5/7. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildBillData1(src: ReportBillSource, opts: ReportOptions): any {
  const bedRows =
    src.bedRows.length > 0
      ? src.bedRows.map((r) => [
          printDate(r.AdmitionDate),
          r.SubHead || 'Bed',
          '1',
          num(r.Amount),
          num(r.Amount),
        ])
      : src.bedDtl.map((r) => [
          printDate(r.MyDate),
          r.BedId != null ? `Bed #${r.BedId}` : 'Bed',
          '1',
          num(r.BedRate ?? r.ToDayRate),
          num(r.BedRate ?? r.ToDayRate),
        ])

  return {
    packages: opts.showPackageDetail ? src.packages : [],
    ...HOSPITAL,
    logoTimestamp: Date.now(),
    patient: {
      name: src.PatientName || '',
      address: src.Add1 || '',
      address2: src.Add2 || '',
      address3: src.Add3 || '',
      contact: src.PhoneNo || '',
      age: `${src.Age ?? ''} ${src.AgeType || 'Y'}`,
      sex: src.Sex || '',
    },
    billNo: src.BillNo || '',
    ipdNo: src.AdmitionNo || src.ReffId || '',
    admissionDate: `${printDate(src.AdmitionDate)} Time: ${src.AdmitionTime || ''}`,
    dischargeDate: `${printDate(src.BillDate)} Time: ${src.ReleaseTime || ''}`,
    dischargeType: '',
    doctor: src.Doctor1Name || '',
    bedNo: '',
    billDate: printDate(src.BillDate),
    bedCharges: {
      rows: bedRows.length > 0 ? bedRows : [['', '', '', '', '']],
      total: money2(headTotal(src, 'Bed Charges')),
    },
    otCharges: {
      rows:
        src.otRows.length > 0
          ? src.otRows.map((r) => [printDate(r.AdmitionDate), r.SubHead || '', num(r.Amount)])
          : [['', '', '']],
      total: money2(headTotal(src, 'O.T. Charges')),
    },
    doctorVisits: {
      rows:
        src.doctorRows.length > 0
          ? src.doctorRows.map((r) => [
              printDate(r.AdmitionDate),
              r.SubHead || '',
              (r.Particular ?? '').trim().split('/')[0] || '',
              (r.Particular ?? '').trim().split('X')[1] || '',
              num(r.Amount),
            ])
          : [['', '', '', '', '']],
      total: money2(headTotal(src, 'Doctor Charges')),
    },
    services: {
      rows: src.othersRows.map((r) => [
        printDate(r.AdmitionDate),
        r.SubHead || '',
        (r.Particular ?? '').trim().split('x')[0] || '',
        (r.Particular ?? '').trim().split('x')[1] || '',
        num(r.Amount),
      ]),
      total: money2(headTotal(src, 'Others Charges')),
    },
    investigations: {
      rows: src.diagRows.map((r) => [printDate(r.AdmitionDate), r.SubHead || '', num(r.Amount)]),
      total: money2(headTotal(src, 'Diagnostic Charges')),
    },
    serviceCharges: opts.showServiceChg
      ? {
          rows:
            src.serviceRows.length > 0
              ? src.serviceRows.map((r) => [
                  printDate(r.AdmitionDate),
                  r.SubHead || '',
                  '1',
                  num(r.Amount),
                  num(r.Amount),
                ])
              : [['-', '', '', '', '']],
          total: money2(headTotal(src, 'Service Charges')),
        }
      : { rows: [], total: money2(0) },
    grandTotal: src.grossCharges,
    advancePaid: src.larAmt,
    insuranceApproval: num(src.approval),
    nonPayable: '',
    billedBy: 'Admin',
    discount: num(src.discount),
    due: src.netDue,
  }
}

/** Legacy `defaultInvoiceData` shape for handlePrint2 (Diagnostic Detail). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildInvoiceData(src: ReportBillSource): any {
  const address = [src.Add1, src.Add2, src.Add3].filter(Boolean).join(', ')
  return {
    hospital: {
      name: HOSPITAL.hospitalName,
      hospitalName: HOSPITAL.hospitalName,
      address: HOSPITAL.address,
      addressDetails: HOSPITAL.address,
      phone: HOSPITAL.phone,
      helpline: HOSPITAL.helpline,
      email: HOSPITAL.email,
      website: HOSPITAL.website,
      logoTimestamp: Date.now(),
    },
    patient: {
      name: src.PatientName || '',
      address,
      doctor: src.Doctor1Name || '',
      billNo: src.BillNo || '',
      age: `${src.Age ?? ''} ${src.AgeType || 'Y'}`,
      sex: src.Sex || '',
      admDate: `${printDate(src.AdmitionDate)} Time: ${src.AdmitionTime || ''}`,
      disDate: `${printDate(src.BillDate)} Time: ${src.ReleaseTime || ''}`,
      regdNo: src.AdmitionNo || src.ReffId || '',
      billDate: printDate(src.BillDate),
    },
    printBy: '',
    groups: [
      {
        CaseDate: src.BillDate || '',
        CaseNo: '',
        tests: src.diagRows.map((r) => ({
          TestName: r.SubHead || '',
          CancelTast: 0,
          DeliveryDate: '',
          Rate: num(r.Amount),
        })),
      },
    ],
  }
}

/** OT detail objects for handleprint6, derived from the saved OT rows. */
export function buildOtPrintData(src: ReportBillSource): {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  otObj: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  otCharges: any[]
} {
  const otTotal = src.otRows.reduce((s, r) => s + num(r.Amount), 0)
  const first = src.otRows[0]
  return {
    otObj: {
      OtBillNo: first?.SubHead || '',
      BillDate: src.BillDate || '',
      PatientName: src.PatientName || '',
      AdmitionId: src.AdmitionNo || src.ReffId || '',
      AdmitionNo: src.AdmitionNo || src.ReffId || '',
      OTname: first?.SubHead || 'OT',
      OTType: '',
      SergonDocName: src.Doctor1Name || '-',
      AnesthesiaDocName: '-',
      OthersDocName: '-',
      anttype: '-',
      OTHr: 0,
      OTMinit: 0,
      OTAmt: otTotal,
      AnesthesiaAmt: 0,
      OthersDocAmt: 0,
      SergonDocAmt: 0,
      MedicineAmt: 0,
    },
    otCharges: src.otRows.map((r) => ({
      name: r.SubHead || 'OT Charge',
      Qty: 1,
      Unit: '',
      Rate: num(r.Amount),
      Amount: num(r.Amount),
    })),
  }
}
