import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { computeAmount, toIntOrNull } from '@/lib/doctor-visit'

export const dynamic = 'force-dynamic'

/**
 * Single IPD doctor visit - update and delete.
 *
 * `DoctorVisitId` is a string like `000618/26-27`, so it arrives percent-encoded
 * in the path and is decoded before use. Both verbs are gated on the caller's
 * `hospital_id` in the same statement as the mutation, so a guessed id belonging
 * to another tenant reports 404 rather than confirming it exists.
 *
 * The amount rule is shared with the collection route via `@/lib/doctor-visit`.
 */

type Params = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: Params) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const doctorVisitId = decodeURIComponent(id ?? '').trim()
  if (!doctorVisitId) {
    return NextResponse.json({ success: false, message: 'Doctor visit id is required' }, { status: 400 })
  }

  try {
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT v.*, d."Doctor" AS "DoctorName",
              a."PatientName", a."PhoneNo", a."Age", a."Sex", a."Add1", a."MStatus",
              ar."Area" AS "AreaName", b."Bed" AS "BedName"
         FROM doctorvisit v
         LEFT JOIN doctormaster d ON d."DoctorId" = v."DoctorId" AND d."hospital_id" = v."hospital_id"
         LEFT JOIN admition a ON a."AdmitionId" = v."AdmitionId" AND a."hospital_id" = v."hospital_id"
         LEFT JOIN area ar ON ar."AreaId" = a."AreaId"
         LEFT JOIN bedmaster b ON b."BedId" = a."BedId"
        WHERE v."DoctorVisitId" = $1 AND v."hospital_id" = $2::integer`,
      doctorVisitId,
      session.hospitalId
    )
    if (rows.length === 0) {
      return NextResponse.json({ success: false, message: 'Doctor visit not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data: rows[0] })
  } catch (e) {
    console.error('doctor-visit detail error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest, { params }: Params) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const doctorVisitId = decodeURIComponent(id ?? '').trim()
  if (!doctorVisitId) {
    return NextResponse.json({ success: false, message: 'Doctor visit id is required' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  if (!body) {
    return NextResponse.json({ success: false, message: 'Request body must be a JSON object' }, { status: 400 })
  }

  try {
    // The tenant guard is the first statement, so a row from another hospital is
    // never read, let alone updated.
    const existing = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT "DoctorVisitId", "Rate", "NoOfVisit", "payAmount" FROM doctorvisit
        WHERE "DoctorVisitId" = $1 AND "hospital_id" = $2::integer`,
      doctorVisitId,
      session.hospitalId
    )
    if (existing.length === 0) {
      return NextResponse.json({ success: false, message: 'Doctor visit not found' }, { status: 404 })
    }

    // Only these columns are writable. `Amount` is recomputed from the rate and
    // quantity the server just read, so it can never be set independently.
    const rate = body.Rate === undefined ? Number(existing[0].Rate ?? 0) : Number(body.Rate) || 0
    const noOfVisit =
      body.NoOfVisit === undefined
        ? Number(existing[0].NoOfVisit ?? 1)
        : toIntOrNull(body.NoOfVisit) ?? 1

    const visitDateRaw = String(body.VisitDate ?? '').trim().slice(0, 10)
    const visitDate = /^\d{4}-\d{2}-\d{2}$/.test(visitDateRaw) ? visitDateRaw : null
    if (visitDateRaw && visitDate === null) {
      return NextResponse.json({ success: false, message: 'VisitDate must be YYYY-MM-DD' }, { status: 400 })
    }

    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `UPDATE doctorvisit
          SET "DoctorId"      = COALESCE($3::integer, "DoctorId"),
              "Rate"          = $4::double precision,
              "NoOfVisit"     = $5::integer,
              "Amount"        = $6::double precision,
              "VisitDate"     = COALESCE($7::date, "VisitDate"),
              "VisitTime"     = COALESCE($8, "VisitTime"),
              "TypeOfVisit"   = COALESCE(NULLIF($9, ''), "TypeOfVisit"),
              "VUNIT"         = COALESCE($10, "VUNIT"),
              "Package"       = COALESCE($11, "Package"),
              "payAmount"     = $12::double precision,
              "Adv1"          = COALESCE($13, "Adv1"),
              "Adv2"          = COALESCE($14, "Adv2")
        WHERE "DoctorVisitId" = $1 AND "hospital_id" = $2::integer
        RETURNING *`,
      doctorVisitId,
      session.hospitalId,
      toIntOrNull(body.DoctorId),
      rate,
      noOfVisit,
      computeAmount(rate, noOfVisit),
      visitDate,
      body.VisitTime === undefined ? null : String(body.VisitTime ?? '').trim(),
      body.TypeOfVisit === undefined ? '' : String(body.TypeOfVisit ?? '').trim(),
      body.VUNIT === undefined ? null : String(body.VUNIT ?? '').trim(),
      body.Package === undefined ? null : String(body.Package ?? '').trim(),
      // An omitted field keeps its stored value, so a partial edit (say, only
      // the rate) cannot silently blank the doctor's payout.
      body.payAmount === undefined
        ? Number(existing[0].payAmount ?? 0)
        : Number(body.payAmount) || 0,
      body.Adv1 === undefined ? null : String(body.Adv1 ?? ''),
      body.Adv2 === undefined ? null : String(body.Adv2 ?? '')
    )

    return NextResponse.json({
      success: true,
      data: rows[0],
      message: 'Doctor visit updated successfully',
    })
  } catch (e) {
    console.error('doctor-visit update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const doctorVisitId = decodeURIComponent(id ?? '').trim()
  if (!doctorVisitId) {
    return NextResponse.json({ success: false, message: 'Doctor visit id is required' }, { status: 400 })
  }

  try {
    const rows = await prisma.$queryRawUnsafe<{ DoctorVisitId: string }[]>(
      `DELETE FROM doctorvisit
        WHERE "DoctorVisitId" = $1 AND "hospital_id" = $2::integer
        RETURNING "DoctorVisitId"`,
      doctorVisitId,
      session.hospitalId
    )
    if (rows.length === 0) {
      return NextResponse.json({ success: false, message: 'Doctor visit not found' }, { status: 404 })
    }
    return NextResponse.json({
      success: true,
      message: 'Doctor visit deleted successfully',
      data: rows[0],
    })
  } catch (e) {
    console.error('doctor-visit delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
