import 'server-only'

import { createHash } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import type { Prisma } from '@prisma/client'

type AuditInput = {
  hospitalId: number
  documentId?: number | null
  action: string
  description?: string | null
  actorId: number
  actorName?: string | null
  ip?: string | null
  userAgent?: string | null
}

function hashEntry(input: Record<string, unknown>, prevHash: string | null): string {
  return createHash('sha256').update(JSON.stringify({ ...input, prevHash })).digest('hex')
}

/**
 * Append one MRD audit event. The hash chain is per hospital and sequential, so
 * removing or editing an old row is detectable by the report/audit verifier.
 */
export async function recordMrdAudit(input: AuditInput, tx?: Prisma.TransactionClient): Promise<void> {
  const db = tx ?? prisma
  const previous = await db.mrd_document_audit.findFirst({
    where: { hospital_id: input.hospitalId },
    orderBy: { id: 'desc' },
    select: { hash: true },
  })
  const prevHash = previous?.hash ?? null
  const base = {
    hospital_id: input.hospitalId,
    document_id: input.documentId ?? null,
    action: input.action,
    description: input.description ?? null,
    actor_id: input.actorId,
    actor_name: input.actorName ?? null,
    ip: input.ip ?? null,
    user_agent: input.userAgent?.slice(0, 255) ?? null,
    created_at: new Date(),
  }
  await db.mrd_document_audit.create({
    data: { ...base, prev_hash: prevHash, hash: hashEntry(base, prevHash) },
  })
}

export type MrdAuditVerification = {
  checked: number
  ok: boolean
  brokenAt: number | null
  reason: string | null
  head: string | null
}

/** Walk a hospital's audit chain in id order and report the first break. */
export async function verifyMrdAuditChain(hospitalId: number): Promise<MrdAuditVerification> {
  const rows = await prisma.mrd_document_audit.findMany({
    where: { hospital_id: hospitalId },
    orderBy: { id: 'asc' },
  })
  let prev: string | null = null
  let checked = 0
  for (const row of rows) {
    if (!row.hash) continue
    const base = {
      hospital_id: row.hospital_id,
      document_id: row.document_id,
      action: row.action,
      description: row.description,
      actor_id: row.actor_id,
      actor_name: row.actor_name,
      ip: row.ip,
      user_agent: row.user_agent,
      created_at: row.created_at,
    }
    if (checked > 0 && row.prev_hash !== prev) {
      return { checked, ok: false, brokenAt: row.id, reason: 'The chain is broken: an entry was removed, inserted or reordered.', head: prev }
    }
    const expected = hashEntry(base, row.prev_hash)
    if (expected !== row.hash) {
      return { checked, ok: false, brokenAt: row.id, reason: 'An audit entry was modified after it was written.', head: prev }
    }
    prev = row.hash
    checked += 1
  }
  return { checked, ok: true, brokenAt: null, reason: null, head: prev }
}
