import { prisma } from './prisma'

/**
 * cashpaymenttrans.CashPaymentHeadId points at cashpaymenthead with no foreign
 * key, and holds the actual cash payment postings. Rows using 0 are the "no
 * head" sentinel, so they are not counted as references.
 */
export async function cashPaymentTransCount(CashPaymentHeadId: number, hospitalId: number): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<{ count: number }[]>(
    `SELECT COUNT(*)::int AS count
     FROM cashpaymenttrans
     WHERE "CashPaymentHeadId" = $1::integer AND "CashPaymentHeadId" <> 0 AND "hospital_id" = $2::integer`,
    CashPaymentHeadId,
    hospitalId
  )
  return rows[0]?.count ?? 0
}
