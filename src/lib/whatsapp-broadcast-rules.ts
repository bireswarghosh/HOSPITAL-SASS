import 'server-only'
import { prisma } from '@/lib/prisma'
import { DEFAULT_RATE_PER_SECOND, clampRate } from '@/lib/campaigns'

/**
 * Per-hospital broadcast rules, stored as one JSON value in `tenant_setting`
 * (the app's existing key/value store, so no migration is needed).
 *
 * - `test_numbers`: up to 5 numbers that receive the test message before a
 *   campaign is allowed to start. Empty falls back to the WhatsApp admin number.
 * - `default_rate`: pacing remembered from the Broadcast Rules popup.
 */
export const RULES_SETTING_KEY = 'whatsapp_broadcast_rules'
export const MAX_TEST_NUMBERS = 5

export type BroadcastRules = {
  testNumbers: string[]
  defaultRate: number
}

const onlyDigits = (value: unknown) => String(value ?? '').replace(/\D/g, '')

/** Keeps E.164-ish numbers, de-duplicates, and caps at five. */
export function normaliseTestNumbers(input: unknown): string[] {
  const list = Array.isArray(input) ? input : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of list) {
    const digits = onlyDigits(item)
    if (digits.length < 8 || digits.length > 15) continue
    if (seen.has(digits)) continue
    seen.add(digits)
    out.push(digits)
    if (out.length >= MAX_TEST_NUMBERS) break
  }
  return out
}

export async function readBroadcastRules(hospitalId: number): Promise<BroadcastRules> {
  const row = await prisma.tenant_setting.findFirst({
    where: { hospital_id: hospitalId, key: RULES_SETTING_KEY },
    select: { value: true },
  })
  if (!row?.value) return { testNumbers: [], defaultRate: DEFAULT_RATE_PER_SECOND }
  try {
    const parsed = JSON.parse(row.value) as { testNumbers?: unknown; defaultRate?: unknown }
    return {
      testNumbers: normaliseTestNumbers(parsed.testNumbers),
      defaultRate: clampRate(parsed.defaultRate),
    }
  } catch {
    return { testNumbers: [], defaultRate: DEFAULT_RATE_PER_SECOND }
  }
}

export async function saveBroadcastRules(
  hospitalId: number,
  rules: BroadcastRules
): Promise<BroadcastRules> {
  const clean: BroadcastRules = {
    testNumbers: normaliseTestNumbers(rules.testNumbers),
    defaultRate: clampRate(rules.defaultRate),
  }
  const value = JSON.stringify(clean)
  const existing = await prisma.tenant_setting.findFirst({
    where: { hospital_id: hospitalId, key: RULES_SETTING_KEY },
    select: { id: true },
  })
  if (existing) {
    await prisma.tenant_setting.update({
      where: { id: existing.id },
      data: { value, updated_at: new Date() },
    })
  } else {
    await prisma.tenant_setting.create({
      data: { hospital_id: hospitalId, key: RULES_SETTING_KEY, value },
    })
  }
  return clean
}
