import 'server-only'

import { createHash } from 'node:crypto'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { prisma } from '@/lib/prisma'
import { deleteMrdFile, readMrdFile, storeMrdGeneratedFile, type StoredMrdFile } from '@/lib/mrd/storage'

const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function normalized(value: number | null | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, 0, 1) : fallback
}

function signatureBytes(dataUrl: string): Uint8Array | null {
  const comma = dataUrl.indexOf(',')
  if (comma < 0) return null
  const base64 = dataUrl.slice(comma + 1)
  try {
    const buffer = Buffer.from(base64, 'base64')
    return buffer.length ? Uint8Array.from(buffer) : null
  } catch {
    return null
  }
}

function wrapText(text: string, font: { widthOfTextAtSize: (text: string, size: number) => number }, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !line) line = candidate
    else { lines.push(line); line = word }
  }
  if (line) lines.push(line)
  return lines.length ? lines : ['']
}

/**
 * Builds a signed PDF for a completed signing request.
 *
 * Existing PDF source files are stamped with every captured signature at the
 * signer's chosen page and normalised position, then a signature certificate
 * page is appended with the source hash and signer evidence. Non-PDF or
 * unreadable sources get a signature-evidence page instead.
 */
export async function generateSignedPdf(requestId: number, hospitalId: number): Promise<{ file: StoredMrdFile; previousStorageKey: string | null }> {
  const request = await prisma.mrd_signing_request.findFirst({
    where: { id: requestId, hospital_id: hospitalId },
    include: { signers: { orderBy: { position: 'asc' } } },
  })
  if (!request) throw new Error('Signing request not found')
  if (request.status !== 'completed') throw new Error('Only completed signing requests can be finalised')

  const document = await prisma.mrd_document.findFirst({
    where: { id: request.document_id, hospital_id: hospitalId },
    select: { id: true, document_no: true, name: true, description: true },
  })
  if (!document) throw new Error('Signed document was not found')

  const signerIds = request.signers.map((signer) => signer.user_id)
  const people = signerIds.length
    ? await prisma.authentication.findMany({ where: { UserId: { in: signerIds } }, select: { UserId: true, UserName: true, display_name: true } })
    : []
  const nameById = new Map(people.map((person) => [person.UserId, person.display_name ?? person.UserName ?? `User ${person.UserId}`]))

  const fileWhere = {
    hospital_id: hospitalId,
    document_id: document.id,
    ...(request.version_id ? { version_id: request.version_id } : {}),
  }
  const pdfWhere = {
    ...fileWhere,
    OR: [
      { mime_type: 'application/pdf' },
      { original_name: { endsWith: '.pdf', mode: 'insensitive' as const } },
    ],
  }
  let source = await prisma.mrd_document_file.findFirst({ where: pdfWhere, orderBy: { id: 'asc' } })
  if (!source) source = await prisma.mrd_document_file.findFirst({ where: pdfWhere, orderBy: { id: 'asc' } })

  let pdfDoc: PDFDocument | null = null
  let sourceBytes: Buffer | null = null
  if (source) {
    try {
      sourceBytes = await readMrdFile(source.storage_key)
      pdfDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true })
    } catch {
      pdfDoc = null
    }
  }
  if (!pdfDoc) pdfDoc = await PDFDocument.create()
  const pdf = pdfDoc

  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const signedSigners = request.signers.filter((signer) => signer.status === 'signed' && signer.signature_data)

  if (!sourceBytes) {
    const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    let y = PAGE_HEIGHT - 64
    page.drawText('Electronic Signature Evidence', { x: 48, y, size: 18, font: bold, color: rgb(0.12, 0.16, 0.24) })
    y -= 26
    page.drawText(`${document.name} · ${document.document_no}`, { x: 48, y, size: 10, font, color: rgb(0.3, 0.35, 0.42) })
    y -= 16
    page.drawText(source ? 'The source file could not be read as a PDF. The captured signatures are shown below.' : 'No source PDF was attached. The captured signatures are shown below.', { x: 48, y, size: 9, font, color: rgb(0.35, 0.4, 0.47) })
    y -= 30
    for (const signer of signedSigners) {
      const bytes = signatureBytes(signer.signature_data ?? '')
      if (!bytes) continue
      try {
        const image = await pdf.embedPng(bytes)
        const width = 180
        const height = Math.min(70, width * (image.height / image.width))
        page.drawText(`${signer.position}. ${nameById.get(signer.user_id) ?? `User ${signer.user_id}`}`, { x: 48, y, size: 9, font: bold, color: rgb(0.2, 0.24, 0.3) })
        page.drawImage(image, { x: 48, y: y - height - 4, width, height })
        y -= height + 28
        if (y < 80) break
      } catch {
        // ignore a malformed signature image
      }
    }
  } else {
    for (const signer of signedSigners) {
      const bytes = signatureBytes(signer.signature_data ?? '')
      if (!bytes) continue
      try {
        const image = await pdf.embedPng(bytes)
        const pageIndex = clamp((signer.page_no ?? 1) - 1, 0, pdf.getPageCount() - 1)
        const page = pdf.getPage(pageIndex)
        const { width: pageWidth, height: pageHeight } = page.getSize()
        let width = clamp(normalized(signer.width_pct, 0.24), 0.08, 0.5) * pageWidth
        let height = width * (image.height / image.width)
        if (height > pageHeight * 0.22) {
          height = pageHeight * 0.22
          width = height * (image.width / image.height)
        }
        const x = clamp(normalized(signer.position_x, 0.66) * pageWidth, 12, Math.max(12, pageWidth - width - 12))
        const y = clamp(normalized(signer.position_y, 0.08) * pageHeight, 12, Math.max(12, pageHeight - height - 12))
        page.drawImage(image, { x, y, width, height })
        const label = `Digitally signed by ${nameById.get(signer.user_id) ?? `User ${signer.user_id}`}${signer.signed_at ? ` · ${signer.signed_at.toISOString()}` : ''}`
        page.drawText(label.slice(0, 120), {
          x,
          y: y > 20 ? y - 8 : y + height + 3,
          size: 5.6,
          font,
          color: rgb(0.36, 0.4, 0.46),
        })
      } catch {
        // ignore a malformed signature image, the certificate page still records it
      }
    }
  }

  const certificate = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
  let cursor = PAGE_HEIGHT - 56
  const draw = (text: string, size: number, isBold = false, color = rgb(0.18, 0.22, 0.28)) => {
    for (const line of wrapText(text, isBold ? bold : font, size, PAGE_WIDTH - 96)) {
      if (cursor < 52) return
      certificate.drawText(line, { x: 48, y: cursor, size, font: isBold ? bold : font, color })
      cursor -= size + 4
    }
  }
  draw('Electronic Signature Certificate', 18, true, rgb(0.1, 0.14, 0.22))
  cursor -= 4
  draw(`Document: ${document.name} (${document.document_no})`, 10, true)
  draw(`Hospital document ID: ${document.id} · Signing request: #${request.id}`, 9)
  draw(`Status: ${request.status} · Completed: ${request.completed_at ? request.completed_at.toISOString() : '—'}`, 9)
  draw(`Source file: ${source?.original_name ?? 'No PDF source'}`, 9)
  draw(`Source SHA-256: ${sourceBytes ? createHash('sha256').update(sourceBytes).digest('hex') : 'not available'}`, 8)
  draw(`Generated: ${new Date().toISOString()}`, 9)
  cursor -= 8
  draw('Signers', 12, true)
  for (const signer of request.signers) {
    const name = nameById.get(signer.user_id) ?? `User ${signer.user_id}`
    const placement = signer.status === 'signed' ? ` · page ${signer.page_no} · x ${Math.round(normalized(signer.position_x, 0.66) * 100)}% · y ${Math.round(normalized(signer.position_y, 0.08) * 100)}%` : ''
    draw(`${signer.position}. ${name} — ${signer.status}${signer.signed_at ? ` — ${signer.signed_at.toISOString()}` : ''}${signer.ip ? ` — IP ${signer.ip}` : ''}${placement}`, 9)
    if (signer.decline_reason) draw(`Decline reason: ${signer.decline_reason}`, 8)
    cursor -= 2
  }
  cursor -= 6
  draw('The signature images on this PDF were captured by the authenticated signer and stamped at the placement chosen at signing time. Changes to this PDF after generation change its SHA-256 digest. The hospital MRD audit trail remains the authoritative record of the signing request.', 8, false, rgb(0.38, 0.43, 0.5))

  const bytes = Buffer.from(await pdf.save())
  const file = await storeMrdGeneratedFile(hospitalId, `${document.document_no}-signed.pdf`, 'application/pdf', bytes)
  const previousStorageKey = request.signed_storage_key
  await prisma.mrd_signing_request.update({
    where: { id: request.id },
    data: {
      signed_storage_key: file.storageKey,
      signed_sha256: file.sha256,
      signed_size: file.sizeBytes,
      signed_generated_at: new Date(),
    },
  })
  if (previousStorageKey && previousStorageKey !== file.storageKey) await deleteMrdFile(previousStorageKey)
  return { file, previousStorageKey }
}
