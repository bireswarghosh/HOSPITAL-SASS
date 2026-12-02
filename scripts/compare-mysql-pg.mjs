/**
 * Read-only comparison between the legacy MySQL DB (db_flinalords) and the new
 * PostgreSQL DB (db_flinalords_new). Reports, per common table:
 *   - exact row counts on both sides
 *   - the primary key used for matching
 * Nothing is written. Run: node scripts/compare-mysql-pg.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import pg from 'pg';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadEnv() {
  const txt = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
  for (const line of txt.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
loadEnv();

const MYSQL = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'db_flinalords',
};
const ISA = 'information_schema';

const my = await mysql.createConnection(MYSQL);
const pgc = new pg.Client({ connectionString: process.env.DATABASE_URL });
await pgc.connect();

// --- table lists -----------------------------------------------------------
const myTables = (
  await my.query(
    `SELECT TABLE_NAME t FROM ${ISA}.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME`,
    [MYSQL.database],
  )
)[0].map((r) => r.t);
const pgTables = (
  await pgc.query(
    `SELECT table_name t FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`,
  )
).rows.map((r) => r.t);
const pgSet = new Set(pgTables);
const mySet = new Set(myTables);
const common = myTables.filter((t) => pgSet.has(t));
const mysqlOnly = myTables.filter((t) => !pgSet.has(t));
const pgOnly = pgTables.filter((t) => !mySet.has(t));

// --- primary keys (ordered) ------------------------------------------------
function addPk(map, table, col, pos) {
  let arr = map.get(table);
  if (!arr) map.set(table, (arr = []));
  arr.push({ col, pos: Number(pos) });
}
const myPk = new Map();
for (const r of (
  await my.query(
    `SELECT k.TABLE_NAME, k.COLUMN_NAME, k.ORDINAL_POSITION
       FROM ${ISA}.KEY_COLUMN_USAGE k
       JOIN ${ISA}.TABLE_CONSTRAINTS c
         ON c.TABLE_NAME=k.TABLE_NAME AND c.TABLE_SCHEMA=k.TABLE_SCHEMA
        AND c.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND c.CONSTRAINT_TYPE='PRIMARY KEY'
      WHERE k.TABLE_SCHEMA=?
      ORDER BY k.TABLE_NAME, k.ORDINAL_POSITION`,
    [MYSQL.database],
  )
)[0]) addPk(myPk, r.TABLE_NAME, r.COLUMN_NAME, r.ORDINAL_POSITION);

const pgPk = new Map();
for (const r of (
  await pgc.query(
    `SELECT c.relname AS table_name, a.attname AS col, array_position(i.indkey, a.attnum) AS pos
       FROM pg_index i
       JOIN pg_class c ON c.oid=i.indrelid
       JOIN pg_namespace n ON n.nspname='public' AND n.oid=c.relnamespace
       JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=ANY(i.indkey)
      WHERE i.indisprimary`,
  )
).rows) addPk(pgPk, r.table_name, r.col, r.pos);

const pkOf = (map, t) => (map.get(t) || []).sort((a, b) => a.pos - b.pos).map((x) => x.col);

// --- exact counts ----------------------------------------------------------
const results = [];
for (const t of common) {
  let mysqlCount, mysqlErr = null, pgCount, pgErr = null;
  try {
    mysqlCount = Number((await my.query(`SELECT COUNT(*) c FROM \`${t}\``))[0][0].c);
  } catch (e) {
    mysqlErr = e.message;
  }
  try {
    pgCount = Number((await pgc.query(`SELECT COUNT(*) c FROM "${t}"`)).rows[0].c);
  } catch (e) {
    pgErr = e.message;
  }
  results.push({ table: t, mysql: mysqlCount, pg: pgCount, mysqlErr, pgErr, mysqlPk: pkOf(myPk, t), pgPk: pkOf(pgPk, t) });
}

results.sort((a, b) => (b.mysql ?? 0) - (b.pg ?? 0) - ((a.mysql ?? 0) - (a.pg ?? 0)));

const file = path.join(ROOT, 'scripts', 'compare-mysql-pg.json');
fs.writeFileSync(file, JSON.stringify({ generatedAt: new Date().toISOString(), mysqlOnly, pgOnly, results }, null, 2));

console.log(`MySQL tables: ${myTables.length} | PG tables: ${pgTables.length} | common: ${common.length}`);
console.log(`MySQL-only (${mysqlOnly.length}): ${mysqlOnly.join(', ')}`);
console.log('PG-only:', pgOnly.join(', '));
console.log('\nWrote', file, '\n');
console.log('table / mysql / pg / (mysql-pg) / pk');
for (const r of results) {
  const d = r.mysqlErr || r.pgErr ? 'ERR' : r.mysql - r.pg;
  if (d === 0) continue;
  console.log(
    `${String(r.table).padEnd(46)} ${String(r.mysql ?? 'ERR').padStart(9)} ${String(r.pg ?? 'ERR').padStart(9)} ${String(d).padStart(8)}  [${r.mysqlPk.join(',')}]`,
  );
}
const missingTotal = results.filter((r) => (r.mysql ?? 0) > (r.pg ?? 0)).length;
console.log(`\nTables where MySQL has MORE rows than PG: ${results.filter((r) => r.mysql > r.pg).length}`);
console.log(`Tables where PG has MORE rows than MySQL: ${results.filter((r) => r.pg > r.mysql).length}`);

await my.end();
await pgc.end();
