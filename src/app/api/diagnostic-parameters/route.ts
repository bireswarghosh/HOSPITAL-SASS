import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { FIELD_BY_COL, castFor, emptyFor } from '@/lib/diagnostic-parameter-fields'

export const dynamic = 'force-dynamic'

const TABLE = 'dparamitersetup'

async function readRow(hospitalId: number) {
  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM ${TABLE} WHERE "hospital_id" = $1::integer ORDER BY "ParamiterId" ASC LIMIT 1`,
    hospitalId
  )
  return rows[0] ?? null
}

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  try {
    const row = await readRow(session.hospitalId)
    return NextResponse.json({
      success: true,
      data: row,
      ParamiterId: row?.ParamiterId ?? null,
      exists: row !== null,
    })
  } catch (e) {
    console.error('diagnostic parameters read error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * The screen is a singleton settings form, so PUT updates the single row and
 * POST only ever runs when the table is empty.
 */
async function save(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ success: false, message: 'Invalid payload' }, { status: 400 })
  }

  // Whitelist: silently ignore anything that is not a known column.
  const sets: string[] = []
  const params: unknown[] = []
  const submitted: string[] = []
  const tooLong: string[] = []
  for (const [col, raw] of Object.entries(body)) {
    if (col === 'ParamiterId') continue
    const field = FIELD_BY_COL.get(col)
    if (!field) continue

    let value: string | number | null
    if (raw === '' || raw === null || raw === undefined) {
      value = emptyFor(field.type)
    } else if (field.type === 'int' || field.type === 'float') {
      const n = Number(raw)
      if (!Number.isFinite(n)) continue
      value = n
    } else if (field.type === 'yn') {
      // Tolerate checkbox/boolean input from any client.
      const s = raw === true || raw === 1 ? 'Y' : raw === false || raw === 0 ? 'N' : String(raw)
      const up = s.trim().toUpperCase()
      if (up !== 'Y' && up !== 'N') continue
      value = up
    } else {
      value = String(raw)
    }

    // varchar(n) in the live table: reject rather than let Postgres 500.
    if (field.max !== undefined && typeof value === 'string' && value.length > field.max) {
      tooLong.push(`${field.label} (max ${field.max} characters)`)
      continue
    }

    params.push(value)
    submitted.push(col)
    sets.push(`"${col}" = $${params.length}${castFor(field.type)}`)
  }

  if (tooLong.length) {
    return NextResponse.json(
      { success: false, message: `Too long: ${tooLong.join(', ')}` },
      { status: 400 }
    )
  }

  if (!sets.length) {
    return NextResponse.json({ success: false, message: 'No known fields supplied' }, { status: 400 })
  }

  const existing = await readRow(session.hospitalId)

  try {
    if (existing) {
      params.push(existing.ParamiterId as number)
      params.push(session.hospitalId)
      await prisma.$executeRawUnsafe(
        `UPDATE ${TABLE} SET ${sets.join(', ')} WHERE "ParamiterId" = $${params.length - 1}::integer AND "hospital_id" = $${params.length}::integer`,
        ...params
      )
    } else {
      // Seed with ParamiterId = 1; the column has no default and no sequence.
      const cols = ['"ParamiterId"', ...submitted.map((c) => `"${c}"`), '"hospital_id"']
      const vals = [1, ...params, session.hospitalId]
      const placeholders = cols.map((_, i) => `$${i + 1}${i === cols.length - 1 ? '::integer' : ''}`)
      await prisma.$executeRawUnsafe(
        `INSERT INTO ${TABLE} (${cols.join(', ')}) VALUES (${placeholders.join(', ')})`,
        ...vals
      )
    }
    const row = await readRow(session.hospitalId)
    return NextResponse.json({
      success: true,
      message: 'Diagnostic parameters saved successfully',
      data: row,
      ParamiterId: row?.ParamiterId ?? null,
    })
  } catch (e) {
    console.error('diagnostic parameters save error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  return save(request)
}

export async function POST(request: NextRequest) {
  return save(request)
}
