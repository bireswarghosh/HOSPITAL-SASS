/**
 * Sync rows that exist in MySQL (by primary key) but are missing in PG even
 * when PG's total row count is already >= MySQL's. Dependency-ordered with
 * retry passes for FK constraints.
 *
 * Usage: node scripts/sync-missing-pk.mjs [--apply]
 */
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import pg from 'pg';

const ROOT = path.resolve(import.meta.dirname, '..');
for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const APPLY = process.argv.includes('--apply');
const DB = process.env.MYSQL_DATABASE || 'db_flinalords';

// Parents before children.
const ORDER = [
  'appointment_booking_app_health_packages',
  'appointment_booking_app_patient',
  'doctorvisit',
  'appointment_booking_app_nursing_packages',
  'appointment_booking_app_package_services',
  'appointment_booking_app_appointments',
  'appointment_booking_app_package_purchases',
  'appointment_booking_app_nursing_bookings',
  'appointment_booking_app_prescription_delivery',
  'appointment_booking_app_ambulance_pickup',
  'diagnostic_bookings',
  'test',
];

const ZERO_DATES = new Set(['0000-00-00 00:00:00', '0000-00-00', '0000-00-00 00:00:00.000000']);
const toWrite = (v) => (typeof v === 'string' && ZERO_DATES.has(v) ? null : v);
const norm = (v) => (v === null || v === undefined || v === '' || (typeof v === 'string' && ZERO_DATES.has(v)) ? '\u0000' : String(v));

const my = await mysql.createConnection({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: DB,
  dateStrings: true,
});
const pgc = new pg.Client({ connectionString: process.env.DATABASE_URL });
await pgc.connect();

const report = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'missing-pk.json'), 'utf8'));
const targets = new Set(report.results.filter(r => r.missing).map(r => r.table));
const ordered = [...ORDER.filter(t => targets.has(t)), ...[...targets].filter(t => !ORDER.includes(t))];

const DEFAULT_HOSPITAL_ID = Number((await pgc.query('SELECT MIN(hospital_id) AS id FROM hospital')).rows[0]?.id ?? 1);

async function commonCols(t) {
  const pgCols = new Set((await pgc.query(`SELECT column_name c FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [t])).rows.map(r => r.c));
  return (await my.query(`SELECT COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? ORDER BY ORDINAL_POSITION`, [DB, t]))[0].map(r => r.c).filter(c => pgCols.has(c));
}
async function pkCols(t) {
  return (await my.query(`SELECT k.COLUMN_NAME c FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.TABLE_CONSTRAINTS c2 ON c2.TABLE_NAME=k.TABLE_NAME AND c2.TABLE_SCHEMA=k.TABLE_SCHEMA AND c2.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND c2.CONSTRAINT_TYPE='PRIMARY KEY' WHERE k.TABLE_SCHEMA=? AND k.TABLE_NAME=? ORDER BY k.ORDINAL_POSITION`, [DB, t]))[0].map(r => r.c);
}
async function hasHospitalId(t) {
  return (await pgc.query(`SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name='hospital_id'`, [t])).rows.length > 0;
}
async function insertRows(t, cols, rows, extra) {
  if (!rows.length) return { inserted: 0, failed: [] };
  const allCols = [...cols, ...Object.keys(extra)];
  const colList = allCols.map(c => `"${c}"`).join(',');
  const perBatch = Math.max(1, Math.floor(2000 / allCols.length));
  let inserted = 0; let failed = [];
  for (let i = 0; i < rows.length; i += perBatch) {
    const slice = rows.slice(i, i + perBatch);
    const params = [];
    const tuples = slice.map((r, ri) => `(${allCols.map((_, ci) => `$${ri * allCols.length + ci + 1}`).join(',')})`);
    for (const r of slice) for (const c of allCols) params.push(toWrite(c in extra ? extra[c] : r[c]));
    try {
      const res = await pgc.query(`INSERT INTO "${t}" (${colList}) VALUES ${tuples.join(',')} ON CONFLICT DO NOTHING`, params);
      inserted += res.rowCount ?? 0;
    } catch {
      for (const r of slice) {
        try {
          const single = `INSERT INTO "${t}" (${colList}) VALUES (${allCols.map((_, ci) => `$${ci + 1}`).join(',')}) ON CONFLICT DO NOTHING`;
          const res = await pgc.query(single, allCols.map(c => toWrite(c in extra ? extra[c] : r[c])));
          inserted += res.rowCount ?? 0;
        } catch (e) {
          failed.push({ row: r, error: e.message.split('\n')[0] });
        }
      }
    }
  }
  return { inserted, failed };
}

let grandInserted = 0;
let grandFailed = 0;
for (const t of ordered) {
  const cols = await commonCols(t);
  const pk = (await pkCols(t)).filter(c => cols.includes(c));
  if (!pk.length) { console.log(`${t}: no usable PK, skipped`); continue; }
  const myRows = (await my.query(`SELECT ${cols.map(c => `\`${c}\``).join(',')} FROM \`${t}\``))[0];
  const pgRows = (await pgc.query(`SELECT ${pk.map(c => `"${c}"`).join(',')} FROM "${t}"`)).rows;
  const key = r => pk.map(c => norm(r[c])).join('\u0001');
  const pgKeys = new Set(pgRows.map(key));
  const seen = new Set();
  let missing = [];
  for (const r of myRows) { const k = key(r); if (!pgKeys.has(k) && !seen.has(k)) { seen.add(k); missing.push(r); } }

  const extra = (await hasHospitalId(t)) ? { hospital_id: DEFAULT_HOSPITAL_ID } : {};
  console.log(`\n${t}: missing=${missing.length}${APPLY ? '' : ' (dry run)'}`);
  if (!APPLY || !missing.length) continue;

  let remaining = missing;
  for (let pass = 1; pass <= 5 && remaining.length; pass++) {
    const { inserted, failed } = await insertRows(t, cols, remaining, extra);
    grandInserted += inserted;
    if (!failed.length) { remaining = []; break; }
    console.log(`  pass ${pass}: inserted=${inserted} failed=${failed.length}`);
    if (pass === 5 || inserted === 0) {
      // Show distinct errors on final pass.
      const seenErr = new Set();
      for (const f of failed) { if (!seenErr.has(f.error)) { seenErr.add(f.error); console.log('   !', f.error); } }
      grandFailed += failed.length;
      remaining = [];
      break;
    }
    // Retry failed rows next pass (parents may now exist).
    remaining = failed.map(f => f.row);
    // Re-check what actually exists to avoid retrying already-inserted rows.
    const nowKeys = new Set((await pgc.query(`SELECT ${pk.map(c => `"${c}"`).join(',')} FROM "${t}"`)).rows.map(key));
    remaining = remaining.filter(r => !nowKeys.has(key(r)));
  }
  // Fix sequences for auto-increment PKs.
  if (pk.length === 1) {
    const seq = (await pgc.query(`SELECT pg_get_serial_sequence($1,$2) AS s`, [t, pk[0]])).rows[0]?.s;
    if (seq) await pgc.query(`SELECT setval($1, COALESCE((SELECT MAX("${pk[0]}") FROM "${t}"), 0) + 1, false)`, [seq]);
  }
}
console.log(`\nTotal inserted: ${grandInserted}${grandFailed ? ` | failed: ${grandFailed}` : ''}`);
await my.end(); await pgc.end();
