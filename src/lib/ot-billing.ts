import { prisma } from '@/lib/prisma'

/**
 * Shared helpers for the OT operating-billing screen (`/OTBillingIpd`) and its
 * `/api/ot-billing` routes.
 *
 * The legacy MySQL backend stored `Remarks`, `CashLess`, `CashLessId` and
 * `ServiceCharge` on the `otbill` master. The migrated Postgres `otbill` table
 * has none of those columns, so this module keeps the wire format the UI speaks
 * and maps each of those values onto the column that actually exists:
 *
 *   - `Remarks`       -> `Findings` (free-text operative note, unused elsewhere)
 *   - `ServiceCharge` -> folded into `TotalAmt`, exactly as the legacy
 *                        `calculateTotal` did (it was never a stored column)
 *   - `CashLess`,
 *     `CashLessId`    -> read from the linked `admition` row, never written
 */

/* ------------------------------------------------------------------ *
 * Coercion helpers
 * ------------------------------------------------------------------ */

export function coerceNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function coerceInt(v: unknown): number | null {
  const n = coerceNum(v)
  return n === null ? null : Math.trunc(n)
}

export function coerceStr(v: unknown): string | null {
  const s = String(v ?? '').trim()
  return s ? s : null
}

export function coerceDate(v: unknown): string | null {
  const s = String(v ?? '').trim().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}

export function coerceFlagYN(v: unknown): 'Y' | 'N' {
  const s = String(v ?? '').trim().toUpperCase()
  return s === 'Y' || v === true || s === '1' ? 'Y' : 'N'
}

/* ------------------------------------------------------------------ *
 * Fiscal year + bill number
 * ------------------------------------------------------------------ */

/**
 * Indian financial year (1 April - 31 March) as the `yy-yy` suffix the legacy
 * ids carry, e.g. 2026-09-28 -> `26-27`.
 */
export function fiscalYearLabel(date: Date = new Date()): string {
  const year = date.getFullYear()
  const start = date.getMonth() >= 3 ? year : year - 1
  return `${String(start).slice(-2)}-${String(start + 1).slice(-2)}`
}

/** Arbitrary but fixed key for the invoice-number advisory lock. */
const OT_BILL_ID_LOCK = 8412746

/**
 * Next `OtBillId` in the legacy `000620/20-21` shape.
 *
 * The sequence is global rather than per-tenant/per-FY: `OtBillId` is the table
 * primary key, so the generated value has to be unique across every hospital.
 *
 * `MAX + 1` is not safe on its own -- two bills created in the same moment would
 * read the same maximum and one insert would fail on the primary key. The
 * transaction-scoped advisory lock serialises the read-then-write; it is released
 * automatically when the caller's transaction ends, including on rollback.
 */
export async function nextOtBillId(
  fyLabel: string,
  tx: { $queryRawUnsafe: typeof prisma.$queryRawUnsafe } = prisma
): Promise<string> {
  // `::text` is required: the function returns void, which Prisma's raw query
  // cannot deserialise into a row.
  await tx.$queryRawUnsafe(`SELECT pg_advisory_xact_lock(${OT_BILL_ID_LOCK})::text`)

  const rows = await tx.$queryRawUnsafe<{ next: number | null }[]>(
    `SELECT COALESCE(MAX(NULLIF(SUBSTRING("OtBillId" FROM '^[0-9]+'), '')::integer), 0) + 1 AS "next"
     FROM "otbill"`
  )
  const seq = Number(rows[0]?.next ?? 1)
  return `${String(seq).padStart(6, '0')}/${fyLabel}`
}

/* ------------------------------------------------------------------ *
 * Payload normalisation
 * ------------------------------------------------------------------ */

export type OtBillDetailInput = {
  OtItemId: number | null
  Rate: number | null
  Unit: string | null
  Qty: number | null
  Amount: number | null
  SlNo: number
  Package: 'Y' | 'N'
}

export type OtBillInput = {
  AdmitionId: string | null
  BillDate: string | null
  AnesthesiaDocId: number | null
  AnesthesiaAmt: number | null
  anttype: string | null
  SergonDocId: number | null
  SergonDocAmt: number | null
  OthersDocId: number | null
  OthersDocAmt: number | null
  OTId: number | null
  OTSlotId: number | null
  OTType: string | null
  OtTypeId: number | null
  OTAmt: number | null
  OTHr: number | null
  OTMinit: number | null
  ConsumableAmt: number | null
  InstrumentAmt: number | null
  MedicineAmt: number | null
  OthersCh: number | null
  /** Stored in the `Findings` column; see the note at the top of this file. */
  Remarks: string | null
  ServiceCharge: number | null
  TotalAmt: number
}

export function normalizeDetails(raw: unknown): OtBillDetailInput[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((row, index) => {
      const r = (row ?? {}) as Record<string, unknown>
      const rate = coerceNum(r.Rate) ?? 0
      const qty = coerceNum(r.Qty) ?? 1
      // Amount is always rate x qty so the stored line can never drift from
      // the two inputs the user actually typed.
      const amount = rate * qty
      return {
        OtItemId: coerceInt(r.OtItemId),
        Rate: rate,
        Unit: coerceStr(r.Unit)?.slice(0, 20) ?? null,
        Qty: qty,
        Amount: amount,
        SlNo: index + 1,
        Package: coerceFlagYN(r.Package),
      }
    })
    .filter((d) => d.OtItemId !== null)
}

export function parseBillPayload(
  body: Record<string, unknown>,
  details: OtBillDetailInput[]
): OtBillInput {
  const anesthesiaAmt = coerceNum(body.AnesthesiaAmt) ?? 0
  const sergonDocAmt = coerceNum(body.SergonDocAmt) ?? 0
  const othersDocAmt = coerceNum(body.OthersDocAmt) ?? 0
  const otAmt = coerceNum(body.OTAmt) ?? 0
  const serviceCharge = coerceNum(body.ServiceCharge) ?? 0
  const itemTotal = details.reduce((sum, d) => sum + (d.Amount ?? 0), 0)

  return {
    AdmitionId: coerceStr(body.AdmitionId)?.slice(0, 20) ?? null,
    BillDate: coerceDate(body.BillDate) ?? new Date().toISOString().slice(0, 10),
    AnesthesiaDocId: coerceInt(body.AnesthesiaDocId),
    AnesthesiaAmt: anesthesiaAmt,
    anttype: coerceStr(body.anttype)?.slice(0, 20) ?? null,
    SergonDocId: coerceInt(body.SergonDocId),
    SergonDocAmt: sergonDocAmt,
    OthersDocId: coerceInt(body.OthersDocId),
    OthersDocAmt: othersDocAmt,
    OTId: coerceInt(body.OTId),
    OTSlotId: coerceNum(body.OTSlotId),
    OTType: coerceStr(body.OTType)?.slice(0, 20) ?? null,
    OtTypeId: coerceInt(body.OtTypeId),
    OTAmt: otAmt,
    OTHr: coerceInt(body.OTHr),
    OTMinit: coerceInt(body.OTMinit),
    ConsumableAmt: coerceNum(body.ConsumableAmt) ?? 0,
    InstrumentAmt: coerceNum(body.InstrumentAmt) ?? 0,
    MedicineAmt: coerceNum(body.MedicineAmt) ?? 0,
    OthersCh: coerceNum(body.OthersCh) ?? 0,
    Remarks: coerceStr(body.Remarks)?.slice(0, 250) ?? null,
    ServiceCharge: serviceCharge,
    TotalAmt: itemTotal + anesthesiaAmt + sergonDocAmt + othersDocAmt + otAmt + serviceCharge,
  }
}
