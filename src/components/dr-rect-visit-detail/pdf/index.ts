import type { DrRectGenerator, ReportType, SelectionOption, ViewOption } from './types'
import { generateUserWiseAllDoctorsPDF } from './user-wise-all'
import { generateUserWiseAllDoctorsSummaryPDF } from './user-wise-summary'
import { generateUserWiseAllDoctorsOnlyServiceChPDF } from './user-wise-only-service-ch'
import { generateUserWiseAllDoctorsDoctorSummaryPDF } from './user-wise-doctor-summary'
import { generateUserWiseAllDoctorsVisitIdWisePDF } from './user-wise-visit-id'
import { generateUserWiseAllDoctorsVisitTypeWisePDF } from './user-wise-visit-type'
import { generateUserWiseAllDoctorsVisitTypeUserWisePDF } from './user-wise-visit-type-user'
import { generateUserWiseAllDoctorsRegistrationNoWisePDF } from './user-wise-registration-no'
import { generateUserWiseAllDoctorsVisitTypeGrpWisePDF } from './user-wise-visit-type-grp'
import { generateUserWiseAllDoctorsCompanyWisePDF } from './user-wise-company'
import { generateDoctorWiseAllDoctorsSummaryPDF } from './doctor-wise-summary'

/**
 * Ported from pdfGenerators/index.js.
 *
 * Lookup key is `${viewOption}_${selectionOption}_${reportType}` and an unknown key
 * falls back to the "All" report, exactly as the legacy dispatcher does.
 *
 * The mapping is deliberately uneven, mirroring the legacy table:
 *  - `UserWise` only has `allDoctors` keys (the page always resolves it to that);
 *  - every view's "Only Doctor Ch." uses `generateUserWiseAllDoctorsSummaryPDF`
 *    EXCEPT `DoctorWise`, which uses `generateDoctorWiseAllDoctorsSummaryPDF`
 *    (the two differ only in the x-coordinates of the dashed "Doctor Total" row);
 *  - selective and non-selective variants of the same view share one generator,
 *    because the page has already narrowed the row set before dispatching.
 */
const generators: Record<string, DrRectGenerator> = {
  // UserWise - All Users
  'UserWise_allDoctors_All': generateUserWiseAllDoctorsPDF,
  'UserWise_allDoctors_Only Doctor Ch.': generateUserWiseAllDoctorsSummaryPDF,
  'UserWise_allDoctors_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  "UserWise_allDoctors_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  'UserWise_allDoctors_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'UserWise_allDoctors_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'UserWise_allDoctors_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'UserWise_allDoctors_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'UserWise_allDoctors_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'UserWise_allDoctors_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,

  // DoctorWise
  'DoctorWise_allDoctors_All': generateUserWiseAllDoctorsPDF,
  'DoctorWise_selectiveDoctors_All': generateUserWiseAllDoctorsPDF,
  'DoctorWise_allDoctors_Only Doctor Ch.': generateDoctorWiseAllDoctorsSummaryPDF,
  'DoctorWise_selectiveDoctors_Only Doctor Ch.': generateDoctorWiseAllDoctorsSummaryPDF,
  'DoctorWise_allDoctors_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  'DoctorWise_selectiveDoctors_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  "DoctorWise_allDoctors_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  "DoctorWise_selectiveDoctors_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  'DoctorWise_allDoctors_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'DoctorWise_selectiveDoctors_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'DoctorWise_allDoctors_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'DoctorWise_selectiveDoctors_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'DoctorWise_allDoctors_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'DoctorWise_selectiveDoctors_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'DoctorWise_allDoctors_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'DoctorWise_selectiveDoctors_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'DoctorWise_allDoctors_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'DoctorWise_selectiveDoctors_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'DoctorWise_allDoctors_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,
  'DoctorWise_selectiveDoctors_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,

  // Visit Type
  'Visit Type_allVisitTypes_All': generateUserWiseAllDoctorsPDF,
  'Visit Type_selectiveVisitTypes_All': generateUserWiseAllDoctorsPDF,
  'Visit Type_allVisitTypes_Only Doctor Ch.': generateUserWiseAllDoctorsSummaryPDF,
  'Visit Type_selectiveVisitTypes_Only Doctor Ch.': generateUserWiseAllDoctorsSummaryPDF,
  'Visit Type_allVisitTypes_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  'Visit Type_selectiveVisitTypes_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  "Visit Type_allVisitTypes_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  "Visit Type_selectiveVisitTypes_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  'Visit Type_allVisitTypes_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'Visit Type_selectiveVisitTypes_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'Visit Type_allVisitTypes_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'Visit Type_selectiveVisitTypes_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'Visit Type_allVisitTypes_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'Visit Type_selectiveVisitTypes_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'Visit Type_allVisitTypes_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'Visit Type_selectiveVisitTypes_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'Visit Type_allVisitTypes_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'Visit Type_selectiveVisitTypes_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'Visit Type_allVisitTypes_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,
  'Visit Type_selectiveVisitTypes_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,

  // RefDoctorWise
  'RefDoctorWise_allDoctors_All': generateUserWiseAllDoctorsPDF,
  'RefDoctorWise_selectiveDoctors_All': generateUserWiseAllDoctorsPDF,
  'RefDoctorWise_allDoctors_Only Doctor Ch.': generateUserWiseAllDoctorsSummaryPDF,
  'RefDoctorWise_selectiveDoctors_Only Doctor Ch.': generateUserWiseAllDoctorsSummaryPDF,
  'RefDoctorWise_allDoctors_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  'RefDoctorWise_selectiveDoctors_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  "RefDoctorWise_allDoctors_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  "RefDoctorWise_selectiveDoctors_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  'RefDoctorWise_allDoctors_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'RefDoctorWise_selectiveDoctors_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'RefDoctorWise_allDoctors_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'RefDoctorWise_selectiveDoctors_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'RefDoctorWise_allDoctors_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'RefDoctorWise_selectiveDoctors_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'RefDoctorWise_allDoctors_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'RefDoctorWise_selectiveDoctors_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'RefDoctorWise_allDoctors_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'RefDoctorWise_selectiveDoctors_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'RefDoctorWise_allDoctors_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,
  'RefDoctorWise_selectiveDoctors_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,

  // Ref wise
  'Ref wise_allReferals_All': generateUserWiseAllDoctorsPDF,
  'Ref wise_selectiveReferals_All': generateUserWiseAllDoctorsPDF,
  'Ref wise_allReferals_Only Doctor Ch.': generateUserWiseAllDoctorsSummaryPDF,
  'Ref wise_selectiveReferals_Only Doctor Ch.': generateUserWiseAllDoctorsSummaryPDF,
  'Ref wise_allReferals_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  'Ref wise_selectiveReferals_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  "Ref wise_allReferals_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  "Ref wise_selectiveReferals_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  'Ref wise_allReferals_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'Ref wise_selectiveReferals_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'Ref wise_allReferals_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'Ref wise_selectiveReferals_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'Ref wise_allReferals_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'Ref wise_selectiveReferals_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'Ref wise_allReferals_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'Ref wise_selectiveReferals_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'Ref wise_allReferals_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'Ref wise_selectiveReferals_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'Ref wise_allReferals_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,
  'Ref wise_selectiveReferals_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,

  // Advance Booking
  'Advance Booking_allReferals_All': generateUserWiseAllDoctorsPDF,
  'Advance Booking_selectiveReferals_All': generateUserWiseAllDoctorsPDF,
  'Advance Booking_allReferals_Only Doctor Ch.': generateUserWiseAllDoctorsSummaryPDF,
  'Advance Booking_selectiveReferals_Only Doctor Ch.': generateUserWiseAllDoctorsSummaryPDF,
  'Advance Booking_allReferals_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  'Advance Booking_selectiveReferals_Only Service Ch.': generateUserWiseAllDoctorsOnlyServiceChPDF,
  "Advance Booking_allReferals_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  "Advance Booking_selectiveReferals_Doctor's Ch. (Summary)": generateUserWiseAllDoctorsDoctorSummaryPDF,
  'Advance Booking_allReferals_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'Advance Booking_selectiveReferals_Visit ID Wise': generateUserWiseAllDoctorsVisitIdWisePDF,
  'Advance Booking_allReferals_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'Advance Booking_selectiveReferals_Visit Type Wise': generateUserWiseAllDoctorsVisitTypeWisePDF,
  'Advance Booking_allReferals_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'Advance Booking_selectiveReferals_Visit Type User Wise': generateUserWiseAllDoctorsVisitTypeUserWisePDF,
  'Advance Booking_allReferals_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'Advance Booking_selectiveReferals_Registration No Wise': generateUserWiseAllDoctorsRegistrationNoWisePDF,
  'Advance Booking_allReferals_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'Advance Booking_selectiveReferals_Visit Type grp Wise': generateUserWiseAllDoctorsVisitTypeGrpWisePDF,
  'Advance Booking_allReferals_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,
  'Advance Booking_selectiveReferals_COMPANY WISE': generateUserWiseAllDoctorsCompanyWisePDF,
}

export function getPDFGenerator(
  viewOption: ViewOption,
  selectionOption: SelectionOption,
  reportType: ReportType
): DrRectGenerator {
  const key = `${viewOption}_${selectionOption}_${reportType}`
  return generators[key] ?? generateUserWiseAllDoctorsPDF
}

export const DR_RECT_REPORT_TYPES: ReportType[] = [
  'All',
  'Only Doctor Ch.',
  'Only Service Ch.',
  "Doctor's Ch. (Summary)",
  'Visit ID Wise',
  'Visit Type Wise',
  'Visit Type User Wise',
  'Registration No Wise',
  'Visit Type grp Wise',
  'COMPANY WISE',
]

export const DR_RECT_VIEW_OPTIONS: ViewOption[] = [
  'UserWise',
  'DoctorWise',
  'Visit Type',
  'RefDoctorWise',
  'Ref wise',
  'Advance Booking',
]

export * from './types'
