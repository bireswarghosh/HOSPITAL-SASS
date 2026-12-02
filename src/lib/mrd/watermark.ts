import 'server-only'

import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib'

/** Applies a repeated diagonal watermark to every page of a PDF. */
export async function watermarkPdf(buffer: Buffer, text: string): Promise<Buffer> {
  const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true })
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const label = text.replace(/[\r\n]+/g, ' ').slice(0, 90) || 'CONFIDENTIAL'
  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize()
    const size = Math.max(14, Math.min(30, width / 24))
    for (let y = 40; y < height + 160; y += 170) {
      for (let x = -120; x < width + 120; x += 300) {
        page.drawText(label, {
          x,
          y,
          size,
          font,
          color: rgb(0.35, 0.4, 0.5),
          opacity: 0.13,
          rotate: degrees(35),
        })
      }
    }
  }
  return Buffer.from(await pdf.save())
}
