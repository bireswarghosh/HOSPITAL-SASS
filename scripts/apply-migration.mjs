// Applies a prisma/migrations/*/migration.sql to the configured database.
//
// This project cannot use `prisma migrate dev` or `prisma migrate deploy`:
// db_flinalords_new has 330 tables predating this repo and no
// _prisma_migrations table, so Prisma considers the whole schema unmanaged and
// would try to recreate everything. The existing migrations are therefore
// hand-applied, and this is the tool for doing that reproducibly.
//
// Two reasons it shells out to psql instead of using the Prisma client:
//   - `$executeRawUnsafe` sends a prepared statement, and PostgreSQL rejects
//     multiple commands in one prepared statement, so the `DO $$ ... $$` blocks
//     these migrations rely on fail.
//   - `RAISE NOTICE` output is the audit trail for a migration that touches live
//     patient data, and it only reaches stderr through psql.
//
// Runs in a single transaction (ON_ERROR_STOP + --single-transaction), so a
// migration either lands completely or not at all.
//
// Usage:
//   node --env-file=.env scripts/apply-migration.mjs prisma/migrations/0010_x/migration.sql
//
// A backup is a precondition, not a suggestion. See backups/.

import { readFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'

for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
  if (!m) continue
  let v = m[2].trim()
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
  if (process.env[m[1]] === undefined) process.env[m[1]] = v
}

const file = process.argv[2]
if (!file || !existsSync(file)) {
  console.error('usage: node --env-file=.env scripts/apply-migration.mjs <migration.sql>')
  process.exit(1)
}

const u = new URL(process.env.DATABASE_URL)
const db = u.pathname.replace(/^\//, '')

// Prefer the psql that matches the server major version, since a 14 client
// cannot read a 18 server's catalogs.
const PSQL_CANDIDATES = [
  `C:\\Program Files\\PostgreSQL\\${u.searchParams.get('v') ?? ''}\\bin\\psql.exe`,
  'C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe',
  'C:\\Program Files\\PostgreSQL\\17\\bin\\psql.exe',
  'C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe',
  'psql',
].filter((p) => p && !p.includes('undefined'))

console.log(`applying ${path.relative('.', file)} to ${db} on ${u.hostname}`)

let result
for (const exe of PSQL_CANDIDATES) {
  result = spawnSync(
    exe,
    ['-h', u.hostname, '-p', u.port || '5432', '-U', decodeURIComponent(u.username), '-d', db,
     '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-f', file],
    { env: { ...process.env, PGPASSWORD: decodeURIComponent(u.password) }, encoding: 'utf8' }
  )
  // 2 = psql found but connection/credentials failed: try the next candidate
  // rather than reporting success on a "psql: not found" that also exits 2.
  if (result.error) continue
  break
}

if (result.error) {
  console.error(`could not run psql: ${result.error.message}`)
  process.exit(1)
}

process.stdout.write(result.stdout ?? '')
process.stderr.write(result.stderr ?? '')

if (result.status !== 0) {
  console.error(`\nmigration FAILED (psql exit ${result.status}); transaction rolled back`)
  process.exit(result.status ?? 1)
}
console.log('\nmigration applied')
