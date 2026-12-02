import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { savePhoto, deletePhoto } from '@/lib/ivf-photo-storage'
import { parseIvfForm, validateIvfPayload } from '@/lib/ivf-biodata'

/**
 * IVF Biodata Master - update and delete a single record, keyed on `IVFId`.
 *
 * The legacy page PUT and DELETE to `/ivf/ivf-biodata/${IVFNo}` while the router
 * matched `WHERE IVFId = ?`, so every edit updated zero rows and still reported
 * success - and the router had no DELETE route at all. Keying on `IVFId` fixes
 * both, and the row count is checked so a miss is a 404 rather than a lie.
 */

type Context = { params: Promise<{ ivfId: string }> }

type Row = {
  IVFId: string
  IVFNo: string | null
  HusbandPhoto: string | null
  WifePhoto: string | null
}

export async function PUT(request: NextRequest, context: Context) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { ivfId } = await context.params

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ success: false, message: 'Expected a multipart form' }, { status: 400 })
  }

  const payload = parseIvfForm(form)
  const invalid = validateIvfPayload(payload)
  if (invalid) return NextResponse.json({ success: false, message: invalid }, { status: 400 })

  const existing = await prisma.$queryRawUnsafe<Row[]>(
    'SELECT "IVFId", "IVFNo", "HusbandPhoto", "WifePhoto" FROM "ivfbiodata" WHERE "IVFId" = $1 AND "hospital_id" = $2::integer',
    ivfId,
    tenant.hospitalId
  )
  const current = existing[0]
  if (!current) {
    return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 })
  }

  // Registration No is editable here (the legacy form only disabled the field
  // while editing, which is why the id it keyed on could never be corrected),
  // so the clash check has to skip this row.
  if (payload.IVFNo !== current.IVFNo) {
    const clash = await prisma.$queryRawUnsafe<{ n: number }[]>(
      'SELECT COUNT(*)::int AS n FROM "ivfbiodata" WHERE "hospital_id" = $1::integer AND "IVFNo" = $2 AND "IVFId" <> $3',
      tenant.hospitalId,
      payload.IVFNo,
      ivfId
    )
    if (Number(clash[0]?.n ?? 0) > 0) {
      return NextResponse.json(
        { success: false, message: `Registration No ${payload.IVFNo} already exists` },
        { status: 409 }
      )
    }
  }

  // A row with no new file keeps the photo it already has; the legacy form sent
  // a null photo on every edit, which would have blanked the existing image.
  let husbandPhoto = current.HusbandPhoto
  let wifePhoto = current.WifePhoto
  try {
    husbandPhoto = (await savePhoto(form.get('husbandPhoto') as File | null, ivfId, 'husband')) ?? husbandPhoto
    wifePhoto = (await savePhoto(form.get('wifePhoto') as File | null, ivfId, 'wife')) ?? wifePhoto
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Photo rejected' },
      { status: 400 }
    )
  }

  // If the update below fails, the freshly written files are unreferenced, so
  // they are removed again rather than left on disk.
  const replacedHusband = husbandPhoto !== current.HusbandPhoto ? current.HusbandPhoto : null
  const replacedWife = wifePhoto !== current.WifePhoto ? current.WifePhoto : null
  const discardNewPhotos = async () => {
    if (replacedHusband) await deletePhoto(husbandPhoto)
    if (replacedWife) await deletePhoto(wifePhoto)
  }

  // Add2/Add3/Document/WDocument are absent from the form, so they are not in
  // the SET list and keep their stored values.
  const affected = await prisma.$executeRawUnsafe(
    `UPDATE "ivfbiodata" SET
       "IVFNo" = $3::varchar,
       "IVFDate" = $4::timestamp,
       "Type" = $5::varchar,
       "Name" = $6::varchar, "Age" = $7::integer, "Add1" = $8::varchar,
       "Complexion" = $9::varchar, "EyeColour" = $10::varchar,
       "BloodGroup" = $11::varchar, "Height" = $12::varchar, "Weight" = $13::varchar,
       "Occupation" = $14::varchar, "PhoneNo" = $15::varchar,
       "WName" = $16::varchar, "WAge" = $17::integer, "WAdd1" = $18::varchar,
       "WComplexion" = $19::varchar, "WEyeColour" = $20::varchar,
       "WBloodGroup" = $21::varchar, "WHeight" = $22::varchar, "WWeight" = $23::varchar,
       "WOccupation" = $24::varchar, "WPhoneNo" = $25::varchar,
       "HusbandName" = $26::varchar, "AgentName" = $27::varchar,
       "HusbandPhoto" = $28::text, "WifePhoto" = $29::text
     WHERE "IVFId" = $1 AND "hospital_id" = $2::integer`,
    ivfId,
    tenant.hospitalId,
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
    wifePhoto
  )

  if (affected === 0) {
    await discardNewPhotos()
    return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 })
  }

  // Only once the row points at the new files are the superseded ones removed.
  if (replacedHusband) await deletePhoto(replacedHusband)
  if (replacedWife) await deletePhoto(replacedWife)

  return NextResponse.json({ success: true, data: { IVFId: ivfId } })
}

export async function DELETE(_request: NextRequest, context: Context) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { ivfId } = await context.params

  // Read the photo names before the delete, so the files can be cleaned up
  // only when the row really belonged to this tenant and really went away.
  const existing = await prisma.$queryRawUnsafe<Row[]>(
    'SELECT "IVFId", "IVFNo", "HusbandPhoto", "WifePhoto" FROM "ivfbiodata" WHERE "IVFId" = $1 AND "hospital_id" = $2::integer',
    ivfId,
    tenant.hospitalId
  )
  if (!existing[0]) {
    return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 })
  }

  const affected = await prisma.$executeRawUnsafe(
    'DELETE FROM "ivfbiodata" WHERE "IVFId" = $1 AND "hospital_id" = $2::integer',
    ivfId,
    tenant.hospitalId
  )
  if (affected === 0) {
    return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 })
  }

  await deletePhoto(existing[0].HusbandPhoto)
  await deletePhoto(existing[0].WifePhoto)

  return NextResponse.json({ success: true })
}
