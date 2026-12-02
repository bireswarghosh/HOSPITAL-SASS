import 'server-only'

import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import {
  type Diagnosis,
  type IncidentStatus,
  type IncidentCategory,
  type Severity,
  INCIDENT_STATUS_LABEL,
  worstSeverity,
} from './types'

/**
 * Incident lifecycle.
 *
 * Creation is fully deduplicated: one open incident per fingerprint
 * (`hospital_id|category|signal`). Repeats bump `last_seen`/`occurrence_count`
 * and may escalate severity; the operator owns `status` — this module only
 * applies the operator's transitions and never auto-resolves.
 */

export function fingerprintFor(hospitalId: number | null, category: IncidentCategory, signal: string): string {
  return `${hospitalId ?? 'db'}|${category}|${signal}`
}

export type UpsertResult = { created: boolean; id: number }

export async function upsertIncident(input: {
  hospitalId: number | null
  category: IncidentCategory
  signal: string
  diagnosis: Diagnosis
  cooldownMinutes: number
  /** LLM refinement landed after this cycle's diagnosis (create/update). */
  ai?: { summary: string; confidence: string } | null
}): Promise<UpsertResult | null> {
  const fingerprint = fingerprintFor(input.hospitalId, input.category, input.signal)
  const now = new Date()
  const aiSummary = input.ai?.summary ?? input.diagnosis.summary
  const aiConfidence = input.ai?.confidence ?? input.diagnosis.confidence

  const existing = await prisma.monitoring_incident.findFirst({
    where: { fingerprint },
    orderBy: { id: 'desc' },
  })

  if (existing) {
    const open = existing.status !== 'resolved' && existing.status !== 'ignored'
    const withinCooldown = now.getTime() - existing.last_seen.getTime() < input.cooldownMinutes * 60_000

    if (open) {
      await prisma.monitoring_incident.update({
        where: { id: existing.id },
        data: {
          last_seen: now,
          occurrence_count: existing.occurrence_count + 1,
          title: input.diagnosis.title,
          description: input.diagnosis.summary,
          ai_summary: existing.ai_summary ?? aiSummary,
          ai_confidence: existing.ai_confidence ?? aiConfidence,
          ai_payload: input.diagnosis as unknown as Prisma.InputJsonValue,
          severity: worstSeverity(existing.severity as Severity, input.diagnosis.severity),
        },
      })
      return { created: false, id: existing.id }
    }
    if (withinCooldown) return null
  }

  const created = await prisma.monitoring_incident.create({
    data: {
      hospital_id: input.hospitalId,
      fingerprint,
      severity: input.diagnosis.severity,
      category: input.diagnosis.category,
      title: input.diagnosis.title,
      description: input.diagnosis.summary,
      status: 'new',
      ai_summary: aiSummary,
      ai_confidence: aiConfidence,
      ai_payload: input.diagnosis as unknown as Prisma.InputJsonValue,
    },
  })
  return { created: true, id: created.id }
}

const VALID_STATUSES: IncidentStatus[] = ['new', 'investigating', 'acknowledged', 'resolved', 'ignored']

export function isIncidentStatus(v: unknown): v is IncidentStatus {
  return typeof v === 'string' && (VALID_STATUSES as string[]).includes(v)
}

export async function setIncidentStatus(
  id: number,
  status: IncidentStatus,
  opts: { by: string; notes?: string }
): Promise<boolean> {
  const existing = await prisma.monitoring_incident.findUnique({ where: { id } })
  if (!existing) return false
  const resolved = status === 'resolved'
  await prisma.monitoring_incident.update({
    where: { id },
    data: {
      status,
      resolution_notes: opts.notes ?? existing.resolution_notes,
      resolved_by: resolved ? opts.by : existing.resolved_by,
      resolved_at: resolved ? new Date() : existing.resolved_at,
    },
  })
  return true
}

export function statusLabel(s: string): string {
  return INCIDENT_STATUS_LABEL[s as IncidentStatus] ?? s
}