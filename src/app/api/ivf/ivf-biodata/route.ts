import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { savePhoto } from '@/lib/ivf-photo-storage'
import { parseIvfForm, validateIvfPayload } from '@/lib/ivf-biodata'

/**
 * IVF Biodata Master - list and create.
 *
 * `ivfbiodata` carries `@@ignore` in the Prisma schema (no primary key), so
 * every query here is raw SQL, matching the other legacy-backed routes.
 *
 * The legacy router answered this endpoint with a bare
 * `SELECT * FROM ivfbiodata` and ignored `page`, `limit`, `search` and all four
 * advanced filters, so the page's search, advanced search and pagination were
 * decorative. They are implemented for real here.
 */

/** Every column the page can read. */
const SELECT = `
  "IVFId", "IVFNo", "IVFDate", "Type", "Name", "Age", "Add1", "Add2", "Add3",
  "Complexion", "EyeColour", "BloodGroup", "Height", "Weight", "Document",
  "Occupation", "PhoneNo", "WName", "WAge", "WAdd1", "WAdd2", "WAdd3",
  "WComplexion", "WEyeColour", "WBloodGroup", "WHeight", "WWeight", "WDocument",
  "WOccupation", "WPhoneNo", "HusbandName", "AgentName",
  "HusbandPhoto", "WifePhoto", "hospital_id"
`

type Row = Record<string, unknown>

const MAX_LIMIT = 100

/**
 * Builds the tenant-scoped WHERE clause.
 *
 * `search` takes precedence over the individual filters, matching the legacy
 * page, where a non-empty general search replaced the advanced filters entirely.
 */
function buildWhere(params: URLSearchParams): { sql: string; values: unknown[] } {
  const clauses: string[] = []
  const args: unknown[] = []

  const search = (params.get('search') ?? '').trim()
  const filters = {
    ivfNo: (params.get('ivfNo') ?? '').trim(),
    name: (params.get('name') ?? '').trim(),
    phoneNo: (params.get('phoneNo') ?? '').trim(),
    bloodGroup: (params.get('bloodGroup') ?? '').trim(),
  }

  const push = (value: unknown) => {
    args.push(value)
    // +1: $1 is already taken by hospital_id, which the caller prepends.
    return `$${args.length + 1}`
  }

  if (search) {
    // "Search IVF No or Name..." - widened to the phone columns too, since a
    // PATIENT row lists the wife in the Name column and searching her name
    // should find the row.
    const p = push(`%${search}%`)
    clauses.push(
      `("IVFNo" ILIKE ${p} OR "Name" ILIKE ${p} OR "WName" ILIKE ${p} OR "PhoneNo" ILIKE ${p} OR "WPhoneNo" ILIKE ${p})`
    )
  } else {
    if (filters.ivfNo) {
      const p = push(`%${filters.ivfNo}%`)
      clauses.push(`"IVFNo" ILIKE ${p}`)
    }
    if (filters.name) {
      const p = push(`%${filters.name}%`)
      clauses.push(`("Name" ILIKE ${p} OR "WName" ILIKE ${p})`)
    }
    if (filters.phoneNo) {
      const p = push(`%${filters.phoneNo}%`)
      clauses.push(`("PhoneNo" ILIKE ${p} OR "WPhoneNo" ILIKE ${p})`)
    }
    if (filters.bloodGroup) {
      const p = push(`%${filters.bloodGroup}%`)
      clauses.push(`("BloodGroup" ILIKE ${p} OR "WBloodGroup" ILIKE ${p})`)
    }
  }

  return { sql: clauses.length ? ` AND ${clauses.join(' AND ')}` : '', values: args }
}

export async function GET(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const params = new URL(request.url).searchParams
  const page = Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1)
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(params.get('limit') ?? '10', 10) || 10))
  const offset = (page - 1) * limit

  const { sql, values } = buildWhere(params)
  const args = [tenant.hospitalId, ...values]

  const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
    `SELECT COUNT(*)::int AS total FROM "ivfbiodata" WHERE "hospital_id" = $1::integer${sql}`,
    ...args
  )
  const total = Number(countRows[0]?.total ?? 0)

  const rows = await prisma.$queryRawUnsafe<Row[]>(
    `SELECT ${SELECT}
       FROM "ivfbiodata"
      WHERE "hospital_id" = $1::integer${sql}
      ORDER BY "IVFDate" DESC NULLS LAST, "IVFId" DESC
      LIMIT $${args.length + 1}::integer OFFSET $${args.length + 2}::integer`,
    ...args,
    limit,
    offset
  )

  return NextResponse.json({
    success: true,
    data: rows,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  })
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ success: false, message: 'Expected a multipart form' }, { status: 400 })
  }

  const payload = parseIvfForm(form)
  const invalid = validateIvfPayload(payload)
  if (invalid) return NextResponse.json({ success: false, message: invalid }, { status: 400 })

  // IVFNo is the operator-facing "Registration No" the list shows and the
  // advanced search filters on, so it has to be unique per tenant. The column
  // cannot carry a unique index (the one pre-existing row stores ''), so this
  // is checked in the app where the clash can be reported.
  const clash = await prisma.$queryRawUnsafe<{ n: number }[]>(
    'SELECT COUNT(*)::int AS n FROM "ivfbiodata" WHERE "hospital_id" = $1::integer AND "IVFNo" = $2',
    tenant.hospitalId,
    payload.IVFNo
  )
  if (Number(clash[0]?.n ?? 0) > 0) {
    return NextResponse.json(
      { success: false, message: `Registration No ${payload.IVFNo} already exists` },
      { status: 409 }
    )
  }

  /**
   * `IVFId` is the internal key and is generated here, never taken from the
   * form. The legacy router generated `IVF${Date.now()}`; the column is
   * VarChar(20) and that scheme can collide inside a millisecond, so a
   * sequence plus a random suffix is used instead. The operator still types the
   * registration number into `IVFNo`, which is what the UI shows.
   */
  const idRows = await prisma.$queryRawUnsafe<{ IVFId: string }[]>(
    `SELECT 'IVF' || TO_CHAR(NOW(), 'YY') || LPAD((NEXTVAL('ivfbiodata_ivfid_seq'))::text, 6, '0')
            || UPPER(SUBSTRING(MD5(RANDOM()::text || CLOCK_TIMESTAMP()::text) FROM 1 FOR 4)) AS "IVFId"`
  )
  const ivfId = idRows[0]?.IVFId
  if (!ivfId) {
    return NextResponse.json({ success: false, message: 'Could not allocate an IVF id' }, { status: 500 })
  }

  let husbandPhoto: string | null = null
  let wifePhoto: string | null = null
  try {
    husbandPhoto = await savePhoto(form.get('husbandPhoto') as File | null, ivfId, 'husband')
    wifePhoto = await savePhoto(form.get('wifePhoto') as File | null, ivfId, 'wife')
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Photo rejected' },
      { status: 400 }
    )
  }

  await prisma.$executeRawUnsafe(
    `INSERT INTO "ivfbiodata" (
       "IVFId", "IVFNo", "IVFDate", "Type", "Name", "Age", "Add1", "Complexion",
       "EyeColour", "BloodGroup", "Height", "Weight", "Occupation", "PhoneNo",
       "WName", "WAge", "WAdd1", "WComplexion", "WEyeColour", "WBloodGroup",
       "WHeight", "WWeight", "WOccupation", "WPhoneNo", "HusbandName", "AgentName",
       "HusbandPhoto", "WifePhoto", "hospital_id"
     ) VALUES (
       $1::varchar, $2::varchar, $3::timestamp, $4::varchar, $5::varchar, $6::integer,
       $7::varchar, $8::varchar, $9::varchar, $10::varchar, $11::varchar, $12::varchar,
       $13::varchar, $14::varchar, $15::varchar, $16::integer, $17::varchar, $18::varchar,
       $19::varchar, $20::varchar, $21::varchar, $22::varchar, $23::varchar, $24::varchar,
       $25::varchar, $26::varchar, $27::text, $28::text, $29::integer
     )`,
    ivfId,
    payload.IVFNo,
    `${payload.IVFDate} 00:00:00`,
    payload.Type,
    payload.Name,
    payload.Age,
    payload.Add1,
    payload.Complexion,
    payload.EyeColour,
    payload.BloodGroup,
    payload.Height,
    payload.Weight,
    payload.Occupation,
    payload.PhoneNo,
    payload.WName,
    payload.WAge,
    payload.WAdd1,
    payload.WComplexion,
    payload.WEyeColour,
    payload.WBloodGroup,
    payload.WHeight,
    payload.WWeight,
    payload.WOccupation,
    payload.WPhoneNo,
    payload.HusbandName,
    payload.AgentName,
    husbandPhoto,
    wifePhoto,
    tenant.hospitalId
  )

  return NextResponse.json({ success: true, data: { IVFId: ivfId } }, { status: 201 })
}
