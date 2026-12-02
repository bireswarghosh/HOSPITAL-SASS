/** Shared helpers for blood-stock results: text, PDF and WhatsApp sharing. */

export type BloodShareBank = {
  name: string
  phone: string | null
  available: boolean
  availabilityText: string
  updatedAt: string | null
  address?: string | null
}

export function bloodGroupLabel(code: string): string {
  const map: Record<string, string> = {
    all: 'All groups',
    '11': 'A+Ve',
    '12': 'A-Ve',
    '13': 'B+Ve',
    '14': 'B-Ve',
    '15': 'O+Ve',
    '16': 'O-Ve',
    '17': 'AB+Ve',
    '18': 'AB-Ve',
    '22': 'Oh+VE',
    '23': 'Oh-VE',
  }
  return map[code] ?? 'All groups'
}

/** Plain-text summary used for the WhatsApp prefilled message. */
export function bloodShareText(banks: BloodShareBank[], group: string): string {
  const available = banks.filter((b) => b.available)
  const lines = [
    `Blood stock — ${group} (eRaktKosh, live)`,
    `${available.length} of ${banks.length} banks report stock. Always call before travelling.`,
    '',
    ...banks.slice(0, 15).flatMap((b, i) => [
      `${i + 1}. ${b.name} — ${b.available ? 'Available' : 'Check'}`,
      `   Phone: ${b.phone ?? 'not listed'}${b.address ? ` | ${b.address}` : ''}`,
      `   ${b.availabilityText}`.slice(0, 160),
    ]),
    '',
    'Full search: /blood-availability',
  ]
  return lines.join('\n')
}

/** Per-bank WhatsApp message (used by the per-card share button). */
export function bankWhatsAppText(bank: BloodShareBank, group: string): string {
  return [
    `Blood bank — ${group} (eRaktKosh)`,
    `${bank.name} — ${bank.available ? 'Available' : 'Check availability'}`,
    bank.address ? `${bank.address}` : '',
    `Stock: ${bank.availabilityText}`,
    `Phone: ${bank.phone ?? 'not listed'}`,
    bank.updatedAt ? `Updated: ${bank.updatedAt}` : '',
    'Please confirm stock by phone before travelling.',
  ]
    .filter(Boolean)
    .join('\n')
}

async function buildDoc(banks: BloodShareBank[], group: string) {
  const { jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')
  const doc = new jsPDF('p', 'mm', 'a4')
  doc.setFontSize(14)
  doc.text(`Blood Bank Stock — ${group}`, 14, 16)
  doc.setFontSize(9)
  doc.text(
    `Source: eRaktKosh (live) · Generated ${new Date().toLocaleString()} · Confirm by phone before travelling.`,
    14,
    22
  )
  autoTable(doc, {
    startY: 27,
    head: [['#', 'Blood Bank', 'Phone', 'Status', 'Availability', 'Updated']],
    body: banks.slice(0, 30).map((b, i) => [
      String(i + 1),
      b.name,
      b.phone ?? '—',
      b.available ? 'Available' : 'Check',
      (b.availabilityText ?? '').slice(0, 90),
      b.updatedAt ?? '—',
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [190, 30, 60] },
  })
  return doc
}

export async function downloadBloodStockPdf(banks: BloodShareBank[], group: string): Promise<void> {
  const doc = await buildDoc(banks, group)
  doc.save(`blood-stock-${group.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`)
}

/**
 * Share the result PDF on WhatsApp.
 *
 * WhatsApp has no URL API for PDF attachments, so on phones/tablets we use
 * the Web Share sheet with the PDF file attached (WhatsApp appears as a
 * target). On desktop — where file sharing is unavailable — we download the
 * PDF and open wa.me with the text summary so the user can attach it in chat.
 */
export async function shareBloodStockOnWhatsApp(
  banks: BloodShareBank[],
  group: string,
  phone = ''
): Promise<'shared' | 'downloaded'> {
  const doc = await buildDoc(banks, group)
  const nav = navigator as Navigator & {
    canShare?: (data: { files?: File[] }) => boolean
    share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>
  }
  try {
    const blob = doc.output('blob')
    const file = new File([blob], 'blood-stock.pdf', { type: 'application/pdf' })
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      await nav.share({ files: [file], title: `Blood stock — ${group}`, text: bloodShareText(banks, group).slice(0, 500) })
      return 'shared'
    }
  } catch {
    // User dismissed the sheet or sharing failed — fall through to download.
    return 'shared'
  }
  doc.save(`blood-stock-${group.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`)
  const text = encodeURIComponent(bloodShareText(banks, group).slice(0, 1500))
  window.open(`https://wa.me/${phone.replace(/\D/g, '')}?text=${text}`, '_blank', 'noopener')
  return 'downloaded'
}

/** Open a WhatsApp chat with a prefilled message (per-bank share, no PDF). */
export function openBankOnWhatsApp(bank: BloodShareBank, group: string): void {
  const text = encodeURIComponent(bankWhatsAppText(bank, group).slice(0, 1500))
  window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener')
}
