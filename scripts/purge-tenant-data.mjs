/**
 * One-off tenant purge for hospital_code = 'LORDS'.
 *
 * Deletes all operational data for the tenant while keeping the tenant itself,
 * its logins, access roles, module activation, branding/settings, subscription
 * and integration credentials. See scripts/purge-tenant-data.mjs for the
 * reusable version.
 *
 * Safe to re-run: every delete is scoped by hospital_id.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const CODE = process.argv[2] || 'LORDS';
const DRY = process.argv.includes('--dry-run');

/** Tenant identity / configuration that must survive the wipe. */
const KEEP = new Set([
  'hospital',
  'hospital_user',
  'hospital_role',
  'hospital_module',
  'hospital_settings',
  'tenant_setting',
  'subscription',
  'subscription_payment',
  'loyalty_settings',
  'whatsapp_settings',
  'google_oauth_config',
  'mrd_setting',
  'mrd_storage_config',
  'mrd_document_counter',
  'ai_calling_balance',
]);

const q = (sql, ...params) => prisma.$queryRawUnsafe(sql, ...params);

const hospital = (
  await q('select hospital_id, slug, hospital_code, hospital_name from hospital where upper(hospital_code) = $1', CODE)
)[0];
if (!hospital) {
  console.error(`No hospital with code ${CODE}`);
  process.exit(1);
}
const hid = hospital.hospital_id;
console.log(`Tenant: ${hospital.hospital_name} (${hospital.hospital_code}) hospital_id=${hid}`);

const cols = await q(
  `select table_name from information_schema.columns
   where table_schema='public' and column_name='hospital_id' order by table_name`
);
const allTenant = cols.map((c) => c.table_name);
const purgeTables = allTenant.filter((t) => !KEEP.has(t));
const keepPresent = allTenant.filter((t) => KEEP.has(t));

// Topological order: delete children before parents (tenant -> tenant FKs only).
const fks = await q(`
  select tc.table_name as child, ccu.table_name as parent, rc.delete_rule
  from information_schema.table_constraints tc
  join information_schema.constraint_column_usage ccu
    on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
  join information_schema.referential_constraints rc
    on rc.constraint_name = tc.constraint_name and rc.constraint_schema = tc.table_schema
  where tc.constraint_type='FOREIGN KEY' and tc.table_schema='public'
`);

const edges = fks.filter(
  (f) =>
    f.child !== f.parent &&
    purgeTables.includes(f.child) &&
    purgeTables.includes(f.parent)
);

const order = [];
const state = new Map(); // 1 = visiting, 2 = done
const visit = (t) => {
  if (state.get(t) === 2) return;
  if (state.get(t) === 1) return; // cycle: ignore edge
  state.set(t, 1);
  for (const e of edges) if (e.parent === t) visit(e.child);
  state.set(t, 2);
  order.push(t);
};
for (const t of purgeTables) visit(t);

const counts = async () => {
  const out = {};
  for (const t of purgeTables) {
    const r = await q(`select count(*)::int as n from public."${t}" where hospital_id = $1`, hid);
    out[t] = r[0].n;
  }
  return out;
};

const before = await counts();
const totalBefore = Object.values(before).reduce((a, b) => a + b, 0);
console.log(`Tables to purge: ${purgeTables.length} (kept: ${keepPresent.length}), rows: ${totalBefore.toLocaleString()}`);

if (DRY) {
  console.table(
    Object.entries(before)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
  );
  console.log('\nKept tables:', keepPresent.join(', '));
  await prisma.$disconnect();
  process.exit(0);
}

let pending = [...order];
for (let pass = 1; pass <= 10 && pending.length; pass++) {
  const failed = [];
  let deleted = 0;
  for (const t of pending) {
    try {
      const r = await prisma.$executeRawUnsafe(`delete from public."${t}" where hospital_id = $1`, hid);
      if (r > 0) deleted += r;
    } catch (e) {
      failed.push(t);
      if (pass === 10) console.error(`  ! ${t}: ${e.message.split('\n').pop()}`);
    }
  }
  console.log(`pass ${pass}: deleted ${deleted.toLocaleString()} rows, failed tables: ${failed.length}`);
  pending = failed;
}

if (pending.length) {
  console.error('Could not purge:', pending.join(', '));
  process.exit(1);
}

const after = await counts();
const left = Object.entries(after).filter(([, n]) => n > 0);
console.log(`\nRemaining rows in purged tables: ${left.length ? JSON.stringify(left) : 'none'}`);

console.log('Kept:');
for (const t of keepPresent) {
  const r = await q(`select count(*)::int as n from public."${t}" where hospital_id = $1`, hid);
  console.log(`  ${t}: ${r[0].n}`);
}

await prisma.$disconnect();
