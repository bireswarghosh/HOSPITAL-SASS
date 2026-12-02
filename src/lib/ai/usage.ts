import 'server-only'

/**
 * Lightweight, process-local AI usage ledger and quota/cooldown tracker.
 *
 * It is intentionally not a database table: the guard only needs to stop a
 * free provider from being hammered after its daily allowance or a rate-limit
 * response. When the process restarts the counters reset and the router simply
 * tries the provider again. The settings console reads the same snapshot so the
 * operator can see what has been used in the current server process.
 */

export type AiUsageEntry = {
  id: string
  at: string
  providerKey: string
  providerLabel: string
  model: string
  module: string
  tokens: number
  ok: boolean
  status: number
  fallback: boolean
  error: string | null
}

type DailyUsage = { date: string; requests: number; tokens: number }

const MAX_LOG = 300
const usageLog: AiUsageEntry[] = []
const dailyUsage = new Map<string, DailyUsage>()
const cooldowns = new Map<string, { until: number; reason: string }>()

function todayKey(): string {
  return new Date().toISOString().slice(0, 10)
}

export function getDailyUsage(providerKey: string): { requests: number; tokens: number } {
  const entry = dailyUsage.get(providerKey)
  if (!entry || entry.date !== todayKey()) return { requests: 0, tokens: 0 }
  return { requests: entry.requests, tokens: entry.tokens }
}

export function getCooldown(providerKey: string): { until: string; reason: string } | null {
  const entry = cooldowns.get(providerKey)
  if (!entry) return null
  if (entry.until <= Date.now()) {
    cooldowns.delete(providerKey)
    return null
  }
  return { until: new Date(entry.until).toISOString(), reason: entry.reason }
}

export function setCooldown(providerKey: string, reason: string, ms: number): void {
  cooldowns.set(providerKey, { until: Date.now() + ms, reason })
}

export function clearCooldown(providerKey: string): void {
  cooldowns.delete(providerKey)
}

export function recordAiUsage(entry: Omit<AiUsageEntry, 'id' | 'at'> & { tokens: number }): void {
  const now = new Date()
  usageLog.push({
    ...entry,
    id: `ai-usage-${now.getTime()}-${usageLog.length}`,
    at: now.toISOString(),
  })
  if (usageLog.length > MAX_LOG) usageLog.splice(0, usageLog.length - MAX_LOG)

  if (entry.ok) {
    const key = entry.providerKey
    const current = dailyUsage.get(key)
    const today = todayKey()
    if (!current || current.date !== today) {
      dailyUsage.set(key, { date: today, requests: 1, tokens: entry.tokens })
    } else {
      current.requests += 1
      current.tokens += entry.tokens
    }
  }
}

export function getAiUsageSnapshot(): {
  entries: AiUsageEntry[]
  providers: Record<string, { requests: number; tokens: number }>
} {
  const providers: Record<string, { requests: number; tokens: number }> = {}
  for (const [key, value] of dailyUsage.entries()) {
    if (value.date === todayKey()) providers[key] = { requests: value.requests, tokens: value.tokens }
  }
  return {
    entries: [...usageLog].reverse().slice(0, 100),
    providers,
  }
}

export function estimateTokens(...parts: string[]): number {
  return parts.reduce((sum, part) => sum + Math.ceil(part.length / 4), 0)
}
