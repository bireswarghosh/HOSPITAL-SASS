import type { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import {
  ACTUAL_COL_NAME_MAX,
  DELIVERY_MAX,
  FILE_NAME_MAX,
  FLAG_FIELDS,
  FORMULA_MAX,
  GOOGLE_DOC_ID_MAX,
  INTRO_MAX,
  INTERPRETATION_MAX,
  METHOD_MAX,
  REPORTING_NAME_MAX,
  RATE_FIELDS,
  SM_TYPE_MAX,
  TEST_CODE_MAX,
  TEST_NAME_MAX,
  type FlagFieldKey,
  type RateFieldKey,
  type SampleTypeOption,
  type SubDepartmentRow,
} from './test-master-types'

export type TestMasterInput = {
  Test: string
  ReportingName: string | null
  TestCode: string | null
  RSlNo: number | null
  SubDepartmentId: number | null
  SampleTypeId: number | null
  Method: string | null
  SMType: string | null
  Delivery: string | null
  DeliveryAfter: number | null
  DescFormat: number | null
  ActualColName: string | null
  file_name: string | null
  google_doc_id: string | null
  Introduction: string | null
  Interpretation: string | null
  FormulaText: string | null
  FormulaValue: string | null
  IsDisc: number | null
  NABLTag: number | null
  BRate: number | null
  Active: number | null | undefined
} & { [K in RateFieldKey]: number | null } & { [K in FlagFieldKey]: number | null }

export type TestMasterValidation =
  | { ok: true; fields: TestMasterInput }
  | { ok: false; error: string }

const has = (b: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(b, k)

const text = (b: Record<string, unknown>, key: string, max: number, label: string): string | null | undefined => {
  if (!has(b, key)) return undefined
  const raw = b[key]
  if (raw === null || raw === undefined) return null
  const value = raw.toString().trim()
  if (!value) return null
  if (value.length > max) {
    throw new Error(`${label} is too long (maximum ${max} characters, got ${value.length})`)
  }
  return value
}

const int = (b: Record<string, unknown>, key: string, label: string): number | null | undefined => {
  if (!has(b, key)) return undefined
  const raw = b[key]
  if (raw === null || raw === undefined || raw === '') return null
  const n = Number(raw)
  if (!Number.isInteger(n)) throw new Error(`${label} must be a whole number`)
  return n
}

const flag = (b: Record<string, unknown>, key: string, label: string): number | null | undefined => {
  if (!has(b, key)) return undefined
  const raw = b[key]
  if (raw === null || raw === undefined || raw === '') return null
  const n = Number(raw)
  if (n !== 0 && n !== 1) throw new Error(`${label} must be 0 or 1`)
  return n
}

const rate = (b: Record<string, unknown>, key: string, label: string): number | null | undefined => {
  if (!has(b, key)) return undefined
  const raw = b[key]
  if (raw === null || raw === undefined || raw === '') return null
  const n = Number(raw)
  if (!Number.isFinite(n)) throw new Error(`${label} must be a number`)
  if (n < 0) throw new Error(`${label} cannot be negative`)
  return n
}

export function sanitizeTestMaster(body: unknown): TestMasterValidation {
  const b = (body ?? {}) as Record<string, unknown>

  try {
    const Test = (b.Test ?? '').toString().trim()
    if (!Test) return { ok: false, error: 'Test name is required' }
    if (Test.length > TEST_NAME_MAX) {
      return { ok: false, error: `Test name is too long (maximum ${TEST_NAME_MAX} characters)` }
    }

    const fields = {
      Test,
      ReportingName: text(b, 'ReportingName', REPORTING_NAME_MAX, 'Reporting name'),
      TestCode: text(b, 'TestCode', TEST_CODE_MAX, 'Test code'),
      RSlNo: int(b, 'RSlNo', 'Serial number'),
      SubDepartmentId: int(b, 'SubDepartmentId', 'Sub-department'),
      SampleTypeId: int(b, 'SampleTypeId', 'Sample type'),
      Method: text(b, 'Method', METHOD_MAX, 'Method'),
      SMType: text(b, 'SMType', SM_TYPE_MAX, 'Sample type text'),
      Delivery: text(b, 'Delivery', DELIVERY_MAX, 'Delivery'),
      DeliveryAfter: int(b, 'DeliveryAfter', 'Turnaround time'),
      DescFormat: int(b, 'DescFormat', 'Description format'),
      ActualColName: text(b, 'ActualColName', ACTUAL_COL_NAME_MAX, 'Actual column name'),
      file_name: text(b, 'file_name', FILE_NAME_MAX, 'Document file name'),
      google_doc_id: text(b, 'google_doc_id', GOOGLE_DOC_ID_MAX, 'Google document id'),
      Introduction: text(b, 'Introduction', INTRO_MAX, 'Introduction'),
      Interpretation: text(b, 'Interpretation', INTERPRETATION_MAX, 'Interpretation'),
      FormulaText: text(b, 'FormulaText', FORMULA_MAX, 'Formula text'),
    FormulaValue: text(b, 'FormulaValue', FORMULA_MAX, 'Formula value'),
    IsDisc: flag(b, 'IsDisc', 'Discountable'),
    NABLTag: flag(b, 'NABLTag', 'NABL tag'),
    BRate: rate(b, 'BRate', 'B Rate'),
  } as TestMasterInput

    for (const { key, label } of RATE_FIELDS) {
      ;(fields as Record<string, unknown>)[key] = rate(b, key, label)
    }
    for (const { key, label } of FLAG_FIELDS) {
      ;(fields as Record<string, unknown>)[key] = flag(b, key, label)
    }
    ;(fields as Record<string, unknown>).Active = flag(b, 'Active', 'Active')

    return { ok: true, fields }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}

export async function findDuplicateTest(
  Test: string,
  hospitalId: number,
  exceptId?: number
): Promise<{ TestId: number } | null> {
  return prisma.test.findFirst({
    where: {
      hospital_id: hospitalId,
      Test: { equals: Test, mode: 'insensitive' },
      ...(exceptId === undefined ? {} : { TestId: { not: exceptId } }),
    },
    select: { TestId: true },
  })
}

export async function findDuplicateTestCode(
  TestCode: string | null | undefined,
  hospitalId: number,
  exceptId?: number
): Promise<{ TestId: number } | null> {
  if (!TestCode) return null
  return prisma.test.findFirst({
    where: {
      hospital_id: hospitalId,
      TestCode: { equals: TestCode, mode: 'insensitive' },
      ...(exceptId === undefined ? {} : { TestId: { not: exceptId } }),
    },
    select: { TestId: true },
  })
}

export async function nextSerialNumber(
  hospitalId: number,
  tx: Prisma.TransactionClient | typeof prisma = prisma
): Promise<number> {
  const [row] = await tx.$queryRawUnsafe<{ max: number | null }[]>(
    `SELECT COALESCE(MAX("RSlNo"), 0)::int AS max FROM test WHERE "hospital_id" = $1::integer`,
    hospitalId
  )
  return (row?.max ?? 0) + 1
}

export async function listSubDepartments(hospitalId: number): Promise<SubDepartmentRow[]> {
  return prisma.$queryRawUnsafe<SubDepartmentRow[]>(
    `SELECT s."SubDepartmentId", s."SubDepartment", s."DepartmentId", d."Department", d."DepShName"
     FROM subdepartment s
     LEFT JOIN department d ON d."DepartmentId" = s."DepartmentId" AND d."hospital_id" = s."hospital_id"
     WHERE s."hospital_id" = $1::integer
     ORDER BY s."SubDepartment" ASC`,
    hospitalId
  )
}

export async function listSampleTypeOptions(hospitalId: number): Promise<SampleTypeOption[]> {
  return prisma.sampletype.findMany({
    where: { hospital_id: hospitalId },
    select: { SampleTypeId: true, SampleType: true, Colour: true },
    orderBy: { SampleType: 'asc' },
  })
}

export async function testReferenceCount(testId: number, hospitalId?: number): Promise<number> {
  if (hospitalId !== undefined) {
    const [row] = await prisma.$queryRawUnsafe<{ count: number }[]>(
      `SELECT COUNT(*)::int AS count FROM test_estimate_line WHERE test_id = $1::integer AND hospital_id = $2::integer`,
      testId,
      hospitalId
    )
    return row?.count ?? 0
  }
  const [row] = await prisma.$queryRawUnsafe<{ count: number }[]>(
    `SELECT COUNT(*)::int AS count FROM test_estimate_line WHERE test_id = $1::integer`,
    testId
  )
  return row?.count ?? 0
}
