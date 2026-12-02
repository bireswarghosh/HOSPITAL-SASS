import type { jsPDF } from 'jspdf'

/**
 * Shared types for the Dr. Rect (Outdoor) Visit Detail report.
 *
 * Row shape mirrors `GET /api/patient-visits-enhanced/date-range` exactly,
 * including the five fields added for this report (Referalid, ReferalName,
 * BookingYN, CancelYN, CompanyName) and the derived `Status`.
 */

export type DrRectRow = {
  PVisitId: number
  RegistrationId: string
  /** ISO timestamp. */
  PVisitDate: string
  VNo: string | null
  Rate: number
  VisitTypeId: number | null
  UserId: number | null
  Discount: number
  TotAmount: number
  AdvAmt: number
  ServiceCh: number
  RegCh: number
  SpecialityId: number | null
  DoctorId: number | null
  PaymentType: number | null
  Cheque: string | null
  RecAmt: number
  DueAmt: number
  FinalRecAmt: number
  Narration: string | null
  Referalid: number | null
  BookingYN: string | null
  CancelYN: string | null
  CompanyId: number | null
  PatientName: string
  RegistrationNo: string
  RegistrationDate: string | null
  Add1: string | null
  Add2: string | null
  Add3: string | null
  Age: number | null
  Sex: string | null
  PhoneNo: string | null
  DoctorName: string | null
  SpecialityName: string | null
  VisitTypeName: string | null
  UserName: string | null
  ReferalName: string | null
  CompanyName: string | null
  /**
   * Legacy generators read a `Status` field that has no schema column; the API
   * derives it from CancelYN ('CANCELLED' / 'ACTIVE') so their counters work.
   */
  Status: string | null
  items: unknown[]
}

/** Signature shared by every Dr. Rect generator. */
export type DrRectGenerator = (
  visits: DrRectRow[],
  fromDateInput: string,
  toDateInput: string
) => Promise<jsPDF>

/**
 * The 6 view options offered by the page.
 *
 * Note the legacy page sends the *user* selection for UserWise as 'allDoctors'
 * (its selection fallback), so the UserWise block of the dispatcher only has
 * 'allDoctors' keys. That is intentional, not a gap.
 */
export type ViewOption =
  | 'UserWise'
  | 'DoctorWise'
  | 'Visit Type'
  | 'RefDoctorWise'
  | 'Ref wise'
  | 'Advance Booking'

/**
 * The 10 report types offered by the page.
 *
 * These are the legacy DISPLAY LABELS verbatim - they are used as the third
 * segment of the dispatcher's lookup key, so the exact spelling (including the
 * apostrophe in "Doctor's", the trailing periods and the ALL-CAPS "COMPANY WISE")
 * is load-bearing and must not be normalised.
 */
export type ReportType =
  | 'All'
  | 'Only Doctor Ch.'
  | 'Only Service Ch.'
  | "Doctor's Ch. (Summary)"
  | 'Visit ID Wise'
  | 'Visit Type Wise'
  | 'Visit Type User Wise'
  | 'Registration No Wise'
  | 'Visit Type grp Wise'
  | 'COMPANY WISE'

/** Selection modes handed to the dispatcher as the 2nd argument. */
export type SelectionOption =
  | 'allDoctors'
  | 'selectiveDoctors'
  | 'allVisitTypes'
  | 'selectiveVisitTypes'
  | 'allReferals'
  | 'selectiveReferals'
