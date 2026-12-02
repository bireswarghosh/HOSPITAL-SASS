/**
 * Local -> remote (Prisma Postgres) row sync.
 *
 *   node scripts/sync-to-prisma.js                     # dry run (default)
 *   node scripts/sync-to-prisma.js --apply             # write
 *   node scripts/sync-to-prisma.js --apply --tables=case01,moneyreceipt01
 *   node scripts/sync-to-prisma.js --apply --exclude=activity_log
 *
 * Duplicate protection
 * --------------------
 * 1. Tables WITH a primary key: rows are inserted with
 *    `INSERT ... ON CONFLICT (<pk>) DO NOTHING`. An existing remote row is never
 *    duplicated and never overwritten.
 * 2. Tables WITHOUT a primary key (testproval, finalbilldtl, ...): every row is
 *    hashed (md5 of the shared columns) on both sides and only the *surplus*
 *    copies are inserted, so identical rows already present remotely are not
 *    added again.
 * 3. Deletes never run. Remote-only rows are untouched.
 * 4. Columns are the intersection of local and remote, so schema drift cannot
 *    break the write; failures are reported per table and the run continues.
 * 5. After inserting into a serial-keyed table the sequence is advanced so
 *    future app inserts do not collide.
 */
const fs = require('fs')
const { Client } = require('pg')

const env = fs.readFileSync('.env', 'utf8')
const LOCAL_URL = env.match(/^DATABASE_URL="([^"]+)"/m)[1]
const REMOTE_URL = process.env.PRISMA_DATABASE_URL

if (!REMOTE_URL) {
  console.error('Set PRISMA_DATABASE_URL in the environment first.')
  process.exit(1)
}

const args = process.argv.slice(2)
const APPLY = args.includes('--apply')
const argValue = (name) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3).split(',').map((s) => s.trim()).filter(Boolean) : null
}
const onlyTables = argValue('tables')
const skipTables = new Set(argValue('exclude') ?? [])
const MAX_PARAMS = 30000
const PK_BATCH = 200
const HASH_BATCH = 500

const q = (client, sql, params) => client.query(sql, params)

async function tableList(client) {
  const r = await q(
    client,
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`
  )
  return r.rows.map((x) => x.table_name)
}

async function columns(client, table) {
  const r = await q(
    client,
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema='public' AND table_name=$1 AND is_generated <> 'ALWAYS'
     ORDER BY ordinal_position`,
    [table]
  )
  return r.rows.map((x) => x.column_name)
}

async function primaryKey(client, table) {
  const r = await q(
    client,
    `SELECT a.attname AS col,
            format_type(a.atttypid, a.atttypmod) AS type
     FROM pg_index i
     JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
     WHERE i.indrelid = $1::regclass AND i.indisprimary
     ORDER BY array_position(i.indkey, a.attnum)`,
    [`public."${table}"`]
  )
  return r.rows
}

const ident = (name) => `"${String(name).replace(/"/g, '""')}"`

/** A dropped TLS connection must never kill the run. */
function guard(client) {
  client.on('error', (e) => {
    console.warn(`[pg] connection error ignored: ${e.message}`)
  })
}

async function connect(url) {
  const client = new Client({
    connectionString: url,
    connectionTimeoutMillis: 30000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 5000,
    query_timeout: 300000,
    statement_timeout: 300000,
  })
  guard(client)
  await client.connect()
  return client
}

/** md5 of the shared columns, null-safe via ROW(...)::text. */
const hashExpr = (cols) => `md5(ROW(${cols.map((c) => `${ident(c)}::text`).join(', ')})::text)`

/**
 * Key-set sync for single-column primary keys.
 *
 * Rather than paging the whole local table and pushing every row at remote (the
 * loop that a dropped connection killed), this:
 *   1. reads the local primary keys,
 *   2. reads the remote primary keys in pages,
 *   3. fetches only the missing local rows and inserts them.
 * For a 517k-row table with 3.6k missing rows that is ~11 remote reads instead
 * of ~2,600 round trips.
 */
async function syncPkTable(local, remote, table, pkCols, cols) {
  const keyCol = pkCols[0].col

  if (pkCols.length === 1) {
    const localKeys = (await q(local, `SELECT ${ident(keyCol)} AS k FROM ${ident(table)}`)).rows.map(
      (r) => r.k
    )
    const remoteKeys = new Set()
    let last = null
    for (;;) {
      const page = last === null
        ? await q(
            remote,
            `SELECT ${ident(keyCol)} AS k FROM ${ident(table)} ORDER BY ${ident(keyCol)} LIMIT 50000`
          )
        : await q(
            remote,
            `SELECT ${ident(keyCol)} AS k FROM ${ident(table)} WHERE ${ident(keyCol)} > $1
             ORDER BY ${ident(keyCol)} LIMIT 50000`,
            [last]
          )
      if (page.rows.length === 0) break
      for (const row of page.rows) remoteKeys.add(String(row.k))
      last = page.rows[page.rows.length - 1].k
      if (page.rows.length < 50000) break
    }

    const missing = localKeys.filter((k) => !remoteKeys.has(String(k)))
    if (!APPLY || missing.length === 0) return APPLY ? 0 : missing.length

    let inserted = 0
    const perRow = cols.length
    const size = Math.max(1, Math.min(500, Math.floor(MAX_PARAMS / perRow)))
    for (let i = 0; i < missing.length; i += size) {
      const chunk = missing.slice(i, i + size)
      const rows = await q(
        local,
        `SELECT ${cols.map(ident).join(', ')} FROM ${ident(table)}
         WHERE ${ident(keyCol)} = ANY($1)`,
        [chunk]
      )
      if (rows.rows.length === 0) continue
      const values = []
      const tuples = rows.rows.map((row) => {
        const ph = cols.map((c) => {
          values.push(row[c])
          return `$${values.length}`
        })
        return `(${ph.join(', ')})`
      })
      const res = await q(
        remote,
        `INSERT INTO ${ident(table)} (${cols.map(ident).join(', ')})
         VALUES ${tuples.join(', ')}
         ON CONFLICT (${pkCols.map((c) => ident(c.col)).join(', ')}) DO NOTHING`,
        values
      )
      inserted += res.rowCount ?? 0
    }
    return inserted
  }

  // Composite keys are rare: fall back to paging with conflict protection.
  const orderBy = pkCols.map((c) => ident(c.col)).join(', ')
  const perRow = cols.length
  const size = Math.max(1, Math.min(200, Math.floor(MAX_PARAMS / perRow)))
  let offset = 0
  let inserted = 0
  for (;;) {
    const rows = await q(
      local,
      `SELECT ${cols.map(ident).join(', ')} FROM ${ident(table)} ORDER BY ${orderBy} LIMIT $1 OFFSET $2`,
      [size, offset]
    )
    if (rows.rows.length === 0) break
    offset += rows.rows.length
    if (APPLY) {
      const values = []
      const tuples = rows.rows.map((row) => {
        const ph = cols.map((c) => {
          values.push(row[c])
          return `$${values.length}`
        })
        return `(${ph.join(', ')})`
      })
      const res = await q(
        remote,
        `INSERT INTO ${ident(table)} (${cols.map(ident).join(', ')})
         VALUES ${tuples.join(', ')}
         ON CONFLICT (${pkCols.map((c) => ident(c.col)).join(', ')}) DO NOTHING`,
        values
      )
      inserted += res.rowCount ?? 0
    }
    if (rows.rows.length < size) break
  }
  return inserted
}

async function syncHashTable(local, remote, table, cols) {
  // Remote hash multiset.
  const remoteCounts = new Map()
  const hashes = await q(remote, `SELECT ${hashExpr(cols)} AS h, COUNT(*)::int AS n FROM ${ident(table)} GROUP BY 1`)
  for (const row of hashes.rows) remoteCounts.set(row.h, Number(row.n))

  const perRow = cols.length + 1
  const size = Math.max(1, Math.min(HASH_BATCH, Math.floor(MAX_PARAMS / perRow)))

  let offset = 0
  let inserted = 0

  for (;;) {
    const rows = await q(
      local,
      `SELECT ${hashExpr(cols)} AS __h, ${cols.map(ident).join(', ')}
       FROM ${ident(table)} LIMIT $1 OFFSET $2`,
      [size, offset]
    )
    if (rows.rows.length === 0) break
    offset += rows.rows.length

    const seen = new Map()
    const surplus = []
    for (const row of rows.rows) {
      const h = row.__h
      const nth = (seen.get(h) ?? 0) + 1
      seen.set(h, nth)
      // Allow as many copies as the remote table already has for this hash.
      if (nth > (remoteCounts.get(h) ?? 0)) surplus.push(row)
    }

    if (APPLY && surplus.length > 0) {
      const values = []
      const tuples = surplus.map((row) => {
        const ph = cols.map((c) => {
          values.push(row[c])
          return `$${values.length}`
        })
        return `(${ph.join(', ')})`
      })
      const res = await q(
        remote,
        `INSERT INTO ${ident(table)} (${cols.map(ident).join(', ')}) VALUES ${tuples.join(', ')}`,
        values
      )
      inserted += res.rowCount ?? 0
    }

    if (rows.rows.length < size) break
  }

  return inserted
}

/** Keeps a serial sequence ahead of ids copied from local. */
async function bumpSequence(remote, table, pkCols) {
  if (pkCols.length !== 1 || !/int/i.test(pkCols[0].type)) return
  try {
    const seq = await remote.query(`SELECT pg_get_serial_sequence($1, $2) AS seq`, [
      `public.${ident(table)}`,
      pkCols[0].col,
    ])
    const seqName = seq?.rows?.[0]?.seq
    if (!seqName) return
    await remote.query(
      `SELECT setval($1, GREATEST((SELECT COALESCE(MAX(${ident(pkCols[0].col)}), 0) FROM ${ident(table)}), 1))`,
      [seqName]
    )
  } catch {
    /* sequence bump is best-effort */
  }
}

async function main() {
  let local = await connect(LOCAL_URL)
  let remote = await connect(REMOTE_URL)

  const [localTables, remoteTables] = await Promise.all([tableList(local), tableList(remote)])
  const remoteSet = new Set(remoteTables)
  let targets = localTables.filter((t) => remoteSet.has(t))
  if (onlyTables) targets = targets.filter((t) => onlyTables.includes(t))
  targets = targets.filter((t) => !skipTables.has(t))

  console.log(`Mode: ${APPLY ? 'APPLY (writes)' : 'DRY RUN (no writes)'}`)
  console.log(`Common tables: ${targets.length}\n`)

  let totalInserted = 0
  let tablesTouched = 0
  const errors = []

  for (const table of targets) {
    // A reset connection must not abort the whole run: reconnect and retry once.
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
      const [pkCols, localCols, remoteCols] = await Promise.all([
        primaryKey(local, table),
        columns(local, table),
        columns(remote, table),
      ])
      const remoteColSet = new Set(remoteCols)
      const cols = localCols.filter((c) => remoteColSet.has(c))
      if (cols.length === 0) {
        console.log(`${table.padEnd(44)} skip: no shared columns`)
        break
      }

      const localCount = Number((await q(local, `SELECT COUNT(*)::bigint n FROM ${ident(table)}`)).rows[0].n)
      const remoteCount = Number((await q(remote, `SELECT COUNT(*)::bigint n FROM ${ident(table)}`)).rows[0].n)
      if (localCount === 0 || localCount <= remoteCount) {
        console.log(`${table.padEnd(44)} skip: remote >= local (${remoteCount} >= ${localCount})`)
        break
      }

      const pkShared = pkCols.length > 0 && pkCols.every((c) => cols.includes(c.col))
      const inserted = pkShared
        ? await syncPkTable(local, remote, table, pkCols, cols)
        : await syncHashTable(local, remote, table, cols)

      if (APPLY && pkShared) await bumpSequence(remote, table, pkCols)

      tablesTouched += 1
      totalInserted += inserted
      console.log(
        `${table.padEnd(44)} ${pkShared ? 'pk' : 'hash'} · local ${localCount} remote ${remoteCount} · ${
          APPLY ? `inserted ${inserted}` : 'dry run'
        }`
      )
      break
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        const retryable = /ECONNRESET|terminated|connection|timeout/i.test(message)
        errors.push(`${table}: ${message}`)
        console.log(`${table.padEnd(44)} ERROR${retryable && attempt === 1 ? ' (reconnecting, retry)' : ''}: ${message.slice(0, 150)}`)
        if (retryable && attempt === 1) {
          try {
            await remote.end().catch(() => null)
          } catch {
            /* already gone */
          }
          remote = await connect(REMOTE_URL)
          continue
        }
        break
      }
    }
  }

  console.log('\n---------------------------------------------')
  console.log(`tables touched: ${tablesTouched} · rows inserted: ${totalInserted} · errors: ${errors.length}`)
  if (errors.length > 0) fs.writeFileSync('sync-errors.log', errors.join('\n'))

  await local.end()
  await remote.end()
}

main().catch((e) => {
  console.error('FATAL:', e.message)
  process.exit(1)
})
