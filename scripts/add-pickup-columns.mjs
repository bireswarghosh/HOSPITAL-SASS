/** Add the legacy pickup columns that are missing from the PostgreSQL mirror. */
import fs from 'node:fs'
import path from 'node:path'
import mysql from 'mysql2/promise'
import pg from 'pg'

const ROOT = path.resolve(import.meta.dirname, '..')
for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i)
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

const TABLE = 'appointment_booking_app_ambulance_pickup'
const my = await mysql.createConnection({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'db_flinalords',
})
const pc = new pg.Client({ connectionString: process.env.DATABASE_URL })
await pc.connect()

function mapType(ct) {
  const t = ct.toLowerCase()
  if (t.startsWith('tinyint') || t.startsWith('smallint')) return 'smallint'
  if (t.startsWith('int')) return 'integer'
  if (t.startsWith('decimal')) return ct.replace(/^decimal/i, 'numeric')
  if (t.startsWith('datetime') || t.startsWith('timestamp')) return 'timestamp(0)'
  if (t.startsWith('date')) return 'date'
  if (t.startsWith('time')) return 'time(0)'
  if (t.startsWith('varchar') || t.startsWith('char')) return ct
  if (t.startsWith('enum')) return 'varchar(50)'
  return 'text'
}

const [myCols] = await my.query(
  `SELECT COLUMN_NAME c, COLUMN_TYPE ct FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=? AND TABLE_NAME=? ORDER BY ORDINAL_POSITION`,
  [process.env.MYSQL_DATABASE || 'db_flinalords', TABLE]
)
const pgCols = new Set(
  (
    await pc.query(
      `SELECT column_name c FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`,
      [TABLE]
    )
  ).rows.map((r) => r.c)
)

for (const col of myCols) {
  if (pgCols.has(col.c)) continue
  await pc.query(`ALTER TABLE "${TABLE}" ADD COLUMN IF NOT EXISTS "${col.c}" ${mapType(col.ct)}`)
  console.log(`added ${col.c}`)
}

await my.end()
await pc.end()
