import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * EMR writes, ported from legacy `POST /emr/bulk`, `PUT /emr/bulk`
 * (`lords_backend-main/routes/emr.router.js`).
 *
 * Payload shape is legacy's: `{ RegistrationId, VisitId, admissionid,
 * pastHistory:[{pasthistory}], diagnosis:[{diagonisis}],
 * medicine:[{Medicine}], complaints:[{chief}], investigations:[{Invest}],
 * adviceMedicine:[{advmed,dose,nodays,dunit}] }`.
 * (The editor's tab names follow the legacy mapping: the Advice tab writes
 * `opdmed.Medicine`, the Medicine tab writes `advmeddtl` rows.)
 *
 * Legacy differences worth naming:
 *
 * 1. Every write first proves the registration belongs to the caller's
 *    hospital - legacy filtered detail rows by `RegistrationId` alone.
 * 2. POST appends: new rows are numbered from `MAX(SlNo)+1` per table.
 *    Legacy's POST deleted everything first and then inserted only the new
 *    rows, wiping the rows it had just been asked to keep.
 * 3. PUT replaces: all six tables are cleared for the registration and the
 *    provided full sets are re-inserted renumbered from 1, like legacy's PUT.
 * 4. `hospital_id` is stamped on every inserted row. The legacy tables gained
 *    that column during the SaaS migration; without it, freshly saved EMR rows
 *    were invisible to every tenant-scoped report.
 * 5. A blank `VisitId`/`admissionid` falls back to the value the existing rows
 *    already carry, so an edit no longer detaches the record from its visit or
 *    admission.
 */

type BulkBody = {
  RegistrationId?: unknown
  VisitId?: unknown
  admissionid?: unknown
  pastHistory?: { pasthistory?: unknown }[]
  diagnosis?: { diagonisis?: unknown }[]
  medicine?: { Medicine?: unknown }[]
  complaints?: { chief?: unknown }[]
  investigations?: { Invest?: unknown }[]
  adviceMedicine?: { advmed?: unknown; dose?: unknown; nodays?: unknown; dunit?: unknown }[]
}

const TABLES = [
  'pasthistorydtl',
  'diadtl',
  'chiefdtl',
  'invstdtl',
  'opdmed',
  'advmeddtl',
] as const

type TableMeta = { admissionid: string | null; visitId: number | null }

async function assertOwnership(registrationId: string, hospitalId: number): Promise<boolean> {
  const owner = await prisma.patientregistration.findFirst({
    where: { hospital_id: hospitalId, RegistrationId: registrationId },
    select: { RegistrationId: true },
  })
  return owner !== null
}

function text(v: unknown): string | null {
  const s = String(v ?? '').trim()
  return s ? s : null
}

async function maxSlNo(table: string, registrationId: string): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<{ m: number | null }[]>(
    `SELECT MAX("SlNo")::int AS m FROM "${table}" WHERE "RegistrationId" = $1`,
    registrationId
  )
  return rows[0]?.m ?? 0
}

/** What the existing row(s) already point at, used when the form leaves it blank. */
async function readTableMeta(table: string, registrationId: string): Promise<TableMeta> {
  try {
    const rows = await prisma.$queryRawUnsafe<{ admissionid: string | null; VisitId: number | null }[]>(
      `SELECT "admissionid", "VisitId" FROM "${table}" WHERE "RegistrationId" = $1
       ORDER BY ("admissionid" IS NULL) ASC, "SlNo" ASC LIMIT 1`,
      registrationId
    )
    return { admissionid: rows[0]?.admissionid ?? null, visitId: rows[0]?.VisitId ?? null }
  } catch {
    return { admissionid: null, visitId: null }
  }
}

async function authed(request: NextRequest) {
  const session = await getSession()
  if (!session) return { error: NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 }) }
  const tenant = await getTenant()
  if (!tenant) return { error: NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 }) }
  let body: BulkBody
  try {
    body = (await request.json()) as BulkBody
  } catch {
    return { error: NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 }) }
  }
  const registrationId = String(body.RegistrationId ?? '').trim()
  if (!registrationId) {
    return { error: NextResponse.json({ success: false, message: 'RegistrationId is required' }, { status: 400 }) }
  }
  return { tenant, body, registrationId }
}

function parseVisitId(value: unknown): number | null {
  const n = parseInt(String(value ?? ''), 10)
  return Number.isNaN(n) ? null : n
}

export async function POST(request: NextRequest) {
  const ctx = await authed(request)
  if ('error' in ctx) return ctx.error
  const { tenant, body, registrationId } = ctx

  if (!(await assertOwnership(registrationId, tenant.hospitalId))) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }

  const requestedVisitId = parseVisitId(body.VisitId)
  const requestedAdmission = text(body.admissionid)

  try {
    await prisma.$transaction(async (tx) => {
      const insert = async (table: string, cols: string[], vals: unknown[]) => {
        const meta = await readTableMeta(table, registrationId)
        const visitId = requestedVisitId ?? meta.visitId
        const admissionid = requestedAdmission ?? meta.admissionid
        await tx.$executeRawUnsafe(
          `INSERT INTO "${table}" ("RegistrationId", "VisitId", "hospital_id", ${cols
            .map((c) => `"${c}"`)
            .join(', ')}, "admissionid") VALUES ($1, $2, $3, ${cols
            .map((_, i) => `$${i + 4}`)
            .join(', ')}, $${cols.length + 4})`,
          registrationId,
          visitId,
          tenant.hospitalId,
          ...vals,
          admissionid
        )
      }

      for (const item of body.pastHistory ?? []) {
        const v = text(item.pasthistory)
        if (!v) continue
        await insert('pasthistorydtl', ['pasthistory', 'SlNo'], [v, (await maxSlNo('pasthistorydtl', registrationId)) + 1])
      }
      for (const item of body.diagnosis ?? []) {
        const v = text(item.diagonisis)
        if (!v) continue
        await insert('diadtl', ['diagonisis', 'SlNo'], [v, (await maxSlNo('diadtl', registrationId)) + 1])
      }
      for (const item of body.medicine ?? []) {
        const v = text(item.Medicine)
        if (!v) continue
        await insert('opdmed', ['Medicine', 'SlNo'], [v, (await maxSlNo('opdmed', registrationId)) + 1])
      }
      for (const item of body.complaints ?? []) {
        const v = text(item.chief)
        if (!v) continue
        await insert('chiefdtl', ['chief', 'SlNo'], [v, (await maxSlNo('chiefdtl', registrationId)) + 1])
      }
      for (const item of body.investigations ?? []) {
        const v = text(item.Invest)
        if (!v) continue
        await insert('invstdtl', ['Invest', 'SlNo'], [v, (await maxSlNo('invstdtl', registrationId)) + 1])
      }
      for (const item of body.adviceMedicine ?? []) {
        const v = text(item.advmed)
        if (!v) continue
        await insert(
          'advmeddtl',
          ['advmed', 'dose', 'nodays', 'dunit', 'SlNo'],
          [v, text(item.dose), text(item.nodays), text(item.dunit), (await maxSlNo('advmeddtl', registrationId)) + 1]
        )
      }
    })
    return NextResponse.json({ success: true, message: 'EMR records saved successfully' })
  } catch (e) {
    console.error('[emr/bulk POST] failed', e)
    return NextResponse.json({ success: false, message: 'Could not save EMR records' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  const ctx = await authed(request)
  if ('error' in ctx) return ctx.error
  const { tenant, body, registrationId } = ctx

  if (!(await assertOwnership(registrationId, tenant.hospitalId))) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }

  const requestedVisitId = parseVisitId(body.VisitId)
  const requestedAdmission = text(body.admissionid)

  try {
    // Capture what the existing rows point at *before* the replace, so a blank
    // field in the form cannot detach the record from its visit / admission.
    const meta = new Map<string, TableMeta>()
    for (const table of TABLES) meta.set(table, await readTableMeta(table, registrationId))

    await prisma.$transaction(async (tx) => {
      for (const table of TABLES) {
        await tx.$executeRawUnsafe(`DELETE FROM "${table}" WHERE "RegistrationId" = $1`, registrationId)
      }

      const insertMany = async (table: string, cols: string[], rows: (string | null)[][]) => {
        const metaForTable = meta.get(table) ?? { admissionid: null, visitId: null }
        const visitId = requestedVisitId ?? metaForTable.visitId
        const admissionid = requestedAdmission ?? metaForTable.admissionid
        let slNo = 0
        for (const vals of rows) {
          slNo += 1
          await tx.$executeRawUnsafe(
            `INSERT INTO "${table}" ("RegistrationId", "VisitId", "hospital_id", ${cols
              .map((c) => `"${c}"`)
              .join(', ')}, "SlNo", "admissionid") VALUES ($1, $2, $3, ${cols
              .map((_, i) => `$${i + 4}`)
              .join(', ')}, $${cols.length + 4}, $${cols.length + 5})`,
            registrationId,
            visitId,
            tenant.hospitalId,
            ...vals,
            slNo,
            admissionid
          )
        }
      }

      await insertMany(
        'pasthistorydtl',
        ['pasthistory'],
        (body.pastHistory ?? []).map((i) => [text(i.pasthistory)]).filter((r) => r[0] !== null)
      )
      await insertMany(
        'diadtl',
        ['diagonisis'],
        (body.diagnosis ?? []).map((i) => [text(i.diagonisis)]).filter((r) => r[0] !== null)
      )
      await insertMany(
        'opdmed',
        ['Medicine'],
        (body.medicine ?? []).map((i) => [text(i.Medicine)]).filter((r) => r[0] !== null)
      )
      await insertMany(
        'chiefdtl',
        ['chief'],
        (body.complaints ?? []).map((i) => [text(i.chief)]).filter((r) => r[0] !== null)
      )
      await insertMany(
        'invstdtl',
        ['Invest'],
        (body.investigations ?? []).map((i) => [text(i.Invest)]).filter((r) => r[0] !== null)
      )
      await insertMany(
        'advmeddtl',
        ['advmed', 'dose', 'nodays', 'dunit'],
        (body.adviceMedicine ?? [])
          .map((i) => [text(i.advmed), text(i.dose), text(i.nodays), text(i.dunit)])
          .filter((r) => r[0] !== null)
      )
    })
    return NextResponse.json({ success: true, message: 'EMR records updated successfully' })
  } catch (e) {
    console.error('[emr/bulk PUT] failed', e)
    return NextResponse.json({ success: false, message: 'Could not update EMR records' }, { status: 500 })
  }
}
