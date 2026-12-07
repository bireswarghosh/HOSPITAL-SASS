import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

function toISODateString(value: unknown): string {
  const s = String(value ?? '')
  return s.length >= 10 ? s.slice(0, 10) : s
}

type VisitRow = {
  PVisitId: number
  RegistrationId: string | null
  PVisitDate: Date | string | null
  VNo: string | null
  Rate: number | null
  VisitTypeId: number | null
  UserId: number | null
  Discount: number | null
  TotAmount: number | null
  AdvAmt: number | null
  ServiceCh: number | null
  RegCh: number | null
  SpecialityId: number | null
  DoctorId: number | null
  PaymentType: number | null
  Cheque: string | null
  RecAmt: number | null
  DueAmt: number | null
  FinalRecAmt: number | null
  Narration: string | null
  PatientName: string | null
  /**
   * The Postgres column is `paymentMethods` (lower-case p); it holds a JSON array
   * of the payments taken against the visit, e.g.
   * `[{"type":"1","amount":600,"utrNumber":"130090412605","chequeNumber":""}]`.
   * `type` is "0" cash, "1" UPI, "2" bank. Read by the OPD cash register report.
   */
  paymentMethods: string | null
  RegistrationNo: string | null
  RegistrationDate: Date | string | null
  Add1: string | null
  Add2: string | null
  Add3: string | null
  Age: number | null
  Sex: string | null
  PhoneNo: string | null
  DoctorName: string | null
  SpecialityName: string | null
  VisitTypeName: string | null
  UserName: string | null
  /** Added for the Dr. Rect Visit Detail report (referal-wise / advance-booking views). */
  Referalid: number | null
  ReferalName: string | null
  BookingYN: string | null
  /**
   * `patientvisit.CancelYN` is `Int?` in the Prisma schema, but older rows in
   * this database hold the legacy 'Y'/'N' flag, so a raw query can return either.
   */
  CancelYN: number | string | null
  CompanyName: string | null
  /**
   * Legacy Dr. Rect generators read a `visit.Status` field that does not exist in
   * the schema; derived from CancelYN so their "cancelled" counters are real.
   */
  Status: string | null
}

/**
 * `patientvisit.CancelYN` is `Int?` (1 = cancelled) but legacy rows hold 'Y'.
 * Both spellings mean cancelled; anything else - including null - is active.
 */
function isCancelled(cancelYN: number | string | null): boolean {
  if (typeof cancelYN === 'number') return cancelYN === 1
  if (typeof cancelYN === 'string') return cancelYN.trim().toUpperCase() === 'Y'
  return false
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const fromDate = toISODateString(searchParams.get('fromDate'))
  const toDate = toISODateString(searchParams.get('toDate'))

  if (!fromDate || !toDate) {
    return NextResponse.json(
      { success: false, message: 'fromDate and toDate are required' },
      { status: 400 }
    )
  }

  const rows = await prisma.$queryRawUnsafe<VisitRow[]>(
    `SELECT pv."PVisitId", pv."RegistrationId", pv."PVisitDate", pv."VNo", pv."Rate", pv."VisitTypeId",
            pv."UserId", pv."Discount", pv."TotAmount", pv."AdvAmt", pv."ServiceCh", pv."RegCh",
            pv."SpecialityId", pv."DoctorId", pv."PaymentType", pv."Cheque", pv."RecAmt",
            pv."DueAmt", pv."FinalRecAmt", pv."Narration", pv."paymentMethods",
            pv."Referalid", pv."BookingYN", pv."CancelYN", pv."CompanyId",
            pr."PatientName", pr."RegistrationNo", pr."RegistrationDate", pr."Add1", pr."Add2",
            pr."Add3", pr."Age", pr."Sex", pr."PhoneNo",
            dm."Doctor" AS "DoctorName",
            sp."Speciality" AS "SpecialityName",
            vt."VisitType" AS "VisitTypeName",
            au."UserName" AS "UserName",
            rf."Referal" AS "ReferalName",
            cm."Company" AS "CompanyName"
     FROM "patientvisit" pv
     LEFT JOIN "patientregistration" pr ON pv."RegistrationId" = pr."RegistrationId"
     LEFT JOIN "doctormaster" dm ON pv."DoctorId" = dm."DoctorId"
     LEFT JOIN "speciality" sp ON pv."SpecialityId" = sp."SpecialityId"
     LEFT JOIN "visittype" vt ON pv."VisitTypeId" = vt."VisitTypeId"
     LEFT JOIN "authentication" au ON pv."UserId" = au."UserId"
     LEFT JOIN "referal" rf ON pv."Referalid" = rf."ReferalId"
     LEFT JOIN "companymst" cm ON pv."CompanyId" = cm."CompanyId"
     WHERE pv."hospital_id" = $1::integer
       AND pv."PVisitDate" >= $2::timestamp
       AND pv."PVisitDate" < ($3::date + INTERVAL '1 day')
     ORDER BY pv."PVisitDate" DESC NULLS LAST, pv."PVisitId" DESC`,
    tenant.hospitalId,
    `${fromDate} 00:00:00`,
    toDate
  )

  const data = rows.map((r) => {
    let resolvedPaymentType = r.PaymentType
    if (typeof r.paymentMethods === 'string' && r.paymentMethods.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(r.paymentMethods) as Array<{ type?: unknown }>
        const firstType = Number(parsed[0]?.type)
        if (Number.isInteger(firstType) && firstType >= 0) {
          resolvedPaymentType = firstType
        }
      } catch {
        // ignore invalid JSON
      }
    }
    return {
      ...r,
      PaymentType: resolvedPaymentType,
      Status: isCancelled(r.CancelYN) ? 'CANCELLED' : 'ACTIVE',
      items: [],
    }
  })

  return NextResponse.json({
    success: true,
    data,
    count: data.length,
    dateRange: { fromDate, toDate },
  })
}
