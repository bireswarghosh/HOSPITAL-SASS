import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * One discharge certificate, everything the detail, advice, MRD and print
 * screens need, in a single tenant-scoped read.
 *
 * Legacy assembled this from five calls (`/discert/:id`, `/admission/:id`,
 * `/emr/D-:id`, `/bedMaster/:id`, `doctormaster/:id` twice) with no tenant
 * check on any of them. Here the certificate must belong to the caller's
 * hospital, and the admission, bed, doctors, medicines and EMR blocks are all
 * joined under that one proof - a certificate can never borrow another
 * hospital's patient, bed or doctor.
 *
 * The EMR block is keyed on `RegistrationId = 'D-' + DisCerId`, the same
 * convention legacy used, and is read from the same four detail tables the
 * advice editor writes.
 */

type Body = Record<string, unknown>

/** Coerces a body field to a trimmed string, or null when absent/blank. */
function str(v: unknown, max = 8000): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  if (!s) return null
  return s.slice(0, max)
}

/** `DisCerDate` is a date column; keep the date part and drop a stray time. */
function isoDay(v: unknown): string | null {
  const s = String(v ?? '').trim()
  if (!s) return null
  const d = s.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null
}

function intOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.trunc(n) : null
}

/** Aggregate cleaner for linked rows — blanks dropped, order kept. */
function cleanTexts(rows: { kind: string; text: string | null }[], kind: string, cap = 20): string[] {
  const out: string[] = []
  for (const r of rows) {
    if (r.kind !== kind) continue
    const t = (r.text ?? '').trim()
    if (t) out.push(t)
    if (out.length >= cap) break
  }
  return out
}

type RelatedEmrCert = {
  disCerId: string
  disCerNo?: string | null
  disCerDate?: string | null
  emr: { diagnosis: string[]; complaints: string[]; pastHistory: string[]; investigations: string[] }
}

type RelatedLabCase = {
  caseId: string
  caseNo?: string | null
  caseDate?: string | null
  tests: string[]
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await ctx.params
  const disCerId = decodeURIComponent(String(id ?? '')).trim()
  if (!disCerId) {
    return NextResponse.json({ success: false, message: 'id is required' }, { status: 400 })
  }

  try {
    const cert = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT d."DisCerId", d."hospital_id", d."DisCerNo", d."DisCerDate", d."DisCerTime",
              d."AdmitionId", d."DischargeTemplateId", d."DiscType", d."UserId",
              d."Remarks", d."Follow", d."OtDate",
              d."G" AS "significantFindings",
              d."C" AS "investigationResults",
              d."F" AS "conditionAtDischarge",
              d."E" AS "followUp",
              a."PatientName", a."Age", a."AgeType", a."Sex", a."PhoneNo", a."Add1", a."Add2", a."Add3",
              a."AdmitionDate", a."AdmitionTime", a."BedId",
              a."UCDoctor1Id", a."UCDoctor2Id",
              b."Bed", di."Department" AS "DepartmentName"
         FROM "discert" d
         LEFT JOIN "admition" a ON a."AdmitionId" = d."AdmitionId" AND a."hospital_id" = d."hospital_id"
         LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = a."hospital_id"
         LEFT JOIN "departmentindoor" di ON di."DepartmentId" = a."DepartmentId" AND di."hospital_id" = a."hospital_id"
        WHERE d."DisCerId" = $1 AND d."hospital_id" = $2::integer
        LIMIT 1`,
      disCerId,
      tenant.hospitalId
    )
    const row = cert[0]
    if (!row) {
      return NextResponse.json({ success: false, message: 'Discharge certificate not found' }, { status: 404 })
    }

    const registrationId = `D-${disCerId}`

    const [medicines, emr] = await Promise.all([
      prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT "SlNo", "Medicine", "dose", "unit", "days", "Type"
           FROM "discertdtl"
          WHERE "DisCerId" = $1 AND "hospital_id" = $2::integer
          ORDER BY "SlNo" NULLS LAST`,
        disCerId,
        tenant.hospitalId
      ),
      // Four detail tables keyed on the D- registration, matching the advice
      // editor. Blank text is dropped so a certificate with padded rows does
      // not print empty bullets.
      prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT 'diagnosis' AS kind, "diagonisis" AS text, "SlNo" FROM "diadtl"
          WHERE "RegistrationId" = $1 AND "hospital_id" = $2::integer
         UNION ALL
         SELECT 'complaints', "chief", "SlNo" FROM "chiefdtl"
          WHERE "RegistrationId" = $1 AND "hospital_id" = $2::integer
         UNION ALL
         SELECT 'pastHistory', "pasthistory", "SlNo" FROM "pasthistorydtl"
          WHERE "RegistrationId" = $1 AND "hospital_id" = $2::integer
         UNION ALL
         SELECT 'investigations', "Invest", "SlNo" FROM "invstdtl"
          WHERE "RegistrationId" = $1 AND "hospital_id" = $2::integer
         ORDER BY 1, 3 NULLS LAST`,
        registrationId,
        tenant.hospitalId
      ),
    ])

    const emrBlock = {
      diagnosis: [] as string[],
      complaints: [] as string[],
      pastHistory: [] as string[],
      investigations: [] as string[],
    }
    for (const r of emr as unknown as { kind: string; text: string | null }[]) {
      const t = (r.text ?? '').trim()
      if (!t) continue
      if (r.kind in emrBlock) (emrBlock as Record<string, string[]>)[r.kind].push(t)
    }

    const doctorIds = [row.UCDoctor1Id, row.UCDoctor2Id].map((v) => Number(v ?? 0)).filter((n) => n > 0)
    const doctors = doctorIds.length
      ? await prisma.$queryRawUnsafe<{ DoctorId: number; Doctor: string | null }[]>(
          `SELECT "DoctorId", "Doctor" FROM "doctormaster" WHERE "DoctorId" = ANY($1::int[]) AND "hospital_id" = $2::integer ORDER BY "DoctorId"`,
          doctorIds,
          tenant.hospitalId
        )
      : []
    const docName = (id: unknown) =>
      (doctors.find((d) => Number(d.DoctorId) === Number(id ?? 0))?.Doctor ?? '').trim()

    // Linked records for the same admission, used as fallback when this
    // certificate's own lists are empty: other certificates' EMR blocks and
    // the admission's diagnostic cases with their ordered (non-cancelled)
    // tests. Everything stays inside the tenant.
    let related: { otherCertificates: RelatedEmrCert[]; labCases: RelatedLabCase[] } = {
      otherCertificates: [],
      labCases: [],
    }
    const admitionId = String(row.AdmitionId ?? '').trim()
    if (admitionId) {
      try {
        const others = await prisma.$queryRawUnsafe<
          { DisCerId: string; DisCerNo: string | null; DisCerDate: string | null }[]
        >(
          `SELECT "DisCerId", "DisCerNo", "DisCerDate" FROM "discert"
            WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer AND "DisCerId" <> $3
            ORDER BY "DisCerDate" DESC NULLS LAST, "DisCerId" DESC LIMIT 5`,
          admitionId,
          tenant.hospitalId,
          disCerId
        )
        if (others.length > 0) {
          const regIds = others.map((o) => `D-${o.DisCerId}`)
          const linked = await prisma.$queryRawUnsafe<{ reg: string; kind: string; text: string | null }[]>(
            `SELECT "RegistrationId" AS reg, 'diagnosis' AS kind, "diagonisis" AS text FROM "diadtl"
              WHERE "RegistrationId" = ANY($1::text[]) AND "hospital_id" = $2::integer
             UNION ALL
             SELECT "RegistrationId", 'complaints', "chief" FROM "chiefdtl"
              WHERE "RegistrationId" = ANY($1::text[]) AND "hospital_id" = $2::integer
             UNION ALL
             SELECT "RegistrationId", 'pastHistory', "pasthistory" FROM "pasthistorydtl"
              WHERE "RegistrationId" = ANY($1::text[]) AND "hospital_id" = $2::integer
             UNION ALL
             SELECT "RegistrationId", 'investigations', "Invest" FROM "invstdtl"
              WHERE "RegistrationId" = ANY($1::text[]) AND "hospital_id" = $2::integer
             ORDER BY 1, 2`,
            regIds,
            tenant.hospitalId
          )
          related.otherCertificates = others.map((o) => {
            const reg = `D-${o.DisCerId}`
            const mine = linked.filter((r) => r.reg === reg)
            return {
              disCerId: o.DisCerId,
              disCerNo: o.DisCerNo,
              disCerDate: o.DisCerDate ? String(o.DisCerDate).slice(0, 10) : null,
              emr: {
                diagnosis: cleanTexts(mine, 'diagnosis'),
                complaints: cleanTexts(mine, 'complaints'),
                pastHistory: cleanTexts(mine, 'pastHistory'),
                investigations: cleanTexts(mine, 'investigations'),
              },
            }
          }).filter((o) =>
            o.emr.diagnosis.length + o.emr.complaints.length + o.emr.pastHistory.length + o.emr.investigations.length > 0
          )
        }

        const labCases = await prisma.$queryRawUnsafe<
          { CaseId: string; CaseNo: string | null; CaseDate: string | null }[]
        >(
          `SELECT "CaseId", "CaseNo", "CaseDate" FROM "case01"
            WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer
            ORDER BY "CaseDate" DESC NULLS LAST, "CaseId" DESC LIMIT 10`,
          admitionId,
          tenant.hospitalId
        )
        const caseIds = labCases.map((c) => c.CaseId).filter(Boolean)
        if (caseIds.length > 0) {
          const dtls = await prisma.$queryRawUnsafe<
            { CaseId: string | null; TestId: string | null; CancelTast: string | null }[]
          >(
            `SELECT "CaseId", "TestId", "CancelTast" FROM "casedtl01"
              WHERE "CaseId" = ANY($1::text[]) AND "hospital_id" = $2::integer`,
            caseIds,
            tenant.hospitalId
          )
          const live = dtls.filter(
            (d) => d.CaseId && d.TestId && String(d.CancelTast ?? '').toUpperCase() !== 'Y' && String(d.CancelTast ?? '') !== '1'
          )
          const testIds = [...new Set(live.map((d) => parseInt(String(d.TestId), 10)).filter((n) => Number.isFinite(n)))]
          const masters = testIds.length
            ? await prisma.$queryRawUnsafe<{ TestId: number; Test: string | null; ReportingName: string | null }[]>(
                `SELECT "TestId", "Test", "ReportingName" FROM "test"
                  WHERE "TestId" = ANY($1::int[]) AND "hospital_id" = $2::integer`,
                testIds,
                tenant.hospitalId
              )
            : []
          const nameOf = new Map<number, string>(
            masters.map((m) => [Number(m.TestId), String(m.ReportingName || m.Test || '').trim() || `Test #${m.TestId}`])
          )
          const byCase = new Map<string, string[]>()
          for (const d of live) {
            const tid = parseInt(String(d.TestId), 10)
            const name = nameOf.get(tid) ?? `Test #${d.TestId}`
            const arr = byCase.get(String(d.CaseId)) ?? []
            if (!arr.includes(name)) arr.push(name)
            byCase.set(String(d.CaseId), arr)
          }
          related.labCases = labCases
            .map((c) => ({
              caseId: c.CaseId,
              caseNo: c.CaseNo,
              caseDate: c.CaseDate ? String(c.CaseDate).slice(0, 10) : null,
              tests: byCase.get(c.CaseId) ?? [],
            }))
            .filter((c) => c.tests.length > 0)
        }
      } catch {
        // Related lookup is best-effort: the certificate itself still loads.
        related = { otherCertificates: [], labCases: [] }
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        ...row,
        hospital_id: undefined,
        registrationId,
        primaryDoctor: docName(row.UCDoctor1Id),
        referringDoctor: docName(row.UCDoctor2Id),
        medicines,
        emr: emrBlock,
        related,
      },
    })
  } catch (e) {
    console.error('discert detail error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}

/**
 * The four free-text blocks are named for readers on the way in and stored in
 * single-letter columns. Without this map the UPDATE would quote the friendly
 * name as a column and every block save would fail on an unknown identifier.
 */
const BLOCK_COLUMN: Record<string, string> = {
  significantFindings: 'G',
  investigationResults: 'C',
  conditionAtDischarge: 'F',
  followUp: 'E',
}

/** Fields the header form owns. Anything not listed here cannot be written. */
const HEADER_FIELDS = [
  'DisCerNo',
  'DisCerDate',
  'DisCerTime',
  'DiscType',
  'OTTypeId',
  'Remarks',
  'Follow',
  'OtDate',
  'significantFindings',
  'investigationResults',
  'conditionAtDischarge',
  'followUp',
] as const

export async function PUT(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await ctx.params
  const disCerId = decodeURIComponent(String(id ?? '')).trim()
  if (!disCerId) {
    return NextResponse.json({ success: false, message: 'id is required' }, { status: 400 })
  }

  let body: Body
  try {
    body = ((await request.json()) ?? {}) as Body
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    // Ownership first: a certificate outside the tenant must not be updatable,
    // and this is the only proof of it.
    const owner = await prisma.$queryRawUnsafe<{ DisCerId: string }[]>(
      `SELECT "DisCerId" FROM "discert" WHERE "DisCerId" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
      disCerId,
      tenant.hospitalId
    )
    if (!owner[0]) {
      return NextResponse.json({ success: false, message: 'Discharge certificate not found' }, { status: 404 })
    }

    // An absent key leaves the column untouched; an explicit "" clears it.
    // Legacy's PUT sent the whole form, so a field the user never opened was
    // written back as empty and silently blanked.
    const sets: string[] = []
    const params: unknown[] = []
    let i = 1

    for (const field of HEADER_FIELDS) {
      if (!(field in body)) continue
      const raw = body[field]
      const column = BLOCK_COLUMN[field] ?? field
      let value: unknown
      switch (field) {
        case 'DisCerNo':
        case 'DisCerTime':
        case 'Remarks':
          value = str(raw, field === 'Remarks' ? 100 : 15)
          break
        case 'DiscType':
        case 'OTTypeId':
          value = intOrNull(raw)
          break
        case 'DisCerDate':
        case 'Follow':
        case 'OtDate':
          value = isoDay(raw)
          break
        default:
          value = str(raw, 8000)
      }
      // A blank DiscType or OTTypeId would be stored as NULL, but the column is
      // only ever compared for equality and the legacy form always sent a
      // number, so normalise "not set" to 0 rather than leaving NULL.
      if ((field === 'DiscType' || field === 'OTTypeId') && value === null) value = 0
      if (value === null) {
        sets.push(`"${column}" = NULL`)
        continue
      }
      // The three date columns are timestamps in the database.
      const isDate = field === 'DisCerDate' || field === 'Follow' || field === 'OtDate'
      params.push(value)
      sets.push(`"${column}" = $${i}${isDate ? '::date' : ''}`)
      i += 1
    }

    if (sets.length === 0) {
      return NextResponse.json({ success: true, data: { DisCerId: disCerId, updated: 0 } })
    }

    params.push(disCerId, tenant.hospitalId)
    const res = await prisma.$executeRawUnsafe(
      `UPDATE "discert" SET ${sets.join(', ')} WHERE "DisCerId" = $${i} AND "hospital_id" = $${i + 1}::integer`,
      ...params
    )

    return NextResponse.json({ success: true, data: { DisCerId: disCerId, updated: res } })
  } catch (e) {
    console.error('discert update error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await ctx.params
  const disCerId = decodeURIComponent(String(id ?? '')).trim()
  if (!disCerId) {
    return NextResponse.json({ success: false, message: 'id is required' }, { status: 400 })
  }

  try {
    // One transaction: the header, its medicine lines and its four EMR detail
    // sets all go together. Legacy deleted only the header and left the
    // orphaned lines behind.
    const deleted = await prisma.$transaction(async (tx) => {
      const owner = await tx.$queryRawUnsafe<{ DisCerId: string }[]>(
        `SELECT "DisCerId" FROM "discert" WHERE "DisCerId" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
        disCerId,
        tenant.hospitalId
      )
      if (!owner[0]) return 0

      const registrationId = `D-${disCerId}`
      await tx.$executeRawUnsafe(
        `DELETE FROM "discertdtl" WHERE "DisCerId" = $1 AND "hospital_id" = $2::integer`,
        disCerId,
        tenant.hospitalId
      )
      for (const table of ['diadtl', 'chiefdtl', 'pasthistorydtl', 'invstdtl']) {
        await tx.$executeRawUnsafe(
          `DELETE FROM "${table}" WHERE "RegistrationId" = $1 AND "hospital_id" = $2::integer`,
          registrationId,
          tenant.hospitalId
        )
      }
      return tx.$executeRawUnsafe(
        `DELETE FROM "discert" WHERE "DisCerId" = $1 AND "hospital_id" = $2::integer`,
        disCerId,
        tenant.hospitalId
      )
    }, { maxWait: 10000, timeout: 20000 })

    if (deleted === 0) {
      return NextResponse.json({ success: false, message: 'Discharge certificate not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data: { DisCerId: disCerId, deleted } })
  } catch (e) {
    console.error('discert delete error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
