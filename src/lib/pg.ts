export const CASE_CASTS: Record<string, string> = {
  Age: 'real', Total: 'real', ServiceChg: 'real', Desc: 'real', DescAmt: 'real', Amount: 'real',
  GrossAmt: 'real', CTestAmt: 'real', Balance: 'real', Advance: 'real', PatientDisc: 'real', AgeD: 'real',
  AgentId: 'integer', DoctorId: 'integer', UserId: 'integer', CollectorId: 'integer', CompanyId: 'integer',
  PathologistId: 'integer', LabId: 'integer', CancelTest: 'integer', PathologistId1: 'integer',
  PathologistId2: 'integer', PathologistId3: 'integer', SlipNo: 'integer', SubCompanyId: 'integer',
  AreaId: 'integer', ValueEntryBy: 'integer', CN: 'integer', CHM: 'integer', CHF: 'integer',
  AddPort: 'integer', WFPathologistId1: 'integer', WFPathologistId2: 'integer', WFPathologistId3: 'integer',
  reportdone: 'integer', DueBillPrint: 'integer', PrintYN: 'integer', hospital_id: 'integer',
  CaseDate: 'timestamp', DeliveryDate: 'timestamp', ReportDate: 'timestamp', ClearingDate: 'timestamp',
  CancelDate: 'timestamp', CollDt: 'timestamp',
}

export const MONEY_CASTS: Record<string, string> = {
  BillAmount: 'double precision', Desc: 'double precision', DiscAmt: 'double precision',
  Amount: 'double precision', CBalAmt: 'double precision', BalanceAmt: 'double precision',
  TDS: 'double precision', AdjAmt: 'double precision',
  UserId: 'integer', DiscOtherId: 'integer', AgentDiscId: 'integer', MRSeqNo: 'integer',
  hospital_id: 'integer', TypeofReceipt: 'smallint', ReceiptDate: 'timestamp',
}

export const CDTL_CASTS: Record<string, string> = {
  hospital_id: 'integer',
}

export function ph(idx: number, col: string, map: Record<string, string>): string {
  const t = map[col]
  return t ? `$${idx}::${t}` : `$${idx}`
}