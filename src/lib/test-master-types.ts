export const TEST_NAME_MAX = 50
export const REPORTING_NAME_MAX = 50
export const METHOD_MAX = 50
export const TEST_CODE_MAX = 10
export const SM_TYPE_MAX = 20
export const DELIVERY_MAX = 4
export const ACTUAL_COL_NAME_MAX = 100
export const FILE_NAME_MAX = 100
export const GOOGLE_DOC_ID_MAX = 255
export const FORMULA_MAX = 200
export const INTRO_MAX = 2000
export const INTERPRETATION_MAX = 4000

export const DEFAULT_LIMIT = 20
export const MAX_LIMIT = 100

export function defaultTestPageSize(): number {
  return DEFAULT_LIMIT
}

export const YES_NO = [
  { value: 0, label: 'No' },
  { value: 1, label: 'Yes' },
] as const

export const DESC_FORMATS = [
  { value: 0, label: '0 - Plain text' },
  { value: 1, label: '1 - Word document' },
  { value: 2, label: '2 - Google document' },
  { value: 3, label: '3 - Custom HTML' },
  { value: 4, label: '4 - PDF' },
  { value: 5, label: '5 - Image' },
  { value: 6, label: '6 - Formula' },
] as const

export const RATE_FIELDS = [
  { key: 'Rate', label: 'Rate' },
  { key: 'ARate', label: 'IPD Rate' },
  { key: 'ICURate', label: 'ICU Rate' },
  { key: 'CABRate', label: 'CAB Rate' },
  { key: 'SUITRate', label: 'Suit Rate' },
  { key: 'cost', label: 'Cost' },
] as const

export type RateFieldKey = (typeof RATE_FIELDS)[number]['key']

export const TOP_FLAGS = [
  { key: 'NotReq', label: 'Not Required' },
  { key: 'agent', label: 'Agent' },
  { key: 'NSBilling', label: 'NS Billing' },
] as const

export const BOTTOM_FLAGS = [
  { key: 'RateEdit', label: 'Rate Edit' },
  { key: 'IsFormulative', label: 'Is Formulative' },
  { key: 'FForm', label: 'F-Form' },
  { key: 'IsProfile', label: 'Profile' },
  { key: 'OutSource', label: 'Outsourced' },
  { key: 'cNotReq', label: 'Chargeable Not Required' },
] as const

export const FLAG_FIELDS = [...TOP_FLAGS, ...BOTTOM_FLAGS] as const

export type FlagFieldKey = (typeof FLAG_FIELDS)[number]['key']

export type TestMasterRow = {
  TestId: number
  Test: string | null
  ReportingName: string | null
  SubDepartmentId: number | null
  Method: string | null
  Rate: number | null
  DescFormat: number | null
  DeliveryAfter: number | null
  Introduction: string | null
  Delivery: string | null
  Interpretation: string | null
  ARate: number | null
  BRate: number | null
  RSlNo: number | null
  TestCode: string | null
  NotReq: number | null
  RateEdit: number | null
  FForm: number | null
  SMType: string | null
  OutSource: number | null
  IsFormulative: number | null
  FormulaText: string | null
  FormulaValue: string | null
  NABLTag: number | null
  IsDisc: number | null
  NSBilling: number | null
  ICURate: number | null
  CABRate: number | null
  SUITRate: number | null
  SampleTypeId: number | null
  ActualColName: string | null
  IsProfile: number | null
  agent: number | null
  cNotReq: number | null
  cost: number | null
  Active: number | null
  file_name: string | null
  html_content: string | null
  google_doc_id: string | null
  hospital_id: number | null
}

export type SubDepartmentRow = {
  SubDepartmentId: number
  SubDepartment: string | null
  DepartmentId: number | null
  Department: string | null
  DepShName: string | null
}

export type SampleTypeOption = {
  SampleTypeId: number
  SampleType: string | null
  Colour: string | null
}

export type TestMasterForm = {
  Test: string
  ReportingName: string
  TestCode: string
  Method: string
  SubDepartmentId: string
  SampleTypeId: string
  DeliveryAfter: string
  Interpretation: string
  Rate: string
  ARate: string
  ICURate: string
  CABRate: string
  SUITRate: string
  cost: string
  NABLTag: number
  NotReq: number
  agent: number
  NSBilling: number
  RateEdit: number
  IsFormulative: number
  FForm: number
  IsProfile: number
  OutSource: number
  cNotReq: number
  Active: number
}

export function emptyTestMasterForm(): TestMasterForm {
  return {
    Test: '',
    ReportingName: '',
    TestCode: '',
    Method: '',
    SubDepartmentId: '',
    SampleTypeId: '',
    DeliveryAfter: '',
    Interpretation: '',
    Rate: '',
    ARate: '',
    ICURate: '',
    CABRate: '',
    SUITRate: '',
    cost: '',
    NABLTag: 0,
    NotReq: 0,
    agent: 0,
    NSBilling: 0,
    RateEdit: 1,
    IsFormulative: 0,
    FForm: 0,
    IsProfile: 0,
    OutSource: 0,
    cNotReq: 0,
    Active: 1,
  }
}

export function toTestMasterForm(row: TestMasterRow): TestMasterForm {
  const num = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v))
  return {
    Test: row.Test ?? '',
    ReportingName: row.ReportingName ?? '',
    TestCode: row.TestCode ?? '',
    Method: row.Method ?? '',
    SubDepartmentId: row.SubDepartmentId === null || row.SubDepartmentId === undefined ? '' : String(row.SubDepartmentId),
    SampleTypeId: row.SampleTypeId === null || row.SampleTypeId === undefined ? '' : String(row.SampleTypeId),
    DeliveryAfter: num(row.DeliveryAfter),
    Interpretation: row.Interpretation ?? '',
    Rate: num(row.Rate),
    ARate: num(row.ARate),
    ICURate: num(row.ICURate),
    CABRate: num(row.CABRate),
    SUITRate: num(row.SUITRate),
    cost: num(row.cost),
    NABLTag: row.NABLTag ?? 0,
    NotReq: row.NotReq ?? 0,
    agent: row.agent ?? 0,
    NSBilling: row.NSBilling ?? 0,
    RateEdit: row.RateEdit ?? 0,
    IsFormulative: row.IsFormulative ?? 0,
    FForm: row.FForm ?? 0,
    IsProfile: row.IsProfile ?? 0,
    OutSource: row.OutSource ?? 0,
    cNotReq: row.cNotReq ?? 0,
    Active: row.Active ?? 1,
  }
}

export function formatRate(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-'
  return value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}
