/**
 * Read-only verification after a sync: compares local vs remote row counts for
 * every common table and flags any table where local is still ahead (rows the
 * sync could not place) plus any table where remote is unexpectedly behind.
 */
const fs = require('fs')
const { Client } = require('pg')

const env = fs.readFileSync('.env', 'utf8')
const LOCAL_URL = env.match(/^DATABASE_URL="([^"]+)"/m)[1]
const REMOTE_URL = process.env.PRISMA_DATABASE_URL
if (!REMOTE_URL) {
  console.error('Set PRISMA_DATABASE_URL first.')
  process.exit(1)
}

;(async () => {
  const l = new Client({ connectionString: LOCAL_URL })
  const r = new Client({ connectionString: REMOTE_URL, connectionTimeoutMillis: 20000 })
  await l.connect()
  await r.connect()

  const tables = (
    await l.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`
    )
  ).rows.map((x) => x.table_name)
  const remoteTables = new Set(
    (
      await r.query(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema='public' AND table_type='BASE TABLE'`
      )
    ).rows.map((x) => x.table_name)
  )

  let behind = 0
  for (const t of tables) {
    if (!remoteTables.has(t)) continue
    const lc = Number((await l.query(`SELECT COUNT(*)::bigint n FROM "${t}"`)).rows[0].n)
    const rc = Number((await r.query(`SELECT COUNT(*)::bigint n FROM "${t}"`)).rows[0].n)
    if (lc > rc) {
      behind += 1
      console.log(`BEHIND ${t.padEnd(44)} local ${lc} remote ${rc} (${lc - rc} missing)`)
    }
  }
  console.log(`\ntables still behind: ${behind}`)
  await l.end()
  await r.end()
})().catch((e) => {
  console.error('ERR:', e.message)
  process.exit(1)
})
