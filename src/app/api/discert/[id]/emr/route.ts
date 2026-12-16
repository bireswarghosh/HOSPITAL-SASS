import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * The four text blocks of a discharge summary that live in the shared EMR
 * detail tables, keyed on `RegistrationId = 'D-' + DisCerId`.
 *
 * Legacy wrote these through `POST /emr/bulk`, which appends on POST, and the
 * discharge editor only ever used POST. Saving the advice page twice therefore
 * doubled the diagnosis list. The advice screen needs "here is the whole
 * summary, replace it", so PUT replaces the four sets and numbers them from 1
 * - which is what the editor's behaviour implies.
 *
 * Ownership is proved through the certificate in `discert`, not through
 * `patientregistration`: a discharge registration id does not exist there, so
 * the generic EMR endpoints would reject every call.
 */

const TABLES = {
  diagnosis: { table: 'diadtl', column: 'diagonisis' },
  complaints: { table: 'chiefdtl', column: 'chief' },
  pastHistory: { table: 'pasthistorydtl', column: 'pasthistory' },
  investigations: { table: 'invstdtl', column: 'Invest' },
} as const

type Key = keyof typeof TABLES

function cleanList(v: unknown, max = 8000): string[] {
  if (!Array.isArray(v)) return []
  return v
    .map((row) => {
      // Legacy posted the already-mapped payload through, so accept both
      // `[{ diagonisis: "x" }]` and a bare `["x"]`. Object.values() on a
      // string yields its characters, so a scalar has to be handled first or
      // "x" would be stored as "0".
      if (typeof row === 'string') return row.trim().slice(0, max)
      if (typeof row === 'number' || typeof row === 'boolean') return String(row).slice(0, max)
      if (row && typeof row === 'object') {
        const first = Object.values(row as Record<string, unknown>)[0]
        if (first === undefined || first === null) return ''
        return String(first).trim().slice(0, max)
      }
      return ''
    })
    .filter(Boolean)
}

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

  let body: Record<string, unknown>
  try {
    body = ((await request.json()) ?? {}) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const registrationId = `D-${disCerId}`
  const wanted = (Object.keys(TABLES) as Key[]).filter((k) => k in body)

  try {
    const result = await prisma.$transaction(async (tx) => {
      const owner = await tx.$queryRawUnsafe<{ DisCerId: string }[]>(
        `SELECT "DisCerId" FROM "discert" WHERE "DisCerId" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
        disCerId,
        tenant.hospitalId
      )
      if (!owner[0]) return null

      let written = 0
      for (const key of wanted) {
        const { table, column } = TABLES[key]
        const rows = cleanList(body[key])

        await tx.$executeRawUnsafe(
          `DELETE FROM "${table}" WHERE "RegistrationId" = $1 AND "hospital_id" = $2::integer`,
          registrationId,
          tenant.hospitalId
        )
        for (let i = 0; i < rows.length; i++) {
          await tx.$executeRawUnsafe(
            `INSERT INTO "${table}" ("RegistrationId", "hospital_id", "SlNo", "VisitId", "${column}")
             VALUES ($1, $2::integer, $3::integer, NULL, $4)`,
            registrationId,
            tenant.hospitalId,
            i + 1,
            rows[i]
          )
          written += 1
        }
      }
      return { written }
    }, { maxWait: 10000, timeout: 20000 })

    if (!result) {
      return NextResponse.json({ success: false, message: 'Discharge certificate not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data: { registrationId, ...result } })
  } catch (e) {
    console.error('discharge emr save error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
