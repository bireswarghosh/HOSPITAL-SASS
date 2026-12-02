/**
 * Core cloning logic, dependency-injected so it can be tested against a real
 * database from a plain Node script. Production callers use the wrapper in
 * `test-template-provisioning.ts`, which owns the transaction.
 *
 * Why this exists: every hospital gets the same starting set of tests, but the
 * rows must belong to that hospital. `test.TestId` is a global autoincrement
 * primary key, and `testproperty`, `testgroup`, `profiletest`, ... store plain
 * ints rather than foreign keys, so the only safe clone is "insert new rows
 * with new ids and remap every reference". Sharing a TestId between hospitals
 * would be a primary-key collision and would leak one hospital's rate/name
 * edits into another.
 *
 * Guarantees:
 * - One transaction (owned by the wrapper). A failure leaves the hospital
 *   exactly as it was.
 * - Idempotent. `hospital.defaults_seeded_at` is the marker; activating a
 *   second time (e.g. suspend -> reactivate) does not duplicate rows.
 * - Tenant-safe. Every inserted row carries the target `hospital_id`, and the
 *   migration adds `CHECK (hospital_id IS NOT NULL)` to the tables involved.
 * - No cross-tenant ids. Sub-departments, sample types and departments are
 *   matched by name inside the target hospital, then remapped. A test never
 *   points at another hospital's lookup row.
 *
 * It deliberately does NOT copy transactions (cases, bills, patients) or live
 * settings such as company rates, agent commissions or DoctorMaster links.
 * Those are per-tenant business data, not a default catalogue.
 */

export type ProvisionResult = {
  hospitalId: number
  seeded: boolean
  skippedReason?: string
  templateVersion: number
  tests: number
  skippedTests: number
  properties: number
  profiles: number
  profileTests: number
  groups: number
  groupDetails: number
  parameters: number
  departments: number
  subDepartments: number
  sampleTypes: number
}

export type TestTemplateStatus = {
  version: number
  sourceHospitalId: number | null
  sourceHospitalName: string | null
  snapshotAt: string | null
  tests: number
  properties: number
  profiles: number
  groups: number
}

type TemplateMetaRow = {
  version: number
  source_hospital_id: number | null
  source_hospital_name: string | null
  snapshot_at: Date | null
  test_count: number
  property_count: number
  profile_count: number
  group_count: number
}

type TestTemplateRow = {
  template_test_id: number
  Test: string | null
  ReportingName: string | null
  SubDepartmentId: number | null
  Method: string | null
  Rate: number | null
  DescFormat: number | null
  DeliveryAfter: number | null
  Introduction: string | null
  Delivery: string | null
  Interpretation: string | null
  ARate: number | null
  BRate: number | null
  RSlNo: number | null
  TestCode: string | null
  NotReq: number | null
  RateEdit: number | null
  FForm: number | null
  SMType: string | null
  OutSource: number | null
  IsFormulative: number | null
  FormulaText: string | null
  FormulaValue: string | null
  NABLTag: number | null
  IsDisc: number | null
  NSBilling: number | null
  ICURate: number | null
  CABRate: number | null
  SUITRate: number | null
  SampleTypeId: number | null
  ActualColName: string | null
  IsProfile: number | null
  agent: number | null
  cNotReq: number | null
  cost: number | null
  Active: number | null
  file_name: string | null
  html_content: string | null
  google_doc_id: string | null
  google_doc_version: string | null
  template_subdepartment_id: number | null
  template_sample_type_id: number | null
}

type PropertyTemplateRow = {
  template_property_id: number
  source_property_id: number | null
  template_test_id: number
  TestProperty: string | null
  Uom: string | null
  PropertyType: number | null
  ComMin: string | null
  ComMax: string | null
  MaleMin: string | null
  MaleMax: string | null
  FemaleMin: string | null
  FemaleMax: string | null
  ChildMin: string | null
  ChildMax: string | null
  Others: string | null
}

type ProfileTemplateRow = {
  template_profile_id: number
  Profile: string | null
  Rate: number | null
  DeliveryAfter: number | null
  NotReq: number | null
  Interpretation: string | null
  cost: number | null
  template_subdepartment_id: number | null
}

type GroupTemplateRow = {
  template_group_id: number
  GroupName: string | null
  template_test_id: number | null
}

type GroupDetailTemplateRow = {
  template_group_id: number
  template_test_id: number | null
  template_property_id: number | null
}

type ProfileTestTemplateRow = {
  template_profile_id: number
  template_test_id: number | null
  SlNo: number | null
}

type ParameterTemplateRow = {
  template_parameter_id: number
  template_test_id: number | null
  PARAMETER: string | null
  Rate: number | null
}

type DepartmentTemplateRow = {
  template_department_id: number
  Department: string | null
  DepShName: string | null
  BP: number | null
}

type SubDepartmentTemplateRow = {
  template_subdepartment_id: number
  SubDepartment: string | null
  SpRemTag: number | null
  template_department_id: number | null
}

type SampleTypeTemplateRow = {
  template_sample_type_id: number
  SampleType: string | null
  Colour: string | null
}

export type ProvisioningDb = {
  $queryRawUnsafe: <T = unknown>(query: string, ...values: unknown[]) => Promise<T>
  $executeRawUnsafe: (query: string, ...values: unknown[]) => Promise<number>
}

/**
 * Rows are inserted with explicit ids, so no `RETURNING` ordering is relied on
 * (PostgreSQL does not guarantee row order there). Callers keep the mapping
 * from template id to the id they allocated themselves.
 */
async function insertRows(
  db: ProvisioningDb,
  table: string,
  columns: string[],
  rows: Record<string, unknown>[],
  chunkSize = 100
): Promise<void> {
  if (rows.length === 0) return
  const columnSql = columns.map((c) => `"${c}"`).join(', ')

  for (let offset = 0; offset < rows.length; offset += chunkSize) {
    const chunk = rows.slice(offset, offset + chunkSize)
    const params: unknown[] = []
    const valuesSql = chunk
      .map(
        (row) =>
          '(' +
          columns
            .map((column) => {
              params.push(row[column] === undefined ? null : row[column])
              return `$${params.length}`
            })
            .join(', ') +
          ')'
      )
      .join(', ')

    await db.$executeRawUnsafe(
      `INSERT INTO "${table}" (${columnSql}) VALUES ${valuesSql}`,
      ...params
    )
  }
}

/** Allocates ids from the table's own sequence, safe under concurrency. */
async function allocateSerialIds(
  db: ProvisioningDb,
  table: string,
  column: string,
  count: number
): Promise<number[]> {
  if (count <= 0) return []
  const rows = await db.$queryRawUnsafe<{ id: bigint | number }[]>(
    `SELECT nextval(pg_get_serial_sequence($1, $2)) AS id FROM generate_series(1, $3::int)`,
    `public.${table}`,
    column,
    count
  )
  return rows.map((row) => Number(row.id))
}

/** Allocates ids for legacy `Int @id` masters that have no sequence. */
async function allocateManualIds(
  db: ProvisioningDb,
  table: string,
  column: string,
  count: number
): Promise<number[]> {
  if (count <= 0) return []
  const [row] = await db.$queryRawUnsafe<{ max: number | null }[]>(
    `SELECT COALESCE(MAX("${column}"), 0)::int AS max FROM "${table}"`
  )
  const start = Number(row?.max ?? 0)
  return Array.from({ length: count }, (_, index) => start + index + 1)
}

export async function getTestTemplateStatus(db: ProvisioningDb): Promise<TestTemplateStatus> {
  const [meta] = await db.$queryRawUnsafe<TemplateMetaRow[]>(
    `SELECT version, source_hospital_id, source_hospital_name, snapshot_at,
            test_count, property_count, profile_count, group_count
       FROM test_template_meta WHERE id = 1`
  )
  if (!meta) {
    return {
      version: 0,
      sourceHospitalId: null,
      sourceHospitalName: null,
      snapshotAt: null,
      tests: 0,
      properties: 0,
      profiles: 0,
      groups: 0,
    }
  }
  return {
    version: Number(meta.version),
    sourceHospitalId: meta.source_hospital_id,
    sourceHospitalName: meta.source_hospital_name,
    snapshotAt: meta.snapshot_at ? new Date(meta.snapshot_at).toISOString() : null,
    tests: Number(meta.test_count),
    properties: Number(meta.property_count),
    profiles: Number(meta.profile_count),
    groups: Number(meta.group_count),
  }
}

export async function provisionTenantTestDefaultsWithDb(
  db: ProvisioningDb,
  hospitalId: number,
  options: { force?: boolean } = {}
): Promise<ProvisionResult> {
  if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
    throw new Error(`Invalid hospital id: ${hospitalId}`)
  }

  // Serialise activations for this hospital. Two clicks on Approve must not
  // run two clones; the marker alone is racy without the row lock.
      const [hospital] = await db.$queryRawUnsafe<
        {
          hospital_id: number
          defaults_seeded_at: Date | null
          defaults_template_version: number | null
        }[]
      >(
        `SELECT hospital_id, defaults_seeded_at, defaults_template_version
           FROM hospital WHERE hospital_id = $1::int FOR UPDATE`,
        hospitalId
      )
      if (!hospital) throw new Error(`Hospital ${hospitalId} not found`)

      const [meta] = await db.$queryRawUnsafe<TemplateMetaRow[]>(
        `SELECT version, source_hospital_id, source_hospital_name, snapshot_at,
                test_count, property_count, profile_count, group_count
           FROM test_template_meta WHERE id = 1`
      )
      const templateVersion = Number(meta?.version ?? 0)

      if (hospital.defaults_seeded_at && !options.force) {
        return {
          hospitalId,
          seeded: false,
          skippedReason: 'Defaults were already seeded for this hospital',
          templateVersion: Number(hospital.defaults_template_version ?? templateVersion),
          tests: 0,
          skippedTests: 0,
          properties: 0,
          profiles: 0,
          profileTests: 0,
          groups: 0,
          groupDetails: 0,
          parameters: 0,
          departments: 0,
          subDepartments: 0,
          sampleTypes: 0,
        }
      }

      const templates = {
        tests: await db.$queryRawUnsafe<TestTemplateRow[]>(
          `SELECT * FROM test_template ORDER BY template_test_id`
        ),
        properties: await db.$queryRawUnsafe<PropertyTemplateRow[]>(
          `SELECT * FROM testproperty_template ORDER BY template_property_id`
        ),
        profiles: await db.$queryRawUnsafe<ProfileTemplateRow[]>(
          `SELECT * FROM profile_template ORDER BY template_profile_id`
        ),
        profileTests: await db.$queryRawUnsafe<ProfileTestTemplateRow[]>(
          `SELECT * FROM profiletest_template ORDER BY id`
        ),
        groups: await db.$queryRawUnsafe<GroupTemplateRow[]>(
          `SELECT * FROM testgroup_template ORDER BY template_group_id`
        ),
        groupDetails: await db.$queryRawUnsafe<GroupDetailTemplateRow[]>(
          `SELECT * FROM testgroupdtl_template ORDER BY id`
        ),
        parameters: await db.$queryRawUnsafe<ParameterTemplateRow[]>(
          `SELECT * FROM testparameter_template ORDER BY template_parameter_id`
        ),
        departments: await db.$queryRawUnsafe<DepartmentTemplateRow[]>(
          `SELECT * FROM department_template ORDER BY template_department_id`
        ),
        subDepartments: await db.$queryRawUnsafe<SubDepartmentTemplateRow[]>(
          `SELECT * FROM subdepartment_template ORDER BY template_subdepartment_id`
        ),
        sampleTypes: await db.$queryRawUnsafe<SampleTypeTemplateRow[]>(
          `SELECT * FROM sampletype_template ORDER BY template_sample_type_id`
        ),
      }

      if (templates.tests.length === 0) {
        throw new Error(
          'The default test template is empty. Run scripts/snapshot-test-template.mjs ' +
            '(and apply migration 0026) before activating a hospital.'
        )
      }

      // Lock every target master for the duration of the clone. The allocation
      // of manual ids below is only safe if nothing else inserts concurrently.
      await db.$executeRawUnsafe(
        `LOCK TABLE "department", "subdepartment", "sampletype", "test",
                    "testproperty", "profile", "profiletest", "testgroup",
                    "testgroupdtl", "testparameter"
         IN SHARE ROW EXCLUSIVE MODE`
      )

      // ---- Departments -------------------------------------------------
      const existingDepartments = await db.$queryRawUnsafe<
        { DepartmentId: number | null; Department: string | null }[]
      >(
        `SELECT "DepartmentId", "Department" FROM department WHERE hospital_id = $1::int`,
        hospitalId
      )
      const departmentByName = new Map<string, number>()
      for (const row of existingDepartments) {
        if (row.DepartmentId !== null && row.Department) {
          departmentByName.set(row.Department.trim().toLowerCase(), Number(row.DepartmentId))
        }
      }

      const departmentIds = await allocateManualIds(
        db,
        'department',
        'DepartmentId',
        templates.departments.length
      )
      const departmentMap = new Map<number, number>()
      const departmentRows: Record<string, unknown>[] = []
      templates.departments.forEach((row, index) => {
        const name = (row.Department ?? '').trim()
        const key = name.toLowerCase()
        const existing = name ? departmentByName.get(key) : undefined
        const targetId = existing ?? departmentIds[index]
        departmentMap.set(row.template_department_id, targetId)
        if (existing !== undefined) return
        departmentRows.push({
          DepartmentId: targetId,
          hospital_id: hospitalId,
          Department: row.Department,
          DepShName: row.DepShName,
          BP: row.BP,
        })
      })
      await insertRows(
        db,
        'department',
        ['DepartmentId', 'hospital_id', 'Department', 'DepShName', 'BP'],
        departmentRows
      )

      // ---- Sub-departments ---------------------------------------------
      const existingSubDepartments = await db.$queryRawUnsafe<
        { SubDepartmentId: number; SubDepartment: string | null }[]
      >(
        `SELECT "SubDepartmentId", "SubDepartment" FROM subdepartment WHERE hospital_id = $1::int`,
        hospitalId
      )
      const subDepartmentByName = new Map<string, number>()
      for (const row of existingSubDepartments) {
        if (row.SubDepartment) {
          subDepartmentByName.set(row.SubDepartment.trim().toLowerCase(), Number(row.SubDepartmentId))
        }
      }

      const subDepartmentIds = await allocateManualIds(
        db,
        'subdepartment',
        'SubDepartmentId',
        templates.subDepartments.length
      )
      const subDepartmentMap = new Map<number, number>()
      const subDepartmentRows: Record<string, unknown>[] = []
      templates.subDepartments.forEach((row, index) => {
        const name = (row.SubDepartment ?? '').trim()
        const key = name.toLowerCase()
        const existing = name ? subDepartmentByName.get(key) : undefined
        const targetId = existing ?? subDepartmentIds[index]
        subDepartmentMap.set(row.template_subdepartment_id, targetId)
        if (existing !== undefined) return
        subDepartmentRows.push({
          SubDepartmentId: targetId,
          hospital_id: hospitalId,
          SubDepartment: row.SubDepartment,
          DepartmentId:
            row.template_department_id === null
              ? null
              : departmentMap.get(row.template_department_id) ?? null,
          SpRemTag: row.SpRemTag,
        })
      })
      await insertRows(
        db,
        'subdepartment',
        ['SubDepartmentId', 'hospital_id', 'SubDepartment', 'DepartmentId', 'SpRemTag'],
        subDepartmentRows
      )

      // ---- Sample types -------------------------------------------------
      const existingSampleTypes = await db.$queryRawUnsafe<
        { SampleTypeId: number; SampleType: string | null }[]
      >(
        `SELECT "SampleTypeId", "SampleType" FROM sampletype WHERE hospital_id = $1::int`,
        hospitalId
      )
      const sampleTypeByName = new Map<string, number>()
      for (const row of existingSampleTypes) {
        if (row.SampleType) {
          sampleTypeByName.set(row.SampleType.trim().toLowerCase(), Number(row.SampleTypeId))
        }
      }

      const sampleTypeIds = await allocateManualIds(
        db,
        'sampletype',
        'SampleTypeId',
        templates.sampleTypes.length
      )
      const sampleTypeMap = new Map<number, number>()
      const sampleTypeRows: Record<string, unknown>[] = []
      templates.sampleTypes.forEach((row, index) => {
        const name = (row.SampleType ?? '').trim()
        const key = name.toLowerCase()
        const existing = name ? sampleTypeByName.get(key) : undefined
        const targetId = existing ?? sampleTypeIds[index]
        sampleTypeMap.set(row.template_sample_type_id, targetId)
        if (existing !== undefined) return
        sampleTypeRows.push({
          SampleTypeId: targetId,
          hospital_id: hospitalId,
          SampleType: row.SampleType,
          Colour: row.Colour,
        })
      })
      await insertRows(
        db,
        'sampletype',
        ['SampleTypeId', 'hospital_id', 'SampleType', 'Colour'],
        sampleTypeRows
      )

      // ---- Tests --------------------------------------------------------
      // Defensive duplicate guard: the app already prevents duplicate names per
      // hospital, but legacy imports may not. Skipping is better than failing
      // an activation halfway and is also what makes `force` re-seeding safe.
      const existingTests = await db.$queryRawUnsafe<
        { name: string | null; code: string | null }[]
      >(
        `SELECT lower("Test") AS name, lower(NULLIF("TestCode", '')) AS code
           FROM test WHERE hospital_id = $1::int`,
        hospitalId
      )
      const existingNames = new Set<string>()
      const existingCodes = new Set<string>()
      for (const row of existingTests) {
        if (row.name) existingNames.add(row.name)
        if (row.code) existingCodes.add(row.code)
      }

      const [rslRow] = await db.$queryRawUnsafe<{ max: number | null }[]>(
        `SELECT COALESCE(MAX("RSlNo"), 0)::int AS max FROM test WHERE hospital_id = $1::int`,
        hospitalId
      )
      let rslNo = Number(rslRow?.max ?? 0)

      const candidateTests = templates.tests.filter((row) => {
        const name = (row.Test ?? '').trim().toLowerCase()
        const code = (row.TestCode ?? '').trim().toLowerCase()
        if (name && existingNames.has(name)) return false
        if (code && existingCodes.has(code)) return false
        return true
      })

      const testIds = await allocateSerialIds(db, 'test', 'TestId', candidateTests.length)
      const testMap = new Map<number, number>()
      const testRows: Record<string, unknown>[] = []

      candidateTests.forEach((row, index) => {
        rslNo += 1
        const newTestId = testIds[index]
        testMap.set(row.template_test_id, newTestId)
        testRows.push({
          TestId: newTestId,
          Test: row.Test,
          ReportingName: row.ReportingName,
          SubDepartmentId:
            row.template_subdepartment_id === null
              ? null
              : subDepartmentMap.get(row.template_subdepartment_id) ?? null,
          Method: row.Method,
          Rate: row.Rate,
          DescFormat: row.DescFormat,
          DeliveryAfter: row.DeliveryAfter,
          Introduction: row.Introduction,
          Delivery: row.Delivery,
          Interpretation: row.Interpretation,
          ARate: row.ARate,
          BRate: row.BRate,
          RSlNo: rslNo,
          TestCode: row.TestCode,
          NotReq: row.NotReq,
          RateEdit: row.RateEdit,
          FForm: row.FForm,
          SMType: row.SMType,
          OutSource: row.OutSource,
          IsFormulative: row.IsFormulative,
          FormulaText: row.FormulaText,
          FormulaValue: row.FormulaValue,
          NABLTag: row.NABLTag,
          IsDisc: row.IsDisc,
          NSBilling: row.NSBilling,
          ICURate: row.ICURate,
          CABRate: row.CABRate,
          SUITRate: row.SUITRate,
          SampleTypeId:
            row.template_sample_type_id === null
              ? null
              : sampleTypeMap.get(row.template_sample_type_id) ?? null,
          ActualColName: row.ActualColName,
          IsProfile: row.IsProfile,
          agent: row.agent,
          cNotReq: row.cNotReq,
          cost: row.cost,
          Active: row.Active ?? 1,
          file_name: row.file_name,
          html_content: row.html_content,
          google_doc_id: row.google_doc_id,
          google_doc_version: row.google_doc_version,
          hospital_id: hospitalId,
        })
      })

      await insertRows(
        db,
        'test',
        [
          'TestId', 'Test', 'ReportingName', 'SubDepartmentId', 'Method', 'Rate',
          'DescFormat', 'DeliveryAfter', 'Introduction', 'Delivery', 'Interpretation',
          'ARate', 'BRate', 'RSlNo', 'TestCode', 'NotReq', 'RateEdit', 'FForm',
          'SMType', 'OutSource', 'IsFormulative', 'FormulaText', 'FormulaValue',
          'NABLTag', 'IsDisc', 'NSBilling', 'ICURate', 'CABRate', 'SUITRate',
          'SampleTypeId', 'ActualColName', 'IsProfile', 'agent', 'cNotReq', 'cost',
          'Active', 'file_name', 'html_content', 'google_doc_id', 'google_doc_version',
          'hospital_id',
        ],
        testRows
      )

      // ---- Test properties (parameters + normal ranges) -----------------
      // `testproperty.TestPropertyId` is NOT a unique row id in this schema:
      // the source hospital has 839 property rows but only 10 distinct
      // TestPropertyId values. It is a per-test property *type* (result, unit,
      // range, ...) and is only unique together with TestId. Renumbering it
      // would silently change what existing reports expect, so preserve it.
      const candidateProperties = templates.properties.filter((row) =>
        testMap.has(row.template_test_id)
      )
      let fallbackPropertyId = 0
      if (candidateProperties.some((row) => row.source_property_id === null)) {
        const [row] = await db.$queryRawUnsafe<{ max: number | null }[]>(
          `SELECT COALESCE(MAX("TestPropertyId"), 0)::int AS max
             FROM testproperty WHERE hospital_id = $1::int`,
          hospitalId
        )
        fallbackPropertyId = Number(row?.max ?? 0)
      }
      const propertyTargets = new Map<number, { testId: number; propertyId: number }>()
      const propertyRows: Record<string, unknown>[] = []
      for (const row of candidateProperties) {
        const testId = testMap.get(row.template_test_id)
        if (testId === undefined) continue
        const propertyId = row.source_property_id ?? ++fallbackPropertyId
        propertyTargets.set(row.template_property_id, { testId, propertyId })
        propertyRows.push({
          TestPropertyId: propertyId,
          TestId: testId,
          hospital_id: hospitalId,
          TestProperty: row.TestProperty,
          Uom: row.Uom,
          PropertyType: row.PropertyType,
          ComMin: row.ComMin,
          ComMax: row.ComMax,
          MaleMin: row.MaleMin,
          MaleMax: row.MaleMax,
          FemaleMin: row.FemaleMin,
          FemaleMax: row.FemaleMax,
          ChildMin: row.ChildMin,
          ChildMax: row.ChildMax,
          Others: row.Others,
        })
      }
      await insertRows(
        db,
        'testproperty',
        [
          'TestPropertyId', 'TestId', 'hospital_id', 'TestProperty', 'Uom',
          'PropertyType', 'ComMin', 'ComMax', 'MaleMin', 'MaleMax', 'FemaleMin',
          'FemaleMax', 'ChildMin', 'ChildMax', 'Others',
        ],
        propertyRows
      )

      // ---- Profiles -----------------------------------------------------
      const existingProfiles = await db.$queryRawUnsafe<{ Profile: string | null }[]>(
        `SELECT "Profile" FROM profile WHERE hospital_id = $1::int`,
        hospitalId
      )
      const existingProfileNames = new Set(
        existingProfiles
          .map((row) => (row.Profile ?? '').trim().toLowerCase())
          .filter(Boolean)
      )

      const candidateProfiles = templates.profiles.filter((row) => {
        const name = (row.Profile ?? '').trim().toLowerCase()
        return !(name && existingProfileNames.has(name))
      })
      const profileIds = await allocateManualIds(
        db,
        'profile',
        'ProfileId',
        candidateProfiles.length
      )
      const profileMap = new Map<number, number>()
      const profileRows: Record<string, unknown>[] = []
      candidateProfiles.forEach((row, index) => {
        const newId = profileIds[index]
        profileMap.set(row.template_profile_id, newId)
        profileRows.push({
          ProfileId: newId,
          hospital_id: hospitalId,
          Profile: row.Profile,
          Rate: row.Rate,
          DeliveryAfter: row.DeliveryAfter,
          NotReq: row.NotReq,
          Interpretation: row.Interpretation,
          cost: row.cost,
          SubDepartmentId:
            row.template_subdepartment_id === null
              ? null
              : subDepartmentMap.get(row.template_subdepartment_id) ?? null,
        })
      })
      await insertRows(
        db,
        'profile',
        [
          'ProfileId', 'hospital_id', 'Profile', 'Rate', 'DeliveryAfter', 'NotReq',
          'Interpretation', 'cost', 'SubDepartmentId',
        ],
        profileRows
      )

      // ---- Profile -> test links ---------------------------------------
      const profileTestRows: Record<string, unknown>[] = []
      for (const row of templates.profileTests) {
        const profileId = profileMap.get(row.template_profile_id)
        if (profileId === undefined) continue
        const testId = row.template_test_id === null ? null : testMap.get(row.template_test_id)
        if (row.template_test_id !== null && testId === undefined) continue
        profileTestRows.push({
          ProfileId: profileId,
          hospital_id: hospitalId,
          TestId: testId ?? null,
          SlNo: row.SlNo,
        })
      }
      await insertRows(
        db,
        'profiletest',
        ['ProfileId', 'hospital_id', 'TestId', 'SlNo'],
        profileTestRows
      )

      // ---- Test groups --------------------------------------------------
      const existingGroups = await db.$queryRawUnsafe<{ GroupName: string | null }[]>(
        `SELECT "GroupName" FROM testgroup WHERE hospital_id = $1::int`,
        hospitalId
      )
      const existingGroupNames = new Set(
        existingGroups
          .map((row) => (row.GroupName ?? '').trim().toLowerCase())
          .filter(Boolean)
      )
      const candidateGroups = templates.groups.filter((row) => {
        const name = (row.GroupName ?? '').trim().toLowerCase()
        return !(name && existingGroupNames.has(name))
      })
      const groupIds = await allocateManualIds(
        db,
        'testgroup',
        'TestGroupId',
        candidateGroups.length
      )
      const groupMap = new Map<number, number>()
      const groupRows: Record<string, unknown>[] = []
      candidateGroups.forEach((row, index) => {
        const newId = groupIds[index]
        groupMap.set(row.template_group_id, newId)
        groupRows.push({
          TestGroupId: newId,
          TestId:
            row.template_test_id === null ? null : testMap.get(row.template_test_id) ?? null,
          GroupName: row.GroupName,
          hospital_id: hospitalId,
        })
      })
      await insertRows(
        db,
        'testgroup',
        ['TestGroupId', 'TestId', 'GroupName', 'hospital_id'],
        groupRows
      )

      // Detail rows carry the real links. The property id must come from the
      // property's own test, not from a global map, because TestPropertyId is
      // only unique together with TestId.
      const groupDetailRows: Record<string, unknown>[] = []
      for (const row of templates.groupDetails) {
        const groupId = groupMap.get(row.template_group_id)
        if (groupId === undefined) continue
        const property =
          row.template_property_id === null
            ? undefined
            : propertyTargets.get(row.template_property_id)
        const testId =
          property?.testId ??
          (row.template_test_id === null ? null : testMap.get(row.template_test_id) ?? null)
        groupDetailRows.push({
          TestGroupId: groupId,
          TestPropertyId: property?.propertyId ?? null,
          TestId: testId,
          hospital_id: hospitalId,
        })
      }
      await insertRows(
        db,
        'testgroupdtl',
        ['TestGroupId', 'TestPropertyId', 'TestId', 'hospital_id'],
        groupDetailRows
      )

      // ---- Legacy test parameters --------------------------------------
      const candidateParameters = templates.parameters.filter(
        (row) => row.template_test_id === null || testMap.has(row.template_test_id)
      )
      const parameterIds = await allocateManualIds(
        db,
        'testparameter',
        'PARAMETERId',
        candidateParameters.length
      )
      const parameterRows: Record<string, unknown>[] = []
      candidateParameters.forEach((row, index) => {
        parameterRows.push({
          PARAMETERId: parameterIds[index],
          PARAMETER: row.PARAMETER,
          TESTId: row.template_test_id === null ? null : testMap.get(row.template_test_id) ?? null,
          Rate: row.Rate,
          hospital_id: hospitalId,
        })
      })
      await insertRows(
        db,
        'testparameter',
        ['PARAMETERId', 'PARAMETER', 'TESTId', 'Rate', 'hospital_id'],
        parameterRows
      )

      // ---- Marker -------------------------------------------------------
      await db.$executeRawUnsafe(
        `UPDATE hospital
            SET defaults_seeded_at = now(),
                defaults_template_version = $2::int,
                updated_at = now()
          WHERE hospital_id = $1::int`,
        hospitalId,
        templateVersion
      )

      return {
        hospitalId,
        seeded: true,
        templateVersion,
        tests: testRows.length,
        skippedTests: templates.tests.length - candidateTests.length,
        properties: propertyRows.length,
        profiles: profileRows.length,
        profileTests: profileTestRows.length,
        groups: groupRows.length,
        groupDetails: groupDetailRows.length,
        parameters: parameterRows.length,
        departments: departmentRows.length,
        subDepartments: subDepartmentRows.length,
        sampleTypes: sampleTypeRows.length,
      }
}
