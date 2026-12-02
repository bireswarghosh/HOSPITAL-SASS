import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import pg from 'pg';
const ROOT = path.resolve(import.meta.dirname, '..');
for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const my = await mysql.createConnection({ host: '127.0.0.1', port: 3306, user: 'root', password: '', database: 'db_flinalords' });
const pc = new pg.Client({ connectionString: process.env.DATABASE_URL });
await pc.connect();
const newTables = [
  'appointment_booking_app_ambulance_drivers',
  'appointment_booking_app_cloudinary_settings',
  'appointment_booking_app_nurses',
  'diagnostic_settings',
  'notifications',
  'whatsapp_calendar_events',
  'whatsapp_global_banner',
  'whatsapp_media_gallery',
];
console.log('Newly created tables:');
for (const t of newTables) {
  const [[m]] = await my.query(`SELECT COUNT(*) c FROM \`${t}\``);
  const p = (await pc.query(`SELECT COUNT(*) c FROM "${t}"`)).rows[0].c;
  console.log(`  ${t.padEnd(48)} mysql=${m.c} pg=${p} ${Number(m.c) === Number(p) ? 'OK' : 'DIFF'}`);
}
const pgTables = (await pc.query(`SELECT COUNT(*) c FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`)).rows[0].c;
console.log(`\nPostgreSQL base tables: ${pgTables}`);
await my.end();
await pc.end();
