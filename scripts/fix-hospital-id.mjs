/**
 * One-off: give imported rows the default hospital_id (they were inserted with
 * NULL in the first pass). Existing legacy rows already use hospital_id=2.
 */
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const ROOT = path.resolve(import.meta.dirname, '..');
for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const DEFAULT_HOSPITAL_ID = Number((await c.query('SELECT MIN(hospital_id) AS id FROM hospital')).rows[0].id);
const cmp = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'compare-mysql-pg.json'), 'utf8'));
const targets = cmp.results.filter((r) => r.mysql > r.pg).map((r) => r.table);

console.log(`Default hospital_id = ${DEFAULT_HOSPITAL_ID}\n`);
let total = 0;
for (const t of targets) {
  const has = (await c.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name='hospital_id'`,
    [t],
  )).rowCount;
  if (!has) continue;
  const res = await c.query(`UPDATE "${t}" SET hospital_id = $1 WHERE hospital_id IS NULL`, [DEFAULT_HOSPITAL_ID]);
  if (res.rowCount) {
    console.log(`${t.padEnd(46)} updated ${res.rowCount}`);
    total += res.rowCount;
  }
}
console.log(`\nTotal rows given hospital_id=${DEFAULT_HOSPITAL_ID}: ${total}`);
await c.end();
