#!/usr/bin/env node
/**
 * Removes the studio background from doctor photos, leaving a transparent WebP/PNG.
 *
 *   node scripts/make-doctor-photos-transparent.mjs [--dir <folder>] [--max-ratio 0.62]
 *        [--backup <folder>] [--dry] [--only "name1,name2"]
 *
 * The background colour is estimated from the image border, then a flood fill
 * grows inwards only through pixels close to that colour, so a subject that
 * touches the edge is preserved.
 *
 * Safety: the fill is retried from a light to a stronger tolerance and the
 * strongest one that stays under `--max-ratio` of the image is used. If even the
 * lightest tolerance eats more than that (or more than half of the centre of the
 * frame), the image is left untouched — a botched cut-out is worse than none.
 *
 * Originals are copied to the backup folder before anything is overwritten, and
 * the extension is kept (WebP in → WebP out), so `/uploads/doctors/...` URLs in
 * the database keep working.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const args = process.argv.slice(2)
function arg(name, fallback) {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback
}
const dir = path.resolve(arg('dir', 'public/uploads/doctors'))
const maxRatio = Number(arg('max-ratio', '0.62'))
const backupDir = arg('backup', '')
const dry = args.includes('--dry')
const only = (arg('only', '') || '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean)

const IMAGE_RE = /\.(png|jpe?g|webp)$/i
const TOLERANCES = [16, 20, 24, 28, 32, 36]

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

function dist(r1, g1, b1, r2, g2, b2) {
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2)
}

function backgroundColour(data, width, height) {
  const step = Math.max(1, Math.floor(Math.max(width, height) / 200))
  const rs = []
  const gs = []
  const bs = []
  for (let x = 0; x < width; x += step) {
    for (const y of [0, height - 1]) {
      const i = (y * width + x) * 4
      rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2])
    }
  }
  for (let y = 0; y < height; y += step) {
    for (const x of [0, width - 1]) {
      const i = (y * width + x) * 4
      rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2])
    }
  }
  return { r: median(rs), g: median(gs), b: median(bs) }
}

/** Flood fill from the border; returns the visited mask and its share of the frame. */
function fillBackground(data, width, height, bg, tol) {
  const visited = new Uint8Array(width * height)
  const queue = new Int32Array(width * height)
  let head = 0
  let tail = 0
  const matches = (i) =>
    data[i + 3] === 0 || dist(data[i], data[i + 1], data[i + 2], bg.r, bg.g, bg.b) <= tol
  const push = (p) => {
    if (visited[p]) return
    if (!matches(p * 4)) return
    visited[p] = 1
    queue[tail++] = p
  }
  for (let x = 0; x < width; x++) { push(x); push((height - 1) * width + x) }
  for (let y = 0; y < height; y++) { push(y * width); push(y * width + width - 1) }
  while (head < tail) {
    const p = queue[head++]
    const x = p % width
    const y = (p - x) / width
    if (x > 0) push(p - 1)
    if (x < width - 1) push(p + 1)
    if (y > 0) push(p - width)
    if (y < height - 1) push(p + width)
  }
  let count = 0
  for (let i = 0; i < visited.length; i++) count += visited[i]
  return { visited, ratio: count / visited.length }
}

/** Share of the central 24% box that the fill covered — guards against eating the face. */
function centreTransparent(visited, width, height) {
  const x0 = Math.floor(width * 0.38)
  const x1 = Math.ceil(width * 0.62)
  const y0 = Math.floor(height * 0.38)
  const y1 = Math.ceil(height * 0.62)
  let total = 0
  let hit = 0
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      total++
      if (visited[y * width + x]) hit++
    }
  }
  return total ? hit / total : 0
}

function alphaAt(data, width, xRatio, yRatio) {
  const x = Math.max(0, Math.min(width - 1, Math.floor(width * xRatio)))
  const y = Math.max(0, Math.min(Math.floor(data.length / 4 / width) - 1, Math.floor((data.length / 4 / width) * yRatio)))
  return data[(y * width + x) * 4 + 3]
}

function applyMask(data, visited, width, height, bg, tol) {
  const softTol = tol * 1.5
  for (let p = 0; p < width * height; p++) {
    const i = p * 4
    if (visited[p]) {
      data[i + 3] = 0
      continue
    }
    // Edge softening for pixels just outside the fill.
    const d = dist(data[i], data[i + 1], data[i + 2], bg.r, bg.g, bg.b)
    if (d <= softTol) {
      const t = (d - tol) / Math.max(1, softTol - tol)
      data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, t)))
    }
  }
}

async function processFile(file) {
  const full = path.join(dir, file)
  const img = await loadImage(fs.readFileSync(full))
  const { width, height } = img
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const imageData = ctx.getImageData(0, 0, width, height)
  const data = imageData.data
  const bg = backgroundColour(data, width, height)

  let chosen = null
  for (const tol of TOLERANCES) {
    const mask = fillBackground(data, width, height, bg, tol)
    const centre = centreTransparent(mask.visited, width, height)
    if (mask.ratio > maxRatio || centre > 0.5) break
    chosen = { tol, mask }
  }
  if (!chosen) {
    return { file, skipped: `background too complex (would remove >${Math.round(maxRatio * 100)}% of the frame)` }
  }

  const ext = path.extname(file).toLowerCase()
  const type = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg'
  if (type === 'image/jpeg') {
    return { file, skipped: 'JPEG cannot store transparency' }
  }

  applyMask(data, chosen.mask.visited, width, height, bg, chosen.tol)

  // Quality gate: never write a cut-out that eats the face.
  const faceAlpha = alphaAt(data, width, 0.5, 0.3)
  if (faceAlpha < 200) {
    return { file, skipped: `cut-out would erase the face (alpha ${faceAlpha})` }
  }

  const ratio = chosen.mask.ratio
  if (!dry) {
    if (backupDir) {
      fs.mkdirSync(backupDir, { recursive: true })
      const target = path.join(backupDir, file)
      if (!fs.existsSync(target)) fs.copyFileSync(full, target)
    }
    ctx.putImageData(imageData, 0, 0)
    fs.writeFileSync(full, canvas.toBuffer(type))
  }
  return { file, ratio, tol: chosen.tol }
}

const files = fs
  .readdirSync(dir)
  .filter((f) => IMAGE_RE.test(f))
  .filter((f) => (only.length ? only.some((o) => f.toLowerCase().includes(o)) : true))

if (files.length === 0) {
  console.log('No images found in', dir)
  process.exit(0)
}

console.log(`Processing ${files.length} image(s) in ${dir}`)
console.log(`Max removable area: ${Math.round(maxRatio * 100)}%${dry ? ' · DRY RUN' : ''}`)

let ok = 0
let skipped = 0
let failed = 0
for (const file of files) {
  try {
    const r = await processFile(file)
    if (r.skipped) {
      skipped++
      console.log(`  SKIP ${file} — ${r.skipped}`)
    } else {
      ok++
      console.log(`  OK   ${file} — ${(r.ratio * 100).toFixed(1)}% transparent (tol ${r.tol})`)
    }
  } catch (e) {
    failed++
    console.log(`  FAIL ${file} — ${e instanceof Error ? e.message : e}`)
  }
}
console.log(`\nDone: ${ok} processed, ${skipped} skipped, ${failed} failed.`)
if (backupDir) console.log(`Originals backed up to ${path.resolve(backupDir)}`)
