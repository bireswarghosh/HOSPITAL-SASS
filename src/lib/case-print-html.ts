/**
 * Case Entry print builders - "Bill", "Com Bill" and "Dep Print".
 *
 * Produces the exact HTML layout the legacy CaseEntry screen prints (the
 * 5173 build): header with logo + hospital name/address/contact, patient
 * block, tests table with totals, and a "computer-generated document"
 * footer. Dep Print renders one page per sub-department.
 */

export type CasePrintLine = {
  TestName: string
  NetRate: number
  CancelTast?: number
  DeliveryDate?: string | null
  SubDepartmentId?: number | null
}

export type CasePrintData = {
  kind: 'bill' | 'com' | 'dep'
  CaseId?: string | null
  CaseNo?: string | null
  CaseDate?: string
  CaseTime?: string
  PatientName?: string
  MobileNo?: string
  Add1?: string
  Add2?: string
  Add3?: string
  Age?: string
  AgeType?: string
  Sex?: string
  DoctorName?: string
  CompanyName?: string
  PaymentMode?: string
  BankName?: string
  ChequeNo?: string
  Total: number
  DescPct: number
  DescAmt: number
  CancelAmt: number
  Gross: number
  Advance: number
  Balance: number
  lines: CasePrintLine[]
  deptNames?: Record<number, string>
  PrintedBy?: string
  /** Only these SubDepartmentIds print (Dep Print). Omit to print all. */
  SelectedDepts?: number[]
}

export type HospitalPrintSettingsLike = {
  hospitalName?: string
  address?: string
  phone?: string
  email?: string
  website?: string
  logoTimestamp?: number
}

const DEFAULTS = {
  hospitalName: 'LORDS HEALTH CARE (NURSING HOME)',
  address:
    '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.',
  phone: '8272904444 | HELPLINE-7003378414 | Toll Free No:-1800-309-0895',
  email: 'patientdesk@lordshealthcare.org',
  website: 'www.lordshealthcare.org',
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const fmt = (v: number) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const BASE_CSS = `
@page{ size: auto; margin: 0.25in; }
body{ font-family:Arial, sans-serif; font-size:10px; font-weight:700; margin:0; padding:0; width:100%; }
.bill-container{ width:100%; max-width:204mm; display:flex; flex-direction:column; justify-content:space-between; }
.top-header-row{ display:flex; justify-content:space-between; align-items:center; }
.top-favicon img{ width:60px; }
.header{ text-align:center; flex-grow:1; }
.hospital-name{ font-size:14px; font-weight:600; margin:2px 0; }
.address,.contact-info{ font-size:9.5px; font-weight:700; line-height:1.25; }
.title{ text-align:center; font-weight:600; font-size:12px; margin-top:5px; }
.patient-block{ margin-top:5px; display:flex; justify-content:space-between; gap:10px; border:1px solid #000; padding:6px; background:#fafafa; }
.patient-col{ margin:2px 0; font-size:10.5px; font-weight:bold; }
.patient-row{ display:flex; margin-bottom:2px; }
.patient-label{ font-weight:700; width:80px; }
.patient-value{ flex-grow:1; }
table{ width:100%; border-collapse:collapse; margin-top:5px; }
th,td{ border:1px solid #333; padding:4px 5px; font-size:10.5px; font-weight:700; }
th{ background:#f0f0f0; }
.footer{ text-align:center; margin-top:7px; font-size:9.5px; font-weight:700; }
hr{ margin:3px 0; }
.page-break{ page-break-after:always; }
`

/** Legacy Department Print header/font styles (the 5173 design). */
const DEP_CSS = `
@page { size: auto; margin: 0.25in; }
body{ font-family: Arial; font-size:12px; font-weight:700; margin:0; padding:0; }
.page-break{ page-break-after:always; }
.container{ width:100%; }
.top-header-row{ display:flex; justify-content:space-between; align-items:center; }
.top-favicon img{ width:55px; }
.header{ text-align:center; flex-grow:1; }
.hospital-name{ font-size:15px; font-weight:700; }
.address,.contact-info{ font-size:12px; font-weight:700; line-height:1.3; }
.title{ font-size:13px; text-align:center; font-weight:700; margin-top:8px; }
.patient-block{ margin-top:10px; display:flex; justify-content:space-between; gap:20px; border:1px solid #000; padding:8px; background:#fafafa; }
.patient-col{ width:48%; }
.patient-col p{ margin:2px 0; }
table{ width:100%; border-collapse:collapse; margin-top:10px; }
th,td{ border:1px solid #333; padding:4px; font-size:14px; font-weight:700; }
th{ background:#f0f0f0; }
.footer{ text-align:center; margin-top:10px; font-size:11px; font-weight:700; }
hr{ margin:6px 0; }
`

function headerHtml(s: HospitalPrintSettingsLike, logo: string) {
  const hospitalName = s.hospitalName || DEFAULTS.hospitalName
  return `
  <div class="top-header-row">
    <div class="top-favicon">
      <img src="${logo}" style="width:60px;"/>
    </div>
    <div class="header">
      <div class="hospital-name">${esc(hospitalName)}</div>
      ${String(hospitalName).toUpperCase().includes('LORDS') ? '<div class="hospital-name">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>' : ''}
      <div class="address">${esc(s.address || DEFAULTS.address).split('\n').join('<br/>')}</div>
      <div class="contact-info">E-mail: ${esc(s.email || DEFAULTS.email)}<br/>Phone: ${esc(s.phone || DEFAULTS.phone)}</div>
    </div>
  </div>
  <hr/>`
}

function patientBlock(d: CasePrintData) {
  return `
  <div class="patient-block">
    <div class="patient-col">
      <div class="patient-row"><span class="patient-label">Patient</span><span class="patient-value">${esc(d.PatientName)}</span></div>
      <div class="patient-row"><span class="patient-label">Case No</span><span class="patient-value">${esc(d.CaseNo ?? d.CaseId)}</span></div>
      <div class="patient-row"><span class="patient-label">Phone</span><span class="patient-value">${esc(d.MobileNo)}</span></div>
      <div class="patient-row"><span class="patient-label">Address</span><span class="patient-value">${esc([d.Add1, d.Add2, d.Add3].filter(Boolean).join(' '))}</span></div>
    </div>
    <div class="patient-col">
      <div class="patient-row"><span class="patient-label">Age</span><span class="patient-value">${esc(d.Age)} ${esc(d.AgeType)}</span></div>
      <div class="patient-row"><span class="patient-label">Sex</span><span class="patient-value">${esc(d.Sex)}</span></div>
      <div class="patient-row"><span class="patient-label">Date & Time</span><span class="patient-value">${esc(d.CaseDate)} ${esc(d.CaseTime)}</span></div>
      <div class="patient-row"><span class="patient-label">Doctor</span><span class="patient-value">${esc(d.DoctorName)}</span></div>
    </div>
  </div>
  <hr/>`
}

function printMetaHtml(d: CasePrintData) {
  const when = new Date().toLocaleString('en-IN', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
  return `<div class="footer">Print Date &amp; Time: ${esc(when)} | Printed By: ${esc(d.PrintedBy || 'Admin')}</div>`
}

function billHtml(d: CasePrintData, s: HospitalPrintSettingsLike, logo: string): string {
  // At least 7 table rows (blank padding rows included) so the bill fills the
  // page nicely while keeping the table structure (legacy padding).
  const rowArr = d.lines.length
    ? d.lines.map((t, i) => `<tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${esc(t.TestName)}${Number(t.CancelTast) === 1 ? ' (Cancel)' : ''}</td>
        <td>${esc(t.DeliveryDate)}</td>
        <td style="text-align:right;">${Number(t.CancelTast) === 1 ? '0.00' : fmt(t.NetRate)}</td>
      </tr>`)
    : [`<tr><td colspan="4" style="text-align:center;">No Test Added</td></tr>`]
  const padCount = Math.max(0, 7 - rowArr.length)
  // Four separate cells (not a colspan) so every blank row keeps its own
  // horizontal + vertical dividers.
  const padRows = Array.from(
    { length: padCount },
    () => '<tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>'
  )
  const rows = rowArr.join('') + padRows.join('')

  const title = d.kind === 'com' ? 'COMPANY BILL' : d.Balance === 0 ? 'Money Receipt' : 'BILL'

  const companyRow =
    d.kind === 'com' && d.CompanyName
      ? `<div class="title" style="margin-top:0;">Company: ${esc(d.CompanyName)}</div>`
      : ''

  return `<html><head><title>${title}</title><style>${BASE_CSS}</style></head><body>
  <div class="bill-container">
    ${headerHtml(s, logo)}
    <div class="title">${title}</div>
    ${companyRow}
    ${patientBlock(d)}
    <table>
      <thead><tr>
        <th style="width:40px;">Sl</th>
        <th>Test Name</th>
        <th style="width:90px;">Delivery</th>
        <th style="width:80px;text-align:right;">Net</th>
      </tr></thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr><td></td><td colspan="2" style="text-align:right;font-weight:bold;">Total Amount</td><td style="text-align:right;font-weight:bold;">${fmt(d.Total)}</td></tr>
        ${Number(d.DescAmt) > 0 ? `<tr><td></td><td colspan="2" style="text-align:right;font-weight:bold;">Discount (${d.DescPct || 0}%)</td><td style="text-align:right;font-weight:bold;">-${fmt(d.DescAmt)}</td></tr>` : ''}
        ${Number(d.CancelAmt) > 0 ? `<tr><td></td><td colspan="2" style="text-align:right;font-weight:bold;">Cancel Test Amount</td><td style="text-align:right;font-weight:bold;">-${fmt(d.CancelAmt)}</td></tr>` : ''}
        <tr><td></td><td colspan="2" style="text-align:right;font-weight:bold;">Net Amount (G.Total)</td><td style="text-align:right;font-weight:bold;">${fmt(d.Gross)}</td></tr>
        <tr><td></td><td colspan="2" style="text-align:right;font-weight:bold;">Paid Amount (${esc(d.PaymentMode)})</td><td style="text-align:right;font-weight:bold;">${fmt(d.Advance)}</td></tr>
        ${d.BankName ? `<tr><td></td><td colspan="2" style="text-align:right;font-weight:bold;">Bank</td><td style="text-align:right;font-weight:bold;">${esc(d.BankName)}</td></tr>` : ''}
        ${d.ChequeNo ? `<tr><td></td><td colspan="2" style="text-align:right;font-weight:bold;">Cheque/Card No</td><td style="text-align:right;font-weight:bold;">${esc(d.ChequeNo)}</td></tr>` : ''}
        <tr style="background:#fff3cd;"><td></td><td colspan="2" style="text-align:right;font-weight:bold;color:red;">Due Amount</td><td style="text-align:right;font-weight:bold;color:red;">${fmt(d.Balance)}</td></tr>
      </tfoot>
    </table>
    <div class="footer">** End of Report &mdash; This is a computer-generated document **</div>
    ${printMetaHtml(d)}
  </div>
  </body></html>`
}

function depHtml(d: CasePrintData, s: HospitalPrintSettingsLike, logo: string): string {
  const groups = new Map<number | string, CasePrintLine[]>()
  for (const l of d.lines) {
    const key = l.SubDepartmentId ?? 'general'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(l)
  }
  const selected = d.SelectedDepts ? new Set(d.SelectedDepts.map(Number)) : null
  const sections = Array.from(groups.entries())
    .filter(([deptId]) => !selected || selected.has(Number(deptId)))
    .map(([deptId, list], index, arr) => {
      const deptName =
        deptId === 'general' ? 'GENERAL' : (d.deptNames?.[Number(deptId)] ?? `DEPT ${deptId}`)
      const rows = list
        .map((t, i) => `<tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${esc(t.TestName)}${Number(t.CancelTast) === 1 ? ' (Cancel)' : ''}</td>
      </tr>`)
        .join('')
      return `
    <div class="container">
      <div class="top-header-row">
        <div class="top-favicon"><img src="${logo}" style="width:60px;"/></div>
        <div class="header">
          <div class="hospital-name">${esc(s.hospitalName || DEFAULTS.hospitalName)}</div>
          ${String(s.hospitalName || DEFAULTS.hospitalName).toUpperCase().includes('LORDS') ? '<div class="hospital-name">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>' : ''}
          <div class="address">${esc(s.address || DEFAULTS.address).split('\n').join('<br/>')}</div>
          <div class="contact-info">E-mail: ${esc(s.email || DEFAULTS.email)}<br/>Phone: ${esc(s.phone || DEFAULTS.phone)}</div>
        </div>
      </div>
      <hr/>
      <div class="title">CLINICAL PATHOLOGY &mdash; SubDept: ${esc(deptName)}</div>
      <div class="patient-block">
        <div class="patient-col">
          <p><b>Patient Name:</b> ${esc(d.PatientName)}</p>
          <p><b>Case No:</b> ${esc(d.CaseNo ?? d.CaseId)}</p>
          <p><b>Phone:</b> ${esc(d.MobileNo)}</p>
          <p><b>Address:</b> ${esc([d.Add1, d.Add2, d.Add3].filter(Boolean).join(' '))}</p>
        </div>
        <div class="patient-col">
          <p><b>Age:</b> ${esc(d.Age)} ${esc(d.AgeType)}</p>
          <p><b>Sex:</b> ${esc(d.Sex)}</p>
          <p><b>Date:</b> ${esc(d.CaseDate)} ${esc(d.CaseTime)}</p>
          <p><b>Doctor:</b> ${esc(d.DoctorName)}</p>
        </div>
      </div>
      <hr/>
      <table>
        <thead><tr><th>Sl No</th><th>Test Name</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="footer">** End of Report &mdash; This is a computer-generated document **</div>
      ${printMetaHtml(d)}
    </div>
    ${index < arr.length - 1 ? '<div class="page-break"></div>' : ''}`
    })
    .join('')
  return `<html><head><title>Department Print</title><style>${DEP_CSS}</style></head><body>${sections}</body></html>`
}

export function buildCasePrintHtml(d: CasePrintData, s: HospitalPrintSettingsLike = {}): string {
  const logo = `/assets/lords.png?t=${s.logoTimestamp ?? Date.now()}`
  return d.kind === 'dep' ? depHtml(d, s, logo) : billHtml(d, s, logo)
}