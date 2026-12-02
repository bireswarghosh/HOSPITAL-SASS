#!/usr/bin/env node
/**
 * Links telemedicine doctors to the images in public/uploads/doctors.
 *
 *   node scripts/link-doctor-photos.mjs [--dir public/uploads/doctors] [--dry]
 *
 * The doctor rows carry no photo (the legacy MySQL blob is not mirrored), so the
 * only source is the uploads folder. Files are matched by name: both sides are
 * normalised (case, punctuation, dots, leading Dr/Prof/Doctor) and compared with
 * a Levenshtein ratio. A match is only written when it is clearly the best
 * candidate, so a wrong face never ends up on a doctor.
 *
 * `photo_url` is stored URL-encoded (`/uploads/doctors/Dr.%20...webp`).
 */
import fs from 'node:fs'
import path from 'node:path'
import { PrismaClient } from '@prisma/client'

const args = process.argv.slice(2)
const dry = args.includes('--dry')
const dirArg = args.indexOf('--dir')
const dir = path.resolve(dirArg >= 0 ? args[dirArg + 1] : 'public/uploads/doctors')

function norm(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t && !['dr', 'dr.', 'doctor', 'prof', 'prof.', 'md'].includes(t))
    .join(' ')
}

function levenshtein(a, b) {
  if (a === b) return 0
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  let prev = Array.from({ length: n + 1 }, (_, i) => i)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[n]
}

function similarity(a, b) {
  if (!a || !b) return 0
  const d = levenshtein(a, b)
  return 1 - d / Math.max(a.length, b.length)
}

const files = fs
  .readdirSync(dir)
  .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
  .filter((f) => !f.startsWith('.'))
// Prefer a clean file (no " (1)" duplicate marker) and webp over png.
  .sort((a, b) => Number(a.includes('(')) - Number(b.includes('(')) || a.localeCompare(b))

// Hand-checked mappings for typo variants the scorer cannot separate safely.
const OVERRIDES = {
  'pratiyoti ghosh': 'Dr.Pratijyoti-ghosh.webp',
  'indira ghosh': 'dr.indiar ghosh.webp',
  'sudipto paul': 'Dr Sudipta Paul 1.webp',
  'r n roy': 'dr-prof-raj-narayan-roy.webp',
}
const overrideKey = (name) => norm(name).replace(/\b(prof|dr|doctor)\b/g, ' ').replace(/\s+/g, ' ').trim()

const fileIndex = files.map((f) => ({
  file: f,
  key: norm(path.basename(f, path.extname(f))),
}))

const prisma = new PrismaClient()
const doctors = await prisma.$queryRaw`SELECT id, doctor_name, photo_url FROM telemedicine_doctors ORDER BY id`

let linked = 0
let skipped = 0
const report = []

for (const doctor of doctors) {
  const key = norm(doctor.doctor_name)
  const scored = fileIndex
    .map((f) => ({ ...f, score: similarity(key, f.key) }))
    .sort((a, b) => b.score - a.score)
  const best = scored[0]
  const second = scored[1]
  // Duplicate files for one person share the same normalised key — accept the
  // first clean one instead of rejecting because the "second best" is itself.
  const duplicateKey = second && best && second.key === best.key
  const confident =
    best &&
    (overrideKey(doctor.doctor_name) in OVERRIDES
      ? files.includes(OVERRIDES[overrideKey(doctor.doctor_name)])
      : best.score >= 0.86 &&
        (duplicateKey || !second || best.score - second.score >= 0.03))

  if (!confident) {
    skipped++
    report.push(`  -- ${doctor.doctor_name}  (no confident match${best ? `, best "${best.file}" ${best.score.toFixed(2)}` : ''})`)
    continue
  }

  const fileName = overrideKey(doctor.doctor_name) in OVERRIDES ? OVERRIDES[overrideKey(doctor.doctor_name)] : best.file
  const url = `/uploads/doctors/${encodeURIComponent(fileName)}`
  report.push(`  OK ${doctor.doctor_name}  ->  ${fileName}`)
  linked++
  if (!dry) {
    await prisma.$executeRaw`UPDATE telemedicine_doctors SET photo_url = ${url} WHERE id = ${doctor.id}`
  }
}

console.log(`Doctors: ${doctors.length} · matched: ${linked} · unmatched: ${skipped}${dry ? ' · DRY RUN' : ''}\n`)
console.log(report.join('\n'))
await prisma.$disconnect()
