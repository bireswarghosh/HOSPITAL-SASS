import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * Video provider usage + free-minute quota.
 *
 * The three active providers (Agora, ZegoCloud, 100ms) each ship a monthly
 * free allowance (10,000 minutes by default). Minutes are reported when a call
 * ends; this module answers "how much is left this month" and lets the meeting
 * orchestrator skip a provider whose quota is exhausted.
 *
 * Period is `YYYY-MM` in UTC, so the quota resets on the 1st for every provider
 * without a cron job.
 */

export const DEFAULT_MONTHLY_MINUTES = 10_000

export function currentPeriod(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
}

export type ProviderUsage = {
  provider: string
  period: string
  minutes: number
  meetings: number
  limit: number
  remaining: number
  exhausted: boolean
  percent: number
}

function limitFromConfig(config: Record<string, unknown> | null | undefined): number {
  const raw = Number(config?.monthlyMinutes)
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_MONTHLY_MINUTES
}

export async function getProviderUsage(
  provider: string,
  config?: Record<string, unknown> | null
): Promise<ProviderUsage> {
  const period = currentPeriod()
  const limit = limitFromConfig(config)
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ minutes: number; meetings: number }>>(
      `SELECT COALESCE(minutes, 0)::float8 AS minutes, COALESCE(meetings, 0)::int AS meetings
       FROM video_provider_usage WHERE provider = $1 AND period = $2 LIMIT 1`,
      provider,
      period
    )
    const minutes = Number(rows[0]?.minutes ?? 0)
    const meetings = Number(rows[0]?.meetings ?? 0)
    const remaining = Math.max(0, limit - minutes)
    return {
      provider,
      period,
      minutes,
      meetings,
      limit,
      remaining,
      exhausted: limit > 0 && minutes >= limit,
      percent: limit > 0 ? Math.min(100, Math.round((minutes / limit) * 100)) : 0,
    }
  } catch {
    return {
      provider,
      period,
      minutes: 0,
      meetings: 0,
      limit,
      remaining: limit,
      exhausted: false,
      percent: 0,
    }
  }
}

export async function getUsageMap(
  providers: Array<{ key: string; config: Record<string, unknown> }>
): Promise<Record<string, ProviderUsage>> {
  const entries = await Promise.all(
    providers.map(async (p) => [p.key, await getProviderUsage(p.key, p.config)] as const)
  )
  return Object.fromEntries(entries)
}

/** Count a meeting against the provider (minutes are added when the call ends). */
export async function recordMeetingCreated(provider: string): Promise<void> {
  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO video_provider_usage (provider, period, minutes, meetings, updated_at)
       VALUES ($1, $2, 0, 1, now())
       ON CONFLICT (provider, period)
       DO UPDATE SET meetings = video_provider_usage.meetings + 1, updated_at = now()`,
      provider,
      currentPeriod()
    )
  } catch {
    // Usage accounting must never block a consultation.
  }
}

/** Add minutes to a provider's monthly usage (called when a call ends). */
export async function recordMeetingMinutes(provider: string, minutes: number): Promise<void> {
  const value = Math.max(0, Math.min(240, Number(minutes) || 0))
  if (value <= 0) return
  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO video_provider_usage (provider, period, minutes, meetings, updated_at)
       VALUES ($1, $2, $3, 0, now())
       ON CONFLICT (provider, period)
       DO UPDATE SET minutes = video_provider_usage.minutes + $3, updated_at = now()`,
      provider,
      currentPeriod(),
      value
    )
  } catch {
    // Never block a call-end report.
  }
}

/**
 * Circuit breaker: a provider whose last automatic creation failed is skipped
 * for 15 minutes, so one broken gateway cannot stall every consultation.
 */
export const PROVIDER_COOLDOWN_MS = 15 * 60 * 1000

export async function providerInCooldown(provider: string): Promise<boolean> {
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ status: string | null; last_tested_at: Date | null }>>(
      `SELECT status, last_tested_at FROM platform_video_provider WHERE provider = $1 LIMIT 1`,
      provider
    )
    const row = rows[0]
    if (!row || row.status !== 'error' || !row.last_tested_at) return false
    return Date.now() - new Date(row.last_tested_at).getTime() < PROVIDER_COOLDOWN_MS
  } catch {
    return false
  }
}
