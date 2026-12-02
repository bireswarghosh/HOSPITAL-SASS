/**
 * Client-safe patient-preparation guidance for the Test Estimate builder.
 *
 * There is no preparation column in the database: test.Introduction,
 * test.Interpretation and test.Method are either blank or leftover junk
 * ("fghhdfh", "bl"), and test.html_content holds report formatting, not patient
 * advice. The guidance below is therefore DERIVED FROM THE TEST NAME and shown
 * as a suggestion, never as a substitute for the lab's own protocol.
 */

export type Fasting = 'required' | 'not-required' | 'conditional'

export type Prep = {
  /** Short badges for the table cell. */
  fasting: Fasting
  /** e.g. "8-12 hours" */
  hours: string | null
  /** What the patient may drink. */
  drink: string
  /** Extra numbered instructions, may be empty. */
  steps: string[]
}

const WATER_ONLY = 'Plain water only. No tea, coffee, juice, milk or sugar before the test.'
const NORMAL = 'Normal food and drinks are fine. No special preparation needed.'

function has(s: string, re: RegExp) {
  return re.test(s)
}

/** Upper-cased, trimmed name with separators collapsed, for stable matching. */
export function normaliseName(name: string) {
  return (name ?? '').toString().replace(/\s+/g, ' ').trim().toUpperCase()
}

export function prepFor(testName: string): Prep {
  const n = normaliseName(testName)

  if (!n) return { fasting: 'not-required', hours: null, drink: NORMAL, steps: [] }

  // 24-hour collections: the fasting question is the wrong question here.
  if (has(n, /\b24\s*-?\s*HOUR\b|\b24H\b|24 HOUR URINE/)) {
    return {
      fasting: 'conditional',
      hours: null,
      drink: 'Drink normally, but write down every drink you take during the 24 hours.',
      steps: [
        'Collect every drop of urine for exactly 24 hours into the container given by the lab.',
        'Start the clock at the first sample and stop it at the same time next day.',
        'Keep the container cool and dark. Deliver it the same day, without freezing.',
      ],
    }
  }

  // Oral glucose tolerance test: fasting plus timed samples on the same visit.
  if (has(n, /\bOGTT\b|\bGTT\b|GLUCOSE TOLERANCE/)) {
    return {
      fasting: 'required',
      hours: '8-12 hours',
      drink: WATER_ONLY,
      steps: [
        'Fasting sample is drawn first, then 75 g of glucose is given to drink.',
        'Stay at the lab for the timed samples, usually 30, 60, 90 and 120 minutes.',
        'Do not eat, walk about or smoke between samples.',
      ],
    }
  }

  // Post-prandial: fasting sample first, meal, then the timed sample.
  // "P.P" is how it is actually stored, so plain /PP/ alone is not enough.
  if (has(n, /POST\s*-?\s*PRANDIAL|\bP\.?\s?P\b/)) {
    return {
      fasting: 'required',
      hours: '8 hours before the first sample',
      drink: WATER_ONLY,
      steps: [
        'Fast overnight, then have your normal breakfast.',
        'Come for the post-prandial sample exactly 2 hours after starting to eat.',
        'Tell the lab when your last bite was so the timing is recorded.',
      ],
    }
  }

  // Random glucose: deliberately un-fasted.
  if (has(n, /RANDOM/)) {
    return {
      fasting: 'not-required',
      hours: null,
      drink: 'Drink as normal. Eat and drink as usual.',
      steps: ['Record your last meal time with the sample.', 'No fasting gap is required.'],
    }
  }

  // Lipid / cholesterol panel.
  if (has(n, /LIPID|CHOLESTEROL|TRIGLYCER|\bLDL\b|\bHDL\b/)) {
    return {
      fasting: 'required',
      hours: '8-12 hours',
      drink: WATER_ONLY,
      steps: [
        'Fast for 8-12 hours; water is allowed throughout.',
        'Avoid alcohol for 48 hours before the sample, as it raises triglycerides.',
        'No heavy exercise for 12 hours beforehand.',
      ],
    }
  }

  // Glycated haemoglobin: no fasting regardless of the glucose word it contains.
  if (has(n, /\bA1C\b|GLYCAT|GLYCO(C|ED)?\s*-?\s*HAEMOGLOBIN|HBA1C/)) {
    return {
      fasting: 'not-required',
      hours: null,
      drink: NORMAL,
      steps: ['No fasting needed, so it can be done with other routine tests.'],
    }
  }

  // Any remaining glucose or sugar test.
  if (has(n, /GLUCOSE|SUGAR|GLYCAEMIA|GLC/)) {
    return {
      fasting: 'required',
      hours: '8 hours',
      drink: WATER_ONLY,
      steps: [
        'Fast for at least 8 hours before the sample.',
        'Plain water is allowed and encouraged during the fast.',
        'No gum, sweets or smoking on the way in.',
      ],
    }
  }

  // General fasting marker. This sits after the glucose and lipid branches so
  // those keep their more specific wording, but catches endocrine tests such as
  // "C-PEPTIDE FASTING" and "INSULIN FASTING" that name no sugar at all.
  if (has(n, /FASTING|FASTED|OVERNIGHT FAST|\bFST\b/)) {
    return {
      fasting: 'required',
      hours: '8-12 hours',
      drink: WATER_ONLY,
      steps: [
        'Fast for 8-12 hours before the sample; water is allowed throughout.',
        'Take any regular medicines only as the lab has advised.',
        'Tell the staff if you are diabetic or pregnant, as the fast may need to be shortened.',
      ],
    }
  }

  // Urine studies other than the 24-hour form.
  if (has(n, /URINE|\bUA\b|\bU\/R\b/)) {
    return {
      fasting: 'not-required',
      hours: null,
      drink: 'Drink as normal unless the lab has asked for a first-morning sample.',
      steps: [
        'A first-morning sample gives the most reliable result.',
        'Use the sterile, wide-mouth container supplied by the lab.',
        'Do not clean the area with antiseptic before collecting.',
      ],
    }
  }

  // Semen analysis: abstinence, not fasting.
  if (has(n, /SEMEN|SPERM/)) {
    return {
      fasting: 'conditional',
      hours: null,
      drink: NORMAL,
      steps: [
        'Abstain from ejaculation for 2-5 days before the sample.',
        'Collect the whole sample in the sterile container without touching the inside.',
        'Deliver within one hour and keep the container at body temperature.',
      ],
    }
  }

  // Cultures: the preparation is about asepsis and timing, not food.
  if (has(n, /CULTURE/)) {
    return {
      fasting: 'not-required',
      hours: null,
      drink: NORMAL,
      steps: [
        'Ideally take the sample before any antibiotic is started.',
        'Do not use antiseptic or scrub the skin before the blood culture draw.',
        'Tell the lab which antibiotics you are already taking.',
      ],
    }
  }

  // Stool studies.
  if (has(n, /STOOL/)) {
    return {
      fasting: 'not-required',
      hours: null,
      drink: NORMAL,
      steps: [
        'A fresh sample is best; bring it the same day if possible.',
        'Use the container supplied and do not add disinfectant or water.',
        'For occult blood, avoid red meat, vitamin C and antacids for 3 days before.',
      ],
    }
  }

  // Blood-group and other routine haematology: nothing special.
  if (has(n, /BLOOD GROUP|\bABO\b|\bRH\b|CBC|\bHAEMATOLOGY\b/)) {
    return {
      fasting: 'not-required',
      hours: null,
      drink: NORMAL,
      steps: ['No preparation required.'],
    }
  }

  return { fasting: 'not-required', hours: null, drink: NORMAL, steps: [] }
}

/** One-line summary for the table cell. */
export function prepSummary(p: Prep) {
  if (p.fasting === 'required') {
    return p.hours ? `Fasting ${p.hours}` : 'Fasting required'
  }
  if (p.fasting === 'conditional') return 'Special collection'
  return 'No fasting'
}
