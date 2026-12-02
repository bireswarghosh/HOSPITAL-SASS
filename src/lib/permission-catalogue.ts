export type PermissionItem = {
  key: string
  label: string
}

export type PermissionSection = {
  category: string
  items: PermissionItem[]
}

/**
 * The full permission catalogue: the legacy Access Control screen's options
 * plus the modules added since the migration (MRD Documents, extra AI tools,
 * API Docs). Keys are preserved exactly so permission JSON stays compatible
 * between the React app and this one.
 *
 * Kept in a separate client-safe module: `permissions.ts` is `server-only`.
 */

export const PERMISSION_SECTIONS: PermissionSection[] = [
  { category: 'Dashboard Sections', items: [
    { key: 'dashboard_opd', label: 'OPD Dashboard' },
    { key: 'dashboard_ipd', label: 'IPD Dashboard' },
    { key: 'dashboard_diagnostic', label: 'Diagnostic Dashboard' },
  ]},
  { category: 'Outdoor (OPD)', items: [
    { key: 'outdoor', label: 'Outdoor Section' },
    { key: 'outdoor_visitEntry', label: 'Visit Entry' },
    { key: 'outdoor_visitList', label: 'Visit List' },
    { key: 'outdoor_visitList_search', label: 'Action: Search & Filter' },
    { key: 'outdoor_visitList_create', label: 'Action: Add New Visit' },
    { key: 'outdoor_visitList_view', label: 'Action: View Details' },
    { key: 'outdoor_visitList_edit', label: 'Action: Edit Visit' },
    { key: 'outdoor_visitList_delete', label: 'Action: Delete Visit' },
    { key: 'outdoor_visitList_receipt', label: 'Action: Print Money Receipt' },
    { key: 'outdoor_visitList_drPress', label: 'Action: Print Dr Press' },
    { key: 'outdoor_visitList_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'outdoor_drRectVisit', label: 'Dr Rect Visit Detail' },
    { key: 'outdoor_emr', label: 'EMR' },
    { key: 'outdoor_otherCharge', label: 'Other Charge' },
    { key: 'outdoor_otherCharge_search', label: 'Action: Search & Filter' },
    { key: 'outdoor_otherCharge_create', label: 'Action: Add Charge' },
    { key: 'outdoor_otherCharge_view', label: 'Action: View Charge' },
    { key: 'outdoor_otherCharge_edit', label: 'Action: Edit Charge' },
    { key: 'outdoor_otherCharge_delete', label: 'Action: Delete Charge' },
    { key: 'outdoor_otherCharge_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'outdoor_ivfBiodata', label: 'IVF Biodata' },
  ]},
  { category: 'Outdoor Master', items: [
    { key: 'outdoorMaster', label: 'Outdoor Master Section' },
    { key: 'outdoorMaster_parameterSetup', label: 'Parameter Setup' },
    { key: 'outdoorMaster_service', label: 'SERVICE' },
    { key: 'outdoorMaster_serviceOtherCharge', label: 'Service Othercharge' },
    { key: 'outdoorMaster_otMaster', label: 'OT Master' },
    { key: 'outdoorMaster_otType', label: 'OT Type' },
    { key: 'outdoorMaster_otSlot', label: 'O.T. Slot Master' },
    { key: 'outdoorMaster_roomMaster', label: 'Room Master' },
    { key: 'outdoorMaster_chiefComplaint', label: 'Chief Complaint' },
    { key: 'outdoorMaster_diagnosis', label: 'Diagnosis Master' },
    { key: 'outdoorMaster_pastHistory', label: 'Past History' },
    { key: 'outdoorMaster_dose', label: 'Dose' },
    { key: 'outdoorMaster_advise', label: 'Advise' },
    { key: 'outdoorMaster_visitHour', label: 'Visit Hour Master' },
    { key: 'outdoorMaster_visitTypeGrp', label: 'Visit Type Group Master' },
    { key: 'outdoorMaster_visitType', label: 'Visit Type Master' },
    { key: 'outdoorMaster_referal', label: 'Referral Master' },
    { key: 'outdoorMaster_doctorSetup', label: 'Doctor Setup' },
    { key: 'outdoorMaster_staff', label: 'Staff Master' },
    { key: 'outdoorMaster_medicine', label: 'Medicine Master' },
    { key: 'outdoorMaster_cashPayment', label: 'Cash Payment Head' },
    { key: 'outdoorMaster_otherCharges', label: 'Outdoor Other Charges Master' },
  ]},
  { category: 'Outdoor Report', items: [
    { key: 'outdoorReport', label: 'Outdoor Report Section' },
    { key: 'outdoorReport_opdReportCenter', label: 'OPD Report Center' },
    { key: 'outdoorReport_dateWiseReg', label: 'Date Wise Registration Charge' },
    { key: 'outdoorReport_doctorVisit', label: 'Date Wise Doctor Wise Visit Detail' },
    { key: 'outdoorReport_patientHistory', label: 'Patient History' },
    { key: 'outdoorReport_billRegister', label: 'Others Bill Register' },
    { key: 'outdoorReport_cashRegister', label: 'CASH REGISTER' },
    { key: 'outdoorReport_cashRegisterList', label: 'Cash Register' },
    { key: 'outdoorReport_cashPayment', label: 'Cash Payment Register' },
    { key: 'outdoorReport_dateWiseCash', label: 'Date Wise Cash Register' },
    { key: 'outdoorReport_staffRegister', label: 'Staff Register' },
    { key: 'outdoorReport_visitTypeReport', label: 'Visit Type Report' },
    { key: 'outdoorReport_billReport', label: 'Date Range Bill Report' },
    { key: 'outdoorReport_otherChargesBillReport', label: 'Date Range Other Charges Bill Report' },
  ]},
  { category: 'Indoor (IPD)', items: [
    { key: 'indoor', label: 'Indoor Section' },
    { key: 'indoor_admissionList', label: 'Patient Admission List' },
    { key: 'indoor_admissionList_search', label: 'Action: Search & Filter' },
    { key: 'indoor_admissionList_create', label: 'Action: Add New Patient' },
    { key: 'indoor_admissionList_view', label: 'Action: View Details' },
    { key: 'indoor_admissionList_edit', label: 'Action: Edit Patient' },
    { key: 'indoor_admissionList_delete', label: 'Action: Delete Patient' },
    { key: 'indoor_admissionList_print', label: 'Action: Print Report' },
    { key: 'indoor_admissionList_mr', label: 'Action: MR' },
    { key: 'indoor_admissionList_receipt', label: 'Action: Receipt' },
    { key: 'indoor_admissionList_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'indoor_moneyReceipt', label: 'Money Receipt List' },
    { key: 'indoor_moneyReceipt_search', label: 'Action: Search & Filter' },
    { key: 'indoor_moneyReceipt_create', label: 'Action: Add Receipt' },
    { key: 'indoor_moneyReceipt_view', label: 'Action: View Details' },
    { key: 'indoor_moneyReceipt_edit', label: 'Action: Edit Receipt' },
    { key: 'indoor_moneyReceipt_delete', label: 'Action: Delete Receipt' },
    { key: 'indoor_moneyReceipt_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'indoor_otherCharges', label: 'Other Charges' },
    { key: 'indoor_otherCharges_search', label: 'Action: Search & Filter' },
    { key: 'indoor_otherCharges_create', label: 'Action: Add Charge' },
    { key: 'indoor_otherCharges_edit', label: 'Action: Edit Charge' },
    { key: 'indoor_otherCharges_delete', label: 'Action: Delete Charge' },
    { key: 'indoor_otherCharges_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'indoor_otBillingList', label: 'OTBilling' },
    { key: 'indoor_otBillingList_search', label: 'Action: Search & Filter' },
    { key: 'indoor_otBillingList_create', label: 'Action: Add Invoice' },
    { key: 'indoor_otBillingList_view', label: 'Action: View Invoice' },
    { key: 'indoor_otBillingList_edit', label: 'Action: Edit Invoice' },
    { key: 'indoor_otBillingList_delete', label: 'Action: Delete Invoice' },
    { key: 'indoor_otBillingList_print', label: 'Action: Print PDF' },
    { key: 'indoor_otBillingList_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'indoor_doctorVisit', label: 'Doctor Visit' },
    { key: 'indoor_doctorVisit_search', label: 'Action: Search & Filter' },
    { key: 'indoor_doctorVisit_create', label: 'Action: Add/Save Visit' },
    { key: 'indoor_doctorVisit_view', label: 'Action: View Details' },
    { key: 'indoor_doctorVisit_edit', label: 'Action: Edit Visit' },
    { key: 'indoor_doctorVisit_delete', label: 'Action: Delete Visit' },
    { key: 'indoor_doctorVisit_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'indoor_bedTransfer', label: 'Bed Transfer' },
    { key: 'indoor_bedTransfer_search', label: 'Action: Search & Filter' },
    { key: 'indoor_bedTransfer_create', label: 'Action: Add/Save Bed Transfer' },
    { key: 'indoor_bedTransfer_view', label: 'Action: View Details' },
    { key: 'indoor_bedTransfer_edit', label: 'Action: Edit Bed Transfer' },
    { key: 'indoor_bedTransfer_delete', label: 'Action: Delete Bed Transfer' },
    { key: 'indoor_bedTransfer_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'indoor_dischargeAdvise', label: 'Discharge' },
    { key: 'indoor_dischargeAdvise_search', label: 'Action: Search & Filter' },
    { key: 'indoor_dischargeAdvise_create', label: 'Action: New Discharge' },
    { key: 'indoor_dischargeAdvise_view', label: 'Action: View Details' },
    { key: 'indoor_dischargeAdvise_edit', label: 'Action: Edit Discharge' },
    { key: 'indoor_dischargeAdvise_delete', label: 'Action: Delete Discharge' },
    { key: 'indoor_dischargeAdvise_print', label: 'Action: Print' },
    { key: 'indoor_dischargeAdvise_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'indoor_finalBillQuery', label: 'Final Bill Query' },
    { key: 'indoor_finalBillQuery_search', label: 'Action: Search & Filter' },
    { key: 'indoor_finalBillQuery_create', label: 'Action: New Final Bill' },
    { key: 'indoor_finalBillQuery_view', label: 'Action: View Details' },
    { key: 'indoor_finalBillQuery_edit', label: 'Action: Edit Final Bill' },
    { key: 'indoor_finalBillQuery_delete', label: 'Action: Delete Final Bill' },
    { key: 'indoor_finalBillQuery_whatsapp', label: 'Action: Send WhatsApp' },
  ]},
  { category: 'Indoor Master', items: [
    { key: 'indoorMaster', label: 'Indoor Master Section' },
    { key: 'indoorMaster_parameterSetup', label: 'Parameter Setup' },
    { key: 'indoorMaster_departmentGroup', label: 'Department Group' },
    { key: 'indoorMaster_subDepartment', label: 'Sub Department' },
    { key: 'indoorMaster_zoneMaster', label: 'Zone Master' },
    { key: 'indoorMaster_areaMaster', label: 'Area Master' },
    { key: 'indoorMaster_bedMaster', label: 'Bed Master' },
    { key: 'indoorMaster_religionMaster', label: 'Religion Master' },
    { key: 'indoorMaster_nurseMaster', label: 'Nurse Master' },
    { key: 'indoorMaster_nurseStationMaster', label: 'Nurse Station Master' },
    { key: 'indoorMaster_nurseStationDetail', label: 'Nurse Station Detail Master' },
    { key: 'indoorMaster_dayCareBedRate', label: 'Day Care Bed Rate' },
    { key: 'indoorMaster_otMaster', label: 'O.T. Master' },
    { key: 'indoorMaster_otSlotMaster', label: 'O.T. Slot Master' },
    { key: 'indoorMaster_otType', label: 'OT Type' },
    { key: 'indoorMaster_otCategory', label: 'OT Category' },
    { key: 'indoorMaster_otItem', label: 'OT Item' },
    { key: 'indoorMaster_cashlessMaster', label: 'Cashless Master' },
    { key: 'indoorMaster_consentMaster', label: 'Consent Master' },
    { key: 'indoorMaster_billPrintHead', label: 'Bill Print Head' },
    { key: 'indoorMaster_otherChargesMaster', label: 'Other Charges Master' },
    { key: 'indoorMaster_packageMaster', label: 'Indoor Package Master' },
    { key: 'indoorMaster_companyBedRate', label: 'Company Wise Bed Rate' },
    { key: 'indoorMaster_companyOtItemRate', label: 'Company Wise OT Item Rate' },
    { key: 'indoorMaster_companyOtherCharges', label: 'Company Wise Others Charges' },
    { key: 'indoorMaster_companyTestRate', label: 'Company Wise Referral Test' },
    { key: 'indoorMaster_referalMaster', label: 'Referral Master' },
    { key: 'indoorMaster_profileMaster', label: 'Profile Master' },
    { key: 'indoorMaster_diseaseMaster', label: 'Disease Master' },
    { key: 'indoorMaster_cashPaymentHead', label: 'Cash Payment Headmaster' },
    { key: 'indoorMaster_agentMaster', label: 'Agent Master' },
  ]},
  { category: 'Diagnosis', items: [
    { key: 'diagnosis', label: 'Diagnosis Section' },
    { key: 'diagnosis_caseEntry', label: 'Case Entry' },
    { key: 'diagnosis_caseEntry_search', label: 'Action: Search & Filter' },
    { key: 'diagnosis_caseEntry_create', label: 'Action: Add New Case' },
    { key: 'diagnosis_caseEntry_view', label: 'Action: View Details' },
    { key: 'diagnosis_caseEntry_edit', label: 'Action: Edit Case' },
    { key: 'diagnosis_caseEntry_delete', label: 'Action: Delete Case' },
    { key: 'diagnosis_caseEntry_bill', label: 'Action: Print Bill' },
    { key: 'diagnosis_caseEntry_comBill', label: 'Action: Print Com Bill' },
    { key: 'diagnosis_caseEntry_depPrint', label: 'Action: Print Dep' },
    { key: 'diagnosis_caseEntry_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'diagnosis_moneyReceipt', label: 'Money Receipt' },
    { key: 'diagnosis_moneyReceipt_search', label: 'Action: Search & Filter' },
    { key: 'diagnosis_moneyReceipt_create', label: 'Action: Create/Refund' },
    { key: 'diagnosis_moneyReceipt_view', label: 'Action: View/Print' },
    { key: 'diagnosis_moneyReceipt_edit', label: 'Action: Edit Receipt' },
    { key: 'diagnosis_moneyReceipt_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'diagnosis_laboratoryQuery', label: 'Laboratory Query' },
    { key: 'diagnosis_laboratoryQuery_search', label: 'Action: Search & Filter' },
    { key: 'diagnosis_laboratoryQuery_view', label: 'Action: View Details' },
    { key: 'diagnosis_laboratoryQuery_whatsapp', label: 'Action: Send WhatsApp' },
    { key: 'diagnosis_caseFlowExplorer', label: 'Case Flow Explorer' },
    { key: 'diagnosis_pathLogin', label: 'Path Login' },
    { key: 'diagnosis_download', label: 'Download' },
    { key: 'diagnosis_booking', label: 'Booking' },
    { key: 'diagnosis_opd', label: 'OPD' },
    { key: 'diagnosis_sampleCollection', label: 'Sample Collection' },
    { key: 'diagnosis_addIns', label: 'Add Ins' },
    { key: 'diagnosis_pos', label: 'Pos' },
    { key: 'diagnosis_radiologyRequisition', label: 'Radiology Requisition' },
  ]},
  { category: 'Diagnosis Master', items: [
    { key: 'diagnosisMaster', label: 'Diagnosis Master Section' },
    { key: 'diagnosisMaster_parameterSetup', label: 'Parameter Setup' },
    { key: 'diagnosisMaster_godownMaster', label: 'Godown Master' },
    { key: 'diagnosisMaster_category', label: 'Category' },
    { key: 'diagnosisMaster_composition', label: 'Composition Master' },
    { key: 'diagnosisMaster_companyMaster', label: 'Company Master' },
    { key: 'diagnosisMaster_itemMaster', label: 'Item Master' },
    { key: 'diagnosisMaster_batch', label: 'Batch Master' },
    { key: 'diagnosisMaster_openingBalance', label: 'Opening Balance (Item)' },
    { key: 'diagnosisMaster_department', label: 'Department' },
    { key: 'diagnosisMaster_subDepartment', label: 'Sub-Department' },
    { key: 'diagnosisMaster_subCompany', label: 'Sub Company' },
    { key: 'diagnosisMaster_remarks', label: 'Remarks' },
    { key: 'diagnosisMaster_cultureMedicine', label: 'Culture Medicine' },
    { key: 'diagnosisMaster_test', label: 'Test' },
    { key: 'diagnosisMaster_testProperty', label: 'Test Property' },
    { key: 'diagnosisMaster_testParameter', label: 'TEST PARAMETER' },
    { key: 'diagnosisMaster_testPropertyGroup', label: 'Test Property Group' },
    { key: 'diagnosisMaster_specialProperty', label: 'Special Property' },
    { key: 'diagnosisMaster_sampleType', label: 'Sample Type' },
    { key: 'diagnosisMaster_editTestRate', label: 'Edit Test Rate' },
    { key: 'diagnosisMaster_editMarketingExecutive', label: 'Edit Marketing Executive' },
    { key: 'diagnosisMaster_profile', label: 'Profile' },
    { key: 'diagnosisMaster_packageMaster', label: 'Package Master' },
    { key: 'diagnosisMaster_testReportingSequence', label: 'Test Reporting Sequence' },
    { key: 'diagnosisMaster_testCalculation', label: 'Test Calculation' },
    { key: 'diagnosisMaster_editCompanyTestRate', label: 'Edit Company Test Rate' },
    { key: 'diagnosisMaster_editDoctorTestRate', label: 'Edit Doctor Test Rate' },
    { key: 'diagnosisMaster_healthCard', label: 'Health Card' },
    { key: 'diagnosisMaster_formula', label: 'Formula' },
    { key: 'diagnosisMaster_bom', label: 'BOM' },
    { key: 'diagnosisMaster_marketingExecutive', label: 'Marketing Executive' },
    { key: 'diagnosisMaster_collector', label: 'Collector' },
    { key: 'diagnosisMaster_agent', label: 'Agent' },
    { key: 'diagnosisMaster_dueOnAccount', label: 'Due On Account' },
    { key: 'diagnosisMaster_pathologist', label: 'Pathologist' },
    { key: 'diagnosisMaster_reportHeading', label: 'Report Heading' },
    { key: 'diagnosisMaster_discountAllowed', label: 'Discount Allowed' },
    { key: 'diagnosisMaster_drIpCategory', label: 'Dr.IP Category' },
    { key: 'diagnosisMaster_agentBusinessSetup', label: 'Agent Business Setup' },
    { key: 'diagnosisMaster_doctorBusinessSetup', label: 'Doctor Business Setup' },
    { key: 'diagnosisMaster_doctorBusinessSetupAgenWise', label: 'Doctor Business Setup Agent Wise' },
    { key: 'diagnosisMaster_companyTestRateSetup', label: 'Company Test Rate Setup' },
    { key: 'diagnosisMaster_cashPaymentHead', label: 'Cash Payment Head' },
    { key: 'diagnosisMaster_typeOfService', label: 'Type of Service' },
    { key: 'diagnosisMaster_culMedHdMaster', label: 'Culture Medicine Head' },
    { key: 'diagnosisMaster_salutation', label: 'Salutation' },
  ]},
  { category: 'Indoor Report', items: [
    { key: 'indoorReport', label: 'Indoor Report Section' },
    { key: 'indoorReport_admissionRegister', label: 'Datewise Admission Register' },
    { key: 'indoorReport_dischargePatient', label: 'Discharge Patient Register' },
    { key: 'indoorReport_moneyReceipt', label: 'Datewise Money Receipt' },
    { key: 'indoorReport_finalBill', label: 'Final Bill Register' },
    { key: 'indoorReport_otherCharges', label: 'Other Charges Register' },
    { key: 'indoorReport_otherChargesDetail', label: 'Other Charges Detail' },
    { key: 'indoorReport_drCharges', label: 'Dr. Charges Detail' },
    { key: 'indoorReport_bedCharges', label: 'Bed Charges' },
    { key: 'indoorReport_billReport', label: 'Bill Report' },
  ]},
  { category: 'Diagnosis Report', items: [
    { key: 'diagReport', label: 'Diagnosis Report Section' },
    { key: 'diagReport_patientId', label: 'Patient Id Report' },
    { key: 'diagReport_testSchedule', label: 'Test Schedule Report' },
    { key: 'diagReport_caseWiseLab', label: 'Case Wise Lab' },
    { key: 'diagReport_doctorList', label: 'Doctor List' },
    { key: 'diagReport_monthlyBill', label: 'Monthly Bill' },
    { key: 'diagReport_cancelTest', label: 'Cancel Test' },
    { key: 'diagReport_deptWiseTest', label: 'Dept. Wise Test Report' },
    { key: 'diagReport_agentWiseSale', label: 'Agent Wise Sale Report' },
  ]},
  { category: 'Booking App', items: [
    { key: 'bookingApp', label: 'Booking App Section' },
    { key: 'bookingApp_patientList', label: 'All Patient List' },
    { key: 'bookingApp_bloodAvailability', label: 'Blood Availability' },
    { key: 'bookingApp_ambulanceCategory', label: 'Ambulance Category' },
    { key: 'bookingApp_ambulanceBooking', label: 'Ambulance Booking Requests' },
    { key: 'bookingApp_nursingCareCategory', label: 'Nursing Care Category' },
    { key: 'bookingApp_nursingBooking', label: 'Nursing Booking' },
    { key: 'bookingApp_diagnosticBookings', label: 'Diagnostic Bookings' },
    { key: 'bookingApp_packageBooking', label: 'Package Booking List' },
    { key: 'bookingApp_prescriptionDelivery', label: 'Prescription Delivery' },
    { key: 'bookingApp_genericMedicine', label: 'Generic Medicine Management' },
    { key: 'bookingApp_appSettings', label: 'App Settings' },
    { key: 'bookingApp_razorpaySettings', label: 'Razorpay Settings' },
    { key: 'bookingApp_cloudinarySettings', label: 'Cloudinary Settings' },
    { key: 'bookingApp_appTerms', label: 'App Terms & Conditions' },
    { key: 'bookingApp_appBanner', label: 'App Banner Management' },
    { key: 'bookingApp_socialMedia', label: 'Social Media Management' },
  ]},
  { category: 'Doctor Section', items: [
    { key: 'doctor', label: 'Doctor Section' },
    { key: 'doctor_activeDoctors', label: 'Active Doctors' },
    { key: 'doctor_department', label: 'Department' },
    { key: 'doctor_doctor', label: 'Doctor' },
    { key: 'doctor_speciality', label: 'Speciality' },
    { key: 'doctor_appointments', label: 'Doctor Wise Appointments' },
  ]},
  { category: 'Marketing', items: [
    { key: 'marketing', label: 'Marketing Section' },
    { key: 'marketing_dailyActivity', label: 'Daily Manager Activity' },
    { key: 'marketing_campingManagement', label: 'Camping Management' },
  ]},
  { category: 'MRD Documents', items: [
    { key: 'mrd', label: 'MRD Documents Section' },
    { key: 'mrd_dashboard', label: 'MRD Dashboard' },
    { key: 'mrd_documents', label: 'All Documents' },
    // NOTE: there is intentionally no "view all" grant. Viewing every hospital
    // document is reserved to the platform superadmin (see getMrdAccess); every
    // other role sees only own + explicitly shared documents.
    { key: 'mrd_documents_create', label: 'Upload / Create Documents' },
    { key: 'mrd_documents_manage', label: 'Manage Any Document' },
    { key: 'mrd_documents_preview', label: 'Preview Documents' },
    { key: 'mrd_documents_download', label: 'Download Documents (owner code required)' },
    { key: 'mrd_documents_delete', label: 'Permanently Delete Documents' },
    { key: 'mrd_myDocuments', label: 'My Documents' },
    { key: 'mrd_folders', label: 'Folders' },
    { key: 'mrd_folders_manage', label: 'Manage Folders' },
    { key: 'mrd_categories', label: 'Categories' },
    { key: 'mrd_subcategories', label: 'Subcategories' },
    { key: 'mrd_tags', label: 'Tags' },
    { key: 'mrd_stages', label: 'Stages' },
    { key: 'mrd_taxonomy', label: 'Manage Categories / Tags / Stages' },
    { key: 'mrd_archive', label: 'Archive Documents' },
    { key: 'mrd_trash', label: 'Document Trash' },
    { key: 'mrd_reminders', label: 'Reminders' },
    { key: 'mrd_sharing', label: 'Sharing & Public Links' },
    { key: 'mrd_approvals', label: 'Approvals' },
    { key: 'mrd_signing', label: 'Signatures' },
    { key: 'mrd_requests', label: 'Document Requests' },
    { key: 'mrd_requests_manage', label: 'Manage Document Requests' },
    { key: 'mrd_ai', label: 'Ask Documents (AI)' },
    { key: 'mrd_reports', label: 'Compliance Reports' },
    { key: 'mrd_retention', label: 'Retention & Legal Hold' },
    { key: 'mrd_alerts', label: 'MRD Alerts' },
    { key: 'mrd_settings', label: 'MRD Settings & Storage' },
  ]},
  { category: 'AI Features', items: [
    { key: 'ai', label: 'AI Section' },
    { key: 'ai_appointmentHistory', label: 'AI Appointment History (Admin)' },
    { key: 'ai_userChat', label: 'AI Assistance' },
    { key: 'ai_userBookings', label: 'My Appointments' },
    { key: 'ai_doctorChat', label: 'AI Chat (Doctor)' },
    { key: 'ai_scribe', label: 'AI Clinical Scribe' },
    { key: 'ai_settings', label: 'AI Settings' },
    { key: 'ai_prescription', label: 'AI Prescription' },
    { key: 'ai_medicalImaging', label: 'AI Medical Imaging' },
    { key: 'ai_radiologyDevices', label: 'AI Radiology Device & Image' },
    { key: 'ai_labDevices', label: 'AI Laboratory Device & Results' },
    { key: 'ai_treatmentPlan', label: 'AI Treatment Plan' },
    { key: 'ai_drugInteraction', label: 'AI Drug Interaction' },
    { key: 'ai_healthAnalytics', label: 'AI Health Analytics' },
    { key: 'ai_riskAssessment', label: 'AI Risk Assessment' },
  ]},
  { category: 'WhatsApp API', items: [
    { key: 'whatsapp', label: 'WhatsApp Section' },
    { key: 'whatsapp_sendText', label: 'Send Text' },
    { key: 'whatsapp_sendMedia', label: 'Send Media' },
    { key: 'whatsapp_sendButton', label: 'Send Button' },
    { key: 'whatsapp_sendPoll', label: 'Send Poll' },
    { key: 'whatsapp_sendList', label: 'Send List' },
    { key: 'whatsapp_sendLocation', label: 'Send Location' },
    { key: 'whatsapp_sendVcard', label: 'Send VCard' },
    { key: 'whatsapp_sendSticker', label: 'Send Sticker' },
    { key: 'whatsapp_sendProduct', label: 'Send Product' },
    { key: 'whatsapp_sendChannel', label: 'Send to Channel' },
    { key: 'whatsapp_checkNumber', label: 'Check Number' },
    { key: 'whatsapp_userManagement', label: 'User Management' },
    { key: 'whatsapp_deviceManagement', label: 'Device Management' },
  ]},
  { category: 'Admin Setting & Logs', items: [
    { key: 'userManagement', label: 'Setting Section' },
    { key: 'userManagement_users', label: 'User Management' },
    { key: 'userManagement_access', label: 'Access Control' },
    { key: 'userManagement_apiDocs', label: 'API Docs' },
    { key: 'userManagement_activity', label: 'Activity Log' },
  ]}
]

/**
 * Seed shown when a user has no stored Permissions row. Matches the legacy
 * defaults: everything on except the Admin Setting & Logs block.
 */
export const DEFAULT_USER_PERMISSIONS: Record<string, boolean> = {
  dashboard_opd: true,
  dashboard_ipd: true,
  dashboard_diagnostic: true,
  outdoor: true,
  outdoor_visitEntry: true,
  outdoor_visitList: true,
  outdoor_visitList_search: true,
  outdoor_visitList_create: true,
  outdoor_visitList_view: true,
  outdoor_visitList_edit: true,
  outdoor_visitList_delete: true,
  outdoor_visitList_receipt: true,
  outdoor_visitList_drPress: true,
  outdoor_visitList_whatsapp: true,
  outdoor_drRectVisit: true,
  outdoor_emr: true,
  outdoor_otherCharge: true,
  outdoor_otherCharge_create: true,
  outdoor_otherCharge_view: true,
  outdoor_otherCharge_edit: true,
  outdoor_otherCharge_delete: true,
  outdoor_otherCharge_search: true,
  outdoor_otherCharge_whatsapp: true,
  outdoor_ivfBiodata: true,
  outdoorMaster: true,
  outdoorReport: true,
  indoor: true,
  indoor_admissionList: true,
  indoor_admissionList_search: true,
  indoor_admissionList_create: true,
  indoor_admissionList_view: true,
  indoor_admissionList_edit: true,
  indoor_admissionList_delete: true,
  indoor_admissionList_print: true,
  indoor_admissionList_mr: true,
  indoor_admissionList_receipt: true,
  indoor_admissionList_whatsapp: true,
  indoor_moneyReceipt: true,
  indoor_moneyReceipt_search: true,
  indoor_moneyReceipt_create: true,
  indoor_moneyReceipt_view: true,
  indoor_moneyReceipt_edit: true,
  indoor_moneyReceipt_delete: true,
  indoor_moneyReceipt_whatsapp: true,
  indoor_otherCharges: true,
  indoor_otherCharges_search: true,
  indoor_otherCharges_create: true,
  indoor_otherCharges_edit: true,
  indoor_otherCharges_delete: true,
  indoor_otherCharges_whatsapp: true,
  indoor_otBillingList: true,
  indoor_otBillingList_search: true,
  indoor_otBillingList_create: true,
  indoor_otBillingList_view: true,
  indoor_otBillingList_edit: true,
  indoor_otBillingList_delete: true,
  indoor_otBillingList_print: true,
  indoor_otBillingList_whatsapp: true,
  indoor_doctorVisit: true,
  indoor_doctorVisit_search: true,
  indoor_doctorVisit_create: true,
  indoor_doctorVisit_view: true,
  indoor_doctorVisit_edit: true,
  indoor_doctorVisit_delete: true,
  indoor_doctorVisit_whatsapp: true,
  indoor_bedTransfer: true,
  indoor_bedTransfer_search: true,
  indoor_bedTransfer_create: true,
  indoor_bedTransfer_view: true,
  indoor_bedTransfer_edit: true,
  indoor_bedTransfer_delete: true,
  indoor_bedTransfer_whatsapp: true,
  indoor_dischargeAdvise: true,
  indoor_dischargeAdvise_search: true,
  indoor_dischargeAdvise_create: true,
  indoor_dischargeAdvise_view: true,
  indoor_dischargeAdvise_edit: true,
  indoor_dischargeAdvise_delete: true,
  indoor_dischargeAdvise_print: true,
  indoor_dischargeAdvise_whatsapp: true,
  indoor_finalBillQuery: true,
  indoor_finalBillQuery_search: true,
  indoor_finalBillQuery_create: true,
  indoor_finalBillQuery_view: true,
  indoor_finalBillQuery_edit: true,
  indoor_finalBillQuery_delete: true,
  indoor_finalBillQuery_whatsapp: true,
  indoorMaster: true,
  indoorMaster_packageMaster: true,
  indoorMaster_agentMaster: true,
  indoorReport: true,
  diagnosis: true,
  diagnosis_caseEntry: true,
  diagnosis_caseEntry_search: true,
  diagnosis_caseEntry_create: true,
  diagnosis_caseEntry_view: true,
  diagnosis_caseEntry_edit: true,
  diagnosis_caseEntry_delete: true,
  diagnosis_caseEntry_bill: true,
  diagnosis_caseEntry_comBill: true,
  diagnosis_caseEntry_depPrint: true,
  diagnosis_caseEntry_whatsapp: true,
  diagnosis_moneyReceipt: true,
  diagnosis_moneyReceipt_create: true,
  diagnosis_moneyReceipt_view: true,
  diagnosis_moneyReceipt_edit: true,
  diagnosis_moneyReceipt_search: true,
  diagnosis_moneyReceipt_whatsapp: true,
  diagnosis_laboratoryQuery: true,
  diagnosis_laboratoryQuery_search: true,
  diagnosis_laboratoryQuery_view: true,
  diagnosis_laboratoryQuery_whatsapp: true,
  diagnosis_caseFlowExplorer: true,
  diagnosis_pathLogin: true,
  diagnosisMaster: true,
  diagReport: true,
  bookingApp: true,
  doctor: true,
  marketing: true,
  ai: true,
  whatsapp: true,
  userManagement: false,
  userManagement_users: false,
  userManagement_access: false,
  userManagement_activity: false,
  // MRD is opt-in: nothing is granted until an administrator assigns it from
  // /access-control. These must exist here so the toggle tree starts Off even
  // when the stored Permissions JSON predates the MRD section.
  mrd: false,
  mrd_dashboard: false,
  mrd_documents: false,
  // No mrd_documents_viewAll default: viewing every document is a platform
  // superadmin capability, not a grantable permission. Stored JSONs that still
  // contain the retired key are inert (nothing reads it).
  mrd_documents_create: false,
  mrd_documents_manage: false,
  mrd_documents_preview: false,
  mrd_documents_download: false,
  mrd_documents_delete: false,
  mrd_myDocuments: false,
  mrd_folders: false,
  mrd_folders_manage: false,
  mrd_categories: false,
  mrd_subcategories: false,
  mrd_tags: false,
  mrd_stages: false,
  mrd_taxonomy: false,
  mrd_archive: false,
  mrd_trash: false,
  mrd_reminders: false,
  mrd_sharing: false,
  mrd_approvals: false,
  mrd_signing: false,
  mrd_requests: false,
  mrd_requests_manage: false,
  mrd_ai: false,
  mrd_reports: false,
  mrd_retention: false,
  mrd_alerts: false,
  mrd_settings: false
}

export const ALL_PERMISSION_KEYS: string[] = PERMISSION_SECTIONS.flatMap((s) =>
  s.items.map((i) => i.key)
)

/** `outdoor_visitList_delete` -> `['outdoor', 'outdoor_visitList']`. */
export function ancestorKeys(key: string): string[] {
  const parts = key.split('_')
  const out: string[] = []
  let current = ''
  for (let i = 0; i < parts.length - 1; i += 1) {
    current = current ? `${current}_${parts[i]}` : parts[i]
    out.push(current)
  }
  return out
}

/** Every catalogue key nested under `key`, at any depth. */
export function descendantKeys(key: string): string[] {
  const prefix = `${key}_`
  return ALL_PERMISSION_KEYS.filter((k) => k.startsWith(prefix))
}

/**
 * Legacy deny-list semantics: a permission is granted unless it was explicitly
 * stored as `false`. This is what `canAccessItem` in the shell uses, so the
 * switches here must follow the same rule to avoid disagreeing with the nav.
 */
export function isGranted(
  permissions: Record<string, boolean | string[] | undefined>,
  key: string
): boolean {
  const value = permissions[key]
  if (Array.isArray(value)) return true
  return value !== false
}

/** True when any ancestor is explicitly revoked, which greys out the row. */
export function hasRevokedAncestor(
  permissions: Record<string, boolean | string[] | undefined>,
  key: string
): boolean {
  return ancestorKeys(key).some((parent) => permissions[parent] === false)
}

export type PermissionNode = PermissionItem & { children: PermissionNode[] }

/** Nests a flat section list by underscore path; orphans stay roots. */
export function buildPermissionTree(items: PermissionItem[]): PermissionNode[] {
  const map = new Map<string, PermissionNode>()
  const roots: PermissionNode[] = []

  for (const item of items) map.set(item.key, { ...item, children: [] })

  for (const item of items) {
    const node = map.get(item.key)
    if (!node) continue
    const parts = item.key.split('_')
    const parentKey = parts.slice(0, -1).join('_')
    const parent = parentKey ? map.get(parentKey) : undefined
    if (parent && parentKey !== item.key) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  }

  return roots
}

/**
 * Narrows sections to items matching `term` plus every ancestor of a match, so
 * a hit deep in the tree is still reachable.
 */
export function filterSections(
  term: string
): PermissionSection[] {
  const needle = term.trim().toLowerCase()
  if (!needle) return PERMISSION_SECTIONS

  const out: PermissionSection[] = []
  for (const section of PERMISSION_SECTIONS) {
    const matched = new Set<string>()
    for (const item of section.items) {
      const hit =
        item.label.toLowerCase().includes(needle) ||
        item.key.toLowerCase().includes(needle)
      if (hit) {
        matched.add(item.key)
        for (const ancestor of ancestorKeys(item.key)) {
          if (section.items.some((i) => i.key === ancestor)) matched.add(ancestor)
        }
      }
    }
    const items = section.items.filter((i) => matched.has(i.key))
    if (items.length > 0) out.push({ ...section, items })
  }
  return out
}
