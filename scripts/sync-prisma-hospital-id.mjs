// Adds hospital_id to the Prisma models for the tables migration 0010 changed.
//
// Scalar-only on purpose: the foreign key already exists in the database (added
// in 0010 as NOT VALID), so a Prisma-level @relation would be a second
// declaration of the same constraint. What the app actually needs from the
// schema is the ability to say `where: { hospital_id: tenant.hospitalId }`, and
// that works with a plain scalar.
//
// The @@index entries point at the index names 0010 created, so the schema and
// the database stay in agreement about what exists.
//
// Run: node scripts/sync-prisma-hospital-id.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const { tenant, global, exclude } = JSON.parse(readFileSync('scripts/tenant-tables.json', 'utf8'))
const skip = new Set([...global, ...exclude])
const wanted = new Set(tenant)

const path = 'prisma/schema.prisma'
const src = readFileSync(path, 'utf8')
const lines = src.split('\n')

const out = []
let added = 0
let noModel = []
let alreadyHad = 0
let inModel = null
let sawField = false

for (let i = 0; i < lines.length; i++) {
  const line = lines[i]
  out.push(line)

  const open = line.match(/^model\s+(\w+)\s*\{/)
  if (open) {
    inModel = open[1]
    sawField = false
    continue
  }

  if (inModel === null) continue

  if (line.trim() === '}') {
    // Closed the model. If it was one we care about and had no hospital_id and
    // got no fields, there was nothing to do.
    inModel = null
    continue
  }

  if (/^\s*hospital_id\b/.test(line)) {
    alreadyHad++
    sawField = true
  }

  if (!wanted.has(inModel) || skip.has(inModel)) continue

  // Insert immediately before the model's first field so the tenant key reads
  // as part of the model's identity rather than trailing a long column list.
  if (sawField) continue
  if (line.trim() === '' || /^\s*\/\//.test(line) || /^\s*@@/.test(line)) continue

  out.push(
    '  /// Tenant that owns this row. Added by migration 0010; NULL means the row',
    '  /// predates tenancy and is owned by the default hospital.',
    '  hospital_id Int?'
  )
  added++
  sawField = true
}

// Second pass for the @@index, appended at the end of each touched model body.
const withIndex = []
inModel = null
let touched = new Set()
for (let i = 0; i < out.length; i++) {
  const line = out[i]
  withIndex.push(line)
  const open = line.match(/^model\s+(\w+)\s*\{/)
  if (open) { inModel = open[1]; touched = new Set(); continue }
  if (inModel === null) continue
  if (line.trim() === '}') {
    if (touched.has(inModel)) {
      withIndex.splice(withIndex.length - 1, 0, `  @@index([hospital_id], map: "${inModel}_hospital_id_idx")`)
    }
    inModel = null
    continue
  }
  if (/^\s*hospital_id\s+Int\?/.test(line) && !/^\s*\/\/\//.test(line)) touched.add(inModel)
}

// Models that were wanted but do not exist in the schema at all.
for (const t of wanted) {
  if (!new RegExp(`^model\\s+${t}\\s*\\{`, 'm').test(src)) noModel.push(t)
}

writeFileSync(path, withIndex.join('\n'))

console.log(`added hospital_id to ${added} models`)
console.log(`already present: ${alreadyHad}`)
console.log(`wanted but no model in schema: ${noModel.length}`)
if (noModel.length) console.log(`  ${noModel.join(' ')}`)
console.log('run: npx prisma validate && npx prisma generate && npx tsc --noEmit')
