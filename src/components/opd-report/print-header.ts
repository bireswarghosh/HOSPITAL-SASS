import type { jsPDF } from 'jspdf'

export type HospitalPrintSettings = {
  hospitalName?: string
  address?: string
  phone?: string
  email?: string
  website?: string
  logoUrl?: string
}

const DEFAULTS: Required<Omit<HospitalPrintSettings, 'logoUrl'>> = {
  hospitalName: 'LORDS HEALTH CARE (NURSING HOME)',
  address:
    '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.',
  phone: '8272904444 | Helpline: 7003378414 | Toll Free: 1800-309-0895',
  email: 'patientdesk@lordshealthcare.org',
  website: 'www.lordshealthcare.org',
}

export const DEFAULT_LOGO_URL = '/assets/lords.png'

/**
 * Loads the hospital logo and converts it to a PNG data URL so jsPDF can embed
 * it synchronously (jsPDF cannot draw an <img> that has not finished decoding).
 */
export async function loadLogoDataUrl(
  src: string = DEFAULT_LOGO_URL
): Promise<string | null> {
  if (typeof window === 'undefined') return null
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.crossOrigin = 'anonymous'
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('logo load failed'))
      el.src = src
    })
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth || 180
    canvas.height = img.naturalHeight || 180
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/** Wraps `text` to `maxWidth`, always returning at least one line. */
function wrap(doc: jsPDF, text: string, maxWidth: number): string[] {
  const lines = doc.splitTextToSize(text, maxWidth) as string[]
  return lines.length ? lines : ['']
}

/** Largest size from `sizes` (descending) at which `text` fits on one line. */
function fitSize(
  doc: jsPDF,
  text: string,
  maxWidth: number,
  sizes: number[],
  style: 'bold' | 'normal'
): number {
  for (const size of sizes) {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
    if (doc.getTextWidth(text) <= maxWidth) return size
  }
  return sizes[sizes.length - 1]
}

export async function drawJsPDFHeader(
  doc: jsPDF,
  reportTitle: string,
  reportMetaText = '',
  orientation: 'portrait' | 'landscape' = 'portrait',
  settings: HospitalPrintSettings = {}
): Promise<number> {
  const hospitalName = settings.hospitalName || DEFAULTS.hospitalName
  const addressDetails = settings.address || DEFAULTS.address
  const phone = settings.phone || DEFAULTS.phone
  const email = settings.email || DEFAULTS.email
  const website = settings.website || DEFAULTS.website

  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 10
  const textX = pageWidth / 2
  const rightEdge = pageWidth - margin

  /**
   * The header is laid out as two columns. The report title and its meta text get
   * a fixed right-hand column; the hospital block stays centred on the page and is
   * wrapped to whatever width is left over. Because the centred block's right edge
   * is capped below the title column's left edge, the two can never overlap - which
   * is what happens if you only shrink the title, since the phone/email/website
   * line alone is ~185mm wide on a 210mm A4 page.
   */
  const titleColWidth = Math.max(50, Math.min(80, pageWidth * 0.25))
  const titleColLeft = rightEdge - titleColWidth
  const centreMaxWidth = Math.max(30, 2 * (titleColLeft - 4 - textX))

  const logoDataUrl = await loadLogoDataUrl(settings.logoUrl || DEFAULT_LOGO_URL)
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', margin, 8, 16, 16)
    } catch {
      // Missing logo must never break the report
    }
  }

  // ---------------- centred column: hospital block ----------------
  doc.setTextColor(0, 0, 0)
  const nameSize = fitSize(doc, hospitalName, centreMaxWidth, [14, 13, 12, 11, 10], 'bold')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(nameSize)
  const nameLines = wrap(doc, hospitalName, centreMaxWidth)
  let y = 12
  for (const line of nameLines) {
    doc.text(line, textX, y, { align: 'center' })
    y += nameSize * 0.4
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  const unitText = hospitalName.toUpperCase().includes('LORDS')
    ? '(A Unit of MJJ Enterprises Pvt. Ltd.)'
    : ''
  for (const line of unitText ? wrap(doc, unitText, centreMaxWidth) : []) {
    doc.text(line, textX, y, { align: 'center' })
    y += 3.5
  }

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  for (const raw of addressDetails.split('\n')) {
    if (!raw.trim()) continue
    for (const line of wrap(doc, raw.trim(), centreMaxWidth)) {
      doc.text(line, textX, y, { align: 'center' })
      y += 3.5
    }
  }

  for (const line of wrap(
    doc,
    `Phone: ${phone} | Email: ${email} | Website: ${website}`,
    centreMaxWidth
  )) {
    doc.text(line, textX, y, { align: 'center' })
    y += 3.5
  }
  y += 0.5

  // ---------------- right column: report title + meta ----------------
  const TITLE_SIZES = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6]
  const smallestTitleSize = TITLE_SIZES[TITLE_SIZES.length - 1]
  let titleSize = smallestTitleSize
  let titleLines: string[] = []
  if (reportTitle.trim()) {
    // Prefer the largest size whose wrap is at most two lines. If even the
    // smallest size needs more, keep its wrap anyway - never fall back to
    // drawing the title unwrapped, which would run it into the centred column.
    for (const size of TITLE_SIZES) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(size)
      const candidate = wrap(doc, reportTitle, titleColWidth)
      if (candidate.length <= 2) {
        titleSize = size
        titleLines = candidate
        break
      }
      if (size === smallestTitleSize) {
        titleSize = size
        titleLines = candidate
      }
    }
  }

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(255, 0, 0)
  let titleY = 12
  for (const line of titleLines) {
    doc.text(line, rightEdge, titleY, { align: 'right' })
    titleY += titleSize * 0.35
  }

  doc.setTextColor(0, 0, 0)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  if (reportMetaText) {
    let metaY = titleY + 0.5
    for (const raw of reportMetaText.split('\n')) {
      if (!raw.trim()) continue
      for (const line of wrap(doc, raw.trim(), titleColWidth)) {
        doc.text(line, rightEdge, metaY, { align: 'right' })
        metaY += 3.5
      }
    }
  }

  const finalBorderY = Math.max(y, titleY, 26)
  doc.setLineWidth(0.3)
  doc.setDrawColor(0, 0, 0)
  doc.line(margin, finalBorderY, rightEdge, finalBorderY)

  void orientation
  return finalBorderY + 5
}
