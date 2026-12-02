import 'server-only'

import mysql from 'mysql2/promise'

/**
 * Small write-through bridge to the legacy MySQL database.
 *
 * The telemedicine tables are authored by the legacy backend (MySQL). The
 * Next app mirrors them into PostgreSQL for fast reads, so an edit made here
 * must be written to both sides — otherwise the Vite portal keeps showing the
 * old values.
 *
 * Connection is configured from MYSQL_* env vars, falling back to the local
 * legacy defaults used by the sync scripts. A failed connection never throws
 * to the caller: the PostgreSQL mirror is still updated and the response says
 * the MySQL write was skipped.
 */
export type LegacyResult = { written: boolean; message?: string }

const SELECT_MYSQL = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'db_flinalords',
}

/** Read rows from the legacy database (used for binary assets like photos). */
export async function readLegacyMysql<T = Record<string, unknown>>(
  sql: string,
  params: (string | number | null)[]
): Promise<T[]> {
  let connection: mysql.Connection | null = null
  try {
    connection = await mysql.createConnection({
      ...SELECT_MYSQL,
      connectTimeout: 3000,
    })
    const [rows] = await connection.execute(sql, params)
    return rows as T[]
  } catch (e) {
    console.warn('Legacy MySQL read failed:', e instanceof Error ? e.message : e)
    return []
  } finally {
    await connection?.end().catch(() => {})
  }
}

export type LegacyInsertResult = LegacyResult & { insertId: number | null }

/**
 * INSERT variant that also returns MySQL's auto-increment id, so a newly
 * created row can be mirrored into PostgreSQL under the same primary key.
 */
export async function insertLegacyMysql(
  sql: string,
  params: (string | number | null | Buffer)[]
): Promise<LegacyInsertResult> {
  let connection: mysql.Connection | null = null
  try {
    connection = await mysql.createConnection({
      ...SELECT_MYSQL,
      connectTimeout: 3000,
    })
    const [result] = await connection.execute(sql, params)
    const header = result as mysql.ResultSetHeader
    return { written: true, insertId: Number(header.insertId) || null }
  } catch (e) {
    console.warn('Legacy MySQL insert skipped:', e instanceof Error ? e.message : e)
    return {
      written: false,
      insertId: null,
      message:
        'Saved in PostgreSQL only, but the legacy MySQL insert failed — the Vite portal will not show this row until the telemedicine sync runs.',
    }
  } finally {
    await connection?.end().catch(() => {})
  }
}

export async function writeLegacyMysql(
  sql: string,
  params: (string | number | null | Buffer)[]
): Promise<LegacyResult> {
  let connection: mysql.Connection | null = null
  try {
    connection = await mysql.createConnection({
      ...SELECT_MYSQL,
      connectTimeout: 3000,
    })
    await connection.execute(sql, params)
    return { written: true }
  } catch (e) {
    console.warn('Legacy MySQL write skipped:', e instanceof Error ? e.message : e)
    return {
      written: false,
      message:
        'PostgreSQL was updated, but the legacy MySQL write failed — run the telemedicine sync to re-align the Vite portal.',
    }
  } finally {
    await connection?.end().catch(() => {})
  }
}
