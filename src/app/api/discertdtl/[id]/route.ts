import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Discharge advice medicines, read and written per certificate.
 *
 * The rows live in `discertdtl`, which has no primary key, so identity is
 * (`DisCerId`, `SlNo`) and `SlNo` is re-numbered from 1 on every replace.
 * Legacy's `PUT /discertdtl/bulk/:id` did a delete-then-insert too, but it
 * accepted the caller's own SlNo values, so deleting the middle of a list
 * left a gap and the print page sorted on it.
 *
 * The `Type` column is what legacy's print actually shows (`Type || Medicine`),
 * so a line entered as free text is stored in `Medicine` and surfaced through
 * the same helper. Both are kept on round-trip so nothing is lost.
 */

type Line = { Medicine?: unknown; Type?: unknown; dose?: unknown; unit?: unknown; days?: unknown }

function clean(v: unknown, max: number): string | null {
  const s = String(v ?? '').trim()
  return s ? s.slice(0, max) : null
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
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT "SlNo", "Medicine", "dose", "unit", "days", "Type"
         FROM "discertdtl"
        WHERE "DisCerId" = $1 AND "hospital_id" = $2::integer
        ORDER BY "SlNo" NULLS LAST`,
      disCerId,
      tenant.hospitalId
    )
    return NextResponse.json({ success: true, data: rows })
  } catch (e) {
    console.error('discertdtl list error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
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

  let body: { records?: Line[] }
  try {
    body = ((await request.json()) ?? {}) as { records?: Line[] }
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  // A line with nothing in any text column is dropped rather than stored as an
  // empty row: the data already has thousands of those, and they show up as
  // blank bullets on the printed certificate.
  const records = (Array.isArray(body.records) ? body.records : [])
    .map((r) => ({
      Medicine: clean(r.Medicine, 200),
      Type: clean(r.Type, 200),
      dose: clean(r.dose, 200),
      unit: clean(r.unit, 200),
      days: clean(r.days, 200),
    }))
    .filter((r) => r.Medicine || r.Type)

  try {
    const written = await prisma.$transaction(async (tx) => {
      // Ownership is proved through the certificate, not through the detail
      // table, so a line cannot be written to another hospital's certificate.
      const owner = await tx.$queryRawUnsafe<{ DisCerId: string }[]>(
        `SELECT "DisCerId" FROM "discert" WHERE "DisCerId" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
        disCerId,
        tenant.hospitalId
      )
      if (!owner[0]) return -1

      await tx.$executeRawUnsafe(
        `DELETE FROM "discertdtl" WHERE "DisCerId" = $1 AND "hospital_id" = $2::integer`,
        disCerId,
        tenant.hospitalId
      )
      for (let i = 0; i < records.length; i++) {
        const r = records[i]
        await tx.$executeRawUnsafe(
          `INSERT INTO "discertdtl" ("DisCerId", "hospital_id", "SlNo", "Medicine", "unit", "days", "dose", "Type")
           VALUES ($1, $2::integer, $3::integer, $4, $5, $6, $7, $8)`,
          disCerId,
          tenant.hospitalId,
          i + 1,
          r.Medicine,
          r.unit,
          r.days,
          r.dose,
          r.Type
        )
      }
      return records.length
    }, { maxWait: 10000, timeout: 20000 })

    if (written === -1) {
      return NextResponse.json({ success: false, message: 'Discharge certificate not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data: { DisCerId: disCerId, lines: written } })
  } catch (e) {
    console.error('discertdtl save error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
