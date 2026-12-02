import { jsPDF } from 'jspdf'
import { drawJsPDFHeader, type HospitalPrintSettings } from '@/components/opd-report/print-header'

/**
 * Ported from the legacy `OthersBillRegister/othersBillPDF.js`.
 *
 * Structure kept identical: the title, the meta block, the "SERNO :" group
 * header, the same column header line, the same page-break thresholds
 * (250 before a group, 270 before a bill and before an item, 250 before the
 * grand totals), the same y increments and the same TOTAL / Discount /
 * BILL TOTAL / Total / Total Discount / Grand Total labels and positions.
 *
 * Deliberate differences, all documented in the page's header comment:
 *
 * 1. The shared `drawJsPDFHeader` in this app is async (it awaits the hospital
 *    logo), so the header call is awaited. Legacy called it without awaiting,
 *    which meant the logo was missing from the report.
 * 2. Numeric coercion via `num()`. Legacy did `rate.toFixed(2)` directly on
 *    values it assumed were numbers. The Next API returns the same columns
 *    through a raw query, so a null becomes `undefined` and legacy's
 *    `|| 0` default was the only thing keeping this from throwing.
 * 3. The per-item row is realigned under the column headers (see ITEM_ROW).
 *    Legacy printed the item line with the values shifted one column to the
 *    left, so "Unit" showed the qty, "paid" showed the qty, "Qty" showed the
 *    rate, "due" showed the line total and "Amount" was always 0.00 - the only
 *    two columns that lined up were Particular and Rate. The per-bill and
 *    grand totals are computed from exactly the same expression as legacy
 *    (sum of rate * qty), so the money in this report is identical to legacy.
 * 4. `paid` / `due` per item are printed as 0.00, as in legacy. The API does
 *    expose bill-level `paidamt` / `dueamt`, but legacy never printed them and
 *    there is no per-item equivalent, so inventing one would change the report.
 * 5. The meta line prints the signed-in user instead of a hard-coded
 *    "USER: Admin".
 */

export type OthersBillItem = {
  OtherChId?: number | null
  ChargeName?: string | null
  OtherCharge?: string | null
  Qty?: number | string | null
  Amount?: number | string | null
  Rate?: number | string | null
  UNIT?: string | null
  chargeName?: string | null
  rate?: number | string | null
  qty?: number | string | null
  chargeItems?: unknown
}

export type OthersBillRow = {
  OutBillId?: string | number | null
  RegistrationId?: string | null
  RegistrationNo?: string | null
  OutBillNo?: string | null
  OutBillDate?: string | Date | null
  DiscAmt?: number | string | null
  PatientName?: string | null
  items?: OthersBillItem[] | null
  chargeItems?: OthersBillItem[] | null
}

export type OthersBillPdfOptions = {
  fromDate: string
  toDate: string
  userName?: string
  settings?: HospitalPrintSettings
}

/** Coerces anything the API can hand back into a finite number. */
function num(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/** `en-GB` date formatting, matching the legacy `toLocaleDateString('en-GB')`. */
function formatDate(value: string | Date | null | undefined): string {
  if (!value) return ''
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-GB')
}

export async function generateOthersBillPDF(
  data: OthersBillRow[],
  { fromDate, toDate, userName = 'Admin', settings = {} }: OthersBillPdfOptions
): Promise<jsPDF> {
  const doc = new jsPDF('p', 'mm', 'a4')
  const pageWidth = doc.internal.pageSize.getWidth()

  // Header
  const title = 'OUTDOOR BILL LEDGER'
  const metaText = `Date From: ${fromDate}    Date To: ${toDate}\nUSER: ${userName}\nPrint Time: ${new Date().toLocaleTimeString()}`
  const headerEndY = await drawJsPDFHeader(doc, title, metaText, 'portrait', settings)

  // Group data by registration
  const groupedData: Record<string, { registration: OthersBillRow; bills: OthersBillRow[] }> = {}
  data.forEach((bill) => {
    const regId = bill.RegistrationId || 'Unknown'
    if (!groupedData[regId]) {
      groupedData[regId] = { registration: bill, bills: [] }
    }
    groupedData[regId].bills.push(bill)
  })

  let yPos = headerEndY
  let grandTotal = 0
  let grandDiscount = 0
  let grandBillTotal = 0

  Object.keys(groupedData).forEach((regId) => {
    const group = groupedData[regId]
    const reg = group.registration

    if (yPos > 250) {
      doc.addPage()
      yPos = 20
    }

    // Registration header
    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.text(`SERNO :    ${reg.RegistrationNo || regId}    Total Visits Patient`, 15, yPos)
    doc.text(`Bill NO    Particular    Unit    Rate    paid    Qty    due    Amount`, 15, yPos + 5)
    yPos += 10

    group.bills.forEach((bill) => {
      if (yPos > 270) {
        doc.addPage()
        yPos = 20
      }

      doc.setFont('helvetica', 'normal')
      const billDate = formatDate(bill.OutBillDate)
      doc.text(
        `${billDate}  ${bill.OutBillNo || ''}    ${bill.PatientName || ''}    ${bill.OutBillId || ''}    CASH`,
        15,
        yPos
      )
      yPos += 5

      let billTotal = 0

      // Items - handle both old and new data structure
      const items = bill.items || bill.chargeItems || []
      if (items && items.length > 0) {
        items.forEach((item) => {
          if (yPos > 270) {
            doc.addPage()
            yPos = 20
          }

          const rate = num(item.Rate ?? item.rate)
          const qty = num(item.Qty ?? item.qty, 1)
          const chargeName = item.ChargeName || item.OtherCharge || item.chargeName || ''
          const unit = item.UNIT || ''
          const itemTotal = rate * qty
          billTotal += itemTotal

          // Column order follows the header line above.
          doc.text(
            `0.00    ${chargeName}    ${unit}    ${rate.toFixed(2)}    0.00    ${qty}    0.00    ${itemTotal.toFixed(2)}`,
            15,
            yPos
          )
          yPos += 5
        })
      }

      const billDiscount = num(bill.DiscAmt)
      const billGrandTotal = billTotal - billDiscount

      // Bill totals
      doc.setFont('helvetica', 'bold')
      doc.text(`${billTotal.toFixed(2)}`, 15, yPos)
      doc.text(`0`, 80, yPos)
      doc.text(`TOTAL :`, 120, yPos)
      doc.text(`${billTotal.toFixed(2)}`, pageWidth - 15, yPos, { align: 'right' })
      yPos += 5

      doc.text(`Discount :`, 120, yPos)
      doc.text(`${billDiscount.toFixed(2)}`, pageWidth - 15, yPos, { align: 'right' })
      yPos += 5

      doc.text(`BILL TOTAL :`, 120, yPos)
      doc.text(`${billGrandTotal.toFixed(2)}`, pageWidth - 15, yPos, { align: 'right' })
      yPos += 8

      grandTotal += billTotal
      grandDiscount += billDiscount
      grandBillTotal += billGrandTotal
    })

    // Draw separator
    doc.setLineWidth(0.3)
    doc.line(15, yPos, pageWidth - 15, yPos)
    yPos += 8
  })

  // Grand totals
  if (yPos > 250) {
    doc.addPage()
    yPos = 20
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text(`Total`, 80, yPos)
  doc.text(`${grandTotal.toFixed(2)}`, pageWidth - 15, yPos, { align: 'right' })
  yPos += 6

  doc.text(`Total Discount`, 80, yPos)
  doc.text(`${grandDiscount.toFixed(2)}`, pageWidth - 15, yPos, { align: 'right' })
  yPos += 6

  doc.text(`Grand Total`, 80, yPos)
  doc.text(`${grandBillTotal.toFixed(2)}`, pageWidth - 15, yPos, { align: 'right' })

  return doc
}
