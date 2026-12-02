import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * The parameter tables have no primary key (their Prisma models are @@ignore),
 * so they are read and written with raw SQL. Column names are always taken from
 * these allowlists, never from the request, which keeps the dynamic SET/INSERT
 * fragments safe.
 */
const INDOOR_NUMERIC = new Set([
  'ServiceMedPer',
  'ServiceDiagPer',
  'FixedServiceBed',
  'CopSCH',
  'MedP',
  'DagP',
  'MaxCashRec',
  'GSTP',
  'HealthCardP',
])

const OUTDOOR_NUMERIC = new Set(['RegCh', 'RegValid'])

export const INDOOR_FIELDS = new Set([
  'DoctotVisitInBill',
  'DoctotVisitInEst',
  'AddServiceMed',
  'ServiceMedPer',
  'AddServiceDiag',
  'ServiceDiagPer',
  'ChkOutTime',
  'FixedServiceBed',
  'MedBillShow',
  'AddServiceOT',
  'CopSCH',
  'EditTime',
  'MedAdd',
  'AddSrvDr',
  'CM',
  'COMM',
  'RecColl',
  'FBYN',
  'SMoneyYN',
  'AdmChkTime',
  'GChkTime',
  'MedP',
  'DagP',
  'AdmTime',
  'DIRA',
  'DIRF',
  'DuplicateMR',
  'Nirnoy',
  'DIROP',
  'OTDtlYN',
  'dcareeditYN',
  'otherchargeheadingyn',
  'tpaotherchargeyn',
  'backdateentryyn',
  'fbillc',
  'bedcal',
  'admineditamtchange',
  'MedAdv',
  'DisFinalBill',
  'MRD',
  'fbillprint',
  'pbedcal',
  'PtntNameYN',
  'sdatewisebed',
  'IndrDBName',
  'monthwiseadmno',
  'NoRec',
  'MaxCashRec',
  'RefundRecYN',
  'GSTP',
  'HealthCardP',
])

export const OUTDOOR_FIELDS = new Set([
  'RegCh',
  'RegValid',
  'ValidType',
  'Registration',
  'MRDosYN',
  'SrvChYN',
  'DocChYN',
  'SvcChYN',
  'UserYN',
  'AsstYN',
  'adminyn',
  'backdateentryyn',
  'cregno',
])

const INDOOR_DEFAULTS: Record<string, unknown> = {
  backdateentryyn: 'N',
  adminyn: 'N',
  RegCh: 0,
  RegValid: 365,
  ValidType: 'M',
  Registration: 'Y',
  cregno: 'Y',
}

const OUTDOOR_DEFAULTS: Record<string, unknown> = {
  RegCh: 0,
  RegValid: 365,
  ValidType: 'M',
  Registration: 'Y',
  MRDosYN: 'N',
  SrvChYN: 'Y',
  DocChYN: 'Y',
  SvcChYN: 'Y',
  UserYN: 'Y',
  AsstYN: 'N',
  adminyn: 'N',
  backdateentryyn: 'N',
  cregno: 'Y',
}

function coerce(field: string, value: unknown, numeric: Set<string>): unknown {
  if (value === null || value === undefined || value === '') return null
  if (numeric.has(field)) {
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }
  return String(value)
}

async function readRow(table: string, hospitalId: number): Promise<Record<string, unknown> | null> {
  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "${table}"
      WHERE "hospital_id" = $1 OR "hospital_id" IS NULL
      ORDER BY ("hospital_id" = $1) DESC NULLS LAST
      LIMIT 1`,
    hospitalId
  )
  return rows[0] ?? null
}

async function writeRow(
  table: string,
  hospitalId: number,
  fields: Set<string>,
  numeric: Set<string>,
  patch: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const keys = Object.keys(patch).filter((key) => fields.has(key))
  if (keys.length > 0) {
    const values = keys.map((key) => coerce(key, patch[key], numeric))
    const sets = keys.map((key, i) => `"${key}" = $${i + 1}`).join(', ')
    const updated = await prisma.$executeRawUnsafe(
      `UPDATE "${table}" SET ${sets} WHERE "hospital_id" = $${keys.length + 1}`,
      ...values,
      hospitalId
    )
    if (updated === 0) {
      const columns = ['hospital_id', ...keys]
      const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ')
      await prisma.$executeRawUnsafe(
        `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${placeholders})`,
        hospitalId,
        ...values
      )
    }
  }
  const row = await readRow(table, hospitalId)
  return row ?? {}
}

export async function getIndoorParameters(hospitalId: number) {
  const row = await readRow('paramiterindoor', hospitalId)
  return { ...INDOOR_DEFAULTS, ...(row ?? {}) }
}

export async function updateIndoorParameters(
  hospitalId: number,
  patch: Record<string, unknown>
) {
  return writeRow('paramiterindoor', hospitalId, INDOOR_FIELDS, INDOOR_NUMERIC, patch)
}

export async function getOutdoorParameters(hospitalId: number) {
  const row = await readRow('paramiteroutdoor', hospitalId)
  return { ...OUTDOOR_DEFAULTS, ...(row ?? {}) }
}

export async function updateOutdoorParameters(
  hospitalId: number,
  patch: Record<string, unknown>
) {
  return writeRow('paramiteroutdoor', hospitalId, OUTDOOR_FIELDS, OUTDOOR_NUMERIC, patch)
}
