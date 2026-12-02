'use client'

/**
 * Record popup for the OPD report tables.
 *
 * Clicking a Reg ID opens this summary: patient identity/contact, the visit or
 * bill it belongs to, money breakdown and (for OPD Other Charges) the charge
 * line items. Everything is read from the row already loaded for the report,
 * so opening it is instant and needs no extra request.
 */
import { useEffect } from 'react'
import { X } from 'lucide-react'
import type { ReportRow, TabId } from './types'

const RUPEE = '\u20b9'

function money(value: unknown, decimals = 2): string {
  const n = Number(value)
  return `${RUPEE}${(Number.isFinite(n) ? n : 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  })}`
}

function dateOnly(value: unknown): string {
  if (!value) return '—'
  const s = String(value)
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const d = new Date(`${s.slice(0, 10)}T00:00:00`)
    return Number.isNaN(d.getTime()) ? s.slice(0, 10) : d.toLocaleDateString('en-IN')
  }
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('en-IN')
}

function dateTime(value: unknown): string {
  if (!value) return '—'
  const d = new Date(String(value))
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

type Field = { label: string; value: string }

function Section({ title, fields }: { title: string; fields: Field[] }) {
  const visible = fields.filter((f) => f.value && f.value !== '—')
  if (visible.length === 0) return null
  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <h3 className="mb-2 text-[10px] font-black tracking-[0.12em] text-slate-400 uppercase">{title}</h3>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
        {visible.map((f) => (
          <div key={f.label} className="flex min-w-0 items-baseline justify-between gap-3 border-b border-dashed border-slate-200/70 pb-1 last:border-0">
            <dt className="shrink-0 text-[11px] font-semibold text-slate-500">{f.label}</dt>
            <dd className="min-w-0 truncate text-right text-[11.5px] font-bold text-slate-800" title={f.value}>
              {f.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

const TAB_LABEL: Record<TabId, string> = {
  visit: 'Visit Entry',
  otherCharges: 'OPD Other Charges',
  tableData: 'Patient Table',
  cardReport: 'Cards & Loyalty',
}

export function ReportRecordModal({
  row,
  tab,
  onClose,
}: {
  row: ReportRow
  tab: TabId
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const isOtherCharges = tab === 'otherCharges'
  const isCard = tab === 'cardReport'
  const isPatient = tab === 'tableData'

  const title = isCard
    ? row.patient_name || row.card_number || 'Privilege record'
    : row.PatientName || 'Patient record'
  const reference = isCard ? row.card_number || row.bill_no : row.RegistrationId

  const patientFields: Field[] = [
    { label: 'Registration ID', value: String(row.RegistrationId || '—') },
    { label: 'Registration No', value: String(row.RegistrationNo || '—') },
    { label: 'Patient', value: String(row.PatientName || row.patient_name || '—') },
    { label: 'Phone', value: String(row.PhoneNo || row.phone_no || '—') },
    { label: 'Age / Sex', value: `${row.Age ?? '—'} / ${row.Sex || '—'}` },
    { label: 'Registered on', value: dateOnly(row.RegDate || row.RegistrationDate) },
    {
      label: 'Address',
      value: [row.Add1, row.Add2, row.Add3].filter(Boolean).join(', ') || '—',
    },
  ]

  const visitFields: Field[] = [
    { label: 'Visit date', value: dateOnly(row.PVisitDate) },
    { label: 'Doctor', value: String(row.DoctorName || '—') },
    { label: 'Department', value: String(row.SpecialityName || '—') },
    { label: 'Visit type', value: String(row.VisitTypeName || '—') },
    { label: 'Cashier / User', value: String(row.UserName || '—') },
    { label: 'Notes', value: String(row.Narration || '—') },
  ]

  const billFields: Field[] = [
    { label: 'Bill No', value: String(row.OutBillNo || row.OutBillId || '—') },
    { label: 'Bill date', value: dateOnly(row.OutBillDate) },
    { label: 'Payment mode', value: String(row.PaymentType ?? '—') },
    { label: 'Department', value: String(row.department ?? '—') },
    { label: 'Notes', value: String(row.Narration || '—') },
  ]

  const moneyFields: Field[] = isOtherCharges
    ? [
        { label: 'Amount', value: money(row.Amount) },
        { label: 'Discount', value: money(row.DiscAmt) },
        { label: 'Grand total', value: money(row.GTotal) },
        { label: 'Paid', value: money(row.paidamt) },
        { label: 'Due', value: money(row.dueamt) },
      ]
    : isCard
      ? [
          { label: 'Original amount', value: money(row.original_amount) },
          { label: 'Privilege discount', value: money(row.discount_amount) },
          { label: 'Net paid', value: money(row.payable_amount) },
        ]
      : [
          { label: 'Rate', value: money(row.Rate) },
          { label: 'Registration charge', value: money(row.RegCh) },
          { label: 'Service charge', value: money(row.ServiceCh) },
          { label: 'Discount', value: money(row.Discount) },
          { label: 'Total', value: money(row.TotAmount) },
          { label: 'Received', value: money(row.RecAmt) },
          { label: 'Due', value: money(row.DueAmt) },
        ]

  const privilegeFields: Field[] = isCard
    ? [
        { label: 'Privilege type', value: row.type === 'HEALTH_CARD' ? 'Health Card' : 'Loyalty Points' },
        { label: 'Card number', value: String(row.card_number || '—') },
        { label: 'Plan / tier', value: String(row.plan_name || '—') },
        { label: 'Source', value: String(row.department || '—') },
        { label: 'Served by', value: String(row.served_by || '—') },
        { label: 'Used at', value: dateTime(row.date) },
      ]
    : []

  const patientOnlyFields: Field[] = isPatient
    ? [
        { label: 'Bills held', value: String(row.billCount ?? 0) },
        { label: 'Registration date', value: dateOnly(row.RegDate || row.RegistrationDate) },
      ]
    : []

  const items = Array.isArray(row.items) ? row.items : []

  return (
    <div
      className="opd-record-modal fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Record details"
      >
        <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-5 py-4 text-white">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-indigo-500/30 blur-3xl" />
            <div className="absolute -left-6 bottom-[-3rem] h-28 w-28 rounded-full bg-cyan-400/20 blur-3xl" />
          </div>
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5 text-[10px] font-black tracking-[0.14em] text-indigo-300 uppercase">
                {TAB_LABEL[tab]} record
              </p>
              <h2 className="mt-1 truncate text-lg font-black tracking-tight">{title}</h2>
              {reference && (
                <p className="mt-0.5 font-mono text-[11px] font-bold text-indigo-200">{String(reference)}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="shrink-0 rounded-xl p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-white p-4">
          <Section title="Patient" fields={patientFields} />
          {isPatient && <Section title="Registration" fields={patientOnlyFields} />}
          {isCard ? (
            <Section title="Privilege" fields={privilegeFields} />
          ) : isOtherCharges ? (
            <Section title="Bill" fields={billFields} />
          ) : (
            <Section title="Visit" fields={visitFields} />
          )}
          <Section title="Amounts" fields={moneyFields} />

          {isOtherCharges && items.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <h3 className="mb-2 text-[10px] font-black tracking-[0.12em] text-slate-400 uppercase">
                Charge items ({items.length})
              </h3>
              <table className="w-full text-left text-[11.5px]">
                <thead>
                  <tr className="text-[9.5px] font-black tracking-wider text-slate-400 uppercase">
                    <th className="pb-1">Charge</th>
                    <th className="pb-1 text-center">Qty</th>
                    <th className="pb-1 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, i) => (
                    <tr key={`${it.OtherChId ?? i}`} className="border-t border-slate-200/70">
                      <td className="py-1 pr-2 font-semibold text-slate-700">
                        {it.ChargeName || it.OtherCharge || '—'}
                      </td>
                      <td className="py-1 text-center tabular-nums text-slate-500">{it.Qty ?? 1}</td>
                      <td className="py-1 text-right font-bold tabular-nums text-slate-800">
                        {money(it.Amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-black text-white transition hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
