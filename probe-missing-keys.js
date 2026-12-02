const fs = require('fs')
const { Client } = require('pg')
const env = fs.readFileSync('.env', 'utf8')
const LOCAL_URL = env.match(/^DATABASE_URL="([^"]+)"/m)[1]
const REMOTE_URL = process.env.PRISMA_DATABASE_URL

const TABLES = {
  case01: 'CaseId',
  moneyreceipt01: 'ReceiptId',
  admition: 'AdmitionId',
  patientregistration: 'RegistrationId',
  case_bill_dtl: null,
  casedtl01: null,
  testproval: null,
  finalbillalldtl: null,
  finalbilldtl: null,
  admitionotherscharg: null,
}

;(async () => {
  const local = new Client({ connectionString: LOCAL_URL })
  const remote = new Client({ connectionString: REMOTE_URL, connectionTimeoutMillis: 20000 })
  await local.connect()
  await remote.connect()

  for (const [table, hint] of Object.entries(TABLES)) {
    const pkRes = await remote.query(
      `SELECT a.attname AS col FROM pg_index i
       JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=ANY(i.indkey)
       WHERE i.indrelid=$1::regclass AND i.indisprimary`,
      [`public."${table}"`]
    )
    const pk = pkRes.rows.map((r) => r.col)
    if (pk.length !== 1) {
      console.log(`${table}: pk=${pk.length ? pk.join('+') : 'none'} - cannot key-match, skipping analysis`)
      continue
    }
    const col = pk[0]
    const l = await local.query(`SELECT COUNT(*)::bigint n FROM "${table}"`)
    const r = await remote.query(`SELECT COUNT(*)::bigint n FROM "${table}"`)
    // Count local keys that are not present remotely (single query via temp values)
    const localKeys = await local.query(`SELECT "${col}" AS k FROM "${table}"`)
    const keys = localKeys.rows.map((x) => x.k)
    let missing = 0
    const CH = 5000
    for (let i = 0; i < keys.length; i += CH) {
      const chunk = keys.slice(i, i + CH)
      const res = await remote.query(
        `SELECT COUNT(*)::int n FROM "${table}" WHERE "${col}" = ANY($1::text[])`,
        [chunk.map(String)]
      )
      missing += chunk.length - Number(res.rows[0].n)
    }
    console.log(
      `${table} (${col}): local ${Number(l.rows[0].n).toLocaleString()} · remote ${Number(r.rows[0].n).toLocaleString()} · local-only keys ${missing.toLocaleString()}`
    )
  }

  await local.end()
  await remote.end()
})().catch((e) => {
  console.error('ERR:', e.message)
  process.exit(1)
})
