import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import {
  isRealBed,
  nowTimeText,
  toISODate,
  toIntOrNull,
  toNum,
  VACANT_FREE,
  VACANT_RELEASED,
  VACANT_TAKEN,
} from '@/lib/bed-transfer'

export const dynamic = 'force-dynamic'

/**
 * IPD bed transfers - the data source behind `/BedTransfer` and
 * `/Bed-Transfer/[id]/[mode]` (legacy `GET/POST/PUT/DELETE /admitionbeds`).
 *
 * The legacy screen performed a transfer as four independent requests: insert
 * the new row, mark the new bed occupied, release the previous row, then free
 * the previous bed. Any failure in the middle left the admission, the transfer
 * history and the bed grid disagreeing with each other - and the live table
 * already shows the damage (196 open rows point at beds that are not marked
 * occupied, and `admition.BedId` is out of step with the history on 2,142
 * admissions). `POST` therefore does all of it in one transaction.
 *
 * Every read and write is scoped to the caller's `hospital_id`; a platform
 * (super-admin) session is rejected by `getHospitalSession`.
 *
 * The bed grid and per-admission rules shared with
 * `/api/admition-beds/vacant` live in `@/lib/bed-transfer`; a route module may
 * only export HTTP handlers.
 */

const bad = (message: string, status = 400) =>
  NextResponse.json({ success: false, message }, { status })

/* ------------------------------------------------------------------- reads -- */

/**
 * `GET ?admissionId=` returns the whole screen in one call: the transfer
 * history, the patient's current bed and the admission itself.
 *
 * The current bed is taken from the newest transfer row, not from
 * `admission.BedId`. The legacy form showed `admission.BedId` under "Before
 * Transfer Bed", but nothing in the transfer flow ever wrote that column, so
 * for an admission that has moved beds it displayed the bed the patient left
 * several transfers ago. The admission's own value is still returned as
 * `admissionBed` so the screen can flag the drift instead of hiding it.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const admissionId = (searchParams.get('admissionId') ?? '').trim()
  if (!admissionId) return bad('admissionId is required')

  try {
    // `authentication` is a global user table with no hospital_id, so the Entry By
    // name is resolved on UserId alone. It reveals a display name only.
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT t."SlNo", t."AdmitionId", t."BedId", t."AdmitionDate", t."ReleaseDate",
              t."Release", t."AdmitionTime", t."ReleaseTime", t."ToDayRate", t."Rate",
              t."Userid", t."RMOCh", t."AtttndantCh", t."packagevalid", t."packagestart",
              b."Bed", b."ShortName" AS "BedShortName", b."BedCh", b."Vacant",
              b."AtttndantCh" AS "BedAtttndantCh", b."RMOCh" AS "BedRMOCh", b."TotalCh" AS "BedTotalCh",
              di."DepartmentId", di."Department" AS "DepartmentName",
              u."UserName" AS "EntryBy"
         FROM admitionbed t
         LEFT JOIN bedmaster b
           ON b."BedId" = t."BedId" AND b."hospital_id" = t."hospital_id"
         LEFT JOIN departmentindoor di
           ON di."DepartmentId" = b."DepartmentId" AND di."hospital_id" = t."hospital_id"
         LEFT JOIN authentication u ON u."UserId" = t."Userid"
        WHERE t."AdmitionId" = $1 AND t."hospital_id" = $2::integer
        ORDER BY t."SlNo" ASC`,
      admissionId,
      session.hospitalId
    )

    const admission = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT a."AdmitionId", a."AdmitionNo", a."PatientName", a."PhoneNo",
              a."Age", a."AgeType", a."Sex", a."Add1", a."Status", a."AdmitionDate",
              a."BedId" AS "AdmissionBedId",
              ab."Bed" AS "AdmissionBed",
              a."DepartmentId" AS "AdmissionDepartmentId",
              ad."Department" AS "AdmissionDepartment"
         FROM admition a
         LEFT JOIN bedmaster ab
           ON ab."BedId" = a."BedId" AND ab."hospital_id" = a."hospital_id"
         LEFT JOIN departmentindoor ad
           ON ad."DepartmentId" = a."DepartmentId" AND ad."hospital_id" = a."hospital_id"
        WHERE a."AdmitionId" = $1 AND a."hospital_id" = $2::integer
        LIMIT 1`,
      admissionId,
      session.hospitalId
    )

    if (admission.length === 0) {
      return NextResponse.json(
        { success: false, message: `Admission ${admissionId} was not found` },
        { status: 404 }
      )
    }

    const adm = admission[0]
    // The newest row is where the patient is now. BedId 0 rows are the legacy
    // "--Select--" sentinel, so they are skipped when picking the current bed.
    //
    // Scanned from the end: `rows` is ordered by `SlNo` ascending, so a forward
    // `find` would return the *oldest* open row - the first bed the patient ever
    // had - and the screen would offer to free a bed they left days ago.
    const current =
      [...rows].reverse().find((r) => String(r.Release) === 'N' && isRealBed(toIntOrNull(r.BedId))) ?? null
    const latest = rows.length > 0 ? rows[rows.length - 1] : null

    return NextResponse.json({
      success: true,
      data: rows,
      current: current ?? latest,
      admission: adm,
      // True when the admission row and the transfer history disagree, which is
      // the pre-existing drift this screen otherwise inherited silently.
      bedMismatch:
        current !== null && toIntOrNull(adm.AdmissionBedId) !== toIntOrNull(current.BedId),
    })
  } catch (e) {
    console.error('admition-beds list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/* ------------------------------------------------------------------ create -- */

/**
 * `POST` performs a whole transfer in one transaction:
 *
 * 1. allocate the next `SlNo` for the admission,
 * 2. close the currently open row and free the bed it held,
 * 3. insert the new row as open,
 * 4. mark the new bed occupied,
 * 5. point `admition.BedId` / `DepartmentId` at the new bed.
 *
 * Step 5 is new. The legacy flow never wrote those columns, which is why they
 * disagree with the history on so many admissions; keeping them in step is what
 * stops the bed-status board and the admission register from showing a bed the
 * patient left.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  if (!body) return bad('Request body must be a JSON object')

  const admissionId = String(body.AdmissionId ?? body.admissionId ?? '').trim()
  if (!admissionId) return bad('Admission No is required')

  const bedId = toIntOrNull(body.BedId ?? body.bedId)
  if (!isRealBed(bedId)) return bad('Select a bed before saving')

  const admissionDate = toISODate(body.AdmitionDate)
  const admissionTime = String(body.AdmitionTime ?? '').trim() || nowTimeText()
  const rate = toNum(body.Rate)
  const toDayRate = toNum(body.ToDayRate)
  const rmoCh = toNum(body.RMOCh)
  const attendantCh = toNum(body.AtttndantCh)
  const packageValid = toISODate(body.packagevalid)
  const packageStart = toISODate(body.packagestart)

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // `SlNo` is a per-admission MAX+1 with no sequence behind it, so we take a
        // per-(hospital_id, admissionId) transaction advisory lock instead of a
        // whole-table EXCLUSIVE lock (which stalls concurrent serverless requests
        // and trips Prisma's 5s default timeout).
        await tx.$executeRawUnsafe(
          `SELECT pg_advisory_xact_lock(hashtext($1 || ':' || $2))`,
          String(session.hospitalId),
          admissionId
        )

      const admRows = await tx.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT "AdmitionId", "PatientName", "BedId" FROM admition
          WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`,
        admissionId,
        session.hospitalId
      )
      if (admRows.length === 0) {
        return { error: `Admission ${admissionId} was not found`, status: 404 }
      }

      const bedRows = await tx.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT "BedId", "Bed", "DepartmentId", "Vacant" FROM bedmaster
          WHERE "BedId" = $1 AND "hospital_id" = $2::integer`,
        bedId,
        session.hospitalId
      )
      if (bedRows.length === 0) {
        return { error: `Bed ${bedId} was not found`, status: 404 }
      }
      const bed = bedRows[0]
      if (String(bed.Vacant) === VACANT_TAKEN) {
        return {
          error: `Bed ${bed.Bed ?? bedId} is already occupied. Refresh and pick another bed.`,
          status: 409,
        }
      }

      const [maxRow] = await tx.$queryRawUnsafe<{ maxSlNo: number | null }[]>(
        `SELECT MAX("SlNo") AS "maxSlNo" FROM admitionbed
          WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`,
        admissionId,
        session.hospitalId
      )
      const newSlNo = Number(maxRow?.maxSlNo ?? 0) + 1

      // The open row is the patient's current bed. The legacy released the last
      // row in the list instead, which re-released an already-closed row and
      // freed a bed the patient was no longer in.
      const openRows = await tx.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT "SlNo", "BedId" FROM admitionbed
          WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer
            AND "Release" = 'N' AND COALESCE("BedId", 0) <> 0
          ORDER BY "SlNo" DESC LIMIT 1`,
        admissionId,
        session.hospitalId
      )
      const previous = openRows[0] ?? null
      const previousBedId = previous ? toIntOrNull(previous.BedId) : null
      const movingBed = previousBedId !== null && previousBedId !== bedId

      if (previous && movingBed) {
        await tx.$executeRawUnsafe(
          `UPDATE admitionbed
              SET "Release" = $3, "ReleaseDate" = $4::date, "ReleaseTime" = $5
            WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer AND "SlNo" = $6::integer`,
          admissionId,
          session.hospitalId,
          VACANT_RELEASED,
          new Date(),
          admissionTime,
          Number(previous.SlNo)
        )
        await tx.$executeRawUnsafe(
          `UPDATE bedmaster SET "Vacant" = $3
            WHERE "BedId" = $1 AND "hospital_id" = $2::integer`,
          previousBedId,
          session.hospitalId,
          VACANT_FREE
        )
      }

      const inserted = await tx.$queryRawUnsafe<Record<string, unknown>[]>(
        `INSERT INTO admitionbed
           ("SlNo", "AdmitionId", "BedId", "AdmitionDate", "ReleaseDate", "Release",
            "AdmitionTime", "ReleaseTime", "ToDayRate", "Rate", "Userid",
            "RMOCh", "AtttndantCh", "packagevalid", "packagestart", "hospital_id")
         VALUES ($1::integer, $2, $3::integer, $4::date, NULL, $5,
                 $6, NULL, $7::double precision, $8::double precision, $9::integer,
                 $10::double precision, $11::double precision, $12::date, $13::date, $14::integer)
         RETURNING *`,
        newSlNo,
        admissionId,
        bedId,
        admissionDate ?? new Date(),
        'N',
        admissionTime,
        toDayRate,
        rate,
        session.userId,
        rmoCh,
        attendantCh,
        packageValid ?? new Date('1900-01-01T00:00:00Z'),
        packageStart ?? new Date('1900-01-01T00:00:00Z'),
        session.hospitalId
      )

      // Re-occupying the bed the patient is already in is a no-op, so only touch
      // the grid when the bed actually changes hands.
      if (movingBed || !previous) {
        await tx.$executeRawUnsafe(
          `UPDATE bedmaster SET "Vacant" = $3
            WHERE "BedId" = $1 AND "hospital_id" = $2::integer`,
          bedId,
          session.hospitalId,
          VACANT_TAKEN
        )
      }

      // Keep the admission's own bed pointer in step with the history.
      await tx.$executeRawUnsafe(
        `UPDATE admition SET "BedId" = $3::integer, "DepartmentId" = $4::integer
          WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`,
        admissionId,
        session.hospitalId,
        bedId,
        toIntOrNull(bed.DepartmentId)
      )

      return {
        row: inserted[0],
        releasedSlNo: previous && movingBed ? Number(previous.SlNo) : null,
        releasedBedId: movingBed ? previousBedId : null,
      }
    },
      { maxWait: 10000, timeout: 20000 }
    )

    if ('error' in result && result.error) {
      return NextResponse.json(
        { success: false, message: result.error },
        { status: 'status' in result ? result.status : 400 }
      )
    }

    return NextResponse.json(
      {
        success: true,
        data: result.row,
        message: 'Bed transferred successfully',
        released: result.releasedSlNo,
      },
      { status: 201 }
    )
  } catch (e) {
    console.error('admition-beds create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/* ------------------------------------------------------------------ update -- */

/**
 * `PUT ?admissionId=&slNo=` edits one history row in place - the inline row
 * editor on the transfer-history table. Both the match and the write carry the
 * tenant, so another hospital's row is simply not found.
 *
 * An omitted field keeps its stored value, which is what lets the screen save a
 * rate edit without resending the whole row.
 */
export async function PUT(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const admissionId = (searchParams.get('admissionId') ?? '').trim()
  const slNo = toIntOrNull(searchParams.get('slNo'))
  if (!admissionId) return bad('admissionId is required')
  if (slNo === null) return bad('slNo is required')

  const body = await request.json().catch(() => null)
  if (!body) return bad('Request body must be a JSON object')

  const visitDateRaw = body.AdmitionDate === undefined ? null : String(body.AdmitionDate ?? '').trim()
  const releaseDateRaw = body.ReleaseDate === undefined ? null : String(body.ReleaseDate ?? '').trim()
  if (visitDateRaw && !toISODate(visitDateRaw)) return bad('AdmitionDate must be YYYY-MM-DD')
  if (releaseDateRaw && !toISODate(releaseDateRaw)) return bad('ReleaseDate must be YYYY-MM-DD')

  const releaseRaw = body.Release === undefined ? null : String(body.Release ?? '').trim().toUpperCase()
  if (releaseRaw !== null && releaseRaw !== 'Y' && releaseRaw !== 'N') {
    return bad('Release must be Y or N')
  }

  try {
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `UPDATE admitionbed
          SET "BedId"        = COALESCE($3::integer, "BedId"),
              "AdmitionDate" = COALESCE($4::date, "AdmitionDate"),
              "AdmitionTime" = COALESCE($5, "AdmitionTime"),
              "Rate"         = COALESCE($6::double precision, "Rate"),
              "ToDayRate"    = COALESCE($7::double precision, "ToDayRate"),
              "ReleaseDate"  = COALESCE($8::date, "ReleaseDate"),
              "ReleaseTime"  = COALESCE($9, "ReleaseTime"),
              "Release"      = COALESCE($10, "Release"),
              "RMOCh"        = COALESCE($11::double precision, "RMOCh"),
              "AtttndantCh"  = COALESCE($12::double precision, "AtttndantCh")
        WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer AND "SlNo" = $13::integer
        RETURNING *`,
      admissionId,
      session.hospitalId,
      toIntOrNull(body.BedId),
      toISODate(visitDateRaw),
      body.AdmitionTime === undefined ? null : String(body.AdmitionTime ?? '').trim(),
      body.Rate === undefined ? null : toNum(body.Rate),
      body.ToDayRate === undefined ? null : toNum(body.ToDayRate),
      releaseDateRaw ? toISODate(releaseDateRaw) : null,
      body.ReleaseTime === undefined ? null : String(body.ReleaseTime ?? '').trim(),
      releaseRaw,
      body.RMOCh === undefined ? null : toNum(body.RMOCh),
      body.AtttndantCh === undefined ? null : toNum(body.AtttndantCh),
      slNo
    )

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, message: `Transfer row ${slNo} was not found` },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      data: rows[0],
      message: 'Transfer updated successfully',
    })
  } catch (e) {
    console.error('admition-beds update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/* ------------------------------------------------------------------ delete -- */

/**
 * `DELETE ?admissionId=&slNo=` removes one history row.
 *
 * If the deleted row was the open one, the bed it held is freed and the
 * admission is re-pointed at whatever bed the remaining history says, so a
 * delete cannot leave an occupied bed with no patient in it.
 */
export async function DELETE(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const admissionId = (searchParams.get('admissionId') ?? '').trim()
  const slNo = toIntOrNull(searchParams.get('slNo'))
  if (!admissionId) return bad('admissionId is required')
  if (slNo === null) return bad('slNo is required')

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(
          `SELECT pg_advisory_xact_lock(hashtext($1 || ':' || $2))`,
          String(session.hospitalId),
          admissionId
        )

      const removed = await tx.$queryRawUnsafe<Record<string, unknown>[]>(
        `DELETE FROM admitionbed
          WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer AND "SlNo" = $3::integer
          RETURNING "SlNo", "BedId", "Release"`,
        admissionId,
        session.hospitalId,
        slNo
      )
      if (removed.length === 0) {
        return { error: `Transfer row ${slNo} was not found`, status: 404 }
      }
      const row = removed[0]
      const wasOpen = String(row.Release) === 'N' && isRealBed(toIntOrNull(row.BedId))

      if (wasOpen) {
        const bedId = toIntOrNull(row.BedId)
        await tx.$executeRawUnsafe(
          `UPDATE bedmaster SET "Vacant" = $3
            WHERE "BedId" = $1 AND "hospital_id" = $2::integer`,
          bedId,
          session.hospitalId,
          VACANT_FREE
        )
        // Fall back to the newest surviving row so the admission still names a
        // real bed after its current one is removed.
        const fallback = await tx.$queryRawUnsafe<Record<string, unknown>[]>(
          `SELECT t."BedId", b."DepartmentId" FROM admitionbed t
             LEFT JOIN bedmaster b
               ON b."BedId" = t."BedId" AND b."hospital_id" = t."hospital_id"
            WHERE t."AdmitionId" = $1 AND t."hospital_id" = $2::integer
              AND COALESCE(t."BedId", 0) <> 0
            ORDER BY t."SlNo" DESC LIMIT 1`,
          admissionId,
          session.hospitalId
        )
        const fb = fallback[0]
        await tx.$executeRawUnsafe(
          `UPDATE admition SET "BedId" = $3::integer, "DepartmentId" = $4::integer
            WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`,
          admissionId,
          session.hospitalId,
          toIntOrNull(fb?.BedId),
          toIntOrNull(fb?.DepartmentId)
        )
      }

      return { removed: row }
    },
      { maxWait: 10000, timeout: 20000 }
    )

    if ('error' in result && result.error) {
      return NextResponse.json(
        { success: false, message: result.error },
        { status: 'status' in result ? result.status : 400 }
      )
    }

    return NextResponse.json({
      success: true,
      data: result.removed,
      message: 'Transfer deleted successfully',
    })
  } catch (e) {
    console.error('admition-beds delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
