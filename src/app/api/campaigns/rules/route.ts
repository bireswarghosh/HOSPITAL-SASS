import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { DEFAULT_RATE_PER_SECOND, MAX_RATE_PER_SECOND } from '@/lib/campaigns'
import { sendEnabled } from '@/lib/whatsapp-gateway'
import {
  MAX_TEST_NUMBERS,
  normaliseTestNumbers,
  readBroadcastRules,
  saveBroadcastRules,
} from '@/lib/whatsapp-broadcast-rules'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/campaigns/rules` - the numbers and rules behind the Broadcast Rules
 * popup: pacing ceiling, the admin test numbers, whether live sending is on, and
 * the four rules enforced by the campaign endpoints.
 */
export async function GET() {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const [settings, stored] = await Promise.all([
    prisma.whatsapp_settings.findFirst({
      where: { hospital_id: tenant.hospitalId, is_active: 1 },
      orderBy: { id: 'desc' },
      select: { admin_phone: true },
    }),
    readBroadcastRules(tenant.hospitalId),
  ])

  return NextResponse.json({
    success: true,
    data: {
      defaultRatePerSecond: stored.defaultRate || DEFAULT_RATE_PER_SECOND,
      maxRatePerSecond: MAX_RATE_PER_SECOND,
      maxTestNumbers: MAX_TEST_NUMBERS,
      testNumbers: stored.testNumbers,
      adminPhone: settings?.admin_phone ?? null,
      sendingEnabled: sendEnabled(),
      rules: [
        {
          key: 'test',
          title: 'Test numbers first, approval required',
          detail: `Every campaign first sends the message to the saved test numbers (max ${MAX_TEST_NUMBERS}). Nothing reaches patients until an admin approves the test in the popup.`,
        },
        {
          key: 'rate',
          title: 'Message pacing',
          detail: `Messages leave the gateway one at a time, paced at the chosen rate. The hard ceiling is ${MAX_RATE_PER_SECOND} messages per second (default ${DEFAULT_RATE_PER_SECOND}).`,
        },
        {
          key: 'expiry',
          title: 'Expired schedules are closed',
          detail:
            'When a scheduled time passes before dispatch, the campaign is marked done and is never sent — it will not fire later by accident.',
        },
        {
          key: 'stop',
          title: 'Stop and resend remaining',
          detail:
            'An admin can stop a running campaign at any moment. The sent recipients are remembered, and a resend continues from the remaining list only.',
        },
      ],
    },
  })
}

/**
 * `PUT /api/campaigns/rules` - saves the test numbers (max 5) and the default
 * pacing for this hospital.
 */
export async function PUT(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const rawNumbers = Array.isArray(body.testNumbers) ? body.testNumbers : []
  const cleaned = rawNumbers.map((n) => String(n ?? '').replace(/\D/g, '')).filter(Boolean)
  if (cleaned.length > MAX_TEST_NUMBERS) {
    return NextResponse.json(
      { success: false, message: `You can save at most ${MAX_TEST_NUMBERS} test numbers.` },
      { status: 400 }
    )
  }
  const invalid = cleaned.filter((n) => n.length < 8 || n.length > 15)
  if (invalid.length > 0) {
    return NextResponse.json(
      { success: false, message: 'Every test number must be a valid phone number (8–15 digits).' },
      { status: 400 }
    )
  }
  // Duplicates are simply collapsed rather than rejected.
  const testNumbers = normaliseTestNumbers(cleaned)

  const saved = await saveBroadcastRules(tenant.hospitalId, {
    testNumbers,
    defaultRate: body.defaultRate as number,
  })

  return NextResponse.json({
    success: true,
    message:
      testNumbers.length > 0
        ? `Saved ${testNumbers.length} test number${testNumbers.length === 1 ? '' : 's'}.`
        : 'Test numbers cleared — the WhatsApp admin number will receive the test message.',
    data: saved,
  })
}
