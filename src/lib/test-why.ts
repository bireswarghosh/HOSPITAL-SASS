/**
 * Client-safe "Why To Do" notes: the most common clinical reason a doctor
 * orders a test.
 *
 * Like the preparation guidance, these are DERIVED FROM THE TEST NAME. The
 * database holds no indication data (test.Introduction and
 * test.Interpretation are blank or leftover junk), so this is decision support
 * for the person taking the order, not clinical advice to the patient.
 */

export type Why = {
  /** Short label, e.g. "Diabetes diagnosis / screening". */
  reason: string
  /** One extra line of context. */
  detail: string
}

const GENERIC: Why = {
  reason: 'General investigation',
  detail:
    'Ordered to assess the relevant system or to rule out disease. The exact indication depends on the presenting complaint.',
}

function has(s: string, re: RegExp) {
  return re.test(s)
}

export function normaliseName(name: string) {
  // Separators are flattened to spaces so a single pattern matches both
  // "CA-125" and "CA 125", and "D-DIMER" and "D DIMER". Without this the
  // hyphenated forms fall straight through to the generic note.
  return (name ?? '')
    .toString()
    .replace(/[-_./()[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

export function whyFor(testName: string): Why {
  const n = normaliseName(testName)
  if (!n) return GENERIC

  // ---- Blood glucose / diabetes -------------------------------------------
  if (has(n, /GLUCOSE TOLERANCE|\bOGTT\b|\bGTT\b/)) {
    return {
      reason: 'Diagnosis of diabetes / impaired glucose tolerance',
      detail:
        'Confirms or excludes diabetes when fasting glucose is borderline, and is the standard test for gestational diabetes.',
    }
  }
  if (has(n, /POST\s*-?\s*PRANDIAL|\bP\.?\s?P\b/)) {
    return {
      reason: 'Post-meal blood sugar assessment',
      detail: 'Shows how the body handles a meal, which can reveal diabetes missed by a fasting sample.',
    }
  }
  if (has(n, /RANDOM/)) {
    return {
      reason: 'Random blood sugar',
      detail: 'Catches high sugar at any time of day, useful in screening and in acutely unwell patients.',
    }
  }
  if (has(n, /\bA1C\b|GLYCAT|GLYCO(C|ED)?\s*-?\s*HAEMOGLOBIN|HBA1C/)) {
    return {
      reason: 'Diabetes monitoring and diagnosis',
      detail:
        'Reflects average sugar over about 3 months. Used to diagnose diabetes and to check control without repeated fasting.',
    }
  }
  if (has(n, /GLUCOSE|SUGAR/)) {
    return {
      reason: 'Diabetes diagnosis or monitoring',
      detail: 'Measures blood sugar to diagnose diabetes and to follow treatment over time.',
    }
  }
  if (has(n, /INSULIN/)) {
    return {
      reason: 'Insulin resistance / diabetes',
      detail: 'Helps explain high blood sugar and informs treatment decisions.',
    }
  }
  if (has(n, /C-?PEPTIDE/)) {
    return {
      reason: 'Insulin production / function',
      detail:
        'Low C-peptide with high sugar suggests the body is not making enough insulin; normal or high C-peptide with high sugar points to insulin resistance.',
    }
  }

  // ---- Lipids / cardiovascular risk ---------------------------------------
  if (has(n, /LIPID|CHOLESTEROL|TRIGLYCER|\bVLDL\b|\bLDL\b|\bHDL\b/)) {
    return {
      reason: 'Cardiovascular risk assessment',
      detail:
        'Cholesterol and triglyceride levels are used to estimate heart attack and stroke risk, and to monitor statin treatment.',
    }
  }
  if (has(n, /HOMOCYSTEIN/)) {
    return {
      reason: 'Cardiovascular risk / B12 and folate status',
      detail: 'Raised homocysteine is associated with blood vessel disease and also with B12 or folate deficiency.',
    }
  }

  // ---- Liver ---------------------------------------------------------------
  if (has(n, /BILIRUBIN/)) {
    return {
      reason: 'Liver function / jaundice assessment',
      detail: 'Detects haemolysis, liver cell injury or obstruction of bile flow. Direct or indirect fractionation shows which.',
    }
  }
  if (has(n, /\bSGOT\b|\bSGPT\b|TRANSAMINASE|\bAST\b|\bALT\b/)) {
    return {
      reason: 'Liver cell injury',
      detail: 'The classic enzymes for detecting hepatitis, drug injury or fatty liver, and for monitoring recovery.',
    }
  }
  if (has(n, /ALP|ALKALINE PHOSPHATASE|ALKALINE PHOSPHATSE/)) {
    return {
      reason: 'Bone or liver enzyme assessment',
      detail: 'Raised in bile duct obstruction and in bone disease, so it is read together with the other liver tests.',
    }
  }
  if (has(n, /\bGGT\b|GAMMA\s*-?\s*GT/)) {
    return {
      reason: 'Liver and biliary assessment',
      detail: 'Sensitive marker of alcohol and drug related liver injury and of bile duct disease.',
    }
  }
  if (has(n, /LIVER|LFT|HEPAT/)) {
    return {
      reason: 'Liver function assessment',
      detail: 'A panel used for jaundice, suspected hepatitis, drug monitoring and pre-operative clearance.',
    }
  }
  if (has(n, /ALBUMIN|PROTEIN, TOTAL|TOTAL PROTEIN|SERUM PROTEIN/)) {
    return {
      reason: 'Liver synthetic function / nutrition',
      detail: 'Albumin reflects the liver\'s ability to make protein and falls in chronic liver disease or malnutrition.',
    }
  }

  // ---- Kidney --------------------------------------------------------------
  if (has(n, /CREATININE/)) {
    return {
      reason: 'Kidney function',
      detail: 'The main blood marker of how well the kidneys filter. Essential for dosing drugs and before contrast imaging.',
    }
  }
  if (has(n, /\bBUN\b|BLOOD UREA NITROGEN|\bUREA\b/)) {
    return {
      reason: 'Kidney function / dehydration',
      detail: 'Urea rises with reduced kidney filtration but also with dehydration or a high protein meal.',
    }
  }
  if (has(n, /URIC ACID/)) {
    return {
      reason: 'Gout / uric acid stone risk',
      detail: 'Raised levels are associated with gout and with kidney stones made of uric acid.',
    }
  }
  if (has(n, /KIDNEY|RENAL|CREATININE CLEARANCE|eGFR|GFR/)) {
    return {
      reason: 'Kidney function assessment',
      detail: 'Grades kidney function and stages chronic kidney disease.',
    }
  }
  if (has(n, /MICROALBUMIN|MICRO-ALBUMIN|ALBUMIN\/CREATININE/)) {
    return {
      reason: 'Early kidney damage from diabetes or hypertension',
      detail: 'Small amounts of albumin leak out long before creatinine rises, so it catches kidney disease early.',
    }
  }
  if (has(n, /CYSTATIN C/)) {
    return {
      reason: 'Kidney filtration assessment',
      detail: 'An alternative to creatinine that is less affected by muscle mass.',
    }
  }

  // ---- Electrolytes --------------------------------------------------------
  if (has(n, /SODIUM|POTASSIUM|CHLORIDE|ELECTROLYTE|NA\+|K\+|CL-|BICARBONATE/i)) {
    return {
      reason: 'Electrolyte and acid-base balance',
      detail: 'Disturbance causes weakness, cramps, confusion and abnormal heart rhythms, and is common in dehydration and vomiting.',
    }
  }
  if (has(n, /CALCIUM|PHOSPHAT|POTASSION|MAGNESIUM/)) {
    return {
      reason: 'Mineral and bone assessment',
      detail: 'Used in bone disease, kidney disease and to check thyroid and parathyroid function indirectly.',
    }
  }

  // ---- Pancreas -----------------------------------------------------------
  if (has(n, /AMYLASE|LIPASE/)) {
    return {
      reason: 'Pancreas assessment',
      detail: 'Raised in pancreatitis and in salivary gland disease, so it is read alongside the clinical picture and, if needed, imaging.',
    }
  }

  // ---- Haemoglobin disorders ---------------------------------------------
  if (has(n, /SICKL|SICK LING|HEMOGLOBINOPATH|HAEMOGLOBINOPATH|THALASSEM|THALASSEMIA/)) {
    return {
      reason: 'Inherited blood disorder screening',
      detail: 'Detects an inherited haemoglobin disorder such as sickle cell disease or thalassaemia, which may need lifelong follow-up.',
    }
  }

  // ---- Paraproteins -------------------------------------------------------
  if (has(n, /ELECTROPHORESIS|ELECTROPHORE|SERUM PROTEIN PATTERN|MONOCLONAL|IMMUNOFIXATION|WESTRIN/)) {
    return {
      reason: 'Protein pattern analysis',
      detail: 'Separates the blood proteins to look for an abnormal band, which can indicate myeloma or chronic inflammation.',
    }
  }

  // ---- Bone marrow --------------------------------------------------------
  if (has(n, /BONE MARROW|MARROW ASPIRATION|MARROW STUDY/)) {
    return {
      reason: 'Bone marrow assessment',
      detail: 'Examines the marrow itself when the blood count or film points to a marrow problem such as leukaemia, aplasia or infiltration.',
    }
  }

  // ---- Immunodeficiency --------------------------------------------------
  if (has(n, /\bCD4\b|\bCD8\b|IMMUNODEFICIENCY|IMMUNOSUPPRESS/)) {
    return {
      reason: 'Immune status monitoring',
      detail: 'Tracks immune cell counts, most often to follow HIV or to see how immunosuppressant treatment is working.',
    }
  }

  // ---- Specific infectious disease serology --------------------------------
  if (has(n, /CYSTICERCOSIS|ECHINOCOCCUS|HYDATID|KALAAZAR|TOXOPLASMA|CHLAMYDIA|MYCOPLASMA|LEGIONELLA|BRUCELLA|RICKETTSIA|LEISHMAN|CHIKV|CHIKUNGUYA|ZIKA|HEPATITIS A|HEPATITIS C|HEPATITIS E|EBV|CYTOMEGALO/)) {
    return {
      reason: 'Specific infection screening',
      detail: 'Looks for antibodies or antigens to one named infection, usually to explain a particular illness or exposure.',
    }
  }

  // ---- Extended syphilis testing -----------------------------------------
  if (has(n, /KAHN|TPHA|\bRPR\b|VDRL|SYPHILIS/)) {
    return {
      reason: 'Syphilis screening',
      detail: 'Part of routine screening and of antenatal and pre-operative testing, and used to confirm or stage an infection.',
    }
  }

  // ---- Adrenal / catecholamines ------------------------------------------
  if (has(n, /METANEPHRINE|VANILMANDELIC|CATECHOLAMINE/)) {
    return {
      reason: 'Adrenal or nervous system tumour screening',
      detail: 'Looks for raised catecholamine breakdown products to investigate a suspected phaeochromocytoma or neuroblastoma.',
    }
  }

  if (has(n, /\bAMMONIA\b|AMMONIUM/)) {
    return {
      reason: 'Liver function assessment',
      detail: 'Ammonia is mainly raised in advanced liver failure and is used alongside other tests to assess the risk of hepatic encephalopathy.',
    }
  }

  // ---- Steroid / endocrine metabolites ------------------------------------
  if (has(n, /KETOSTEROID|17[\s-]*KETOSTEROID|NPN|NON PROTEIN NITROGEN/)) {
    return {
      reason: 'Hormone or metabolic assessment',
      detail: 'A specialised test of hormone or nitrogen metabolism, usually ordered after an initial screening result is abnormal.',
    }
  }

  // ---- Haematology ---------------------------------------------------------
  if (has(n, /\bCBC\b|HAEMOGLOBIN|\bHB\b|HEMOGLOBIN|HAEMATOLOG/)) {
    return {
      reason: 'Anaemia, infection and general health check',
      detail: 'Detects anaemia, infection and many other conditions. One of the most commonly ordered tests in practice.',
    }
  }
  if (has(n, /WBC|LEUKOCYTE|WHITE BLOOD CELL|LEUCOCYTE/)) {
    return {
      reason: 'Infection or inflammation',
      detail: 'A raised count usually points to infection; a low count can follow viral illness, drugs or marrow disease.',
    }
  }
  if (has(n, /PLATELET|PLT\b|THROMBOCYTE/)) {
    return {
      reason: 'Bleeding or clotting risk',
      detail: 'Low platelets cause bruising and bleeding; very high counts are associated with clotting risk.',
    }
  }
  if (has(n, /ESR\b|VITAM(?:IN)?\s*C|ANTI ?SEDIMENTATION|ERITROCYTE SEDIMENTATION/)) {
    return {
      reason: 'Non-specific inflammation',
      detail: 'A general marker that rises with any inflammatory or infective process. Useful for monitoring trends.',
    }
  }
  if (has(n, /CRP|C-REACTIVE|C REACTIVE/)) {
    return {
      reason: 'Inflammation or bacterial infection',
      detail: 'Rises quickly with inflammation and helps distinguish bacterial from viral infection and monitor treatment response.',
    }
  }
  if (has(n, /BLOOD GROUP|\bABO\b|\bRH\b|\bD\s*GROUP/i)) {
    return {
      reason: 'Blood group and antibody screen',
      detail: 'Needed before transfusion, surgery, and in pregnancy to check for Rh incompatibility.',
    }
  }
  if (has(n, /PERIPHERAL SMEAR|SMEAR|BLOOD FILM/)) {
    return {
      reason: 'Visual check of blood cells',
      detail: 'Looks directly at the cells to confirm or explain an abnormal count, and to find parasites.',
    }
  }
  if (has(n, /RETICULOCYTE|RETIC/i)) {
    return {
      reason: 'Bone marrow response to anaemia',
      detail: 'Shows whether the marrow is producing red cells, which separates a bleeding problem from a production problem.',
    }
  }

  // ---- Iron / nutrients ----------------------------------------------------
  if (has(n, /FERRITIN/)) {
    return {
      reason: 'Iron stores / iron deficiency anaemia',
      detail: 'Falls early in iron deficiency, often before haemoglobin does, and is raised in inflammation and liver disease.',
    }
  }
  if (has(n, /\bIRON\b|TIBC|TRANSFERRIN/)) {
    return {
      reason: 'Iron deficiency or overload',
      detail: 'Helps separate iron deficiency anaemia from anaemia of chronic disease or from iron overload.',
    }
  }
  if (has(n, /VITAMIN D|25 ?\(OH\)|25-OH/)) {
    return {
      reason: 'Vitamin D deficiency',
      detail: 'Very common in India and linked to bone pain, muscle weakness, fatigue and poor calcium absorption.',
    }
  }
  if (has(n, /\bB12\b|VITAMIN B|COBALAMIN/)) {
    return {
      reason: 'Vitamin B12 deficiency',
      detail: 'Looks for the cause of anaemia, numbness or tingling, memory change and severe fatigue.',
    }
  }
  if (has(n, /FOLATE|FOLIC|\bB9\b/)) {
    return {
      reason: 'Folate deficiency / anaemia',
      detail: 'Folate deficiency causes a similar anaemia to B12 deficiency, so the two are usually checked together.',
    }
  }

  // ---- Thyroid -------------------------------------------------------------
  if (has(n, /\bTSH\b|THYROID/)) {
    return {
      reason: 'Thyroid function',
      detail: 'TSH is the main screening test for an under- or over-active thyroid, including in weight change, fatigue and palpitations.',
    }
  }
  if (has(n, /\bT3\b|\bT4\b|THYROXINE|TRIIODOTHYRONINE|FREE T/)) {
    return {
      reason: 'Thyroid hormone levels',
      detail: 'Measures actual thyroid hormone, usually as a follow-up to an abnormal TSH.',
    }
  }

  // ---- Cardiovascular ------------------------------------------------------
  if (has(n, /TROPONIN/)) {
    return {
      reason: 'Heart attack / myocardial injury',
      detail: 'The key marker for damage to the heart muscle, used for chest pain and suspected heart attack.',
    }
  }
  if (has(n, /\bBNP\b|NT-?PROBNP|\bCK-MB\b|CPK|\bCK\b|LDH\b/)) {
    return {
      reason: 'Heart muscle injury',
      detail: 'Used alongside troponin to assess cardiac injury and to monitor ongoing damage.',
    }
  }
  if (has(n, /LIPID PROFILE/)) {
    return { reason: 'Cardiovascular risk assessment', detail: 'Cholesterol and triglycerides for heart and stroke risk.' }
  }

  // ---- Coagulation ---------------------------------------------------------
  if (has(n, /\bPT\b|PROTHROMBIN|INR\b|\bAPTT\b|aPTT|KALLENSTEIN|COAGULATION|FIBRINOGEN|D[\s-]*DIMER/)) {
    return {
      reason: 'Clotting and bleeding risk',
      detail:
        'Used before surgery, on blood thinners, and to investigate unexplained bleeding or clotting, including D-dimer for suspected DVT and pulmonary embolism.',
    }
  }

  // ---- Hormones ------------------------------------------------------------
  if (has(n, /PROLACTIN|FSH|\bLH\b|AMH|ESTRADIOL|PROGESTERONE|ESTRADIOL/)) {
    return {
      reason: 'Hormone and fertility assessment',
      detail: 'Investigates infertility, irregular periods and hormonal imbalance.',
    }
  }
  if (has(n, /GROWTH HORMONE|\bGH\b/)) {
    return {
      reason: 'Growth hormone / pituitary assessment',
      detail: 'Used in short stature, acromegaly and other pituitary disorders.',
    }
  }
  if (has(n, /CORTISOL|CORTICOSTERONE/)) {
    return {
      reason: 'Adrenal and stress hormone assessment',
      detail: 'Screens for over- or under-active adrenal glands.',
    }
  }
  if (has(n, /TESTOSTERONE/)) {
    return { reason: 'Hormone / fertility assessment', detail: 'Investigates male fertility, libido and hormonal imbalance.' }
  }

  // ---- Infection / immunology ---------------------------------------------
  if (has(n, /\bHIV\b|HIV 1|RETROVIR/)) {
    return {
      reason: 'HIV screening / status',
      detail: 'Screening for HIV infection, done routinely and as part of pre-operative and antenatal testing.',
    }
  }
  if (has(n, /HBSAG|HEPATITIS B|ANTI ?HBS|ANTI ?HBC/)) {
    return {
      reason: 'Hepatitis B screening',
      detail: 'Screens for hepatitis B infection and immunity, commonly before surgery, pregnancy or blood donation.',
    }
  }
  if (has(n, /VDRL|SYPHILIS/)) {
    return { reason: 'Syphilis screening', detail: 'Part of routine screening and of antenatal and pre-operative testing.' }
  }
  if (has(n, /DENGUE|NS1|PLATELET COUNT.*DENGUE|MALARIA/)) {
    return {
      reason: 'Fever / dengue or malaria workup',
      detail: 'Identifies the cause of an acute fever with thrombocytopenia.',
    }
  }
  if (has(n, /WIDAL|AGGLUTINATION|TYPH|WEIL|FEVER PROFILE/)) {
    return { reason: 'Fever workup', detail: 'Looks for enteric fever or other causes of prolonged fever.' }
  }
  if (has(n, /ASPIRIN|DIPHTHERIA|TETANUS|TOXO|IMMUNOGLOBULIN|\bIGG\b|\bIGM\b|\bIGA\b|\bIGE\b|CYTOMEGALO|CMV|RUBELLA/)) {
    return {
      reason: 'Immunity / past infection',
      detail: 'Detects past infection or vaccine protection, used in antenatal screening and pre-transplant workup.',
    }
  }

  // ---- Cultures ------------------------------------------------------------
  if (has(n, /CULTURE|AEROBIC|ANAEROBIC/)) {
    return {
      reason: 'Identify the organism causing infection',
      detail: 'Grows the bacteria from a sample so the right antibiotic can be chosen, with antibiotic sensitivity reported.',
    }
  }
  if (has(n, /ANTIBIOTIC|SENSITIVITY/)) {
    return {
      reason: 'Choose the right antibiotic',
      detail: 'Tells the doctor which antibiotics the organism is sensitive or resistant to.',
    }
  }

  // ---- Urine / body fluids -------------------------------------------------
  if (has(n, /24[\s-]*(HOUR|HR|HRS)/)) {
    return {
      reason: 'Quantify what the body is losing',
      detail: 'A 24-hour collection measures total protein, creatinine or electrolytes over a full day for accurate results.',
    }
  }
  if (has(n, /URINE|URINARY|\bUA\b|UrineRoutine|\bU\s?R\b|MICROALBUMIN|ALDEHYDE|PORPHYRIN|KETONE/)) {
    return {
      reason: 'Kidney and urinary tract assessment',
      detail: 'Detects infection, protein leak, sugar and crystals, and is used for routine and pre-operative screening.',
    }
  }
  if (has(n, /STOOL/)) {
    return {
      reason: 'Gastrointestinal / bowel assessment',
      detail: 'Looks for infection, parasites, blood and undigested food to explain bowel symptoms.',
    }
  }
  if (has(n, /SPUTUM/)) {
    return {
      reason: 'Chest infection workup',
      detail: 'Used for tuberculosis, pneumonia and other lower respiratory infections.',
    }
  }
  if (has(n, /SEMEN|SPERM/)) {
    return {
      reason: 'Male fertility assessment',
      detail: 'Evaluates sperm count, motility and morphology as part of a fertility workup.',
    }
  }
  if (has(n, /CSF/)) {
    return {
      reason: 'Central nervous system infection',
      detail: 'Lumbar puncture fluid is tested to find meningitis or encephalitis and to measure opening pressure.',
    }
  }
  if (has(n, /AS CITE|ASCITIC|PLEURAL|FLUID\b/)) {
    return {
      reason: 'Explain a fluid collection',
      detail: 'Fluid from the abdomen or chest is analysed to tell a infection, cancer or cirrhosis apart.',
    }
  }

  // ---- Tumour markers ------------------------------------------------------
  if (has(n, /\bPSA\b|PROSTATE SPECIFIC/)) {
    return {
      reason: 'Prostate disease assessment',
      detail: 'Screens for prostate cancer and is used to follow up known prostate disease.',
    }
  }
  if (has(n, /\bCEA\b|CARCINOEMBRYONIC/)) {
    return { reason: 'Tumour marker / cancer follow-up', detail: 'Most useful for monitoring known cancer rather than for screening.' }
  }
  if (has(n, /CA[\s-]*125|CA[\s-]*19[\s-]*9|CA[\s-]*15[\s-]*3|\bAFP\b|ALPHA FETO/)) {
    return {
      reason: 'Tumour marker / cancer follow-up',
      detail: 'Used to support diagnosis and mainly to track treatment response in known cancer.',
    }
  }

  // ---- Allergy / misc ------------------------------------------------------
  if (has(n, /ALLERG|IGE\b|MAST CELL/)) {
    return {
      reason: 'Identify the trigger for allergy',
      detail: 'Finds out which substance is causing allergic symptoms such as rhinitis, rash or wheeze.',
    }
  }
  if (has(n, /RHINOSPORIDIUM|SKIN SCRATCH|PRICK TEST/)) {
    return { reason: 'Allergy cause identification', detail: 'Identifies the substance causing a skin or nasal allergy.' }
  }
  if (has(n, /BLOOD GAS|ABG\b|ARTERIAL/)) {
    return {
      reason: 'Assess breathing and acid-base status',
      detail: 'Used in acute illness, respiratory failure and diabetic emergencies.',
    }
  }
  if (has(n, /\bBHC\b|\bHCG\b|PREGNANCY/)) {
    return {
      reason: 'Pregnancy testing',
      detail: 'Detects pregnancy and helps assess the pregnancy hormone for viability and ectopic risk.',
    }
  }
  if (has(n, /HBA1C|SUGAR/)) {
    return { reason: 'Diabetes assessment', detail: 'Measures blood sugar for diagnosis and monitoring.' }
  }

  // ---- Full blood count indices and differential components ---------------
  // The lab splits the CBC into separate billable rows (TC, DC, RBC, PCV,
  // MCV, platelets and so on), so each index needs its own entry.
  if (
    has(
      n,
      /HAEMOGRAM|HEMOGRAM|DIFFERENTIAL COUNT|\bTC\s*&\s*DC\b|\bDC\b|\bWBC\b|RBC COUNT|LEUKOCYTE|PCV|PACKED CELL|\bMCV\b|\bMCHC?\b|\bMPV\b|\bPDW\b|\bRDW\b|\bNEUTROPHIL\b|\bEOSINOPHIL\b|\bLYMPHOCYTE\b|\bMONOCYTE\b|\bBASOPHIL\b|IMMATURE|PLATELATE|PLATELET|RBC MORPHOLOGY|\bHB\b/
    )
  ) {
    return {
      reason: 'Complete blood count interpretation',
      detail:
        'Identifies which blood component is abnormal - red cells, white cells or platelets - and whether it is a deficiency or an overproduction.',
    }
  }

  // ---- Red cell fragility --------------------------------------------------
  if (has(n, /OSMOTIC FRAGILITY|CAPILLARY FRAGILITY|FRAGILITY TEST|HEREDITARY SPHEROCYTOSIS/)) {
    return {
      reason: 'Red cell fragility / haemolysis workup',
      detail:
        'Fragility tests look for inherited red cell membrane defects that destroy red cells prematurely, such as hereditary spherocytosis.',
    }
  }

  // ---- Tuberculosis -------------------------------------------------------
  if (has(n, /MANTUX|MANTOUX|MANTU|TUBERCUL|\bAFB\b|ANTIGEN TB|QUANTIFERON/)) {
    return {
      reason: 'Tuberculosis workup',
      detail:
        'Detects tuberculosis infection using a skin test, sputum analysis or a TB blood test, depending on which method was requested.',
    }
  }

  // ---- Autoimmune / rheumatology -----------------------------------------
  if (
    has(
      n,
      /\bANA\b|ANTI ?NUCLEAR|ANTI ?NEUTROPHIL|\bANF\b|RHEUMATOID|ANTI ?CCP|\bRF\b|COMPLEMENT|\bC3\b|\bC4\b|HLA|ANTI ?DS ?DNA|ANTI HISTONE|ANTI ?MITOCHONDRIAL|\bASO\b|ANTI ?STREPTOLYSIN/
    )
  ) {
    return {
      reason: 'Autoimmune or rheumatological workup',
      detail:
        'Looks for autoantibodies that point to an autoimmune condition such as rheumatoid arthritis, lupus or vasculitis.',
    }
  }

  // ---- Parasites ----------------------------------------------------------
  if (has(n, /P\s*F ?ANTIGEN|PF ANTIGEN|MICRO ?FILARIA|FILARIA|LEISHMAN|PLASMODIUM|ANTIGEN CARD| PARA ?SITE/)) {
    return {
      reason: 'Parasite detection',
      detail: 'Identifies the parasite responsible, directly or by detecting its antigen in the blood.',
    }
  }

  // ---- Blood group compatibility ------------------------------------------
  if (has(n, /COOMBS|CROSS ?MATCH|ANTIHUMAN GLOBULIN|INDIRECT BILIRUBIN|HAEMOLYSIN|\bIAT\b|\bICT\b|DAT\b/)) {
    return {
      reason: 'Blood group compatibility and haemolytic disease',
      detail:
        'Detects unexpected antibodies on red cells, which matters before transfusion and in suspected haemolytic anaemia or newborn jaundice.',
    }
  }

  // ---- Specific clotting steps -------------------------------------------
  if (has(n, /BT\s*&\s*CT|BLEEDING TIME|CLOT\w*\s*RETRACTION|FACTOR\s*(I|II|V|VII|VIII|IX|X|XI|XII)\b|PLASMINOGEN|PROTAMINE|FIBRIN DEGRADATION/)) {
    return {
      reason: 'Clotting and bleeding risk',
      detail:
        'Assesses one specific step of the clotting cascade to find why a patient bleeds or clots when the routine clotting screen is normal.',
    }
  }

  // ---- Therapeutic drug monitoring ---------------------------------------
  if (has(n, /DRUG (LEVEL|MONITORING|SCREEN|ASSEMBLY)|VALPROAT|PHENYTOIN|PHENOBARBIT|CARBAMAZ\w*|LITHIUM|DIGOXIN|THEOPHYLLINE|GENTAMICIN|AMIKACIN|VANCOMYCIN|SALICYLATE|PARAQUAT/)) {
    return {
      reason: 'Drug level monitoring',
      detail:
        'Measures the amount of a medicine in the blood to confirm a safe and effective dose, or to investigate a suspected side effect.',
    }
  }

  // ---- Occult blood in stool ---------------------------------------------
  if (has(n, /\bOBT\b|OCCULT BLOOD|GUAIAC/)) {
    return {
      reason: 'Gastrointestinal / bowel assessment',
      detail: 'Detects hidden blood in the stool, an early sign of ulcers, polyps or bowel cancer.',
    }
  }

  // ---- Chemical urine analysis -------------------------------------------
  if (has(n, /ALDEHYDE|PORPHYRIN|BILIRUBIN.*URINE|URINE.*BILIRUBIN|KETONE/)) {
    return {
      reason: 'Kidney and urinary tract assessment',
      detail: 'Detects abnormal substances in the urine that can indicate liver, kidney or metabolic problems.',
    }
  }

  // ---- LECL cell and other microscopy ------------------------------------
  if (has(n, /L\s?E\s?CELL|NASAL SWAB|THROAT SWAB|PUS SWAB|EAR SWAB|CS\b/)) {
    return {
      reason: 'Direct laboratory observation',
      detail: 'A specific smear or observation that confirms or rules out a suspected cause.',
    }
  }

  // ---- ECG ----------------------------------------------------------------
  if (has(n, /^\s*ECG\b|\bEKG\b|ELECTROCARDIOGRAM/)) {
    return {
      reason: 'Heart rhythm and electrical activity',
      detail:
        'Records the electrical activity of the heart to check the rhythm, the rate and for signs of a heart attack or an enlarged heart.',
    }
  }

  // ---- Allergy ------------------------------------------------------------
  if (has(n, /\bIGE\b|MAST CELL|TRYPTASE|\bRAST\b/)) {
    return {
      reason: 'Identify the trigger for allergy',
      detail: 'Measures allergy antibodies to find which substance is causing the symptoms.',
    }
  }

  // ---- Trace elements and heavy metals ------------------------------------
  if (has(n, /ARSENIC|COPPER|LEAD|MERCURY|ZINC|NICKEL|HEAVY METAL|\bCU\b/)) {
    return {
      reason: 'Trace element or heavy metal assessment',
      detail:
        'Measures a metal in the blood to check for occupational or environmental exposure, or for deficiency and toxicity during treatment.',
    }
  }

  // ---- Lipoprotein sub-fractions -----------------------------------------
  if (has(n, /AP[LO]{1,2}IPO|APO ?A1|APO ?B|LIPOPROTEIN/)) {
    return {
      reason: 'Cardiovascular risk assessment',
      detail: 'The ApoA1 and ApoB fractions refine the cholesterol estimate and help identify who is likely to benefit from statin treatment.',
    }
  }

  // ---- Adrenal androgens and ACTH ----------------------------------------
  if (has(n, /DHEA|ACTH|FREE ANDROGEN|ANDROGEN/)) {
    return {
      reason: 'Adrenal or androgen assessment',
      detail: 'Investigates adrenal function, and in women with irregular periods or unwanted hair the cause of excess androgen.',
    }
  }

  // ---- Oestrogen (the lab data contains the misspelling "OETROGEN") -------
  if (has(n, /OETROGEN|ESTROGEN|OESTRADIOL/)) {
    return {
      reason: 'Hormone and fertility assessment',
      detail: 'Measures oestrogen to assess the menstrual cycle, fertility and menopausal status.',
    }
  }

  // ---- Antiphospholipid and connective tissue antibodies -------------------
  if (has(n, /ANTI CARDIOLIPIN|ANTI PHOSPHOLIPID|ANTI SS|ANTI DS|LUPUS|ANTI SSA|ANTI SSB/)) {
    return {
      reason: 'Autoimmune antibody panel',
      detail: 'Detects antibodies linked to lupus, antiphospholipid syndrome and other autoimmune conditions, often as part of an infertility or miscarriage workup.',
    }
  }

  // ---- Skin testing -------------------------------------------------------
  if (has(n, /SKIN TEST|SKIN PATCH/)) {
    return {
      reason: 'Identify the cause of a skin allergy',
      detail: 'Applies or injects a substance and reads the reaction to identify what the patient reacts to.',
    }
  }

  // ---- Malignant cells ----------------------------------------------------
  if (has(n, /MALIGNANT|CYTOLOGY.*MALIGN|MALIGNANT CELL/)) {
    return {
      reason: 'Cancer cell detection',
      detail: 'Looks for malignant cells in a fluid or smear, usually to investigate a lump or an unexplained effusion.',
    }
  }

  return GENERIC
}
