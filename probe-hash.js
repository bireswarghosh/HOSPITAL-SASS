const fs = require('fs')
const { Client } = require('pg')
const env = fs.readFileSync('.env', 'utf8')
const LOCAL_URL = env.match(/^DATABASE_URL="([^"]+)"/m)[1]
const REMOTE_URL = process.env.PRISMA_DATABASE_URL
const ident = (n) => `"${String(n).replace(/"/g, '""')}"`
;(async () => {
  const l = new Client({ connectionString: LOCAL_URL })
  const r = new Client({ connectionString: REMOTE_URL, connectionTimeoutMillis: 20000 })
  await l.connect(); await r.connect()
  const lc = (await l.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='admitionbed' AND is_generated <> 'ALWAYS' ORDER BY ordinal_position`)).rows.map(x=>x.column_name)
  const rc = new Set((await r.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='admitionbed' AND is_generated <> 'ALWAYS'`)).rows.map(x=>x.column_name))
  const cols = lc.filter(c=>rc.has(c))
  console.log('shared cols:', cols.join(', '))
  const hash = `md5(ROW(${cols.map((x) => `${ident(x)}::text`).join(', ')})::text)`
  try {
    const res = await r.query(`SELECT ${hash} AS h, COUNT(*)::int AS n FROM ${ident('admitionbed')} GROUP BY 1 LIMIT 3`)
    console.log('remote hash ok', res.rows.length)
  } catch (e) {
    console.log('remote hash ERR:', e.message)
  }
  try {
    const res = await l.query(`SELECT ${hash} AS __h, ${cols.map(ident).join(', ')} FROM ${ident('admitionbed')} LIMIT $1 OFFSET $2`, [10, 0])
    console.log('local page ok', res.rows.length)
  } catch (e) {
    console.log('local page ERR:', e.message)
  }
  await l.end(); await r.end()
})()
