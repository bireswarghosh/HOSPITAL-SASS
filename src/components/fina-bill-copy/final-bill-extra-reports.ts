/**
 * Report builders for the final-bill report types the legacy app listed but
 * never implemented (Medicine Detail, Doctor Visit, Approval Copy,
 * Others Copy, Extra Charges, Package PPN, Non Payable Item), plus the
 * shared print-window and download helpers used by the report popup.
 *
 * Layout mirrors the legacy printouts (hospital header, patient info-box,
 * `.section-title` + `.data-table` sections) so Excel / Word / CSV export —
 * which converts those tables — works uniformly across every report.
 */

import type { ReportDtlRow, ReportItmRow, ReportOptions, ReportPackage } from './final-bill-report-data'
import { swalAlert } from '@/lib/swal'

export type ExtraReportSource = {
  billNo: string
  billDate: string
  patientName: string
  address: string
  phone: string
  age: string
  sex: string
  admNo: string
  admDate: string
  disDate: string
  doctor: string
  department: string
  tpaName: string
  gross: number
  advance: number
  netBal: number
  approval: number
  patientShare: number
  discount: number
  due: number
  packageAmt: number
  packages: ReportPackage[]
  othersRows: ReportDtlRow[]
  serviceRows: ReportDtlRow[]
  doctorRows: ReportDtlRow[]
  medicineRows: ReportItmRow[]
  gstRows: ReportItmRow[]
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

const money2 = (n: number) =>
  num(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

/** Opens the print window; alerts when pop-ups are blocked (legacy parity). */
export function openReportWindow(): Window | null {
  const win = window.open('', '_blank')
  if (!win) {
    swalAlert('Pop-up blocked. Please allow pop-ups for this website to print.')
    return null
  }
  return win
}

function deliver(html: string) {
  const win = openReportWindow()
  if (!win) return
  win.document.write(html)
  win.document.close()
  win.focus()
  setTimeout(() => {
    win.print()
    win.close()
  }, 500)
}

/**
 * Runs a report builder with `window.open` stubbed and returns the HTML it
 * wrote, so Excel / Word / CSV export reuse the exact printed document.
 */
export function captureReportHtml(build: () => void): string {
  const originalOpen = window.open
  let captured = ''
  window.open = (() => ({
    document: {
      write: (html: string) => {
        captured = html
      },
      close: () => {},
    },
    focus: () => {},
    print: () => {},
    close: () => {},
  })) as unknown as typeof window.open
  try {
    build()
  } catch {
    /* builder alerts on its own failures */
  } finally {
    window.open = originalOpen
  }
  return captured
}

function downloadBlob(content: string, mime: string, fileName: string) {
  const blob = new Blob(['﻿' + content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function downloadWord(html: string, fileName: string) {
  const header =
    "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><title>Report</title><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>90</w:Zoom></xml><![endif]--></head><body>"
  downloadBlob(header + html + '</body></html>', 'application/msword', fileName)
}

export function downloadExcel(html: string, fileName: string) {
  const header =
    "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:x='urn:schemas-microsoft-com:office:excel' xmlns='http://www.w3.org/TR/REC-html40'><head><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Sheet1</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body>"
  downloadBlob(header + html + '</body></html>', 'application/vnd.ms-excel', fileName)
}

export function downloadCsv(html: string, fileName: string) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(html, 'text/html')
  const tables = doc.querySelectorAll('table')
  let csv = ''
  tables.forEach((table) => {
    const prev = table.previousElementSibling
    if (prev && prev.classList.contains('section-title')) {
      csv += `"${prev.textContent?.trim().replace(/"/g, '""')}"\n`
    }
    table.querySelectorAll('tr').forEach((row) => {
      const cells = row.querySelectorAll('th, td')
      csv +=
        Array.from(cells)
          .map((c) => `"${c.textContent?.trim().replace(/"/g, '""')}"`)
          .join(',') + '\n'
    })
    csv += '\n'
  })
  if (!csv.trim()) csv = doc.body.textContent?.trim() ?? ''
  downloadBlob(csv, 'text/csv;charset=utf-8;', fileName)
}

const STYLES = `
  <style>
    @page { size: A4; margin: 10mm; }
    body { font-family: Arial, sans-serif; font-size: 12px; font-weight: 700; color: #000; line-height: 1.35; -webkit-print-color-adjust: exact; }
    .company-name { text-align: center; font-size: 20px; font-weight: 700; margin: 0; }
    .company-sub { text-align: center; font-size: 11px; font-weight: 700; margin: 0; }
    .company-info { text-align: center; font-size: 9px; margin-top: 2px; }
    .info-box { width: 100%; border: 1px solid #000; padding: 4px; margin: 10px 0; font-size: 10px; }
    .info-row { display: flex; justify-content: space-between; }
    .info-col { width: 48%; display: flex; }
    .info-label { font-weight: bold; }
    .section-title { font-weight: bold; margin-top: 8px; text-decoration: underline; font-size: 12px; }
    table.data-table { width: 100%; border-collapse: collapse; margin-bottom: 6px; font-size: 10px; font-weight: bold; }
    table.data-table th, table.data-table td { border: 1px solid #000; padding: 3px 5px; }
    table.data-table th { background: #f0f0f0; text-align: left; }
    .text-right { text-align: right; }
    .total-row { display: flex; justify-content: flex-end; font-weight: bold; margin-bottom: 4px; }
    .total-label { margin-right: 16px; }
    .sig { display: flex; justify-content: space-between; margin-top: 44px; font-size: 11px; }
  </style>
`

function shell(title: string, docTitle: string, body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(docTitle)}</title>${STYLES}</head><body>
  <div style="text-align:center">
    <div class="company-name">LORDS HEALTH CARE (NURSING HOME)</div>
    <div class="company-sub">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>
    <div class="company-info">13/3, Circular 2nd Bye Lane, Kona Expressway,<br>(Near Jumanabala Balika Vidyalaya) Shibpur, Howrah-711 102, W.B.</div>
    <div class="company-info">E-mail: patientdesk@lordshealthcare.org<br>Phone No.: 8272904444 | HELPLINE-7003378414 | Toll Free No:-1800-309-0895</div>
  </div>
  <div style="text-align:center;font-weight:bold;font-size:14px;text-decoration:underline;margin:8px 0">${esc(title)}</div>
  ${body}
</body></html>`
}

function patientBox(s: ExtraReportSource): string {
  return `<div class="info-box">
    <div class="info-row"><div class="info-col"><span class="info-label">PATIENT NAME</span>: ${esc(s.patientName)}</div><div class="info-col"><span class="info-label">FINAL BILL NO.</span>: ${esc(s.billNo)}</div></div>
    <div class="info-row"><div class="info-col"><span class="info-label">ADDRESS</span>: ${esc(s.address)}</div><div class="info-col"><span class="info-label">BILL DATE</span>: ${esc(s.billDate)}</div></div>
    <div class="info-row"><div class="info-col"><span class="info-label">AGE / SEX</span>: ${esc(s.age)} / ${esc(s.sex)}</div><div class="info-col"><span class="info-label">IPD NO</span>: ${esc(s.admNo)}</div></div>
    <div class="info-row"><div class="info-col"><span class="info-label">UNDER DOCTOR</span>: ${esc(s.doctor)}</div><div class="info-col"><span class="info-label">DEPARTMENT</span>: ${esc(s.department)}</div></div>
    <div class="info-row"><div class="info-col"><span class="info-label">ADMISSION</span>: ${esc(s.admDate)}</div><div class="info-col"><span class="info-label">DISCHARGE</span>: ${esc(s.disDate)}</div></div>
    <div class="info-row"><div class="info-col"><span class="info-label">PHONE</span>: ${esc(s.phone)}</div><div class="info-col"><span class="info-label">TPA / CORP</span>: ${esc(s.tpaName)}</div></div>
  </div>`
}

function totalsBlock(rows: Array<[string, number]>): string {
  return `<div style="width:100%;margin-top:14px;border-top:1px solid #000;padding-top:6px">${rows
    .map(([label, amount]) => `<div class="total-row"><span class="total-label">${esc(label)} :</span><span>Rs. ${money2(amount)}</span></div>`)
    .join('')}</div>
  <div class="sig"><span>Prepared By: Admin</span><span>Authorised Signatory</span></div>`
}

function sectionTable(title: string, headers: string[], bodyRows: string, total?: number): string {
  return `<div class="section-title">${esc(title)}</div>
  <table class="data-table"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${bodyRows}${
    total !== undefined
      ? `<tr><td colspan="${headers.length - 1}" class="text-right">Total:</td><td class="text-right">Rs. ${money2(total)}</td></tr>`
      : ''
  }</tbody></table>`
}

function packageSection(s: ExtraReportSource): string {
  if (s.packages.length === 0) return ''
  const rows = s.packages
    .map(
      (p) =>
        `<tr><td>${esc(p.name)}</td><td>${esc(p.startDate)}</td><td>${esc(p.endDate)}</td><td class="text-right">Rs. ${money2(p.amount)}</td></tr>`
    )
    .join('')
  return sectionTable('PACKAGE CHARGES', ['Package', 'Start Date', 'Valid Date', 'Amount'], rows, s.packageAmt)
}

export function printMedicineDetail(s: ExtraReportSource, opts: ReportOptions) {
  void opts
  const rows = s.medicineRows.map(
    (r) =>
      `<tr><td>Item #${r.ItemId ?? '-'}</td><td class="text-right">Rs. ${money2(num(r.BillAmt))}</td><td class="text-right">Rs. ${money2(num(r.DiscAmt))}</td><td class="text-right">Rs. ${money2(num(r.RefAmt))}</td><td class="text-right">Rs. ${money2(num(r.BalAmt))}</td></tr>`
  )
  const total = s.medicineRows.reduce((t, r) => t + num(r.BillAmt), 0)
  deliver(
    shell(
      'MEDICINE DETAIL',
      `Medicine Detail ${s.billNo}`,
      `${patientBox(s)}${sectionTable('MEDICINE', ['Item', 'Billed', 'Discount', 'Refund', 'Balance'], rows.join('') || '<tr><td colspan="5">No medicine charges recorded.</td></tr>', total)}${totalsBlock([['Medicine Total', total]])}`
    )
  )
}

export function printDoctorVisit(s: ExtraReportSource, opts: ReportOptions) {
  void opts
  const rows = s.doctorRows.map(
    (r) =>
      `<tr><td>${esc(r.SubHead || 'Doctor Visit')}</td><td class="text-right">Rs. ${money2(num(r.Amount))}</td></tr>`
  )
  const total = s.doctorRows.reduce((t, r) => t + num(r.Amount), 0)
  deliver(
    shell(
      'DOCTOR VISIT',
      `Doctor Visit ${s.billNo}`,
      `${patientBox(s)}${sectionTable('DOCTOR VISIT', ['Doctor / Visit', 'Amount'], rows.join('') || '<tr><td colspan="2">No doctor visits recorded.</td></tr>', total)}${totalsBlock([['Doctor Visit Total', total]])}`
    )
  )
}

export function printApprovalCopy(s: ExtraReportSource, opts: ReportOptions) {
  deliver(
    shell(
      'APPROVAL COPY',
      `Approval Copy ${s.billNo}`,
      `${patientBox(s)}
      <div class="section-title">SETTLEMENT (TPA / CORPORATE)</div>
      <table class="data-table"><tbody>
        <tr><td>TPA / Corporate</td><td class="text-right">${esc(s.tpaName)}</td></tr>
        <tr><td>Gross Charges</td><td class="text-right">Rs. ${money2(s.gross)}</td></tr>
        <tr><td>Less Advance Paid</td><td class="text-right">Rs. ${money2(s.advance)}</td></tr>
        <tr><td>Net Balance</td><td class="text-right">Rs. ${money2(s.netBal)}</td></tr>
        ${opts.showPackageDetail && s.packageAmt > 0 ? `<tr><td>Package Amount</td><td class="text-right">Rs. ${money2(s.packageAmt)}</td></tr>` : ''}
        <tr><td>Insurance Approval (Corporate Share)</td><td class="text-right">Rs. ${money2(s.approval)}</td></tr>
        <tr><td>Patient Share</td><td class="text-right">Rs. ${money2(s.patientShare)}</td></tr>
        <tr><td>Discount</td><td class="text-right">Rs. ${money2(s.discount)}</td></tr>
      </tbody></table>
      ${totalsBlock([['Net Due', s.due]])}`
    )
  )
}

export function printOthersCopy(s: ExtraReportSource, opts: ReportOptions) {
  const rows = s.othersRows.map((r) => {
    const parts = String(r.Particular ?? '').trim().split('x')
    return `<tr><td>${esc(r.SubHead || '-')}</td><td class="text-right">${esc(parts[0]?.trim() ?? '')}</td><td class="text-right">${esc(parts[1]?.trim() ?? '')}</td><td class="text-right">Rs. ${money2(num(r.Amount))}</td></tr>`
  })
  const total = s.othersRows.reduce((t, r) => t + num(r.Amount), 0)
  deliver(
    shell(
      'OTHERS COPY',
      `Others Copy ${s.billNo}`,
      `${patientBox(s)}${sectionTable('OTHER SERVICES & PROCEDURES', ['Head', 'Qty', 'Rate', 'Total'], rows.join('') || '<tr><td colspan="4">No other charges recorded.</td></tr>', total)}${opts.showPackageDetail ? packageSection(s) : ''}${totalsBlock([['Others Total', total]])}`
    )
  )
}

export function printExtraCharges(s: ExtraReportSource, opts: ReportOptions) {
  const svcRows = s.serviceRows.map(
    (r) => `<tr><td>${esc(r.SubHead || 'Service')}</td><td class="text-right">Rs. ${money2(num(r.Amount))}</td></tr>`
  )
  const svcTotal = s.serviceRows.reduce((t, r) => t + num(r.Amount), 0)
  const gstRows = s.gstRows.map(
    (r) => `<tr><td>GST · Item #${r.ItemId ?? '-'}</td><td class="text-right">Rs. ${money2(num(r.BillAmt))}</td></tr>`
  )
  const gstTotal = s.gstRows.reduce((t, r) => t + num(r.BillAmt), 0)
  deliver(
    shell(
      'EXTRA CHARGES',
      `Extra Charges ${s.billNo}`,
      `${patientBox(s)}${
        opts.showServiceChg
          ? sectionTable('SERVICE CHARGES', ['Service', 'Amount'], svcRows.join('') || '<tr><td colspan="2">No service charges recorded.</td></tr>', svcTotal)
          : ''
      }${sectionTable('GST AMOUNT', ['Particular', 'Amount'], gstRows.join('') || '<tr><td colspan="2">No GST recorded.</td></tr>', gstTotal)}${opts.showPackageDetail ? packageSection(s) : ''}${totalsBlock([['Extra Charges Total', (opts.showServiceChg ? svcTotal : 0) + gstTotal]])}`
    )
  )
}

export function printPackagePpn(s: ExtraReportSource, opts: ReportOptions) {
  void opts
  deliver(
    shell(
      'PACKAGE PPN',
      `Package PPN ${s.billNo}`,
      `${patientBox(s)}${packageSection(s) || '<div class="section-title">PACKAGE CHARGES</div><table class="data-table"><tbody><tr><td>No active packages found.</td></tr></tbody></table>'}${totalsBlock([['Package Total', s.packageAmt], ['Net Due', s.due]])}`
    )
  )
}

export function printNonPayable(s: ExtraReportSource, opts: ReportOptions) {
  void opts
  const gstRows = s.gstRows.map(
    (r) => `<tr><td>GST · Item #${r.ItemId ?? '-'}</td><td class="text-right">Rs. ${money2(num(r.BillAmt))}</td></tr>`
  )
  const gstTotal = s.gstRows.reduce((t, r) => t + num(r.BillAmt), 0)
  deliver(
    shell(
      'NON PAYABLE ITEMS',
      `Non Payable Items ${s.billNo}`,
      `${patientBox(s)}${sectionTable('NON PAYABLE ITEMS (TAXES & ADJUSTMENTS)', ['Particular', 'Amount'], `${gstRows.join('')}<tr><td>Discount Adjusted</td><td class="text-right">Rs. ${money2(s.discount)}</td></tr>` || '<tr><td colspan="2">No non-payable items recorded.</td></tr>', gstTotal + s.discount)}${totalsBlock([['Non Payable Total', gstTotal + s.discount]])}`
    )
  )
}
