/**
 * Deep field-by-field difference engine used by the lifecycle audit modal.
 *
 * Ported from the legacy `FRONTEND/src/utils/auditLogger.js`
 * (`computeDeepAllFieldsDiff`) so the Next screen produces exactly the same
 * variances, flags and executive summary text as the React app. The only
 * changes are typing and replacing the mojibake currency/arrow glyphs.
 */

export type FieldDiff = {
  field: string
  rawField: string
  oldVal: string
  newVal: string
  diff: string | null
  isNumeric: boolean
  isReduction: boolean
  isIncrease: boolean
  isFinancial: boolean
}

export type DeepDiff = {
  totalChangedCount: number
  changedFields: FieldDiff[]
  summaryText: string
  isVarianceAlert: boolean
  revenueReduction: number
  flatOld: Record<string, unknown>
  flatNew: Record<string, unknown>
}

const num = (value: unknown): number => {
  const n = Number.parseFloat(String(value))
  return Number.isNaN(n) ? 0 : n
}

/** Flattens nested objects/arrays into dot-notation paths (`tests[0].Rate`). */
function flattenObject(obj: unknown, prefix = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (!obj || typeof obj !== 'object') return out

  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    if (key.startsWith('_') || typeof val === 'function') continue

    const path = prefix ? `${prefix}.${key}` : key
    if (Array.isArray(val)) {
      if (val.length === 0) {
        out[path] = '[]'
      } else if (typeof val[0] === 'object' && val[0] !== null) {
        val.forEach((item, idx) => Object.assign(out, flattenObject(item, `${path}[${idx}]`)))
      } else {
        out[path] = JSON.stringify(val)
      }
    } else if (val !== null && typeof val === 'object' && !(val instanceof Date)) {
      Object.assign(out, flattenObject(val, path))
    } else {
      out[path] = val
    }
  }
  return out
}

export function computeDeepAllFieldsDiff(
  oldObj: unknown = {},
  newObj: unknown = {}
): DeepDiff {
  if (!oldObj && !newObj) {
    return {
      changedFields: [],
      summaryText: 'No data to compare',
      totalChangedCount: 0,
      isVarianceAlert: false,
      revenueReduction: 0,
      flatOld: {},
      flatNew: {},
    }
  }

  const o = typeof oldObj === 'object' && oldObj !== null ? oldObj : {}
  const n = typeof newObj === 'object' && newObj !== null ? newObj : {}

  const flatOld = flattenObject(o)
  const flatNew = flattenObject(n)

  const allKeys = Array.from(new Set([...Object.keys(flatOld), ...Object.keys(flatNew)]))
  const changedFields: FieldDiff[] = []
  let isVarianceAlert = false
  let revenueReduction = 0

  for (const key of allKeys) {
    const vOld = flatOld[key]
    const vNew = flatNew[key]

    const sOld = vOld === undefined ? undefined : vOld === null ? 'null' : String(vOld).trim()
    const sNew = vNew === undefined ? undefined : vNew === null ? 'null' : String(vNew).trim()

    if (sOld === sNew) continue

    const numOld = Number.parseFloat(String(vOld))
    const numNew = Number.parseFloat(String(vNew))
    const isNum = !Number.isNaN(numOld) && !Number.isNaN(numNew) && sOld !== '' && sNew !== ''
    const diffVal = isNum ? numNew - numOld : null

    const lowerKey = key.toLowerCase()
    const isFin =
      lowerKey.includes('amount') ||
      lowerKey.includes('amt') ||
      lowerKey.includes('rate') ||
      lowerKey.includes('fee') ||
      lowerKey.includes('charge') ||
      lowerKey.includes('regch') ||
      lowerKey.includes('paid') ||
      lowerKey.includes('advance') ||
      lowerKey.includes('gross') ||
      lowerKey.includes('tot')

    if (isFin && isNum && diffVal !== null && diffVal < 0) {
      isVarianceAlert = true
      if (
        lowerKey.includes('tot') ||
        lowerKey.includes('rec') ||
        lowerKey.includes('paid') ||
        lowerKey.includes('gross') ||
        lowerKey.includes('fee')
      ) {
        revenueReduction += Math.abs(diffVal)
      }
    }

    changedFields.push({
      field: key.replace(/\[0\]/g, ''),
      rawField: key,
      oldVal:
        vOld === undefined
          ? 'undefined'
          : vOld === null
            ? 'null'
            : typeof vOld === 'string'
              ? `"${vOld}"`
              : String(vOld),
      newVal:
        vNew === undefined
          ? 'undefined'
          : vNew === null
            ? 'null'
            : typeof vNew === 'string'
              ? `"${vNew}"`
              : String(vNew),
      diff: isNum && diffVal !== null ? (diffVal > 0 ? `+${diffVal}` : String(diffVal)) : null,
      isNumeric: isNum,
      isReduction: isNum && diffVal !== null && diffVal < 0,
      isIncrease: isNum && diffVal !== null && diffVal > 0,
      isFinancial: isFin,
    })
  }

  let summaryText = ''
  if (changedFields.length === 0) {
    summaryText = 'No field values modified.'
  } else {
    const isOpdVisit =
      flatOld.RegCh !== undefined ||
      flatNew.RegCh !== undefined ||
      flatOld.TotAmount !== undefined ||
      flatNew.TotAmount !== undefined

    if (isOpdVisit) {
      const newTot = flatNew.TotAmount ?? flatNew.Rate ?? 'N/A'
      const oldReg = flatOld.RegCh ?? 0
      const newReg = flatNew.RegCh ?? 0
      const oldDoc = flatOld.DoctorId ? `Doctor ${flatOld.DoctorId}` : 'No Doctor'
      const newDoc = flatNew.DoctorId ? `Doctor ${flatNew.DoctorId}` : ''
      const newSpec = flatNew.SpecialityId ? `Speciality ${flatNew.SpecialityId}` : ''
      const newVisitType = flatNew.VisitTypeId ? `VisitType ${flatNew.VisitTypeId}` : ''
      const additions = [newDoc, newSpec, newVisitType].filter(Boolean).join(' and ')

      summaryText = `Old = Only Registration charge ${oldReg}, ${oldDoc}. New = Registration ${newReg} + Visit ${flatNew.Rate || 0} = Total ${newTot}. ${additions ? `${additions} added.` : ''}`
    } else {
      const finReductions = changedFields.filter((f) => f.isReduction && f.isFinancial)
      if (finReductions.length > 0) {
        summaryText = `Total ${changedFields.length} field(s) changed. Financial reduction: ${finReductions
          .map((r) => `${r.field} changed from ${r.oldVal} to ${r.newVal} (${r.diff})`)
          .join(', ')}`
      } else {
        summaryText = `Total ${changedFields.length} field(s) changed: ${changedFields
          .slice(0, 4)
          .map((f) => `${f.field} (${f.oldVal} → ${f.newVal})`)
          .join(', ')}${changedFields.length > 4 ? ` (+${changedFields.length - 4} more)` : ''}`
      }
    }
  }

  return {
    totalChangedCount: changedFields.length,
    changedFields,
    summaryText,
    isVarianceAlert,
    revenueReduction,
    flatOld,
    flatNew,
  }
}

/** Indian-format currency used by the variance banners. */
export function formatINR(value: unknown): string {
  return `₹${num(value).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}
