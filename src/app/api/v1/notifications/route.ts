import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { sendPushNotification } from '@/lib/firebase'

export const dynamic = 'force-dynamic'

/**
 * Port of legacy `GET /notifications` from notification.router.js — returns
 * the newest broadcast log plus unread count, with the same filters.
 */
export async function GET(req: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const sp = req.nextUrl.searchParams
    const limit = Math.min(500, Math.max(1, Number(sp.get('limit')) || 100))
    const category = (sp.get('category') ?? '').trim()
    const targetType = (sp.get('target_type') ?? '').trim()
    const unreadOnly = sp.get('unreadOnly')
    const search = (sp.get('search') ?? '').trim()

    const where: Record<string, unknown> = {}
    if (category && category !== 'all') where.category = category
    if (targetType) where.target_type = targetType
    if (unreadOnly === 'true' || unreadOnly === '1') where.is_read = 0
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ]
    }

    // Strict tenant scope: legacy rows with a NULL hospital are not shown to any
  // tenant (they predate tenancy and belong to the default hospital).
  const hospitalScope = { hospital_id: session.hospitalId }
    const scopedWhere = { AND: [where, hospitalScope] }
    const scopedUnread = { AND: [{ is_read: 0 }, hospitalScope] }

    const [data, count, unread] = await Promise.all([
      // Explicit select: the PostgreSQL notifications table predates the
      // hospital_id column added in schema.prisma, so `select *` fails.
      prisma.notifications.findMany({
        where: scopedWhere,
        select: {
          id: true,
          title: true,
          description: true,
          redirect_link: true,
          image_url: true,
          video_url: true,
          target_type: true,
          target_ids: true,
          category: true,
          booking_id: true,
          is_read: true,
          push_status: true,
          success_count: true,
          failure_count: true,
          created_at: true,
          updated_at: true,
        },
        orderBy: { created_at: 'desc' },
        take: limit,
      }),
      prisma.notifications.count({ where: scopedWhere }),
      prisma.notifications.count({ where: scopedUnread }),
    ])

    return NextResponse.json({
      success: true,
      data,
      count,
      unreadCount: unread,
      // Kept for the older Next client that read this spelling.
      unread_count: unread,
    })
  } catch (err) {
    console.error('Notifications list error:', err)
    return NextResponse.json({ success: false, message: 'Failed to load notifications' }, { status: 500 })
  }
}

type TokenRow = { fcm_token: string | null }

async function resolveTokens(targetType: string, targetIds: number[]): Promise<string[]> {
  let rows: TokenRow[] = []

  if (targetType === 'all' || targetType === 'patients') {
    rows = await prisma.appointment_booking_app_patient.findMany({
      where: { fcm_token: { not: null } },
      select: { fcm_token: true },
    })
  } else if (targetType === 'doctors') {
    rows = await prisma.doctormaster.findMany({
      where: { fcm_token: { not: null } },
      select: { fcm_token: true },
    })
  } else if (targetType === 'individual_patient' && targetIds.length > 0) {
    rows = await prisma.appointment_booking_app_patient.findMany({
      where: { id: { in: targetIds }, fcm_token: { not: null } },
      select: { fcm_token: true },
    })
  } else if (targetType === 'individual_doctor' && targetIds.length > 0) {
    rows = await prisma.doctormaster.findMany({
      where: { DoctorId: { in: targetIds }, fcm_token: { not: null } },
      select: { fcm_token: true },
    })
  }

  return rows
    .map((r) => (r.fcm_token ?? '').trim())
    .filter((t) => t.length > 10)
}

/**
 * Port of legacy `POST /notifications` — saves the broadcast, resolves the
 * audience's FCM tokens, dispatches pushes and records success/failure counts.
 */
export async function POST(req: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) {
      return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
    }

    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const description =
      typeof (body.description ?? body.body ?? body.message) === 'string'
        ? String(body.description ?? body.body ?? body.message).trim()
        : ''
    if (!title || !description) {
      return NextResponse.json(
        { success: false, message: 'Title and description/body are required' },
        { status: 400 }
      )
    }

    const targetType =
      (typeof body.target_type === 'string' && body.target_type) ||
      (typeof body.recipientType === 'string' && body.recipientType) ||
      'all'
    const category =
      (typeof body.category === 'string' && body.category) ||
      (typeof body.notificationType === 'string' && body.notificationType) ||
      'marketing'
    const redirectLink =
      (typeof body.redirect_link === 'string' && body.redirect_link) ||
      (typeof body.targetScreen === 'string' && body.targetScreen) ||
      '/home'
    const imageUrl = typeof body.image_url === 'string' ? body.image_url.trim() : ''
    const rawIds = body.target_ids ?? body.recipientIds
    const targetIds = Array.isArray(rawIds)
      ? rawIds.map(Number).filter((n) => Number.isFinite(n))
      : rawIds != null && Number.isFinite(Number(rawIds))
        ? [Number(rawIds)]
        : []

    const notification = await prisma.notifications.create({
      data: {
        hospital_id: session.hospitalId,
        title: title.slice(0, 255),
        description,
        redirect_link: redirectLink,
        image_url: imageUrl || null,
        target_type: targetType,
        target_ids: targetIds.length ? targetIds : undefined,
        category,
        push_status: 'sent',
        is_read: 0,
      },
    })

    const tokens = await resolveTokens(targetType, targetIds)
    let successCount = 0
    const data = {
      redirect_link: redirectLink,
      image_url: imageUrl,
      type: targetType,
      category,
      notificationId: String(notification.id),
    }

    await Promise.all(
      tokens.map(async (token) => {
        const res = await sendPushNotification(token, title, description, data)
        if (res) successCount += 1
      })
    )

    await prisma.notifications.update({
      where: { id: notification.id },
      data: { success_count: successCount, failure_count: tokens.length - successCount },
    })

    return NextResponse.json({
      success: true,
      message: 'Push notification broadcasted successfully',
      data: {
        id: notification.id,
        title,
        description,
        target_type: targetType,
        category,
        redirect_link: redirectLink,
        tokens: tokens.length,
        successCount,
      },
    })
  } catch (err) {
    console.error('Notification send error:', err)
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Failed to send notification' },
      { status: 500 }
    )
  }
}
