/**
 * Compare legacy MySQL rows against the LORDS tenant in PostgreSQL and report
 * any table where the import is incomplete. Read-only.
 */
import { PrismaClient } from '@prisma/client';
import mysql from 'mysql2/promise';

const CODE = (process.argv[2] || 'LORDS').toUpperCase();
const p = new PrismaClient();
const q = (s, ...a) => p.$queryRawUnsafe(s, ...a);
const my = await mysql.createConnection({ host: '127.0.0.1', user: 'root', password: '', database: 'db_flinalords' });

const hid = (await q('select hospital_id from hospital where upper(hospital_code)=$1', CODE))[0].hospital_id;

const myTables = (
  await my.query(`select TABLE_NAME t from information_schema.TABLES where TABLE_SCHEMA='db_flinalords' and TABLE_TYPE='BASE TABLE'`)
)[0].map((r) => r.t);
const pgTables = new Set(
  (await q(`select table_name t from information_schema.tables where table_schema='public' and table_type='BASE TABLE'`)).map((r) => r.t)
);
const hasHosp = new Set(
  (await q(`select table_name t from information_schema.columns where table_schema='public' and column_name='hospital_id'`)).map((r) => r.t)
);

const short = [];
let ok = 0;
let srcTotal = 0;
let dstTotal = 0;
for (const t of myTables) {
  if (!pgTables.has(t)) continue;
  const mc = Number((await my.query(`select count(*) c from \`${t}\``))[0][0].c);
  const scoped = hasHosp.has(t);
  const pc = Number(
    (await q(`select count(*)::int c from public."${t}"${scoped ? ' where hospital_id=$1' : ''}`, ...(scoped ? [hid] : [])))[0].c
  );
  srcTotal += mc;
  dstTotal += pc;
  if (mc === pc) ok++;
  else short.push({ table: t, mysql: mc, pg: pc, diff: mc - pc });
}

short.sort((a, b) => b.diff - a.diff);
console.log(`Tables in both DBs: ${ok + short.length} | exact match: ${ok} | differing: ${short.length}`);
console.log(`Rows: MySQL=${srcTotal.toLocaleString()} PG(tenant)=${dstTotal.toLocaleString()}`);
if (short.length) console.table(short.slice(0, 60));

const naban = Number((await q('select count(*)::int n from hospital_user where hospital_id=14'))[0].n);
const nabanDoctors = await q('select "DoctorId","Doctor" from doctormaster where hospital_id=14 order by 1');
console.log(`\nNABAN sanity: hospital_user=${naban}, doctors=${JSON.stringify(nabanDoctors)}`);

await my.end();
await p.$disconnect();
