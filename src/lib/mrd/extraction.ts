import 'server-only'

import { prisma } from '@/lib/prisma'
import { readMrdFile } from '@/lib/mrd/storage'

const MAX_TEXT_CHARS = 200_000
const MAX_PDF_TEXT_PAGES = 80
const MAX_OCR_PAGES = 15
const MIN_TEXT_BEFORE_OCR = 80

type ExtractionResult = { text: string; note: string | null }

function cleanText(text: string) {
  return text.replace(/\u0000/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}

async function ocrImages(images: Buffer[], lang: string): Promise<string[]> {
  if (process.env.MRD_OCR_ENABLED === 'false') return []
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(lang || 'eng')
  try {
    const results: string[] = []
    for (const image of images) {
      const result = await worker.recognize(image)
      results.push(result.data.text ?? '')
    }
    return results
  } finally {
    await worker.terminate().catch(() => undefined)
  }
}

async function extractPdf(buffer: Buffer): Promise<ExtractionResult> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    disableFontFace: true,
  }).promise

  const pageCount = Math.min(pdf.numPages, MAX_PDF_TEXT_PAGES)
  const textParts: string[] = []
  for (let index = 1; index <= pageCount; index += 1) {
    const page = await pdf.getPage(index)
    const content = await page.getTextContent()
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
    if (pageText.trim()) textParts.push(pageText)
    page.cleanup()
  }

  const embedded = cleanText(textParts.join('\n\n'))
  if (embedded.length >= MIN_TEXT_BEFORE_OCR) {
    return { text: embedded.slice(0, MAX_TEXT_CHARS), note: null }
  }

  if (process.env.MRD_OCR_ENABLED === 'false') {
    return { text: embedded.slice(0, MAX_TEXT_CHARS), note: 'OCR is disabled; only embedded PDF text was extracted.' }
  }

  const { createCanvas } = await import('@napi-rs/canvas')
  const images: Buffer[] = []
  const ocrPageCount = Math.min(pdf.numPages, MAX_OCR_PAGES)
  for (let index = 1; index <= ocrPageCount; index += 1) {
    const page = await pdf.getPage(index)
    const viewport = page.getViewport({ scale: 2 })
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
    const context = canvas.getContext('2d')
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise
    images.push(canvas.toBuffer('image/png'))
    page.cleanup()
  }
  const ocrText = cleanText((await ocrImages(images, process.env.TESSERACT_LANG || 'eng')).join('\n\n'))
  const combined = [embedded, ocrText].filter(Boolean).join('\n\n')
  return {
    text: combined.slice(0, MAX_TEXT_CHARS),
    note: combined ? `OCR used for ${images.length} page(s).` : 'No readable text was found in this PDF.',
  }
}

async function extractImage(buffer: Buffer): Promise<ExtractionResult> {
  if (process.env.MRD_OCR_ENABLED === 'false') return { text: '', note: 'OCR is disabled.' }
  const text = cleanText((await ocrImages([buffer], process.env.TESSERACT_LANG || 'eng')).join('\n'))
  return { text: text.slice(0, MAX_TEXT_CHARS), note: text ? 'OCR used.' : 'No readable text was found in this image.' }
}

/** Extract searchable text from the current files of one document. */
export async function extractDocumentText(documentId: number, hospitalId: number): Promise<{ status: string; chars: number; note: string | null }> {
  const document = await prisma.mrd_document.findFirst({
    where: { id: documentId, hospital_id: hospitalId },
    select: { id: true },
  })
  if (!document) throw new Error('Document not found')

  await prisma.mrd_document.update({
    where: { id: documentId },
    data: { text_extraction_status: 'processing', text_extraction_error: null },
  }).catch(() => undefined)

  try {
    const files = await prisma.mrd_document_file.findMany({
      where: { hospital_id: hospitalId, document_id: documentId },
      orderBy: { id: 'asc' },
      select: { original_name: true, mime_type: true, storage_key: true },
    })
    const parts: string[] = []
    const notes: string[] = []
    for (const file of files) {
      const buffer = await readMrdFile(file.storage_key)
      const mime = file.mime_type.toLowerCase()
      const name = file.original_name.toLowerCase()
      if (mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml' || /\.(txt|csv|json|xml)$/.test(name)) {
        parts.push(`File: ${file.original_name}\n${cleanText(buffer.toString('utf8'))}`)
        continue
      }
      if (mime === 'application/pdf' || name.endsWith('.pdf')) {
        const result = await extractPdf(buffer)
        if (result.text) parts.push(`File: ${file.original_name}\n${result.text}`)
        if (result.note) notes.push(`${file.original_name}: ${result.note}`)
        continue
      }
      if (mime.startsWith('image/')) {
        const result = await extractImage(buffer)
        if (result.text) parts.push(`File: ${file.original_name}\n${result.text}`)
        if (result.note) notes.push(`${file.original_name}: ${result.note}`)
      }
    }

    const text = cleanText(parts.join('\n\n')).slice(0, MAX_TEXT_CHARS)
    const status = text ? 'done' : 'empty'
    const note = notes.length ? notes.join(' · ') : null
    await prisma.mrd_document.update({
      where: { id: documentId },
      data: {
        extracted_text: text || null,
        text_extraction_status: status,
        text_extracted_at: new Date(),
        text_extraction_error: note,
      },
    })
    return { status, chars: text.length, note }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await prisma.mrd_document.update({
      where: { id: documentId },
      data: { text_extraction_status: 'failed', text_extracted_at: new Date(), text_extraction_error: message.slice(0, 1000) },
    }).catch(() => undefined)
    throw error
  }
}
