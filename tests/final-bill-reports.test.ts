/**
 * Final-bill report smoke test: executes every report builder with stubbed
 * browser globals and asserts non-empty, patient-specific HTML output.
 */
import { describe, expect, it, vi } from 'vitest'
import {
  handlePrint1,
  handlePrint2,
  handlePrint3,
  handlePrint4,
  handlePrint5,
  handlePrint7,
  handleprint6,
} from '@/components/fina-bill-copy/final-bill-print-func'
import {
  buildBillData1,
  buildInvoiceData,
  buildOtPrintData,
  type ReportBillSource,
} from '@/components/fina-bill-copy/final-bill-report-data'
import {
  captureReportHtml,
  type ExtraReportSource,
  printApprovalCopy,
  printDoctorVisit,
  printExtraCharges,
  printMedicineDetail,
  printNonPayable,
  printOthersCopy,
  printPackagePpn,
} from '@/components/fina-bill-copy/final-bill-extra-reports'

const writes: string[] = []
const fakeWindow = {
  open: vi.fn(() => ({
    document: {
      open: () => {},
      write: (h: string) => writes.push(h),
      close: () => {},
    },
    focus: () => {},
    print: () => {},
    close: () => {},
  })),
  alert: vi.fn(),
} as unknown as Window & typeof globalThis

vi.stubGlobal('window', fakeWindow)
vi.stubGlobal('alert', vi.fn())
vi.stubGlobal('document', {
  createElement: () => ({
    style: {},
    contentWindow: { document: {}, focus: () => {}, print: () => {} },
  }),
  body: { appendChild: () => {}, removeChild: () => {} },
})
vi.stubGlobal('localStorage', {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
})

const src: ReportBillSource = {
  BillNo: 'F-999889/26-27',
  BillDate: '2026-09-28',
  BillTime: '10:00 AM',
  ReleaseTime: '11:00 AM',
  ReffId: '000646/26-27',
  PatientName: 'Test Patient',
  PhoneNo: '9876543210',
  AdmitionNo: '000646/26-27',
  AdmitionDate: '2026-09-20',
  AdmitionTime: '09:00 AM',
  Age: 45,
  AgeType: 'Y',
  Sex: 'M',
  Add1: 'Addr 1',
  Add2: 'Addr 2',
  Add3: 'Addr 3',
  Doctor1Name: 'Dr Test',
  CashlessName: 'TPA CARE',
  headTotals: [
    { name: 'Bed Charges', amount: 5000 },
    { name: 'O.T. Charges', amount: 12000 },
    { name: 'Doctor Charges', amount: 3000 },
    { name: 'Others Charges', amount: 1500 },
    { name: 'Diagnostic Charges', amount: 2500 },
    { name: 'Service Charges', amount: 800 },
  ],
  packages: [{ name: 'Test Package', startDate: '20/09/2026', endDate: '27/09/2026', amount: 10000 }],
  bedRows: [{ AdmitionDate: '2026-09-20', SubHead: 'General Bed', Amount: 1000 }],
  bedDtl: [],
  otRows: [{ AdmitionDate: '2026-09-21', SubHead: 'OT-001', Amount: 12000 }],
  doctorRows: [{ AdmitionDate: '2026-09-21', SubHead: 'Dr Test', Particular: '1x1500', Amount: 1500 }],
  othersRows: [{ AdmitionDate: '2026-09-22', SubHead: 'Oxygen', Particular: '2x250', Amount: 500 }],
  diagRows: [{ AdmitionDate: '2026-09-22', SubHead: 'CBC', Amount: 400 }],
  serviceRows: [{ AdmitionDate: '2026-09-23', SubHead: 'Nursing', Amount: 800 }],
  larAmt: 5000,
  grossCharges: 34800,
  approval: 10000,
  discount: 500,
  netDue: 19300,
}

const extra: ExtraReportSource = {
  billNo: 'F-999889/26-27',
  billDate: '28/09/2026',
  patientName: 'Test Patient',
  address: 'Addr 1, Addr 2, Addr 3',
  phone: '9876543210',
  age: '45 Y',
  sex: 'M',
  admNo: '000646/26-27',
  admDate: '20/09/2026 Time: 09:00 AM',
  disDate: '28/09/2026 Time: 11:00 AM',
  doctor: 'Dr Test',
  department: 'General',
  tpaName: 'TPA CARE',
  gross: 34800,
  advance: 5000,
  netBal: 29800,
  approval: 10000,
  patientShare: 19800,
  discount: 500,
  due: 19300,
  packageAmt: 10000,
  packages: src.packages,
  othersRows: src.othersRows,
  serviceRows: src.serviceRows,
  doctorRows: src.doctorRows,
  medicineRows: [{ ItemId: 1, BillAmt: 1200, DiscAmt: 100, RefAmt: 0, BalAmt: 1100 }],
  gstRows: [{ ItemId: 9, BillAmt: 216, DiscAmt: 0, RefAmt: 0, BalAmt: 216 }],
}

const opts = { showServiceChg: true, showPackageDetail: true }

describe('legacy report builders', () => {
  it.each([
    ['billSummary', () => handlePrint1(buildBillData1(src, opts)), 'BILL SUMMARY'],
    ['patientCopy', () => handlePrint3(buildBillData1(src, opts)), 'Test Patient'],
    ['indoorCopy', () => handlePrint4(buildBillData1(src, opts)), 'Test Patient'],
    ['estimate', () => handlePrint5(buildBillData1(src, opts)), 'Test Patient'],
    ['dateWise', () => handlePrint7(buildBillData1(src, opts)), 'Test Patient'],
    ['diagnosticDetail', () => handlePrint2(buildInvoiceData(src)), 'CBC'],
    [
      'otBillDetail',
      () => {
        const { otObj, otCharges } = buildOtPrintData(src)
        handleprint6(otObj, otCharges)
      },
      'OT-001',
    ],
  ])('%s prints patient-specific HTML', (_name, run, marker) => {
    writes.length = 0
    run()
    expect(writes.length).toBeGreaterThan(0)
    expect(writes.join('')).toContain(marker)
  })
})

describe('new report builders', () => {
  it.each([
    ['medicineDetail', () => printMedicineDetail(extra, opts), 'MEDICINE DETAIL'],
    ['doctorVisit', () => printDoctorVisit(extra, opts), 'DOCTOR VISIT'],
    ['approvalCopy', () => printApprovalCopy(extra, opts), 'APPROVAL COPY'],
    ['othersCopy', () => printOthersCopy(extra, opts), 'OTHERS COPY'],
    ['extraCharges', () => printExtraCharges(extra, opts), 'EXTRA CHARGES'],
    ['packagePpn', () => printPackagePpn(extra, opts), 'PACKAGE PPN'],
    ['nonPayable', () => printNonPayable(extra, opts), 'NON PAYABLE'],
  ])('%s prints patient-specific HTML', (_name, run, marker) => {
    writes.length = 0
    run()
    expect(writes.length).toBeGreaterThan(0)
    const html = writes.join('')
    expect(html).toContain(marker)
    expect(html).toContain('Test Patient')
  })

  it('captureReportHtml grabs the same document for export', () => {
    const html = captureReportHtml(() => handlePrint1(buildBillData1(src, opts)))
    expect(html).toContain('BILL SUMMARY')
    expect(html).toContain('Test Patient')
  })
})
