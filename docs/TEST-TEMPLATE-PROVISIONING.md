# Default test catalogue provisioning

Every hospital starts with the same test master (currently 1,725 rows in the
snapshot taken from `lords-health-care`). The rows are **copied per hospital**,
never shared. This is forced by the schema: `test."TestId"` is a global
auto-increment primary key and the child tables (`testproperty`, `testgroup`,
`profiletest`, ...) store plain ints, not foreign keys. Sharing one `TestId`
between two hospitals would collide and would leak one tenant's edits into the
other.

## What exists

| Object | Role |
|---|---|
| `test_template`, `testproperty_template`, ... | Controlled source of truth. Not tenant data. |
| `test_template_meta` | Version + counts of the last snapshot. |
| `hospital.defaults_seeded_at` | Idempotency marker: non-NULL means this tenant was already seeded. |
| `hospital.defaults_template_version` | Template version the tenant received. |
| `src/lib/test-template-provisioning.ts` | Transaction wrapper called by the app. |
| `src/lib/test-template-provisioning-core.ts` | Dependency-injected clone logic (testable without Next). |
| `scripts/snapshot-test-template.mjs` | Copies one hospital into the template. |
| `scripts/verify-test-template.mjs` | Rollback-only end-to-end verification. |
| `POST /api/saas-admin/hospitals/[id]/seed-defaults` | Backfill / repair for one hospital. |
| `POST /api/saas-admin/hospitals/[id]/status` | Approval seeds automatically before status flips to `active`. |

## Deploy order

1. Apply the migration **as a database owner** (it creates tables and alters
   `hospital`; the app role cannot own those changes on this instance):

   ```powershell
   $env:DATABASE_URL='postgresql://postgres@127.0.0.1:5432/db_flinalords_new?schema=public'
   node scripts/apply-migration.mjs prisma/migrations/0026_test_template/migration.sql
   ```

   The migration hands the new tables to the owner of `test`, so no manual
   grants are needed.

2. Take the snapshot from the hospital that has the catalogue:

   ```powershell
   npm run template:snapshot -- lords-health-care
   ```

   Re-running replaces the template and bumps its version. It never touches a
   live tenant.

3. Verify against the real database. The verification creates a temporary
   hospital, clones the catalogue, asserts every reference resolves inside that
   hospital, then rolls the whole transaction back:

   ```powershell
   npm run template:verify
   ```

4. Restart the app so the generated Prisma client and the new column types are
   loaded.

## New hospital flow

1. Public form or super-admin creates the `hospital` row with `status =
   'pending'`. Nothing is copied yet, so junk registrations cannot consume the
   template.
2. Super-admin approves it. `POST /status` with `active` runs
   `provisionTenantTestDefaults()` **before** flipping the status.
3. If the clone fails, the status stays `pending` and the API returns 500. Fix
   the cause and approve again; the transaction left no partial rows.
4. On success the hospital gets:
   - departments, sub-departments, sample types (matched by name if already
     present),
   - the test master with **new** `TestId`s and per-hospital `RSlNo`,
   - parameters/reference ranges, profiles and profile→test links,
   - test groups/details and legacy test parameters.
5. Suspending and reactivating is a no-op: `defaults_seeded_at` skips the clone.

## Existing hospitals

Hospitals activated before this change have no marker. Seed them explicitly:

```powershell
curl -X POST https://<host>/api/saas-admin/hospitals/<id>/seed-defaults `
  -H "Cookie: <super-admin session>"
```

Add `{"force": true}` to bypass the marker (e.g. after a new snapshot). Re-runs
are duplicate-safe: a test whose name or code already exists in that hospital
is skipped, together with its ranges and links.

## Conflict guarantees (the "two hospitals" case)

- Each hospital owns its own `test` rows. `TestId`s are globally unique and the
  clone allocates new ones from the sequence, so two hospitals can both have
  "CBC" without any key collision.
- `hospital_id` is written on every cloned row. Migration 0026 adds
  `CHECK (hospital_id IS NOT NULL) NOT VALID` to `test`, `testproperty`,
  `testgroup`, `testgroupdtl`, `testparameter`, `profile`, `profiletest`,
  `department`, `subdepartment` and `sampletype` — the tables added in 0002
  that missed the 0010 fail-closed checks. A future unfiltered insert now fails
  loudly instead of creating an orphan row.
- Lookups are remapped by name **inside the target hospital**, never by copying
  the source hospital's ids. The verification asserts there are zero dangling
  `SubDepartmentId` / `SampleTypeId` / `TestProperty.TestId` /
  `ProfileTest.TestId` references.
- Cross-hospital consolidated reports are not part of this change. They must
  stay explicit `hospital_id IN (...)` queries authorised for the customer; do
  not relax tenant filters.

## Template evolution policy

- **New hospitals** get the current template automatically.
- **Existing hospitals are never auto-updated.** They may have changed rates,
  names, ranges or deactivated tests, and a full re-sync would overwrite that.
- To publish new defaults: take a new snapshot, then either leave existing
  tenants alone or call `seed-defaults` with `force: true`. The latter only adds
  missing tests (name/code match) and never updates an existing row.
- Rates in the template are whatever the source hospital had. If you want
  neutral pricing for new customers, clean the template before taking the
  snapshot (`UPDATE test_template SET "Rate" = 0`) rather than editing tenants
  after the fact.

## Known limits

- `sampletype` is empty in the source database, so tests with a dangling
  `SampleTypeId` are cloned with `SampleTypeId = NULL`. They are already
  unresolvable in the source hospital; the clone does not invent a value.
- Report HTML (`test.html_content`) and Google Doc ids are copied as part of
  the test definition. Patient-specific report bodies live in
  `case_test_data`, which is not copied.
- `department."DepartmentId"` and the legacy tables in the list above have no
  sequence, so ids are allocated with `MAX(id)+1` while the target tables are
  locked. Provisioning is serialised per hospital and table-locked, so two
  approvals cannot interleave.
