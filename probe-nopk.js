const fs = require('fs')
const { Client } = require('pg')
const env = fs.readFileSync('.env', 'utf8')
const LOCAL_URL = env.match(/^DATABASE_URL="([^"]+)"/m)[1]
const REMOTE_URL = process.env.PRISMA_DATABASE_URL

;(async () => {
  const local = new Client({ connectionString: LOCAL_URL })
  const remote = new Client({ connectionString: REMOTE_URL, connectionTimeoutMillis: 20000 })
  await local.connect()
  await remote.connect()

  const tables = await local.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`
  )
  const remoteTables = new Set(
    (await remote.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema='public' AND table_type='BASE TABLE'`
    )).rows.map((r) => r.table_name)
  )

  const noPk = []
  for (const { table_name: t } of tables.rows) {
    if (!remoteTables.has(t)) continue
    const pk = await local.query(
      `SELECT a.attname AS col FROM pg_index i
       JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=ANY(i.indkey)
       WHERE i.indrelid=$1::regclass AND i.indisprimary`,
      [`public."${t}"`]
    )
    if (pk.rows.length > 0) continue
    const l = await local.query(`SELECT COUNT(*)::bigint n FROM "${t}"`)
    const r = await remote.query(`SELECT COUNT(*)::bigint n FROM "${t}"`)
    const delta = Number(l.rows[0].n) - Number(r.rows[0].n)
    if (delta > 0) noPk.push({ table: t, local: Number(l.rows[0].n), remote: Number(r.rows[0].n), delta })
  }
  noPk.sort((a, b) => b.delta - a.delta)
  console.log('NO-PK tables with local extra rows:', noPk.length, '| extra total:', noPk.reduce((s, x) => s + x.delta, 0))
  for (const x of noPk.slice(0, 30)) console.log(`  ${x.table}: local ${x.local} remote ${x.remote} (+${x.delta})`)

  const withPkCount = await (async () => {
    let n = 0
    for (const { table_name: t } of tables.rows) {
      if (!remoteTables.has(t)) continue
      const pk = await local.query(
        `SELECT 1 FROM pg_index i WHERE i.indrelid=$1::regclass AND i.indisprimary LIMIT 1`,
        [`public."${t}"`]
      )
      if (pk.rows.length) n += 1
    }
    return n
  })()
  console.log('\nCommon tables with a primary key:', withPkCount)

  await local.end()
  await remote.end()
})().catch((e) => {
  console.error('ERR:', e.message)
  process.exit(1)
})
