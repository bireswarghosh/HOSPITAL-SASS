import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * Help & Support backend: platform contact config + hospital ↔ platform
 * ticket threads. Tenant isolation is enforced in every query by hospital_id;
 * only platform operators (via requireSaasAccess in the route) may touch
 * cross-hospital rows.
 */

export const TICKET_STATUSES = ['open', 'in_progress', 'resolved'] as const
export type TicketStatus = (typeof TICKET_STATUSES)[number]

export const TICKET_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const
export type TicketPriority = (typeof TICKET_PRIORITIES)[number]

export const TICKET_CATEGORIES = ['general', 'billing', 'technical', 'account', 'other'] as const
export type TicketCategory = (typeof TICKET_CATEGORIES)[number]

export function isTicketStatus(v: unknown): v is TicketStatus {
  return typeof v === 'string' && (TICKET_STATUSES as readonly string[]).includes(v)
}

export function isTicketPriority(v: unknown): v is TicketPriority {
  return typeof v === 'string' && (TICKET_PRIORITIES as readonly string[]).includes(v)
}

export function isTicketCategory(v: unknown): v is TicketCategory {
  return typeof v === 'string' && (TICKET_CATEGORIES as readonly string[]).includes(v)
}

/** Digits (plus leading +) for wa.me links; letters and separators stripped. */
export function shapeWhatsAppNumber(raw: string): string {
  return raw.replace(/[^\d+]/g, '').replace(/^(00)/, '+')
}

export type SupportConfig = {
  whatsapp_number: string
  phone_number: string
  email: string
  support_hours: string
  whatsapp_enabled: boolean
  tickets_enabled: boolean
}

export const SUPPORT_CONFIG_DEFAULTS: SupportConfig = {
  whatsapp_number: '',
  phone_number: '',
  email: '',
  support_hours: '',
  whatsapp_enabled: true,
  tickets_enabled: true,
}

export async function getSupportConfig(): Promise<SupportConfig> {
  try {
    const row = await prisma.platform_support_config.findFirst()
    if (!row) return { ...SUPPORT_CONFIG_DEFAULTS }
    return {
      whatsapp_number: row.whatsapp_number,
      phone_number: row.phone_number,
      email: row.email,
      support_hours: row.support_hours,
      whatsapp_enabled: row.whatsapp_enabled,
      tickets_enabled: row.tickets_enabled,
    }
  } catch {
    return { ...SUPPORT_CONFIG_DEFAULTS }
  }
}

/** Pure coercion for a config patch (exported for tests). */
export function coerceSupportConfigPatch(
  patch: Record<string, unknown>,
  updatedBy: number
): Record<string, unknown> {
  const data: Record<string, unknown> = { updated_by: updatedBy, updated_at: new Date() }
  for (const key of ['whatsapp_number', 'phone_number', 'email', 'support_hours'] as const) {
    const v = patch[key]
    if (typeof v === 'string' && v.length <= 160) data[key] = v.trim()
  }
  for (const key of ['whatsapp_enabled', 'tickets_enabled'] as const) {
    if (typeof patch[key] === 'boolean') data[key] = patch[key]
  }
  return data
}

export async function updateSupportConfig(
  patch: Record<string, unknown>,
  updatedBy: number
): Promise<SupportConfig> {
  const data = coerceSupportConfigPatch(patch, updatedBy)
  await prisma.platform_support_config.upsert({
    where: { id: 1 },
    create: { id: 1, ...data },
    update: data,
  })
  return getSupportConfig()
}

export async function hospitalAuthorName(userId: number, fallback: string): Promise<string> {
  try {
    const user = await prisma.authentication.findUnique({
      where: { UserId: userId },
      select: { UserName: true, display_name: true },
    })
    return user?.display_name || user?.UserName || fallback
  } catch {
    return fallback
  }
}

const MAX_SUBJECT = 200
const MAX_BODY = 4000

export async function createTicket(input: {
  hospitalId: number
  userId: number
  authorName: string
  subject: string
  category: TicketCategory
  priority: TicketPriority
  message: string
}) {
  const subject = input.subject.trim().slice(0, MAX_SUBJECT)
  const body = input.message.trim().slice(0, MAX_BODY)
  if (!subject || !body) throw new Error('Subject and message are required')
  return prisma.$transaction(async (tx) => {
    const ticket = await tx.support_ticket.create({
      data: {
        hospital_id: input.hospitalId,
        subject,
        category: input.category,
        priority: input.priority,
        status: 'open',
        created_by: input.userId,
        created_by_name: input.authorName.slice(0, 120),
      },
    })
    await tx.support_ticket_message.create({
      data: {
        ticket_id: ticket.id,
        author_scope: 'hospital',
        author_name: input.authorName.slice(0, 120),
        body,
      },
    })
    return ticket
  })
}

export async function listHospitalTickets(hospitalId: number, limit = 50) {
  const rows = await prisma.support_ticket.findMany({
    where: { hospital_id: hospitalId },
    orderBy: [{ status: 'asc' }, { updated_at: 'desc' }],
    take: limit,
    include: { _count: { select: { messages: true } } },
  })
  const open = await prisma.support_ticket.count({
    where: { hospital_id: hospitalId, status: { not: 'resolved' } },
  })
  return { tickets: rows, openCount: open }
}

export async function getTicketForHospital(ticketId: number, hospitalId: number) {
  const ticket = await prisma.support_ticket.findFirst({
    where: { id: ticketId, hospital_id: hospitalId },
    include: {
      messages: { orderBy: { created_at: 'asc' } },
      hospital: { select: { hospital_name: true } },
    },
  })
  return ticket
}

export async function addHospitalMessage(input: {
  ticketId: number
  hospitalId: number
  authorName: string
  body: string
}) {
  const body = input.body.trim().slice(0, MAX_BODY)
  if (!body) throw new Error('Message is required')
  const ticket = await prisma.support_ticket.findFirst({
    where: { id: input.ticketId, hospital_id: input.hospitalId },
  })
  if (!ticket) return null
  await prisma.support_ticket_message.create({
    data: {
      ticket_id: ticket.id,
      author_scope: 'hospital',
      author_name: input.authorName.slice(0, 120),
      body,
    },
  })
  // A follow-up on a resolved ticket reopens it for the platform team.
  await prisma.support_ticket.update({
    where: { id: ticket.id },
    data: {
      updated_at: new Date(),
      ...(ticket.status === 'resolved'
        ? { status: 'in_progress', closed_at: null }
        : {}),
    },
  })
  return true
}

export async function listAllTickets(opts: { status?: string; limit?: number }) {
  const where: { status?: string } = {}
  if (opts.status && isTicketStatus(opts.status)) where.status = opts.status
  const [rows, counts] = await Promise.all([
    prisma.support_ticket.findMany({
      where,
      orderBy: [{ updated_at: 'desc' }],
      take: opts.limit ?? 100,
      include: {
        hospital: { select: { hospital_name: true } },
        _count: { select: { messages: true } },
      },
    }),
    prisma.support_ticket.groupBy({ by: ['status'], _count: { status: true } }),
  ])
  const byStatus: Record<string, number> = {}
  for (const c of counts) byStatus[c.status] = c._count.status
  return { tickets: rows, byStatus }
}

export async function getTicketAny(ticketId: number) {
  return prisma.support_ticket.findUnique({
    where: { id: ticketId },
    include: {
      messages: { orderBy: { created_at: 'asc' } },
      hospital: { select: { hospital_id: true, hospital_name: true } },
    },
  })
}

export async function addPlatformReply(input: {
  ticketId: number
  adminName: string
  body: string
  status?: TicketStatus
}) {
  const body = input.body.trim().slice(0, MAX_BODY)
  if (!body) throw new Error('Message is required')
  const ticket = await prisma.support_ticket.findUnique({ where: { id: input.ticketId } })
  if (!ticket) return null
  await prisma.support_ticket_message.create({
    data: {
      ticket_id: ticket.id,
      author_scope: 'platform',
      author_name: input.adminName.slice(0, 120),
      body,
    },
  })
  const status = input.status ?? (ticket.status === 'open' ? 'in_progress' : ticket.status)
  await prisma.support_ticket.update({
    where: { id: ticket.id },
    data: {
      status,
      updated_at: new Date(),
      closed_at: status === 'resolved' ? new Date() : null,
    },
  })
  return true
}

export async function setTicketStatus(ticketId: number, status: TicketStatus) {
  const ticket = await prisma.support_ticket.findUnique({ where: { id: ticketId } })
  if (!ticket) return false
  await prisma.support_ticket.update({
    where: { id: ticketId },
    data: {
      status,
      updated_at: new Date(),
      closed_at: status === 'resolved' ? new Date() : null,
    },
  })
  return true
}
