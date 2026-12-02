/**
 * Export the legacy Laravel MRD database and optional upload directory before
 * decommissioning it.
 *
 * Environment:
 *   MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE
 *   LEGACY_MRD_FILES_DIR (optional)
 *
 * Usage: node scripts/mrd-legacy-export.mjs
 */
import { createHash } from 'node:crypto'
import { cp, mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import mysql from 'mysql2/promise'

const host = process.env.MYSQL_HOST || '127.0.0.1'
const port = Number(process.env.MYSQL_PORT || 3306)
const user = process.env.MYSQL_USER || 'root'
const password = process.env.MYSQL_PASSWORD || ''
const database = process.env.MYSQL_DATABASE || 'mrd'
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const output = path.join(process.cwd(), 'backups', `legacy-mrd-${stamp}`)

async function directorySize(dir) {
  let total = 0
  let files = 0
  try {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        const nested = await directorySize(full)
        total += nested.total
        files += nested.files
      } else {
        total += (await stat(full)).size
        files += 1
      }
    }
  } catch {
    return { total: 0, files: 0 }
  }
  return { total, files }
}

async function main() {
  await mkdir(output, { recursive: true })
  const connection = await mysql.createConnection({ host, port, user, password, database, dateStrings: true })
  try {
    const [tableRows] = await connection.query('SHOW TABLES')
    const tables = tableRows.map((row) => Object.values(row)[0])
    const dump = { database, exportedAt: new Date().toISOString(), tables: {} }
    const counts = {}
    for (const table of tables) {
      const [rows] = await connection.query(`SELECT * FROM \`${table}\``)
      dump.tables[table] = rows
      counts[table] = rows.length
    }
    const json = JSON.stringify(dump, null, 2)
    await writeFile(path.join(output, 'database.json'), json)
    const filesDir = process.env.LEGACY_MRD_FILES_DIR
    let files = { total: 0, files: 0 }
    if (filesDir) {
      await cp(filesDir, path.join(output, 'uploads'), { recursive: true })
      files = await directorySize(path.join(output, 'uploads'))
    }
    const manifest = {
      database,
      exportedAt: dump.exportedAt,
      tables,
      counts,
      databaseSha256: createHash('sha256').update(json).digest('hex'),
      uploads: files,
    }
    await writeFile(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2))
    console.log(`Legacy MRD export written to ${output}`)
    console.log(`${tables.length} tables, ${Object.values(counts).reduce((sum, value) => sum + value, 0)} rows, ${files.files} files`)
  } finally {
    await connection.end()
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
