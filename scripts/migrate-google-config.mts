// One-off: copy the Google OAuth config from the legacy MySQL table into the
// Next app's Postgres google_oauth_config table so the app can read it at runtime.
import { PrismaClient } from '@prisma/client'
import { execFileSync } from 'node:child_process'

const prisma = new PrismaClient()
const KEYS = [
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
  'GOOGLE_DRIVE_FOLDER_ID',
]

const out = execFileSync(
  'C:\\xampp\\mysql\\bin\\mysql.exe',
  [
    '-u', 'root', '-N', '-B', '--default-character-set=utf8mb4',
    '-e',
    `SELECT cfg_key, cfg_value FROM db_flinalords.google_oauth_config WHERE cfg_key IN (${KEYS.map((k) => `'${k}'`).join(',')});`,
  ],
  { encoding: 'utf8' }
)

const cfg = new Map<string, string>()
for (const line of out.split(/\r?\n/)) {
  const i = line.indexOf('\t')
  if (i > 0) cfg.set(line.slice(0, i).trim(), line.slice(i + 1).trim())
}

for (const key of KEYS) {
  const value = cfg.get(key)
  if (!value) {
    console.log(`  ${key}: NOT FOUND in legacy db, skipped`)
    continue
  }
  const existing = await prisma.google_oauth_config.findFirst({ where: { cfg_key: key } })
  if (existing) {
    await prisma.google_oauth_config.updateMany({ where: { cfg_key: key }, data: { cfg_value: value } })
    console.log(`  ${key}: updated (${value.length} chars)`)
  } else {
    await prisma.google_oauth_config.create({ data: { cfg_key: key, cfg_value: value } })
    console.log(`  ${key}: inserted (${value.length} chars)`)
  }
}

const all = await prisma.google_oauth_config.findMany({ select: { cfg_key: true, cfg_value: true } })
console.log(`\n  google_oauth_config now has ${all.length} rows:`)
for (const r of all) {
  const shown = /REDIRECT|FOLDER/.test(r.cfg_key) ? r.cfg_value : `(set, ${r.cfg_value.length} chars)`
  console.log(`    ${r.cfg_key} = ${shown}`)
}

await prisma.$disconnect()
