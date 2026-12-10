import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { resolveHospitalByCode } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

type RzpPublicRow = {
  id: number
  hospital_id: number | null
  razorpay_key: string | null
  razorpay_secret: string | null
}

/**
 * `GET /api/v1/razorpay-settings` - returns the public Razorpay Key ID for the
 * patient's / caller's hospital (scoped by patient Bearer token, staff session,
 * `?hospital_id=`, or `?hospital_code=`). Matches legacy `/api/v1/razorpay-settings`.
 * Never exposes `razorpay_secret` to patients or unauthenticated callers.
 */
export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url)
    const qHospitalId = Number(url.searchParams.get('hospital_id'))
    const qHospitalCode = url.searchParams.get('hospital_code') ?? url.searchParams.get('hospitalCode') ?? ''

    const patientSession = await getPatientSession()
    const staffSession = patientSession ? null : await getHospitalSession()

    let hospitalId: number | null =
      Number.isInteger(qHospitalId) && qHospitalId > 0 ? qHospitalId : null

    if (!hospitalId && qHospitalCode.trim()) {
      const h = await resolveHospitalByCode(qHospitalCode.trim())
      if (h) hospitalId = h.hospital_id
    }
    if (!hospitalId && patientSession) {
      hospitalId = await resolvePatientHospital(patientSession)
    }
    if (!hospitalId && staffSession) {
      hospitalId = staffSession.hospitalId
    }

    const rows = await prisma.$queryRawUnsafe<RzpPublicRow[]>(
      hospitalId
        ? `SELECT id, hospital_id, razorpay_key, razorpay_secret
             FROM appointment_booking_app_rozerpaysecrect
            WHERE hospital_id = $1 OR hospital_id IS NULL
            ORDER BY (hospital_id IS NULL) ASC, id DESC
            LIMIT 1`
        : `SELECT id, hospital_id, razorpay_key, razorpay_secret
             FROM appointment_booking_app_rozerpaysecrect
            ORDER BY (hospital_id IS NULL) DESC, id DESC
            LIMIT 1`,
      ...(hospitalId ? [hospitalId] : [])
    )

    const row = rows[0] ?? null
    const key = row?.razorpay_key ?? ''

    return NextResponse.json({
      success: true,
      razorpay_key: key,
      key_id: key,
      hospital_id: row?.hospital_id ?? hospitalId,
      data: row
        ? {
            id: row.id,
            hospital_id: row.hospital_id ?? hospitalId,
            razorpay_key: key,
            ...(staffSession ? { razorpay_secret: row.razorpay_secret ?? '' } : {}),
          }
        : null,
    })
  } catch (e) {
    console.error('v1 razorpay-settings GET error:', e)
    return NextResponse.json({ success: false, message: 'Failed to load Razorpay settings' }, { status: 500 })
  }
}

/**
 * `PUT /api/v1/razorpay-settings` - authenticated hospital admin updates their
 * hospital's Razorpay Key & Secret.
 */
export async function PUT(request: NextRequest) {
  const staffSession = await getHospitalSession()
  if (!staffSession) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const razorpay_key = typeof body?.razorpay_key === 'string' ? body.razorpay_key.trim() : ''
    const razorpay_secret = typeof body?.razorpay_secret === 'string' ? body.razorpay_secret.trim() : ''
    if (!razorpay_key || !razorpay_secret) {
      return NextResponse.json({ success: false, message: 'razorpay_key and razorpay_secret are required' }, { status: 400 })
    }
    if (razorpay_key.length > 255 || razorpay_secret.length > 255) {
      return NextResponse.json({ success: false, message: 'Key or secret is too long' }, { status: 400 })
    }

    const existing = await prisma.$queryRawUnsafe<Array<{ id: number }>>(
      `SELECT id FROM appointment_booking_app_rozerpaysecrect WHERE hospital_id = $1 ORDER BY id DESC LIMIT 1`,
      staffSession.hospitalId
    )
    if (existing[0]) {
      await prisma.$executeRawUnsafe(
        `UPDATE appointment_booking_app_rozerpaysecrect SET razorpay_key = $1, razorpay_secret = $2, updated_at = NOW() WHERE id = $3`,
        razorpay_key,
        razorpay_secret,
        existing[0].id
      )
      return NextResponse.json({
        success: true,
        message: 'Razorpay settings updated successfully',
        data: { id: existing[0].id, hospital_id: staffSession.hospitalId, razorpay_key },
      })
    } else {
      const inserted = await prisma.$queryRawUnsafe<Array<{ id: number }>>(
        `INSERT INTO appointment_booking_app_rozerpaysecrect (hospital_id, razorpay_key, razorpay_secret) VALUES ($1, $2, $3) RETURNING id`,
        staffSession.hospitalId,
        razorpay_key,
        razorpay_secret
      )
      return NextResponse.json({
        success: true,
        message: 'Razorpay settings saved successfully',
        data: { id: inserted[0]?.id ?? 1, hospital_id: staffSession.hospitalId, razorpay_key },
      })
    }
  } catch (e) {
    console.error('v1 razorpay-settings PUT error:', e)
    return NextResponse.json({ success: false, message: 'Failed to save Razorpay settings' }, { status: 500 })
  }
}
