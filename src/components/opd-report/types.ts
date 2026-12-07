export type ChargeItem = {
  OtherChId?: number | null
  ChargeName?: string | null
  OtherCharge?: string | null
  Qty?: number | null
  Amount?: number | null
  Rate?: number | null
  UNIT?: string | null
}

/**
 * Flat, permissive row shape shared by all three OPD report tabs. The legacy
 * page treated every response as a loosely typed object, so a single type keeps
 * the ported filtering/grouping logic identical.
 */
export type ReportRow = {
  // --- Visit Entry (patientvisit) ---
  PVisitId?: number | null
  PVisitDate?: string | null
  Rate?: number | null
  VisitTypeId?: number | null
  UserId?: number | null
  Discount?: number | null
  TotAmount?: number | null
  AdvAmt?: number | null
  ServiceCh?: number | null
  RegCh?: number | null
  SpecialityId?: number | null
  DoctorId?: number | null
  PaymentType?: number | string | null
  BANK?: string | null
  Cheque?: string | null
  paymentMethods?: string | Array<Record<string, unknown>> | null
  RecAmt?: number | null
  DueAmt?: number | null
  FinalRecAmt?: number | null
  Narration?: string | null
  DoctorName?: string | null
  SpecialityName?: string | null
  VisitTypeName?: string | null
  UserName?: string | null

  // --- OPD Other Charges (outdoorbillmst / outdoorbilldtl) ---
  OutBillId?: string | null
  OutBillNo?: string | null
  OutBillDate?: string | null
  Amount?: number | null
  DiscAmt?: number | null
  GTotal?: number | null
  paidamt?: number | null
  dueamt?: number | null
  department?: number | null
  items?: ChargeItem[]

  // --- Patient registration (patientregistration) ---
  RegistrationId?: string | null
  RegistrationNo?: string | null
  RegistrationDate?: string | null
  RegDate?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | string | null
  Sex?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  GurdianName?: string | null
  billCount?: number | null

  // --- Cards & Loyalty privilege usage (health_card_usage_logs ∪ loyalty_ledger) ---
  type?: 'HEALTH_CARD' | 'LOYALTY_POINTS' | null
  date?: string | null
  bill_no?: string | null
  patient_name?: string | null
  phone_no?: string | null
  card_number?: string | null
  plan_name?: string | null
  original_amount?: number | null
  discount_amount?: number | null
  payable_amount?: number | null
  benefit_details?: string | null
  served_by?: string | null
}

export type Speciality = { SpecialityId: number; Speciality: string | null }
export type Doctor = { DoctorId: number; Doctor: string | null }
export type OtherCharge = { OtherChId: number; OtherCharge: string | null }

export type TabId = 'visit' | 'otherCharges' | 'tableData' | 'cardReport'

export type ReportSummary = {
  totalRecords: number
  totalAmount?: number
  totalRegCh?: number
  totalServiceCh?: number
  totalDiscount?: number
  totalRecAmt?: number
  totalDue?: number
  totalGTotal?: number
  totalPaid?: number
  totalDisc?: number
  /** Cards & Loyalty tab extras. */
  totalOriginal?: number
  totalHealthCardDisc?: number
  totalLoyaltyDisc?: number
  uniquePatients?: number
}

export type PaymentBreakdown = {
  cash: number
  cheque: number
  card: number
  upi: number
  online: number
}

export const PAYMENT_LABELS: Record<string, string> = {
  '0': 'Cash',
  '1': 'UPI',
  '2': 'Cheque',
  '3': 'UPI',
  '4': 'Online',
}

export function resolvePaymentModeName(
  type: unknown,
  item: Record<string, unknown> = {},
  tab: TabId = 'visit'
): 'Cash' | 'UPI' | 'Cheque' | 'Bank' | 'Card' | 'Online' {
  const t = String(type ?? '').trim().toUpperCase()
  if (tab === 'otherCharges') {
    if (t === '0' || t === 'C' || t === 'CASH') return 'Cash'
    if (t === '1' || t === 'CARD' || t === 'D') return 'Card'
    if (t === '2' || t === 'CHEQUE' || t === 'CHECK') return 'Cheque'
    if (t === '3' || t === '4' || t === 'ONLINE' || t === 'UPI') return 'Online'
  }
  if (t === '0' || t === 'C' || t === 'CASH') return 'Cash'
  if (t === '1' || t === '3' || t === 'UPI' || t === 'PHONE PE' || t === 'GPAY') return 'UPI'
  if (t === '2' || t === 'CHEQUE' || t === 'CHECK') return 'Cheque'
  if (t === 'BANK' || t === 'B') return 'Bank'
  if (t === 'CARD' || t === 'D') return 'Card'
  if (t === '4' || t === 'ONLINE') return 'Online'
  if (item?.upiApp || item?.utrNumber) return 'UPI'
  if (item?.chequeNumber) return 'Cheque'
  if (item?.bankName) return 'Bank'
  return 'Cash'
}

export function getRecordPaymentMethods(
  r: Record<string, unknown> | null | undefined
): Array<Record<string, unknown>> | null {
  let pm: unknown = r?.paymentMethods
  if (typeof pm === 'string') {
    try {
      pm = JSON.parse(pm)
    } catch {
      pm = null
    }
  }
  if (Array.isArray(pm) && pm.length > 0) {
    return pm as Array<Record<string, unknown>>
  }
  return null
}

export function formatPaymentDisplay(
  r: Record<string, unknown> | null | undefined,
  tab: TabId = 'visit'
): string {
  const methods = getRecordPaymentMethods(r)
  if (methods && methods.length > 1) {
    return methods
      .map((m) => `${resolvePaymentModeName(m.type, m, tab)}: ${m.amount ?? 0}`)
      .join(' / ')
  }
  if (methods && methods.length === 1) {
    return resolvePaymentModeName(methods[0].type, methods[0], tab)
  }
  return resolvePaymentModeName(r?.PaymentType, r ?? {}, tab)
}

export const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'visit', label: 'Visit Entry', icon: '🏥' },
  { id: 'otherCharges', label: 'OPD Other Charges', icon: '💰' },
  { id: 'tableData', label: 'Patient Table', icon: '📋' },
  { id: 'cardReport', label: 'Cards & Loyalty Privileges', icon: '💳' },
]
