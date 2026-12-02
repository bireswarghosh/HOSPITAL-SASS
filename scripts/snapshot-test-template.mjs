// Snapshots one hospital's test masters into the default template tables.
//
// Run:
//   node --env-file=.env scripts/snapshot-test-template.mjs [slug-or-id]
//
// Default source: lords-health-care (the original hospital, which still has
// the full 1600-test catalogue). This is a one-way, explicit operation: live
// hospitals are copied FROM, never cloned at registration time. Re-running
// replaces the whole template and bumps its version, so it is safe to repeat
// after correcting the source hospital.
//
// What is copied (and why):
//   department/subdepartment/sampletype - test rows point at these by plain
//     integers, so a new hospital must get its own rows first.
//   test + testproperty                 - names, rates, parameters, ranges.
//   profile + profiletest               - profile masters and their test links.
//   testgroup/testgroupdtl, testparameter - legacy grouping and parameters.
//
// What is NOT copied: patients, cases, bills, company rates, agent
// commissions, doctor links, html report bodies tied to a patient, and any
// transaction table. Those are tenant business data, not a default catalogue.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const ROOT = path.resolve(import.meta.dirname, '..')
for (const line of readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
  if (!match) continue
  let value = match[2].trim()
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1)
  }
  if (process.env[match[1]] === undefined) process.env[match[1]] = value
}

const arg = process.argv[2]?.trim()
const source = arg || 'lords-health-care'

const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()

const hospitalQuery = /^\d+$/.test(source)
  ? { sql: 'SELECT hospital_id, slug, hospital_name FROM hospital WHERE hospital_id = $1', values: [Number(source)] }
  : { sql: 'SELECT hospital_id, slug, hospital_name FROM hospital WHERE slug = $1', values: [source] }

const { rows: hospitalRows } = await client.query(hospitalQuery.sql, hospitalQuery.values)
const hospital = hospitalRows[0]
if (!hospital) {
  console.error(`Source hospital not found: ${source}`)
  await client.end()
  process.exit(1)
}

console.log(
  `Snapshotting test masters from #${hospital.hospital_id} "${hospital.hospital_name}" (${hospital.slug})`
)

const statements = [
  // Order is deliberate: lookups -> tests -> everything that points at tests.
  ['departments', `
    INSERT INTO department_template (source_department_id, "Department", "DepShName", "BP")
    SELECT d."DepartmentId", d."Department", d."DepShName", d."BP"
      FROM department d
     WHERE d.hospital_id = $1`],
  ['sub-departments', `
    INSERT INTO subdepartment_template (source_subdepartment_id, "SubDepartment", "SpRemTag", template_department_id)
    SELECT s."SubDepartmentId", s."SubDepartment", s."SpRemTag", dt.template_department_id
      FROM subdepartment s
      LEFT JOIN department_template dt ON dt.source_department_id = s."DepartmentId"
     WHERE s.hospital_id = $1`],
  ['sample types', `
    INSERT INTO sampletype_template (source_sample_type_id, "SampleType", "Colour")
    SELECT st."SampleTypeId", st."SampleType", st."Colour"
      FROM sampletype st
     WHERE st.hospital_id = $1`],
  ['tests', `
    INSERT INTO test_template (
      source_test_id, "Test", "ReportingName", "SubDepartmentId", "Method", "Rate",
      "DescFormat", "DeliveryAfter", "Introduction", "Delivery", "Interpretation",
      "ARate", "BRate", "RSlNo", "TestCode", "NotReq", "RateEdit", "FForm",
      "SMType", "OutSource", "IsFormulative", "FormulaText", "FormulaValue",
      "NABLTag", "IsDisc", "NSBilling", "ICURate", "CABRate", "SUITRate",
      "SampleTypeId", "ActualColName", "IsProfile", agent, "cNotReq", cost,
      "Active", file_name, html_content, google_doc_id, google_doc_version,
      template_subdepartment_id, template_sample_type_id
    )
    SELECT t."TestId", t."Test", t."ReportingName", t."SubDepartmentId", t."Method", t."Rate",
           t."DescFormat", t."DeliveryAfter", t."Introduction", t."Delivery", t."Interpretation",
           t."ARate", t."BRate", t."RSlNo", t."TestCode", t."NotReq", t."RateEdit", t."FForm",
           t."SMType", t."OutSource", t."IsFormulative", t."FormulaText", t."FormulaValue",
           t."NABLTag", t."IsDisc", t."NSBilling", t."ICURate", t."CABRate", t."SUITRate",
           t."SampleTypeId", t."ActualColName", t."IsProfile", t."agent", t."cNotReq", t."cost",
           t."Active", t."file_name", t."html_content", t."google_doc_id", t."google_doc_version",
           sd.template_subdepartment_id, st.template_sample_type_id
      FROM test t
      LEFT JOIN subdepartment_template sd ON sd.source_subdepartment_id = t."SubDepartmentId"
      LEFT JOIN sampletype_template st   ON st.source_sample_type_id   = t."SampleTypeId"
     WHERE t.hospital_id = $1
     ORDER BY t."TestId"`],
  ['test properties', `
    INSERT INTO testproperty_template (
      source_property_id, template_test_id, "TestProperty", "Uom", "PropertyType",
      "ComMin", "ComMax", "MaleMin", "MaleMax", "FemaleMin", "FemaleMax",
      "ChildMin", "ChildMax", "Others"
    )
    SELECT p."TestPropertyId", tt.template_test_id, p."TestProperty", p."Uom", p."PropertyType",
           p."ComMin", p."ComMax", p."MaleMin", p."MaleMax", p."FemaleMin", p."FemaleMax",
           p."ChildMin", p."ChildMax", p."Others"
      FROM testproperty p
      JOIN test_template tt ON tt.source_test_id = p."TestId"
     WHERE p.hospital_id = $1`],
  ['profiles', `
    INSERT INTO profile_template (
      source_profile_id, "Profile", "Rate", "DeliveryAfter", "NotReq",
      "Interpretation", cost, template_subdepartment_id
    )
    SELECT p."ProfileId", p."Profile", p."Rate", p."DeliveryAfter", p."NotReq",
           p."Interpretation", p.cost, sd.template_subdepartment_id
      FROM profile p
      LEFT JOIN subdepartment_template sd ON sd.source_subdepartment_id = p."SubDepartmentId"
     WHERE p.hospital_id = $1`],
  ['profile tests', `
    INSERT INTO profiletest_template (template_profile_id, template_test_id, "SlNo")
    SELECT pt.template_profile_id, tt.template_test_id, l."SlNo"
      FROM profiletest l
      JOIN profile_template pt ON pt.source_profile_id = l."ProfileId"
      LEFT JOIN test_template tt ON tt.source_test_id = l."TestId"
     WHERE l.hospital_id = $1`],
  ['test groups', `
    INSERT INTO testgroup_template (source_group_id, "GroupName", template_test_id)
    SELECT g."TestGroupId", g."GroupName", tt.template_test_id
      FROM testgroup g
      LEFT JOIN test_template tt ON tt.source_test_id = g."TestId"
     WHERE g.hospital_id = $1`],
  ['test group details', `
    INSERT INTO testgroupdtl_template (template_group_id, template_test_id, template_property_id)
    SELECT gt.template_group_id, tt.template_test_id, pt.template_property_id
      FROM testgroupdtl d
      JOIN testgroup_template gt ON gt.source_group_id = d."TestGroupId"
      LEFT JOIN test_template tt ON tt.source_test_id = d."TestId"
      LEFT JOIN testproperty_template pt ON pt.source_property_id = d."TestPropertyId"
     WHERE d.hospital_id = $1`],
  ['test parameters', `
    INSERT INTO testparameter_template (source_parameter_id, template_test_id, "PARAMETER", "Rate")
    SELECT p."PARAMETERId", tt.template_test_id, p."PARAMETER", p."Rate"
      FROM testparameter p
      LEFT JOIN test_template tt ON tt.source_test_id = p."TESTId"
     WHERE p.hospital_id = $1`],
]

const TRUNCATE = `
  TRUNCATE test_template, testproperty_template, testgroup_template,
           testgroupdtl_template, profile_template, profiletest_template,
           testparameter_template, department_template, subdepartment_template,
           sampletype_template
  RESTART IDENTITY CASCADE`

try {
  await client.query('BEGIN')
  await client.query(TRUNCATE)

  for (const [label, sql] of statements) {
    const result = await client.query(sql, [hospital.hospital_id])
    console.log(`  ${label.padEnd(20)} ${String(result.rowCount).padStart(6)} rows`)
  }

  const counts = (
    await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM test_template)            AS tests,
        (SELECT COUNT(*)::int FROM testproperty_template)    AS properties,
        (SELECT COUNT(*)::int FROM profile_template)         AS profiles,
        (SELECT COUNT(*)::int FROM testgroup_template)       AS groups`)
  ).rows[0]

  await client.query(
    `INSERT INTO test_template_meta
       (id, version, source_hospital_id, source_hospital_name, test_count,
        property_count, profile_count, group_count, snapshot_at)
     VALUES (1, 1, $1, $2, $3, $4, $5, $6, now())
     ON CONFLICT (id) DO UPDATE SET
       version = test_template_meta.version + 1,
       source_hospital_id = EXCLUDED.source_hospital_id,
       source_hospital_name = EXCLUDED.source_hospital_name,
       test_count = EXCLUDED.test_count,
       property_count = EXCLUDED.property_count,
       profile_count = EXCLUDED.profile_count,
       group_count = EXCLUDED.group_count,
       snapshot_at = EXCLUDED.snapshot_at`,
    [
      hospital.hospital_id,
      hospital.hospital_name,
      counts.tests,
      counts.properties,
      counts.profiles,
      counts.groups,
    ]
  )

  await client.query('COMMIT')
  console.log(
    `\nTemplate v(updated): ${counts.tests} tests, ${counts.properties} properties, ` +
      `${counts.profiles} profiles, ${counts.groups} groups.`
  )
} catch (error) {
  await client.query('ROLLBACK')
  console.error('\nSnapshot failed, nothing changed:', error)
  process.exitCode = 1
} finally {
  await client.end()
}
