export const mockPatients = [
  { id: 1, name: 'Rajesh Kumar', age: 58, gender: 'Male', mrn: 'MRN-2026-001', admission_date: '2026-07-18', department: 'ICU', bed: 'ICU-04', doctor: 'Dr. Anand Mehta', diagnosis: 'Acute Myocardial Infarction', allergies: ['Penicillin', 'Sulfa Drugs'], status: 'Admitted', phone: '9876543210', blood_group: 'B+', ward: 'ICU' },
  { id: 2, name: 'Priya Sharma', age: 34, gender: 'Female', mrn: 'MRN-2026-002', admission_date: '2026-07-20', department: 'Orthopedics', bed: 'ORTH-12', doctor: 'Dr. Vikram Patel', diagnosis: 'Right Femur Fracture', allergies: ['None'], status: 'Admitted', phone: '9876543211', blood_group: 'A+', ward: 'Ward A' },
  { id: 3, name: 'Mohammed Ali', age: 72, gender: 'Male', mrn: 'MRN-2026-003', admission_date: '2026-07-15', department: 'Cardiology', bed: 'CARD-08', doctor: 'Dr. Sneha Reddy', diagnosis: 'Congestive Heart Failure', allergies: ['Aspirin', 'Iodine'], status: 'Admitted', phone: '9876543212', blood_group: 'O-', ward: 'Ward B' },
  { id: 4, name: 'Sunita Devi', age: 45, gender: 'Female', mrn: 'MRN-2026-004', admission_date: '2026-07-22', department: 'General Medicine', bed: 'GM-05', doctor: 'Dr. Rahul Gupta', diagnosis: 'Type 2 Diabetes with UTI', allergies: ['Metformin'], status: 'Admitted', phone: '9876543213', blood_group: 'AB+', ward: 'Ward A' },
  { id: 5, name: 'Amit Patel', age: 28, gender: 'Male', mrn: 'MRN-2026-005', admission_date: '2026-07-24', department: 'Emergency', bed: 'ER-02', doctor: 'Dr. Neha Sharma', diagnosis: 'Acute Appendicitis', allergies: ['None'], status: 'Pre-Op', phone: '9876543214', blood_group: 'B-', ward: 'Emergency' },
  { id: 6, name: 'Lakshmi Nair', age: 65, gender: 'Female', mrn: 'MRN-2026-006', admission_date: '2026-07-10', department: 'Nephrology', bed: 'NEPH-03', doctor: 'Dr. Arjun Singh', diagnosis: 'Chronic Kidney Disease Stage 4', allergies: ['ACE Inhibitors'], status: 'Admitted', phone: '9876543215', blood_group: 'A-', ward: 'Ward C' },
];

export const mockVitals = {
  1: [
    { date: '2026-07-24', time: '08:00', temp: 98.6, pulse: 92, resp: 20, bp_sys: 142, bp_dia: 88, spo2: 94, weight: 78, pain: 6, bmi: 26.1 },
    { date: '2026-07-24', time: '14:00', temp: 98.8, pulse: 88, resp: 18, bp_sys: 138, bp_dia: 85, spo2: 95, weight: 78, pain: 5, bmi: 26.1 },
    { date: '2026-07-23', time: '08:00', temp: 99.2, pulse: 96, resp: 22, bp_sys: 148, bp_dia: 92, spo2: 93, weight: 78, pain: 7, bmi: 26.1 },
    { date: '2026-07-23', time: '20:00', temp: 98.9, pulse: 90, resp: 20, bp_sys: 144, bp_dia: 90, spo2: 94, weight: 78, pain: 6, bmi: 26.1 },
    { date: '2026-07-22', time: '08:00', temp: 99.5, pulse: 100, resp: 24, bp_sys: 152, bp_dia: 95, spo2: 92, weight: 79, pain: 8, bmi: 26.4 },
  ],
  2: [
    { date: '2026-07-24', time: '08:00', temp: 98.4, pulse: 72, resp: 16, bp_sys: 118, bp_dia: 76, spo2: 99, weight: 58, pain: 3, bmi: 23.2 },
    { date: '2026-07-23', time: '08:00', temp: 98.6, pulse: 74, resp: 16, bp_sys: 120, bp_dia: 78, spo2: 99, weight: 58, pain: 4, bmi: 23.2 },
  ],
  3: [
    { date: '2026-07-24', time: '08:00', temp: 98.8, pulse: 105, resp: 26, bp_sys: 110, bp_dia: 70, spo2: 91, weight: 92, pain: 4, bmi: 31.2 },
    { date: '2026-07-23', time: '08:00', temp: 99.0, pulse: 108, resp: 28, bp_sys: 108, bp_dia: 68, spo2: 90, weight: 93, pain: 5, bmi: 31.6 },
    { date: '2026-07-22', time: '08:00', temp: 99.2, pulse: 110, resp: 30, bp_sys: 105, bp_dia: 65, spo2: 89, weight: 93, pain: 6, bmi: 31.6 },
  ],
  4: [
    { date: '2026-07-24', time: '08:00', temp: 98.2, pulse: 78, resp: 16, bp_sys: 125, bp_dia: 82, spo2: 98, weight: 68, pain: 2, bmi: 27.2 },
    { date: '2026-07-23', time: '08:00', temp: 98.4, pulse: 80, resp: 18, bp_sys: 128, bp_dia: 84, spo2: 97, weight: 68, pain: 2, bmi: 27.2 },
  ],
  5: [
    { date: '2026-07-24', time: '08:00', temp: 99.8, pulse: 102, resp: 22, bp_sys: 132, bp_dia: 86, spo2: 97, weight: 72, pain: 8, bmi: 23.8 },
  ],
  6: [
    { date: '2026-07-24', time: '08:00', temp: 98.6, pulse: 82, resp: 18, bp_sys: 130, bp_dia: 80, spo2: 95, weight: 62, pain: 2, bmi: 24.1 },
    { date: '2026-07-23', time: '08:00', temp: 98.4, pulse: 80, resp: 18, bp_sys: 128, bp_dia: 78, spo2: 95, weight: 62, pain: 2, bmi: 24.1 },
  ],
};

export const mockLabReports = {
  1: [
    { id: 1, test_name: 'CBC', date: '2026-07-24', results: [
      { parameter: 'Hemoglobin', value: 11.2, unit: 'g/dL', range: '13.0-17.0', status: 'Low' },
      { parameter: 'WBC', value: 12500, unit: '/μL', range: '4000-11000', status: 'High' },
      { parameter: 'Platelets', value: 180000, unit: '/μL', range: '150000-400000', status: 'Normal' },
      { parameter: 'Neutrophils', value: 78, unit: '%', range: '40-70', status: 'High' },
      { parameter: 'Lymphocytes', value: 15, unit: '%', range: '20-40', status: 'Low' },
    ]},
    { id: 2, test_name: 'Cardiac Panel', date: '2026-07-24', results: [
      { parameter: 'Troponin I', value: 2.85, unit: 'ng/mL', range: '<0.04', status: 'Critical' },
      { parameter: 'CK-MB', value: 48, unit: 'U/L', range: '0-25', status: 'High' },
      { parameter: 'BNP', value: 850, unit: 'pg/mL', range: '<100', status: 'Critical' },
    ]},
    { id: 3, test_name: 'LFT', date: '2026-07-23', results: [
      { parameter: 'SGOT (AST)', value: 42, unit: 'U/L', range: '0-40', status: 'High' },
      { parameter: 'SGPT (ALT)', value: 38, unit: 'U/L', range: '0-40', status: 'Normal' },
      { parameter: 'Bilirubin Total', value: 1.2, unit: 'mg/dL', range: '0.1-1.2', status: 'Normal' },
      { parameter: 'Albumin', value: 3.2, unit: 'g/dL', range: '3.5-5.0', status: 'Low' },
    ]},
    { id: 4, test_name: 'KFT', date: '2026-07-23', results: [
      { parameter: 'Creatinine', value: 1.8, unit: 'mg/dL', range: '0.7-1.3', status: 'High' },
      { parameter: 'BUN', value: 28, unit: 'mg/dL', range: '7-20', status: 'High' },
      { parameter: 'Uric Acid', value: 7.2, unit: 'mg/dL', range: '3.5-7.0', status: 'High' },
    ]},
    { id: 5, test_name: 'Blood Sugar', date: '2026-07-24', results: [
      { parameter: 'Fasting Glucose', value: 186, unit: 'mg/dL', range: '70-100', status: 'Critical' },
      { parameter: 'Random Glucose', value: 242, unit: 'mg/dL', range: '70-140', status: 'Critical' },
      { parameter: 'HbA1c', value: 8.9, unit: '%', range: '<5.7', status: 'Critical' },
    ]},
  ],
  3: [
    { id: 6, test_name: 'CBC', date: '2026-07-22', results: [
      { parameter: 'Hemoglobin', value: 9.8, unit: 'g/dL', range: '13.0-17.0', status: 'Low' },
      { parameter: 'WBC', value: 8500, unit: '/μL', range: '4000-11000', status: 'Normal' },
      { parameter: 'Platelets', value: 220000, unit: '/μL', range: '150000-400000', status: 'Normal' },
    ]},
    { id: 7, test_name: 'KFT', date: '2026-07-22', results: [
      { parameter: 'Creatinine', value: 4.2, unit: 'mg/dL', range: '0.7-1.3', status: 'Critical' },
      { parameter: 'BUN', value: 52, unit: 'mg/dL', range: '7-20', status: 'Critical' },
      { parameter: 'Potassium', value: 5.8, unit: 'mEq/L', range: '3.5-5.0', status: 'Critical' },
      { parameter: 'Sodium', value: 132, unit: 'mEq/L', range: '136-145', status: 'Low' },
    ]},
    { id: 8, test_name: 'Electrolytes', date: '2026-07-22', results: [
      { parameter: 'Calcium', value: 8.2, unit: 'mg/dL', range: '8.5-10.5', status: 'Low' },
      { parameter: 'Phosphorus', value: 5.8, unit: 'mg/dL', range: '2.5-4.5', status: 'High' },
      { parameter: 'Magnesium', value: 1.6, unit: 'mg/dL', range: '1.7-2.2', status: 'Low' },
    ]},
  ],
  4: [
    { id: 9, test_name: 'Blood Sugar', date: '2026-07-23', results: [
      { parameter: 'Fasting Glucose', value: 210, unit: 'mg/dL', range: '70-100', status: 'Critical' },
      { parameter: 'Post Prandial', value: 320, unit: 'mg/dL', range: '70-140', status: 'Critical' },
      { parameter: 'HbA1c', value: 9.5, unit: '%', range: '<5.7', status: 'Critical' },
    ]},
    { id: 10, test_name: 'Urinalysis', date: '2026-07-23', results: [
      { parameter: 'Glucose', value: '3+', unit: '', range: 'Negative', status: 'Critical' },
      { parameter: 'Protein', value: '2+', unit: '', range: 'Negative', status: 'High' },
      { parameter: 'WBC', value: 50, unit: '/HPF', range: '0-5', status: 'Critical' },
      { parameter: 'Nitrites', value: 'Positive', unit: '', range: 'Negative', status: 'High' },
    ]},
  ],
};

export const mockMedications = {
  1: [
    { name: 'Aspirin 75mg', dose: '75mg', frequency: 'Once daily', route: 'Oral', start: '2026-07-18', status: 'Active', category: 'Antiplatelet' },
    { name: 'Atorvastatin 40mg', dose: '40mg', frequency: 'Once daily (night)', route: 'Oral', start: '2026-07-18', status: 'Active', category: 'Statin' },
    { name: 'Metoprolol 50mg', dose: '50mg', frequency: 'Twice daily', route: 'Oral', start: '2026-07-18', status: 'Active', category: 'Beta Blocker' },
    { name: 'Clopidogrel 75mg', dose: '75mg', frequency: 'Once daily', route: 'Oral', start: '2026-07-18', status: 'Active', category: 'Antiplatelet' },
    { name: 'Enalapril 10mg', dose: '10mg', frequency: 'Once daily', route: 'Oral', start: '2026-07-19', status: 'Active', category: 'ACE Inhibitor' },
    { name: 'Nitroglycerin 0.5mg', dose: '0.5mg', frequency: 'PRN (sublingual)', route: 'Sublingual', start: '2026-07-18', status: 'PRN', category: 'Nitrate' },
    { name: 'Morphine 2mg', dose: '2mg', frequency: 'Every 4 hours PRN', route: 'IV', start: '2026-07-18', status: 'Tapering', category: 'Opioid Analgesic' },
    { name: 'Omeprazole 20mg', dose: '20mg', frequency: 'Once daily (before breakfast)', route: 'Oral', start: '2026-07-18', status: 'Active', category: 'PPI' },
  ],
  3: [
    { name: 'Furosemide 40mg', dose: '40mg', frequency: 'Twice daily', route: 'Oral', start: '2026-07-15', status: 'Active', category: 'Loop Diuretic' },
    { name: 'Spironolactone 25mg', dose: '25mg', frequency: 'Once daily', route: 'Oral', start: '2026-07-15', status: 'Active', category: 'K-Sparing Diuretic' },
    { name: 'Digoxin 0.25mg', dose: '0.25mg', frequency: 'Once daily', route: 'Oral', start: '2026-07-16', status: 'Active', category: 'Cardiac Glycoside' },
    { name: 'Carvedilol 12.5mg', dose: '12.5mg', frequency: 'Twice daily', route: 'Oral', start: '2026-07-15', status: 'Active', category: 'Beta Blocker' },
    { name: 'Enoxaparin 40mg', dose: '40mg', frequency: 'Once daily', route: 'SC', start: '2026-07-15', status: 'Active', category: 'Anticoagulant' },
    { name: 'Potassium Chloride 20mEq', dose: '20mEq', frequency: 'Twice daily', route: 'Oral', start: '2026-07-17', status: 'Active', category: 'Electrolyte Supplement' },
  ],
  4: [
    { name: 'Metformin 500mg', dose: '500mg', frequency: 'Twice daily', route: 'Oral', start: '2026-07-22', status: 'Active', category: 'Antidiabetic' },
    { name: 'Glimepiride 2mg', dose: '2mg', frequency: 'Once daily (before breakfast)', route: 'Oral', start: '2026-07-22', status: 'Active', category: 'Sulfonylurea' },
    { name: 'Ciprofloxacin 500mg', dose: '500mg', frequency: 'Twice daily', route: 'Oral', start: '2026-07-22', status: 'Active', category: 'Antibiotic' },
    { name: 'Insulin Glargine', dose: '20 units', frequency: 'Once daily (bedtime)', route: 'SC', start: '2026-07-22', status: 'Active', category: 'Insulin' },
    { name: 'Amlodipine 5mg', dose: '5mg', frequency: 'Once daily', route: 'Oral', start: '2026-07-22', status: 'Active', category: 'CCB' },
  ],
};

export const mockRadiologyReports = {
  1: [
    { id: 1, type: 'ECG', date: '2026-07-24', findings: 'ST elevation in leads II, III, aVF. reciprocal ST depression in leads I, aVL. Sinus tachycardia at 92 bpm.', impression: 'Acute Inferior STEMI. Urgent cardiac catheterization recommended.', status: 'Critical' },
    { id: 2, type: 'Echocardiography', date: '2026-07-23', findings: 'LVEF 35% (severely reduced). Regional wall motion abnormality in inferior and posterior segments. Mild mitral regurgitation. No pericardial effusion.', impression: 'Severe LV systolic dysfunction with inferior hypokinesia consistent with recent MI.', status: 'Critical' },
    { id: 3, type: 'Chest X-Ray', date: '2026-07-22', findings: 'Mild cardiomegaly. Bilateral lower lobe atelectasis. No pleural effusion. No pneumothorax.', impression: 'Mild cardiomegaly with bilateral basal atelectasis.', status: 'Abnormal' },
  ],
  3: [
    { id: 4, type: 'Chest X-Ray', date: '2026-07-22', findings: 'Marked cardiomegaly. Bilateral pleural effusion (moderate). Pulmonary venous congestion. Kerley B lines present.', impression: 'Cardiomegaly with bilateral pleural effusion and pulmonary congestion consistent with CHF.', status: 'Critical' },
    { id: 5, type: 'Echocardiography', date: '2026-07-20', findings: 'LVEF 25% (severely reduced). Dilated LV (LVEDD 6.2cm). Severe MR. Moderate TR. Pulmonary artery systolic pressure 55 mmHg.', impression: 'Dilated cardiomyopathy with severe LV dysfunction, severe MR, and pulmonary hypertension.', status: 'Critical' },
  ],
  5: [
    { id: 6, type: 'CT Abdomen', date: '2026-07-24', findings: 'Appendiceal diameter 14mm with periappendiceal fat stranding. Appendicolith present. No perforation. No abscess.', impression: 'Acute appendicitis without perforation. Surgical consultation recommended.', status: 'Critical' },
  ],
};

export const mockTimeline = {
  1: [
    { date: '2026-07-18', event: 'Admitted to ICU', type: 'admission', details: 'Chest pain, ECG changes, elevated troponins' },
    { date: '2026-07-18', event: 'Diagnosis: Acute MI', type: 'diagnosis', details: 'Inferior wall ST elevation myocardial infarction' },
    { date: '2026-07-18', event: 'ECG performed', type: 'procedure', details: 'ST elevation in II, III, aVF' },
    { date: '2026-07-18', event: 'Aspirin 75mg started', type: 'medication', details: 'Antiplatelet therapy initiated' },
    { date: '2026-07-18', event: 'Troponin I: 4.2 ng/mL', type: 'lab', details: 'Critical elevation (normal <0.04)' },
    { date: '2026-07-19', event: 'Cardiac catheterization', type: 'procedure', details: 'LAD 90% stenosis, RCA 80% stenosis. Stent placed in LAD.' },
    { date: '2026-07-20', event: 'Troponin I: 3.1 ng/mL', type: 'lab', details: 'Trending down from peak' },
    { date: '2026-07-22', event: 'Chest X-Ray', type: 'procedure', details: 'Mild cardiomegaly, bilateral atelectasis' },
    { date: '2026-07-23', event: 'Echocardiography', type: 'procedure', details: 'LVEF 35%, inferior hypokinesia' },
    { date: '2026-07-24', event: 'Troponin I: 2.85 ng/mL', type: 'lab', details: 'Continuing to trend down' },
    { date: '2026-07-24', event: 'BNP: 850 pg/mL', type: 'lab', details: 'Elevated, consistent with heart failure' },
  ],
};

export const mockHealthScore = {
  1: { overall: 42, vitals: 35, labs: 30, chronic: 55, risk: 25, nutrition: 60, adherence: 70, deterioration: 30 },
  3: { overall: 35, vitals: 30, labs: 25, chronic: 40, risk: 20, nutrition: 50, adherence: 65, deterioration: 25 },
  4: { overall: 55, vitals: 60, labs: 45, chronic: 50, risk: 45, nutrition: 65, adherence: 70, deterioration: 50 },
};

export const mockRisks = {
  1: [
    { risk: 'Sepsis', level: 'High', score: 8, evidence: 'Elevated WBC (12500), fever, tachycardia', recommendation: 'Blood cultures recommended. Start sepsis protocol if deteriorates.' },
    { risk: 'Heart Failure Deterioration', level: 'Critical', score: 9, evidence: 'BNP 850, LVEF 35%, SpO2 94%, bilateral crackles', recommendation: 'Fluid balance monitoring. Consider IV diuretics.' },
    { risk: 'Bleeding Risk', level: 'Moderate', score: 5, evidence: 'Dual antiplatelet therapy (Aspirin + Clopidogrel)', recommendation: 'Monitor for GI bleeding. Stool guaiac test.' },
    { risk: 'Fall Risk', level: 'Moderate', score: 5, evidence: 'Age 58, post-MI weakness, BP lability', recommendation: 'Fall precautions. Bed rails up. Assist with mobilization.' },
    { risk: 'Renal Injury', level: 'Moderate', score: 6, evidence: 'Creatinine 1.8 (baseline ~1.2), BUN 28', recommendation: 'Monitor renal function. Adjust ACE inhibitor dose.' },
  ],
  3: [
    { risk: 'Cardiogenic Shock', level: 'Critical', score: 10, evidence: 'LVEF 25%, BNP elevated, SpO2 91%, hypotensive', recommendation: 'Continuous monitoring. Inotrope support may be needed.' },
    { risk: 'Electrolyte Imbalance', level: 'Critical', score: 9, evidence: 'Potassium 5.8, Sodium 132, Calcium low', recommendation: 'Immediate potassium management. Cardiac monitoring.' },
    { risk: 'AKI on CKD', level: 'High', score: 8, evidence: 'Creatinine 4.2, BUN 52, declining urine output', recommendation: 'Nephrology consultation. Consider dialysis planning.' },
    { risk: 'Pulmonary Edema', level: 'High', score: 8, evidence: 'Bilateral pleural effusion, BNP elevated, SpO2 91%', recommendation: 'Oxygen support. Diuretic optimization.' },
  ],
  4: [
    { risk: 'Uncontrolled Diabetes', level: 'High', score: 8, evidence: 'HbA1c 9.5%, fasting 210, PP 320', recommendation: 'Insulin dose optimization. Endocrinology consult.' },
    { risk: 'UTI Complications', level: 'Moderate', score: 6, evidence: 'WBC 50/HPF, nitrites positive, protein 2+', recommendation: 'Complete antibiotic course. Repeat urine culture.' },
  ],
};

export const mockNursingSummary = {
  1: {
    shiftSummary: 'Patient is hemodynamically improving post-PCI. Pain reduced from 8/10 to 5/10. Vital signs trending toward normal. Monitor for arrhythmias and fluid overload.',
    outstandingTasks: ['Monitor I&O hourly', 'Record pain score q4h', 'Prepare for echocardiography follow-up', 'Blood draw for morning labs'],
    medicineDue: ['Atorvastatin 40mg - 20:00', 'Metoprolol 50mg - 20:00', 'Omeprazole 20mg - 06:00 (next)'],
    criticalObservations: ['BNP 850 - monitor for fluid overload', 'SpO2 94% - borderline, watch for deterioration', 'Troponin trending down - positive sign'],
    pendingLab: ['Repeat CBC morning', 'Lipid profile', 'Coagulation panel'],
    patientCondition: 'Stable but requires close monitoring. Post-PCI day 6. Ambulating with assistance.'
  },
  3: {
    shiftSummary: 'Patient remains in severe heart failure. Fluid overload worsening. Electrolyte imbalance requires urgent attention. Oxygen requirement increasing.',
    outstandingTasks: ['Strict I&O monitoring', 'Daily weight', 'Electrolyte replacement', 'Prepare for possible dialysis'],
    medicineDue: ['Furosemide 40mg - 20:00', 'Spironolactone 25mg - 20:00', 'KCl 20mEq - 20:00', 'Carvedilol 12.5mg - 20:00'],
    criticalObservations: ['Potassium 5.8 - hyperkalemia risk', 'LVEF 25% - cardiogenic shock risk', 'SpO2 91% - supplemental O2 needed'],
    pendingLab: ['Repeat electrolytes in 4 hours', 'ABG analysis', 'Repeat BNP'],
    patientCondition: 'Critical. Severe CHF with electrolyte imbalance. Nephrology review pending.'
  },
};

export const mockDoctorRoundSummary = {
  1: {
    currentIssues: ['Acute Inferior MI - post-PCI day 6', 'Heart failure with reduced EF (35%)', 'Acute kidney injury (Cr 1.8)', 'Anemia (Hb 11.2)'],
    improving: ['Troponin trending down (4.2 → 2.85)', 'Pain score reduced (8 → 5)', 'Heart rate controlled (92 bpm)', 'Blood pressure improving (142/88)'],
    deteriorating: ['BNP rising (850 pg/mL)', 'SpO2 borderline (94%)', 'Creatinine elevated (1.8)', 'WBC elevated (12500)'],
    pendingReports: ['Echocardiography follow-up', 'Repeat lipid profile', 'Coagulation panel', 'Chest X-Ray follow-up'],
    discussionPoints: ['Consider beta-blocker dose optimization', 'ACE inhibitor dose adjustment for AKI', 'Duration of dual antiplatelet therapy', 'Cardiac rehabilitation planning', 'Discharge planning (if stable 48h)']
  },
};

export const mockDatabaseQueryResults = {
  'Show pending admissions': { columns: ['Patient', 'Department', 'Doctor', 'Expected Date', 'Priority'], rows: [['Amit Patel', 'General Surgery', 'Dr. Neha Sharma', '2026-07-25', 'High'], ['Kavita Joshi', 'ENT', 'Dr. Suresh Kumar', '2026-07-26', 'Medium'], ['Ramesh Verma', 'Urology', 'Dr. Priya Mehta', '2026-07-27', 'Low']] },
  'Today discharge': { columns: ['Patient', 'Department', 'Admission Date', 'Diagnosis', 'Doctor'], rows: [['Suresh Patel', 'Orthopedics', '2026-07-10', 'Knee Replacement', 'Dr. Vikram Patel'], ['Anjali Gupta', 'Gynecology', '2026-07-21', 'Normal Delivery', 'Dr. Sunita Reddy']] },
  'Current ICU occupancy': { columns: ['Bed', 'Patient', 'Diagnosis', 'Doctor', 'Days'], rows: [['ICU-01', 'Harish Mehta', 'Sepsis', 'Dr. Anand Mehta', '5'], ['ICU-02', 'Geeta Devi', 'Stroke', 'Dr. Rahul Gupta', '3'], ['ICU-04', 'Rajesh Kumar', 'Acute MI', 'Dr. Anand Mehta', '6'], ['ICU-06', 'Prakash Nair', 'Pneumonia', 'Dr. Sneha Reddy', '4']] },
  'Low stock medicines': { columns: ['Medicine', 'Current Stock', 'Reorder Level', 'Deficit', 'Store'], rows: [['Morphine 10mg', '15', '25', '10', 'Pharmacy Counter'], ['Insulin Regular', '25', '50', '25', 'Pharmacy Counter'], ['Digital BP Monitor', '4', '10', '6', 'Central Store'], ['IV Set', '80', '150', '70', 'ICU Store']] },
  'Revenue today': { columns: ['Category', 'Amount', 'Transactions'], rows: [['OPD Consultation', '₹45,000', '32'], ['IPD Charges', '₹1,25,000', '18'], ['Lab Tests', '₹38,000', '45'], ['Pharmacy', '₹62,000', '78'], ['Total', '₹2,70,000', '173']] },
  'Ward occupancy': { columns: ['Ward', 'Total Beds', 'Occupied', 'Available', 'Occupancy %'], rows: [['ICU', '10', '4', '6', '40%'], ['Ward A', '30', '24', '6', '80%'], ['Ward B', '25', '20', '5', '80%'], ['Ward C', '20', '16', '4', '80%'], ['Emergency', '8', '5', '3', '62.5%']] },
  'Staff attendance': { columns: ['Department', 'Total Staff', 'Present', 'On Leave', 'Attendance %'], rows: [['ICU', '12', '10', '2', '83%'], ['Ward A', '18', '16', '2', '89%'], ['Ward B', '15', '14', '1', '93%'], ['Emergency', '10', '9', '1', '90%'], ['OPD', '8', '7', '1', '87.5%'], ['Pharmacy', '6', '6', '0', '100%']] },
  'Surgery schedule': { columns: ['Time', 'Patient', 'Procedure', 'Surgeon', 'OT', 'Status'], rows: [['09:00', 'Amit Patel', 'Appendectomy', 'Dr. Neha Sharma', 'OT-1', 'Scheduled'], ['11:00', 'Priya Sharma', 'ORIF Right Femur', 'Dr. Vikram Patel', 'OT-2', 'Scheduled'], ['14:00', 'Ramesh Verma', 'TURP', 'Dr. Priya Mehta', 'OT-1', 'Scheduled'], ['16:00', 'Suresh Patel', 'Knee Arthroscopy', 'Dr. Vikram Patel', 'OT-3', 'Tentative']] },
  'Blood bank inventory': { columns: ['Blood Group', 'Units Available', 'Units Reserved', 'Expiring Soon', 'Status'], rows: [['A+', '12', '3', '2', 'Adequate'], ['A-', '3', '1', '0', 'Low'], ['B+', '15', '4', '1', 'Adequate'], ['B-', '2', '0', '1', 'Critical'], ['O+', '8', '2', '0', 'Adequate'], ['O-', '1', '1', '0', 'Critical'], ['AB+', '4', '0', '0', 'Adequate'], ['AB-', '1', '0', '0', 'Critical']] },
  'Equipment status': { columns: ['Equipment', 'Location', 'Status', 'Last Service', 'Next Service'], rows: [['Ventilator V1', 'ICU', 'In Use', '2026-07-01', '2026-08-01'], ['Ventilator V2', 'ICU', 'Available', '2026-07-10', '2026-08-10'], ['Defibrillator D1', 'Emergency', 'Available', '2026-07-15', '2026-08-15'], ['Infusion Pump IP1', 'Ward A', 'In Use', '2026-06-20', '2026-07-20'], ['ECG Machine', 'Cardiology', 'Maintenance', '2026-07-20', '2026-07-25'], ['Pulse Oximeter', 'ICU', 'Available', '2026-07-18', '2026-08-18']] },
  'Patient discharge list': { columns: ['Patient', 'Department', 'Admission Date', 'Diagnosis', 'Doctor', 'Status'], rows: [['Suresh Patel', 'Orthopedics', '2026-07-10', 'Knee Replacement', 'Dr. Vikram Patel', 'Ready'], ['Anjali Gupta', 'Gynecology', '2026-07-21', 'Normal Delivery', 'Dr. Sunita Reddy', 'Ready'], ['Harish Mehta', 'ICU', '2026-07-18', 'Sepsis', 'Dr. Anand Mehta', 'Under Review']] },
  'Pharmacy sales today': { columns: ['Category', 'Items Sold', 'Revenue', 'Top Medicine'], rows: [['Antibiotics', '45', '₹28,500', 'Amoxicillin 500mg'], ['Analgesics', '62', '₹18,200', 'Paracetamol 650mg'], ['Antidiabetics', '28', '₹32,100', 'Metformin 500mg'], ['Cardiovascular', '35', '₹24,800', 'Atorvastatin 40mg'], ['IV Fluids', '20', '₹15,600', 'Normal Saline 500ml'], ['Others', '38', '₹12,400', 'Omeprazole 20mg']] },
  'Lab tests today': { columns: ['Test Type', 'Ordered', 'Completed', 'Pending', 'Critical Results'], rows: [['CBC', '12', '10', '2', '1'], ['Blood Sugar', '15', '14', '1', '3'], ['KFT', '8', '7', '1', '2'], ['LFT', '6', '6', '0', '0'], ['Cardiac Panel', '4', '3', '1', '1'], ['Urinalysis', '10', '9', '1', '2'], ['Thyroid', '5', '4', '1', '0']] },
  'OT occupancy': { columns: ['OT', 'Current Surgery', 'Surgeon', 'Start Time', 'Est. End', 'Status'], rows: [['OT-1', 'Appendectomy', 'Dr. Neha Sharma', '09:00', '10:30', 'In Progress'], ['OT-2', 'ORIF Right Femur', 'Dr. Vikram Patel', '09:30', '12:00', 'In Progress'], ['OT-3', 'Available', '-', '-', '-', 'Available'], ['OT-4', 'Reserved for emergency', '-', '14:00', '-', 'Reserved']] },
};

export const mockAuditLog = [
  { id: 1, user: 'Dr. Anand Mehta', time: '2026-07-24 14:30', patient: 'Rajesh Kumar', question: 'Analyze latest cardiac panel results', duration: '1.2s', model: 'AppstroMed AI v1', tokens: 856 },
  { id: 2, user: 'Nurse Priya', time: '2026-07-24 12:15', patient: 'Mohammed Ali', question: 'Generate nursing shift summary', duration: '2.1s', model: 'AppstroMed AI v1', tokens: 1240 },
  { id: 3, user: 'Admin Raj Kumar', time: '2026-07-24 10:00', patient: null, question: 'Show ICU occupancy over the last 30 days', duration: '0.8s', model: 'AppstroMed AI v1', tokens: 420 },
  { id: 4, user: 'Dr. Sneha Reddy', time: '2026-07-24 09:45', patient: 'Mohammed Ali', question: 'What was yesterday potassium level?', duration: '0.6s', model: 'AppstroMed AI v1', tokens: 320 },
  { id: 5, user: 'Dr. Rahul Gupta', time: '2026-07-23 16:20', patient: 'Sunita Devi', question: 'Check drug interactions for current medications', duration: '3.2s', model: 'AppstroMed AI v1', tokens: 1580 },
];

export const mockRoleAccess = [
  { role: 'Doctor', access: ['Patient Analysis', 'Lab Reports', 'Medication Review', 'AI Chat', 'Health Timeline', 'Health Score', 'Risk Detection', 'Doctor Round Summary', 'Discharge Summary'], restrictions: ['Cannot modify data', 'Cannot access billing', 'Cannot access inventory'] },
  { role: 'Nurse', access: ['Patient Analysis', 'Nursing Summary', 'AI Chat', 'Health Timeline', 'Medication Review'], restrictions: ['Cannot modify data', 'Cannot access financial data', 'Cannot modify prescriptions'] },
  { role: 'Reception', access: ['AI Chat (ERP Mode)', 'Database Query'], restrictions: ['Cannot access clinical data', 'Cannot view patient records', 'Read-only database access'] },
  { role: 'Billing', access: ['AI Chat (ERP Mode)', 'Database Query', 'Revenue Reports'], restrictions: ['Cannot access clinical data', 'Cannot view lab results', 'Read-only database access'] },
  { role: 'Administrator', access: ['All modules', 'AI Settings', 'Audit Log', 'Role Management'], restrictions: ['Cannot modify patient records', 'Read-only database access'] },
  { role: 'Inventory', access: ['AI Chat (ERP Mode)', 'Database Query', 'Stock Reports'], restrictions: ['Cannot access clinical data', 'Read-only inventory database'] },
];
