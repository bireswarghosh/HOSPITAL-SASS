import { PrismaClient } from '@prisma/client';
import mysql from 'mysql2/promise';

const p = new PrismaClient();
const q = (s, ...a) => p.$queryRawUnsafe(s, ...a);
const my = await mysql.createConnection({ host: '127.0.0.1', user: 'root', password: '', database: 'db_flinalords' });

const myTables = (
  await my.query(`select TABLE_NAME t from information_schema.TABLES where TABLE_SCHEMA='db_flinalords' and TABLE_TYPE='BASE TABLE' order by 1`)
)[0].map((r) => r.t);
const pgTables = new Set(
  (await q(`select table_name t from information_schema.tables where table_schema='public' and table_type='BASE TABLE'`)).map((r) => r.t)
);
const hasHosp = new Set(
  (await q(`select table_name t from information_schema.columns where table_schema='public' and column_name='hospital_id'`)).map((r) => r.t)
);

const missingInPg = myTables.filter((t) => !pgTables.has(t));
console.log(`MySQL tables: ${myTables.length} | present in PG: ${myTables.length - missingInPg.length} | MISSING in PG: ${missingInPg.length}`);
if (missingInPg.length) {
  for (const t of missingInPg) {
    const c = Number((await my.query(`select count(*) c from \`${t}\``))[0][0].c);
    console.log(`  ${t}: ${c} rows NOT imported`);
  }
}

const diffs = [];
let exact = 0;
let myTotal = 0;
let pgTotal = 0;
for (const t of myTables) {
  if (!pgTables.has(t)) continue;
  const mc = Number((await my.query(`select count(*) c from \`${t}\``))[0][0].c);
  const scoped = hasHosp.has(t);
  const pc = Number(
    (await q(`select count(*)::int c from public."${t}"${scoped ? ' where hospital_id=2' : ''}`))[0].c
  );
  myTotal += mc;
  pgTotal += pc;
  if (mc === pc) exact++;
  else diffs.push({ table: t, mysql: mc, pg: pc, diff: mc - pc, tenantScoped: scoped });
}
console.log(`\nRows in MySQL tables: ${myTotal.toLocaleString()} | same rows in PG (LORDS scope): ${pgTotal.toLocaleString()}`);
console.log(`Tables exact: ${exact} | differing: ${diffs.length}`);
if (diffs.length) console.table(diffs.sort((a, b) => b.diff - a.diff));
await my.end();
await p.$disconnect();
