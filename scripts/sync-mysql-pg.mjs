/**
 * Sync MISSING rows from legacy MySQL/MariaDB (db_flinalords) into PostgreSQL
 * (db_flinalords_new). Append-only: never updates or deletes existing PG rows.
 *
 * Matching strategy per table:
 *   - 'pk'  : MySQL primary key columns exist in PG -> insert rows whose PK is
 *             absent for the TARGET TENANT (ON CONFLICT DO NOTHING).
 *   - 'row' : no usable key -> multiset comparison of ALL common columns, with
 *             both sides cast to canonical text (zero-dates / empty strings
 *             normalised to NULL). Inserts only rows whose full content is not
 *             already present for the target tenant.
 *
 * Tenancy: for tables with a hospital_id column, both the "already present"
 * check and the inserted rows are scoped to the target hospital, so rows owned
 * by another tenant can never suppress or collide with the import. Tables are
 * processed parent-before-child to satisfy foreign keys.
 *
 * Usage:
 *   node scripts/sync-mysql-pg.mjs                  # analyze (dry run, default)
 *   node scripts/sync-mysql-pg.mjs --apply          # write
 *   node scripts/sync-mysql-pg.mjs --apply --table=a,b
 *   node scripts/sync-mysql-pg.mjs --apply --hospital=LORDS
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
const tableArg = process.argv.find((a) => a.startsWith('--table='));
const only = tableArg ? new Set(tableArg.slice('--table='.length).split(',')) : null;
const PROGRESS_FILE = path.join(ROOT, 'scripts', '.sync-progress.json');
const done = new Set();
if (APPLY && fs.existsSync(PROGRESS_FILE) && !process.argv.includes('--force')) {
  for (const t of JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf8')).done || []) done.add(t);
}

const MYSQL = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'db_flinalords',
  dateStrings: true,
};

const ZERO_DATES = new Set(['0000-00-00 00:00:00', '0000-00-00', '0000-00-00 00:00:00.000000']);
const NULLCELL = '\u0000';
/** For DB writes: legacy zero-dates become NULL. */
const toWrite = (v) => (typeof v === 'string' && ZERO_DATES.has(v) ? null : v);
/** For comparison: zero-dates, empty strings and NULL are all equivalent. */
const toCmp = (v) => (v === null || v === undefined || v === '' || (typeof v === 'string' && ZERO_DATES.has(v)) ? NULLCELL : String(v));

const my = await mysql.createConnection(MYSQL);
const pgc = new pg.Client({ connectionString: process.env.DATABASE_URL });
await pgc.connect();

async function commonColumns(t) {
  const pgCols = (
    await pgc.query(
      `SELECT column_name c FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`,
      [t],
    )
  ).rows.map((r) => r.c);
  const myCols = (
    await my.query(
      `SELECT COLUMN_NAME c, DATA_TYPE dt FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA=? AND TABLE_NAME=? ORDER BY ORDINAL_POSITION`,
      [MYSQL.database, t],
    )
  )[0];
  // Binary columns (doctor photos, signatures, logos…) cannot be CAST to CHAR
  // and would abort the whole row with "invalid byte sequence for UTF8".
  // They are intentionally not copied; text URLs / status flags are.
  const binaryTypes = new Set(['blob', 'longblob', 'mediumblob', 'tinyblob', 'binary', 'varbinary', 'geometry'])
  const pset = new Set(pgCols);
  return myCols.filter((r) => pset.has(r.c) && !binaryTypes.has(String(r.dt).toLowerCase())).map((r) => r.c);
}

async function pkColumns(t) {  const rows = (
    await my.query(
      `SELECT k.COLUMN_NAME c
         FROM information_schema.KEY_COLUMN_USAGE k
         JOIN information_schema.TABLE_CONSTRAINTS c
           ON c.TABLE_NAME=k.TABLE_NAME AND c.TABLE_SCHEMA=k.TABLE_SCHEMA
          AND c.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND c.CONSTRAINT_TYPE='PRIMARY KEY'
        WHERE k.TABLE_SCHEMA=? AND k.TABLE_NAME=? ORDER BY k.ORDINAL_POSITION`,
      [MYSQL.database, t],
    )
  )[0];
  return rows.map((r) => r.c);
}

async function fetchText(t, cols) {
  const myCols = cols.map((c) => `CAST(\`${c}\` AS CHAR) AS \`${c}\``).join(',');
  const [myRows] = await my.query(`SELECT ${myCols} FROM \`${t}\``);
  const pgCols = cols.map((c) => `"${c}"::text AS "${c}"`).join(',');
  const scoped = await hasHospitalId(t);
  const pgRows = (
    await pgc.query(
      `SELECT ${pgCols} FROM "${t}"${scoped ? ' WHERE hospital_id = $1' : ''}`,
      scoped ? [TARGET_HOSPITAL_ID] : [],
    )
  ).rows;
  return { myRows, pgRows };
}

async function insertRows(t, cols, rows, extra = {}) {
  if (!rows.length) return { inserted: 0, failed: 0 };
  const allCols = [...cols, ...Object.keys(extra)];
  const valOf = (r, c) => (c in extra ? extra[c] : r[c]);
  let inserted = 0, failed = 0;
  const perBatch = Math.max(1, Math.floor(2000 / allCols.length));
  const colList = allCols.map((c) => `"${c}"`).join(',');
  for (let i = 0; i < rows.length; i += perBatch) {
    const slice = rows.slice(i, i + perBatch);
    const params = [];
    const tuples = slice.map((r, ri) => `(${allCols.map((_, ci) => `$${ri * allCols.length + ci + 1}`).join(',')})`);
    for (const r of slice) for (const c of allCols) params.push(toWrite(valOf(r, c)));
    try {
      const res = await pgc.query(`INSERT INTO "${t}" (${colList}) VALUES ${tuples.join(',')} ON CONFLICT DO NOTHING`, params);
      inserted += res.rowCount ?? 0;
    } catch {
      for (const r of slice) {
        try {
          const single = `INSERT INTO "${t}" (${colList}) VALUES (${allCols.map((_, ci) => `$${ci + 1}`).join(',')}) ON CONFLICT DO NOTHING`;
          const res = await pgc.query(single, allCols.map((c) => toWrite(valOf(r, c))));
          inserted += res.rowCount ?? 0;
        } catch (e) {
          failed++;
          if (failed <= 5) console.log(`   ! ${t}: ${e.message.split('\n')[0]}`);
        }
      }
    }
  }
  return { inserted, failed };
}

async function fixSequence(t, pkCol) {
  const seq = (await pgc.query(`SELECT pg_get_serial_sequence($1,$2) AS s`, [t, pkCol])).rows[0].s;
  if (!seq) return;
  await pgc.query(`SELECT setval($1, COALESCE((SELECT MAX("${pkCol}") FROM "${t}"), 0) + 1, false)`, [seq]);
}

const hospArg = process.argv.find((a) => a.startsWith('--hospital='));
const TARGET_CODE = (hospArg ? hospArg.slice('--hospital='.length) : process.env.TARGET_HOSPITAL_CODE || 'LORDS').toUpperCase();
const targetRow = (
  await pgc.query('SELECT hospital_id, hospital_name FROM hospital WHERE upper(hospital_code) = $1', [TARGET_CODE])
).rows[0];
if (!targetRow) throw new Error(`Hospital with code ${TARGET_CODE} not found`);
const TARGET_HOSPITAL_ID = targetRow.hospital_id;
console.log(`Target tenant: ${targetRow.hospital_name} (${TARGET_CODE}) hospital_id=${TARGET_HOSPITAL_ID}`);

const hospColCache = new Map();
async function hasHospitalId(t) {
  if (!hospColCache.has(t)) {
    const { rows } = await pgc.query(
      `SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name='hospital_id'`,
      [t],
    );
    hospColCache.set(t, rows.length > 0);
  }
  return hospColCache.get(t);
}

// Live target discovery: a table is targeted when the source (MySQL) has more
// rows than the *target tenant* in PG. Using the stale compare JSON here would
// skip tables whose row counts happen to match because another tenant owns rows.
const myTables = (
  await my.query(
    `SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME`,
    [MYSQL.database],
  )
)[0].map((r) => r.t);
const pgTables = new Set(
  (
    await pgc.query(
      `SELECT table_name t FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`,
    )
  ).rows.map((r) => r.t),
);
let targets = [];
for (const t of myTables) {
  if (!pgTables.has(t)) continue;
  const scoped = await hasHospitalId(t);
  const myCount = Number((await my.query(`SELECT COUNT(*) c FROM \`${t}\``))[0][0].c);
  const pgCount = Number(
    (
      await pgc.query(
        `SELECT COUNT(*)::int c FROM "${t}"${scoped ? ' WHERE hospital_id = $1' : ''}`,
        scoped ? [TARGET_HOSPITAL_ID] : [],
      )
    ).rows[0].c,
  );
  if (myCount > pgCount) targets.push({ table: t });
}
if (only) targets = targets.filter((r) => only.has(r.table));

// Insert parents before children so tenant FK constraints never fire early.
const fkRows = (
  await pgc.query(`
    select tc.table_name as child, ccu.table_name as parent
    from information_schema.table_constraints tc
    join information_schema.constraint_column_usage ccu
      on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
    join information_schema.referential_constraints rc
      on rc.constraint_name = tc.constraint_name and rc.constraint_schema = tc.table_schema
    where tc.constraint_type='FOREIGN KEY' and tc.table_schema='public'
  `)
).rows;
const targetSet = new Set(targets.map((t) => t.table));
const parentEdges = fkRows.filter((f) => f.child !== f.parent && targetSet.has(f.child) && targetSet.has(f.parent));
const ordered = [];
const seen = new Map();
const visitTable = (t) => {
  if (seen.get(t) === 2 || seen.get(t) === 1) return;
  seen.set(t, 1);
  for (const e of parentEdges) if (e.child === t) visitTable(e.parent);
  seen.set(t, 2);
  ordered.push(t);
};
for (const t of targets) visitTable(t.table);
const pos = new Map(ordered.map((t, i) => [t, i]));
targets.sort((a, b) => (pos.get(a.table) ?? 0) - (pos.get(b.table) ?? 0));

console.log(`Mode: ${APPLY ? 'APPLY' : 'ANALYZE (dry run)'}`);
console.log(`Target tables: ${targets.length}\n`);

let grand = 0;
for (const { table: t } of targets) {
  const cols = await commonColumns(t);
  const pk = await pkColumns(t).catch(() => []);
  const usePk = pk.length > 0 && pk.every((c) => cols.includes(c));

  let missing = [];
  if (usePk) {
    const myCols = cols.map((c) => `\`${c}\``).join(',');
    const [myRows] = await my.query(`SELECT ${myCols} FROM \`${t}\``);
    const scoped = await hasHospitalId(t);
    const pgKeys = new Set(
      (
        await pgc.query(
          `SELECT ${pk.map((c) => `"${c}"`).join(',')} FROM "${t}"${scoped ? ' WHERE hospital_id = $1' : ''}`,
          scoped ? [TARGET_HOSPITAL_ID] : [],
        )
      ).rows.map((r) => pk.map((c) => toCmp(r[c])).join('\u0001')),
    );
    const seen = new Set();
    for (const r of myRows) {
      const k = pk.map((c) => toCmp(r[c])).join('\u0001');
      if (pgKeys.has(k) || seen.has(k)) continue;
      seen.add(k);
      missing.push(r);
    }
  } else {
    const { myRows, pgRows } = await fetchText(t, cols);
    const pgBag = new Map();
    for (const r of pgRows) {
      const k = cols.map((c) => toCmp(r[c])).join('\u0001');
      pgBag.set(k, (pgBag.get(k) || 0) + 1);
    }
    const used = new Map();
    for (const r of myRows) {
      const k = cols.map((c) => toCmp(r[c])).join('\u0001');
      const have = pgBag.get(k) || 0;
      const u = used.get(k) || 0;
      if (u < have) used.set(k, u + 1);
      else missing.push(r);
    }
  }

  grand += missing.length;
  if (APPLY && missing.length) {
    if (done.has(t)) {
      console.log(`${t.padEnd(46)} skipped (already synced)`);
      continue;
    }
    const extra = (await hasHospitalId(t)) ? { hospital_id: TARGET_HOSPITAL_ID } : {};
    const { inserted, failed } = await insertRows(t, cols, missing, extra);
    if (usePk && pk.length === 1) await fixSequence(t, pk[0]);
    done.add(t);
    fs.writeFileSync(PROGRESS_FILE, JSON.stringify({ done: [...done] }, null, 2));
    console.log(`${t.padEnd(46)} strategy=${(usePk ? 'pk' : 'row').padEnd(3)} missing=${String(missing.length).padStart(7)} inserted=${inserted}${failed ? ` failed=${failed}` : ''}`);
    continue;
  }
  console.log(`${t.padEnd(46)} strategy=${usePk ? 'pk ' : 'row'} missing=${String(missing.length).padStart(7)}`);
}

console.log(`\nTotal missing rows across ${targets.length} tables: ${grand}`);
await my.end();
await pgc.end();
