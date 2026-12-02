import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { prepareFinalBill } from '@/lib/final-bill-prepare'

/**
 * One admitted patient's money position, for the Bed Status popup.
 *
 * `?admissionId=` is required. Returns the same Paid/Pending figures the bed
 * list shows (advance receipts and the live net balance), plus the detail
 * behind each one:
 *   `receipts` - every indoor advance receipt for the admission
 *   `heads`    - the Final Bill charge heads that make up the pending amount
 *
 * Both lists are unbounded (a stay rarely has more than a handful of receipts
 * and always has the same ten heads), so no pagination is needed.
 */
export async function GET(request: Request) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const admissionId = (searchParams.get('admissionId') ?? '').trim()
  if (!admissionId) {
    return NextResponse.json({ success: false, error: 'admissionId is required' }, { status: 400 })
  }

  try {
    const bill = await prepareFinalBill(admissionId, session.hospitalId)
    if (!bill) {
      return NextResponse.json({ success: false, error: 'Admission not found' }, { status: 404 })
    }

    const adm = bill.admission as Record<string, unknown>
    const admissionNo = String(adm.AdmitionNo ?? '')
    const receipts = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT "MoneyreeciptId", "MoneyreeciptNo", "ReceiptDate", "ReceiptTime", "Amount",
              "PaymentType", "Bank", "Cheque", "Narration", "PaidBy", "SlipNo", "ReceiptType", "TDS"
         FROM "indoormoneyreecipt"
        WHERE "hospital_id" = $2::integer
          AND ("RefferenceId" = $1 OR "RefferenceId" = $3)
        ORDER BY "ReceiptDate" NULLS LAST, "ReceiptTime" NULLS LAST`,
      admissionId,
      session.hospitalId,
      admissionNo
    )

    return NextResponse.json({
      success: true,
      data: {
        admission: {
          AdmitionId: admissionId,
          AdmitionNo: admissionNo,
          PatientName: String(adm.PatientName ?? ''),
          AdmitionDate: adm.AdmitionDate ?? null,
          PhoneNo: String(adm.PhoneNo ?? ''),
          Department: String(adm.DepartmentName ?? ''),
          Bed: String(adm.BedName ?? ''),
        },
        Paid: Number(bill.larAmt ?? 0),
        Pending: Math.max(0, Number(bill.netBal ?? 0)),
        Gross: Number(bill.grossCharges ?? 0),
        receipts,
        heads: bill.heads,
      },
    })
  } catch (e: unknown) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    )
  }
}
