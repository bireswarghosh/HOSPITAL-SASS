import 'server-only'

import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { clientIp } from '@/lib/rate-limit'

/**
 * Audit trail for platform console actions.
 *
 * `saas_activity_log` is the platform counterpart of the per-hospital
 * `activity_log`: it records what an operator did in the console, not what a
 * user did inside a hospital. Every mutating `/api/saas-admin` handler calls
 * this so the most privileged door in the system keeps a paper trail.
 *
 * Deliberately failure-tolerant: a broken audit write must never roll back the
 * action it is describing. The console action runs first in its own
 * transaction; logging is a best-effort append afterwards.
 */
export async function logSaasAction(input: {
  admin: { id: number; username: string }
  action: string
  page: string
  details?: string
  request?: NextRequest
}): Promise<void> {
  try {
    await prisma.saas_activity_log.create({
      data: {
        userId: input.admin.id,
        username: input.admin.username,
        action: input.action,
        page: input.page,
        details: input.details ?? null,
        ipAddress: input.request ? clientIp(input.request) : null,
        userAgent: input.request ? input.request.headers.get('user-agent') : null,
      },
    })
  } catch {
    // Auditing is reporting, not gatekeeping. The action already happened.
  }
}

/** `page` value used by every handler in a route file, for grouping. */
export function saasPage(path: string): string {
  return path
}