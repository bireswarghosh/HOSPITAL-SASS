import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * Loads one final bill with every detail table and the resolved display names,
 * tenant-scoped. Mirrors the legacy `FbModel.getById` shape
 * (`snapshots/legacy_backend/models/fb.model.js`) so the view screen and the
 * edit-save path agree on what a bill is:
 *
 *   { ...fb, ...admition fields, names, details: { fbdtl, finalbillalldtl,
 *     finalbillbeddtl, finalbilldtl, finalbillitmdtl } }
 *
 * The `names` block is this port's addition - the legacy front end resolved
 * department / cashless / doctor / bed names through several extra lookups,
 * which is folded into one query here.
 */

export type FinalBillDetails = {
  fbdtl: Array<Record<string, unknown>>
  finalbillalldtl: Array<Record<string, unknown>>
  finalbillbeddtl: Array<Record<string, unknown>>
  finalbilldtl: Array<Record<string, unknown>>
  finalbillitmdtl: Array<Record<string, unknown>>
}

export type FinalBillBundle = Record<string, unknown> & {
  FinalBillId: string
  details: FinalBillDetails
}

export async function loadFinalBill(
  finalBillId: string,
  hospitalId: number
): Promise<FinalBillBundle | null> {
  const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT fb.*,
            a."PatientName", a."PhoneNo", a."AdmitionNo", a."AdmitionDate", a."AdmitionTime",
            a."Age", a."AgeType", a."Sex", a."MStatus", a."Add1", a."Add2", a."Add3",
            a."DepartmentId", a."UCDoctor1Id", a."UCDoctor2Id", a."UCDoctor3Id",
            a."CashLess", a."CashLessId", a."Remarks", a."BedId",
            a."PackageId", a."PackageAmount", a."PackageId2", a."PackageAmount2",
            a."PackageId3", a."PackageAmount3", a."PackageId4", a."PackageAmount4",
            a."packagestart", a."packagevalid", a."packagestart2", a."packagevalid2",
            a."packagestart3", a."packagevalid3", a."packagestart4", a."packagevalid4",
            a."PackagesList", a."optmediinc", a."optotherchargeinc", a."optdiagoinc", a."optotinc",
            d."Department" AS "DepartmentName",
            cl."Cashless" AS "CashlessName",
            b."Bed" AS "BedName",
            doc1."Doctor" AS "Doctor1Name", doc2."Doctor" AS "Doctor2Name", doc3."Doctor" AS "Doctor3Name"
     FROM "fb" fb
     LEFT JOIN "admition" a
       ON a."AdmitionId" = fb."ReffId" AND a."hospital_id" = fb."hospital_id"
     LEFT JOIN "departmentindoor" d
       ON d."DepartmentId" = a."DepartmentId" AND d."hospital_id" = a."hospital_id"
     LEFT JOIN "cashless" cl
       ON cl."CashlessId" = a."CashLessId" AND cl."hospital_id" = a."hospital_id"
     LEFT JOIN "bedmaster" b
       ON b."BedId" = a."BedId" AND b."hospital_id" = a."hospital_id"
     LEFT JOIN "doctormaster" doc1
       ON doc1."DoctorId" = a."UCDoctor1Id" AND doc1."hospital_id" = a."hospital_id"
     LEFT JOIN "doctormaster" doc2
       ON doc2."DoctorId" = a."UCDoctor2Id" AND doc2."hospital_id" = a."hospital_id"
     LEFT JOIN "doctormaster" doc3
       ON doc3."DoctorId" = a."UCDoctor3Id" AND doc3."hospital_id" = a."hospital_id"
     WHERE fb."FinalBillId" = $1 AND fb."hospital_id" = $2::integer
     LIMIT 1`,
    finalBillId,
    hospitalId
  )
  const bill = rows[0]
  if (!bill) return null

  const [fbdtl, finalbillalldtl, finalbillbeddtl, finalbilldtl, finalbillitmdtl] = await Promise.all([
    prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT * FROM "fbdtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer ORDER BY slno`,
      finalBillId,
      hospitalId
    ),
    prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT * FROM "finalbillalldtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer ORDER BY slno`,
      finalBillId,
      hospitalId
    ),
    prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT * FROM "finalbillbeddtl" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer ORDER BY "MyDate"`,
      bill.ReffId ?? '',
      hospitalId
    ),
    prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT * FROM "finalbilldtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer ORDER BY "SlNo"`,
      finalBillId,
      hospitalId
    ),
    prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT * FROM "finalbillitmdtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer ORDER BY "SlNo"`,
      finalBillId,
      hospitalId
    ),
  ])

  return {
    ...bill,
    FinalBillId: String(bill.FinalBillId ?? finalBillId),
    details: { fbdtl, finalbillalldtl, finalbillbeddtl, finalbilldtl, finalbillitmdtl },
  }
}