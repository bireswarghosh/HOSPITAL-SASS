/**
 * Field map for the Diagnostic Parameter Setup screen.
 *
 * The legacy page (templates/DiagnosisMaster/DiagnosticParameterSetup.jsx) posts
 * field names that mostly do NOT exist in the dparamitersetup table - e.g. it
 * sends `SaleACHead`, `TRFDepartmentWise`, `CaseNoStartFrom`, `LeucocytesInLakh`
 * where the real columns are `BillACId`, `DeptYN`, `CaseStNo`, `LeucoInLakh`. It
 * also binds `SingleDoctorForCommition` to two different labels. These definitions
 * use the real column names and keep the legacy labels for familiarity.
 *
 * The column list doubles as a write whitelist for the API.
 */

export type FieldType = 'yn' | 'text' | 'int' | 'float' | 'date' | 'area'

export type Field = {
  col: string
  label: string
  type: FieldType
  hint?: string
  /** varchar(n) limit from the live table, so an over-long value is a 400 not a 500. */
  max?: number
}

export type Section = { title: string; blurb: string; accent: string; fields: Field[] }

const yn = (col: string, label: string): Field => ({ col, label, type: 'yn' })
const txt = (col: string, label: string, max?: number): Field => ({ col, label, type: 'text', max })
const int = (col: string, label: string): Field => ({ col, label, type: 'int' })
const flt = (col: string, label: string): Field => ({ col, label, type: 'float' })
const dt = (col: string, label: string): Field => ({ col, label, type: 'date' })
const area = (col: string, label: string, max?: number): Field => ({ col, label, type: 'area', max })

export const SECTIONS: Section[] = [
  {
    title: 'Case & Report Naming',
    blurb: 'Prefixes and numbering used on case, report and barcode',
    accent: 'from-slate-700 to-slate-800',
    fields: [
      txt('CasePrefix', 'Case Prefix', 8),
      txt('PatientPrefix', 'Patient Prefix', 8),
      int('CaseStNo', 'Case No. Start From'),
      yn('ManualCace', 'Manual Case No.'),
      yn('AgentCase', 'Case Prefix Agent Short Name Wise'),
      yn('AgentPref', 'Agent Prefix'),
      yn('eyecaseno', 'Case No. Generate for Eye'),
      yn('casenoipdopdwise', 'Case No. IPD / OPD Wise'),
      txt('OnDeliveryDay', 'On Delivery Day', 20),
      txt('AfterDeliveryDay', 'After Delivery Day', 20),
      dt('EftDate', 'Effective Date'),
      int('Chield', 'Child Age'),
    ],
  },
  {
    title: 'Account Heads',
    blurb: 'Ledger account ids printed on money receipts',
    accent: 'from-emerald-600 to-teal-700',
    fields: [
      int('BillACId', 'Sale A/c Head'),
      int('DalyCashAcId', 'Cash / Posting A/c Head'),
      int('PurAcId', 'Purchase A/c Head'),
      int('VatAC', 'Vat A/c Head'),
      int('DisdAcId', 'Discount A/c Head'),
      int('DoctorId', 'Default Doctor Id'),
      int('HomeVisitTestId', 'Home Visit Test Id'),
      flt('healthfees', 'Health Card Fees'),
      txt('EMail', 'Email', 50),
      txt('DiagComp', 'Diagnostic Company Name', 80),
    ],
  },
  {
    title: 'Case Entry Behaviour',
    blurb: 'What the case entry screen allows and requires',
    accent: 'from-indigo-600 to-violet-700',
    fields: [
      yn('Company', 'Company Enable'),
      yn('Indoor', 'Indoor Enable'),
      yn('Labaratory', 'Laboratory Enable'),
      yn('Agent', 'Agent Enable'),
      yn('OutSource', 'Out Source'),
      yn('UHID', 'UHID Required'),
      int('CaseEntryWindow', 'Case Entry Form Window'),
      yn('CaseDtlEdit', 'Case Detail Edit'),
      yn('editinclassentry', 'Edit in Case Entry'),
      yn('FullPayment', 'Full Payment in Case Entry'),
      yn('pandt', 'Profile and Test All in Case Entry'),
      yn('ReptTest', 'Repeat Test in Case Entry'),
      yn('PView', 'Picklist View'),
      yn('CaseDiscYN', 'Discount Format Disable'),
      yn('DepRateYN', 'Rate in Department Slip'),
      yn('RateEdiyYN', 'Rate Editable in Case Entry'),
      yn('DeptYN', 'TRF Department Wise'),
      yn('SubDeptYN', 'TRF Sub Department Wise'),
      yn('agentcomissioninhealth', 'Agent Commission in Health Card'),
      yn('OPDDefault', 'Default OPD'),
      yn('DrComIPD', 'Doctor Commission without IPD'),
      yn('AgentRr', 'Agent Commission in Case'),
      yn('SingleDoctor', 'Single Doctor For Commission'),
    ],
  },
  {
    title: 'Lab & Reporting',
    blurb: 'Report layout, counters and pathologist login',
    accent: 'from-cyan-600 to-sky-700',
    fields: [
      yn('LabSlNo', 'Lab Sl. No. in Reporting'),
      yn('LeucoInLakh', 'Leucocytes in Lakh'),
      yn('PlatlateC', 'Platelets in Lakh'),
      yn('colourlab', 'No Colour in Lab Query'),
      yn('rcvinlq', 'Total Received in Lab Query'),
      yn('tcodeseasch', 'Test Code Wise Search'),
      yn('PrfWithTest', 'Profile Report Shown With Test'),
      yn('deptprint', 'Department Print Automatically'),
      yn('report2ndprintyn', 'Report Print 2nd Without Admin'),
      yn('PLoginYN', 'Pathologist Login Required'),
      yn('DscriptFrmt', 'New Description Format'),
      area('PrepheralSmear1', 'Peripheral Smear Study - Line 1'),
      area('PrepheralSmear2', 'Peripheral Smear Study - Line 2'),
      area('PrepheralSmear3', 'Peripheral Smear Study - Line 3'),
    ],
  },
  {
    title: 'Barcode & Printing',
    blurb: 'Barcode, stationary and money receipt layout',
    accent: 'from-amber-500 to-orange-600',
    fields: [
      yn('BarCodeYN', 'Bar Code Print'),
      yn('PPBarCodeYN', 'Pre-Printed Barcode'),
      yn('PPBarCodeCaseYN', 'Pre-Printed Barcode in Case'),
      yn('BarRT', 'Barcode Right Side'),
      yn('PrePrented', 'Report Pre-Printed Stationary'),
      txt('BarCodePrinter', 'Bar Code Printer Name', 150),
      int('DirectPrnt', 'Direct Print'),
      int('NoOfBillCopy', 'No. of Bill Copies'),
      yn('MoneyReceipt', 'Money Receipt Format'),
      yn('BillHeader', 'Money Receipt Header'),
      yn('BillDos', 'Money Receipt DOS Print'),
      int('MFormatId', 'Money Receipt Format Id'),
      yn('HeaderBox', 'Money Receipt Header Box'),
      yn('Footer', 'Money Receipt Footer'),
      yn('MRLAllYN', 'Money Receipt Ledger - Userwise [ALL]'),
      yn('ZeroMR', 'Zero Money Receipt'),
      yn('IPDRec', 'Receive Payment for IPD'),
      int('BloodFrmtWindow', 'Blood Format Window'),
      int('HeadSpace', 'Head Space'),
    ],
  },
  {
    title: 'Stock & Schedule',
    blurb: 'Opening stock and billing behaviour',
    accent: 'from-rose-600 to-pink-700',
    fields: [
      flt('OpeningStock', 'Opening Balance'),
      dt('OpnStckSrtDt', 'Starting Date'),
      yn('BSSTYPE', 'BSS Type'),
      yn('AgentPref', 'Agent Prefix in Case No.'),
    ],
  },
  {
    title: 'Receipt Remarks',
    blurb: 'Free text printed on receipts and reports',
    accent: 'from-slate-600 to-slate-700',
    fields: [
      area('Remarks', 'Money Receipt Remarks', 80),
      area('SpRemarks', 'Special Remarks For Report', 250),
      int('SpRemTag', 'Special Remarks Tag'),
      txt('BillHedder', 'Bill Header Text', 1),
    ],
  },
]

/** Every writable column, de-duplicated (SECTIONS may repeat a column). */
export const ALL_FIELDS: Field[] = Array.from(
  new Map(SECTIONS.flatMap((s) => s.fields).map((f) => [f.col, f])).values()
)

/**
 * A Map, not a plain object: looking up `__proto__` on an object literal
 * returns Object.prototype (truthy) and would slip past the write whitelist.
 */
export const FIELD_BY_COL: ReadonlyMap<string, Field> = new Map(
  ALL_FIELDS.map((f) => [f.col, f])
)

/** Explicit SQL cast per UI type, so a text box can never corrupt a numeric column. */
export function castFor(type: FieldType): string {
  switch (type) {
    case 'int':
      return '::integer'
    case 'float':
      return '::double precision'
    case 'date':
      return '::timestamp'
    default:
      return '::text'
  }
}

/** Empty / zero value used when a field is cleared. */
export function emptyFor(type: FieldType): string | number | null {
  switch (type) {
    case 'int':
    case 'float':
      return 0
    default:
      return null
  }
}
