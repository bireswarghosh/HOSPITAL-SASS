import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const BASE = join(process.cwd(), 'src', 'app', 'api')

const files = [
  'agents/route.ts',
  'agents/[id]/route.ts',
  'agents/[id]/toggle-status/route.ts',
  'bed/route.ts',
  'bed/[id]/route.ts',
  'bill-print-head/route.ts',
  'bill-print-head/[id]/route.ts',
  'categories/route.ts',
  'categories/[id]/route.ts',
  'chiefs/route.ts',
  'chiefs/[id]/route.ts',
  'consents/route.ts',
  'consents/[id]/route.ts',
  'day-care/route.ts',
  'day-care/[id]/route.ts',
  'diagos/route.ts',
  'diagos/[id]/route.ts',
  'disease/route.ts',
  'disease/[id]/route.ts',
  'doses/route.ts',
  'doses/[id]/route.ts',
  'medicines/route.ts',
  'medicines/[id]/route.ts',
  'nurses/route.ts',
  'nurses/[id]/route.ts',
  'ot-category/route.ts',
  'ot-category/[id]/route.ts',
  'ot-type/route.ts',
  'ot-type/[id]/route.ts',
  'other-charges/route.ts',
  'other-charges/[id]/route.ts',
  'other-charges/[id]/toggle-status/route.ts',
  'services/route.ts',
  'services/[id]/route.ts',
  'speciality/route.ts',
  'speciality/[id]/route.ts',
  'speciality/[id]/toggle-status/route.ts',
  'visit-type-groups/route.ts',
  'visit-type-groups/[id]/route.ts',
  'visitours/route.ts',
  'visitours/[id]/route.ts',
  'visittype/route.ts',
  'visittype/[id]/route.ts',
]

function transform(src) {
  let changed = false
  // import rewrite (comma-list safe)
  const importRes = src.replace(
    /import\s*\{\s*(getSession(?:\s*,\s*[\w]+)*|\s*[\w]+(?:\s*,\s*getSession)*)\s*\}\s*from\s*['"]@\/lib\/dal['"]/,
    (m, inner) => {
      const names = inner.split(',').map((s) => s.trim()).filter(Boolean)
      const out = names.map((n) => (n === 'getSession' ? 'getHospitalSession' : n)).join(', ')
      return `import { ${out} } from '@/lib/dal'`
    }
  )
  if (importRes !== src) {
    src = importRes
    changed = true
  }
  const sessionRes = src.replaceAll('getSession()', 'getHospitalSession()')
  if (sessionRes !== src) {
    src = sessionRes
    changed = true
  }
  // insert into create/createMany data objects
  const d1 = src.replace(/\.create\(\{\s*data: \{\s*/, '.create({ data: { hospital_id: session.hospitalId, ')
  const d2 = d1.replace(/\.createMany\(\{\s*data: \[\s*\{\s*/, '.createMany({ data: [{ hospital_id: session.hospitalId, ')
  if (d2 !== src) src = d2
  // insert into where of unique/read/mutation ops
  const w1 = src.replace(
    /\.(update|upsert|updateMany|updateMany|delete|deleteMany|deleteMany|findMany|findFirst|findUnique|findUniqueOrThrow|findFirstOrThrow|count|groupBy)\(\{\s*where: \{\s*/g,
    '.$1({ where: { hospital_id: session.hospitalId, '
  )
  if (w1 !== src) src = w1
  // add missing where to flat findMany/findFirst/count calls (no where key first)
  const w2 = src.replace(
    /\.(findMany|findFirst|count|groupBy)\(\{\s*(?!where:\s*\{|\n?\s*$)(take|skip|orderBy|select|include|distinct)/g,
    '.$1({ where: { hospital_id: session.hospitalId }, $2'
  )
  if (w2 !== src) src = w2
  return { src, changed }
}

let skipped = []
let ok = []
for (const rel of files) {
  const path = join(BASE, rel)
  let text
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    skipped.push(`${rel} [missing]`)
    continue
  }
  if (text.includes('hospital_id')) {
    skipped.push(`${rel} [already has hospital_id]`)
    continue
  }
  if (!/const session = await getSession\(\)/.test(text)) {
    skipped.push(`${rel} [no simple getSession pattern]`)
    continue
  }
  const { src, changed } = transform(text)
  if (!changed) {
    skipped.push(`${rel} [nothing transformed]`)
    continue
  }
  writeFileSync(path, src)
  ok.push(rel)
}

console.log('TRANSFORMED:')
for (const f of ok) console.log('  ' + f)
console.log(`SKIPPED (${skipped.length}):`)
for (const f of skipped) console.log('  ' + f)