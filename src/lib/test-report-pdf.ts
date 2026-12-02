/**
 * Server-side PDF builder for the Test Calculation estimate.
 *
 * Uses pdf-lib with the standard 14 fonts, which are WinAnsi encoded: any
 * character outside Latin-1 makes pdf-lib throw at save time. Everything drawn
 * here is therefore pushed through `ascii()` first, and the rupee sign is
 * written as "Rs." because U+20B9 is not in WinAnsi.
 *
 * Preparation and "Why To Do" text come from the same pure modules the screen
 * uses, so the PDF and the page can never disagree.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type RGB } from 'pdf-lib'
import { prepFor, prepSummary } from '@/lib/test-prep'
import { whyFor } from '@/lib/test-why'

export type ReportLine = {
  TestId: number
  name: string
  rate: number
}

export type ReportInput = {
  patientName: string
  patientPhone: string
  lines: ReportLine[]
  /** Pre-computed on the server so the printed total always matches the rows. */
  total: number
  generatedOn: string
}

const A4_W = 595.28
const A4_H = 841.89
const MARGIN = 36
const CONTENT_W = A4_W - MARGIN * 2

const NAVY = rgb(0.08, 0.16, 0.29)
const PALE = rgb(0.78, 0.87, 0.95)
const INK = rgb(0.06, 0.09, 0.16)
const MUTED = rgb(0.42, 0.47, 0.55)
const RULE = rgb(0.85, 0.88, 0.92)
const ZEBRA = rgb(0.975, 0.982, 0.99)
const ACCENT = rgb(0.02, 0.6, 0.73)

/** Column widths, summing to CONTENT_W. */
const COL = {
  sl: 26,
  test: 150,
  why: 152,
  prep: 124,
  rate: A4_W - MARGIN * 2 - 26 - 150 - 152 - 124,
}

const money = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Strip anything WinAnsi cannot encode so pdf-lib does not throw on save. */
function ascii(text: string): string {
  return (text ?? '')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = ascii(text).split(' ').filter(Boolean)
  if (words.length === 0) return ['']
  const out: string[] = []
  let line = words[0]
  for (let i = 1; i < words.length; i++) {
    const candidate = `${line} ${words[i]}`
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) line = candidate
    else {
      out.push(line)
      line = words[i]
    }
  }
  out.push(line)
  return out
}

export async function buildTestEstimatePdf(input: ReportInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const helv = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const ital = await doc.embedFont(StandardFonts.HelveticaOblique)

  let page = doc.addPage([A4_W, A4_H])
  let y = A4_H - MARGIN

  const newPage = () => {
    page = doc.addPage([A4_W, A4_H])
    y = A4_H - MARGIN
  }
  /** Reserve `h` points, breaking to a new page (keeping a footer gap) if short. */
  const need = (h: number) => {
    if (y - h < MARGIN + 18) newPage()
  }
  const text = (s: string, x: number, yy: number, size: number, font: PDFFont, color: RGB) => {
    page.drawText(ascii(s), { x, y: yy, size, font, color })
  }
  const rightText = (s: string, size: number, font: PDFFont, color: RGB, yy: number) => {
    const w = font.widthOfTextAtSize(ascii(s), size)
    page.drawText(ascii(s), { x: A4_W - MARGIN - w, y: yy, size, font, color })
  }
  const rule = (yy: number, color = RULE, thickness = 0.7) => {
    page.drawLine({
      start: { x: MARGIN, y: yy },
      end: { x: A4_W - MARGIN, y: yy },
      thickness,
      color,
    })
  }

  // ---- Masthead -----------------------------------------------------------
  const bandH = 78
  page.drawRectangle({ x: 0, y: A4_H - bandH, width: A4_W, height: bandH, color: NAVY })
  text('LORDS HEALTH CARE', MARGIN, A4_H - 32, 15, bold, rgb(1, 1, 1))
  text('Diagnostic Test Estimate', MARGIN, A4_H - 52, 10.5, helv, PALE)
  rightText(`Generated: ${input.generatedOn}`, 9, helv, PALE, A4_H - 52)
  y = A4_H - bandH - 18

  // ---- Patient block ------------------------------------------------------
  const boxH = 54
  page.drawRectangle({
    x: MARGIN,
    y: y - boxH,
    width: CONTENT_W,
    height: boxH,
    color: ZEBRA,
    borderColor: RULE,
    borderWidth: 0.7,
  })
  const kx = MARGIN + 12
  const kv = (k: string, v: string, cx: number) => {
    text(k, cx, y - 20, 7.5, bold, MUTED)
    text(v, cx, y - 34, 10, helv, INK)
  }
  kv('PATIENT NAME', ascii(input.patientName) || '-', kx)
  kv('WHATSAPP NUMBER', ascii(input.patientPhone) || '-', kx + CONTENT_W * 0.4)
  rightText(`${input.lines.length} test${input.lines.length === 1 ? '' : 's'}`, 10, bold, ACCENT, y - 20)
  y -= boxH + 20

  // ---- Table header -------------------------------------------------------
  const drawHead = () => {
    page.drawRectangle({
      x: MARGIN,
      y: y - 20,
      width: CONTENT_W,
      height: 20,
      color: rgb(0.93, 0.95, 0.97),
    })
    let x = MARGIN
    const cells: [string, number][] = [
      ['SL', COL.sl],
      ['TEST', COL.test],
      ['WHY TO DO', COL.why],
      ['PREPARATION', COL.prep],
      ['RATE (RS.)', COL.rate],
    ]
    for (const [label, w] of cells) {
      const lw = bold.widthOfTextAtSize(label, 7.5)
      if (label === 'RATE (RS.)') text(label, x + w - lw - 6, y - 14, 7.5, bold, MUTED)
      else if (label === 'SL') text(label, x + (w - lw) / 2, y - 14, 7.5, bold, MUTED)
      else text(label, x + 6, y - 14, 7.5, bold, MUTED)
      x += w
    }
    y -= 20
  }
  drawHead()

  // ---- Rows ---------------------------------------------------------------
  const cellX = [
    MARGIN,
    MARGIN + COL.sl,
    MARGIN + COL.sl + COL.test,
    MARGIN + COL.sl + COL.test + COL.why,
    MARGIN + COL.sl + COL.test + COL.why + COL.prep,
  ]

  input.lines.forEach((line, idx) => {
    const why = whyFor(line.name)
    const prep = prepFor(line.name)
    const prepSum = prepSummary(prep)

    const testLines = wrap(line.name, bold, 8.5, COL.test - 12)
    const whyLines = [why.reason, ...wrap(why.detail, helv, 7, COL.why - 12)]
    const prepLines = wrap(prepSum, helv, 7.5, COL.prep - 12)

    const contentH = Math.max(testLines.length * 11, whyLines.length * 9, prepLines.length * 9.5) + 10
    if (y - contentH < MARGIN + 18) {
      newPage()
      drawHead()
    }

    if (idx % 2 === 1) {
      page.drawRectangle({
        x: MARGIN,
        y: y - contentH + 4,
        width: CONTENT_W,
        height: contentH,
        color: ZEBRA,
      })
    }

    const top = y - 6
    // SL
    const sl = String(idx + 1)
    text(sl, cellX[0] + (COL.sl - helv.widthOfTextAtSize(sl, 8)) / 2, top - 8, 8, helv, MUTED)
    // Test name
    testLines.forEach((t, li) => text(t, cellX[1] + 6, top - li * 11, 8.5, bold, INK))
    // Why To Do
    whyLines.forEach((t, li) =>
      text(t, cellX[2] + 6, top - li * 9, li === 0 ? 7.5 : 7, li === 0 ? bold : helv, li === 0 ? INK : MUTED)
    )
    // Preparation
    prepLines.forEach((t, li) => text(t, cellX[3] + 6, top - li * 9.5, 7.5, helv, INK))
    // Rate, right aligned
    const rateStr = money(line.rate)
    const rw = helv.widthOfTextAtSize(rateStr, 8.5)
    text(rateStr, cellX[4] + COL.rate - rw - 6, top - 8, 8.5, bold, INK)

    y -= contentH
    rule(y + 4)
  })

  // ---- Total --------------------------------------------------------------
  need(40)
  if (y - 34 < MARGIN + 18) {
    newPage()
  }
  y -= 4
  page.drawRectangle({
    x: MARGIN,
    y: y - 22,
    width: CONTENT_W,
    height: 22,
    color: rgb(0.93, 0.95, 0.97),
  })
  text('ESTIMATED TOTAL', cellX[2] + 6, y - 15, 9, bold, INK)
  const totalStr = `Rs. ${money(input.total)}`
  const tw = bold.widthOfTextAtSize(totalStr, 11)
  text(totalStr, A4_W - MARGIN - tw - 8, y - 16, 11, bold, ACCENT)
  y -= 34

  // ---- Preparation instructions ------------------------------------------
  const withSteps = input.lines
    .map((l) => ({ line: l, prep: prepFor(l.name) }))
    .filter((x) => x.prep.steps.length > 0)

  if (withSteps.length > 0) {
    need(30)
    if (y - 26 < MARGIN + 18) newPage()
    text('PREPARATION INSTRUCTIONS', MARGIN, y - 4, 8.5, bold, NAVY)
    rule(y - 10)
    y -= 22

    for (const { line, prep } of withSteps) {
      const head = prepSummary(prep)
      const headLines = wrap(`${line.name} - ${head}`, bold, 8, CONTENT_W)
      const stepLines = prep.steps.map((s) => wrap('- ' + s, helv, 7.5, CONTENT_W - 10))
      const blockH = headLines.length * 10 + stepLines.reduce((a, l) => a + l.length * 9.5, 0) + 8
      if (y - blockH < MARGIN + 18) newPage()
      headLines.forEach((l, li) => text(l, MARGIN, y - li * 10, 8, bold, INK))
      let sy = y - headLines.length * 10
      for (const sl of stepLines) {
        sl.forEach((l, li) => text(l, MARGIN + 10, sy - li * 9.5, 7.5, helv, MUTED))
        sy -= sl.length * 9.5
      }
      y -= blockH
    }
  }

  // ---- Footer -------------------------------------------------------------
  const pages = doc.getPages()
  pages.forEach((p, i) => {
    p.drawLine({
      start: { x: MARGIN, y: MARGIN + 6 },
      end: { x: A4_W - MARGIN, y: MARGIN + 6 },
      thickness: 0.5,
      color: RULE,
    })
    const note = 'This is an estimate of test charges only and is not a bill or a diagnosis.'
    p.drawText(note, { x: MARGIN, y: MARGIN - 6, size: 6.5, font: ital, color: MUTED })
    const pg = `Page ${i + 1} of ${pages.length}`
    const w = helv.widthOfTextAtSize(pg, 6.5)
    p.drawText(pg, { x: A4_W - MARGIN - w, y: MARGIN - 6, size: 6.5, font: helv, color: MUTED })
  })

  return doc.save()
}
