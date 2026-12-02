/**
 * Read-only: find rows present in MySQL (by primary key) but absent in PG,
 * for every common table, regardless of total row counts.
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
const DB = process.env.MYSQL_DATABASE || 'db_flinalords';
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

const myTables = (await my.query(`SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME`, [DB]))[0].map(r => r.t);
const pgTables = (await pgc.query(`SELECT table_name t FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`)).rows.map(r => r.t);
const pgSet = new Set(pgTables);
const common = myTables.filter(t => pgSet.has(t));

async function myPk(t) {
  return (await my.query(`SELECT k.COLUMN_NAME c FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.TABLE_CONSTRAINTS c2 ON c2.TABLE_NAME=k.TABLE_NAME AND c2.TABLE_SCHEMA=k.TABLE_SCHEMA AND c2.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND c2.CONSTRAINT_TYPE='PRIMARY KEY' WHERE k.TABLE_SCHEMA=? AND k.TABLE_NAME=? ORDER BY k.ORDINAL_POSITION`, [DB, t]))[0].map(r => r.c);
}
async function pgPk(t) {
  return (await pgc.query(`SELECT a.attname c, array_position(i.indkey,a.attnum) pos FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid JOIN pg_namespace n ON n.nspname='public' AND n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=ANY(i.indkey) WHERE i.indisprimary AND c.relname=$1 ORDER BY pos`, [t])).rows.map(r => r.c);
}
async function commonCols(t) {
  const pgCols = new Set((await pgc.query(`SELECT column_name c FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [t])).rows.map(r => r.c));
  return (await my.query(`SELECT COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=?`, [DB, t]))[0].map(r => r.c).filter(c => pgCols.has(c));
}

const res = [];
for (const t of common) {
  try {
    const mpk = await myPk(t);
    if (!mpk.length) continue;
    const cols = await commonCols(t);
    if (!mpk.every(c => cols.includes(c))) continue;
    const myRows = (await my.query(`SELECT ${mpk.map(c => `\`${c}\``).join(',')} FROM \`${t}\``))[0];
    const pgRows = (await pgc.query(`SELECT ${mpk.map(c => `"${c}"`).join(',')} FROM "${t}"`)).rows;
    const norm = v => (v === null || v === undefined || v === '' || v === '0000-00-00' || String(v).startsWith('0000-00-00') ? '\u0000' : String(v));
    const key = r => mpk.map(c => norm(r[c])).join('\u0001');
    const pgKeys = new Set(pgRows.map(key));
    const seen = new Set();
    let missing = 0;
    for (const r of myRows) { const k = key(r); if (!pgKeys.has(k) && !seen.has(k)) { seen.add(k); missing++; } }
    if (missing) res.push({ table: t, mysql: myRows.length, pg: pgRows.length, missing, pk: mpk.join(',') });
  } catch (e) {
    res.push({ table: t, error: e.message.split('\n')[0] });
  }
}
res.sort((a, b) => (b.missing || 0) - (a.missing || 0));
const file = path.join(ROOT, 'scripts', 'missing-pk.json');
fs.writeFileSync(file, JSON.stringify({ generatedAt: new Date().toISOString(), results: res }, null, 2));
console.log('Tables with missing PKs:', res.filter(r => r.missing).length, '| total missing rows:', res.reduce((s, r) => s + (r.missing || 0), 0));
for (const r of res) {
  if (r.error) console.log(r.table.padEnd(50), 'ERR', r.error);
  else console.log(r.table.padEnd(50), `mysql=${r.mysql} pg=${r.pg} missing=${r.missing} pk=[${r.pk}]`);
}
await my.end(); await pgc.end();
