import 'server-only'

import nodemailer from 'nodemailer'
import { prisma } from '@/lib/prisma'

/**
 * Outbound email for the self-service password reset.
 *
 * There is no mail transport configured in this deployment yet, so this module
 * is written to degrade rather than throw. `sendMail` reports whether the
 * message actually left the building, and callers are expected to record the
 * link somewhere an administrator can see rather than telling the user it was
 * "sent" when nothing was sent. See `logUndeliverableResetLink`.
 */

export type SendResult =
  | { ok: true }
  | { ok: false; reason: 'not-configured' | 'send-failed'; detail?: string }

function transportConfig() {
  const host = process.env.SMTP_HOST?.trim()
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASS
  const port = Number(process.env.SMTP_PORT ?? 587)

  if (!host || !user || !pass) return null
  return { host, port, user, pass }
}

export function isMailConfigured(): boolean {
  return transportConfig() !== null
}

/**
 * "From" address. Prefers an explicit SMTP_FROM, then the tenant's own address,
 * and finally the patient desk. Sending as yourself from a stranger's domain
 * gets the mail filtered, so an explicit override is worth setting.
 */
async function resolveFromAddress(): Promise<string> {
  const explicit = process.env.SMTP_FROM?.trim()
  if (explicit) return explicit

  const hospital = await prisma.hospital.findFirst({
    where: { slug: 'lords-health-care' },
    select: { hospital_email: true, hospital_name: true },
  })
  if (hospital?.hospital_email) return hospital.hospital_email
  return 'patientdesk@lordshealthcare.org'
}

export async function sendMail(opts: {
  to: string
  subject: string
  text: string
  html: string
}): Promise<SendResult> {
  const cfg = transportConfig()
  if (!cfg) return { ok: false, reason: 'not-configured' }

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.port === 465,
      auth: { user: cfg.user, pass: cfg.pass },
    })
    await transporter.sendMail({
      from: process.env.SMTP_FROM?.trim() ?? (await resolveFromAddress()),
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    })
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      reason: 'send-failed',
      detail: err instanceof Error ? err.message : String(err),
    }
  }
}

/**
 * When SMTP is absent the reset link would otherwise vanish, and the user who
 * was told to check their inbox has no way forward. The link is short-lived and
 * single-use, so writing it to the admin-visible audit trail is safe enough to
 * let a staff member hand it over after verifying identity.
 */
export async function logUndeliverableResetLink(input: {
  userId: number
  /** Tenant that owns the user. Required: activity_log is hospital-scoped. */
  hospitalId: number
  username: string
  email: string
  resetUrl: string
  ipAddress: string
  reason: string
}) {
  await prisma.activity_log.create({
    data: {
      hospital_id: input.hospitalId,
      userId: input.userId,
      username: input.username,
      action: 'password_reset_email_undeliverable',
      page: '/forgot-password',
      details: `SMTP ${input.reason}. Manual reset link for ${input.email}: ${input.resetUrl}`,
      ipAddress: input.ipAddress,
      userAgent: '',
    },
  })
}
