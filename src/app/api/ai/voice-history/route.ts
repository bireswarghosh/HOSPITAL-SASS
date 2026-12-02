import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/** Cap per user; older entries are pruned on insert. */
const MAX_KEEP = 200
const HISTORY_TAKE = 100

const clip = (value: unknown, max: number): string | null => {
  const text = String(value ?? '').trim()
  if (!text) return null
  return text.slice(0, max)
}

/**
 * GET /api/ai/voice-history
 *
 * Returns the signed-in user's own voice-command usage history, newest first.
 * Scoped by hospital_id + user_id, so every user only ever sees their usage.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const rows = await prisma.ai_voice_history.findMany({
    where: { hospital_id: session.hospitalId, user_id: session.userId },
    orderBy: { id: 'desc' },
    take: HISTORY_TAKE,
  })
  return NextResponse.json({
    success: true,
    data: rows.map((row) => ({
      id: row.id,
      original: row.command_original ?? '',
      translated: row.command_translated ?? '',
      lang: row.lang ?? '',
      confidence: row.confidence ?? '',
      title: row.result_title ?? '',
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    })),
    user: { userName: session.userName },
  })
}

/**
 * POST /api/ai/voice-history
 *
 * Logs one voice command for the signed-in user. Body: { original,
 * translated, lang, confidence, resultTitle, success }. Prunes entries beyond
 * the per-user cap so the table cannot grow unbounded.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  let body: Record<string, unknown> = {}
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  const original = clip(body.original, 500)
  if (!original) return NextResponse.json({ success: false, message: 'original is required' }, { status: 400 })

  const row = await prisma.ai_voice_history.create({
    data: {
      hospital_id: session.hospitalId,
      user_id: session.userId,
      user_name: clip(session.userName, 100),
      command_original: original,
      command_translated: clip(body.translated, 500),
      lang: clip(body.lang, 50),
      confidence: clip(body.confidence, 20),
      result_title: clip(body.resultTitle, 255),
      success: Number(body.success ?? 1) ? 1 : 0,
    },
    select: { id: true },
  })

  const keep = await prisma.ai_voice_history.findMany({
    where: { hospital_id: session.hospitalId, user_id: session.userId },
    orderBy: { id: 'desc' },
    take: MAX_KEEP,
    select: { id: true },
  })
  if (keep.length === MAX_KEEP) {
    await prisma.ai_voice_history.deleteMany({
      where: { hospital_id: session.hospitalId, user_id: session.userId, id: { lt: keep[keep.length - 1].id } },
    })
  }
  return NextResponse.json({ success: true, data: { id: row.id } })
}

/**
 * DELETE /api/ai/voice-history
 *
 * Clears the signed-in user's own voice history. Other users are unaffected.
 */
export async function DELETE() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const deleted = await prisma.ai_voice_history.deleteMany({
    where: { hospital_id: session.hospitalId, user_id: session.userId },
  })
  return NextResponse.json({ success: true, data: { deleted: deleted.count } })
}
