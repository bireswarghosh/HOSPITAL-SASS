import 'server-only'

import { prisma } from '@/lib/prisma'
import { isMailConfigured, sendMail } from '@/lib/mailer'

type AlertSummary = { hospitalId: number; created: number; emailed: number; documents: number }

/** Create deduplicated expiry alerts for one hospital and email new ones to admins. */
export async function runMrdExpiryAlerts(hospitalId: number, now = new Date()): Promise<AlertSummary> {
  const documents = await prisma.mrd_document.findMany({
    where: {
      hospital_id: hospitalId,
      deleted_at: null,
      expires_at: { not: null, lte: new Date(now.getTime() + 30 * 86400000) },
    },
    select: { id: true, document_no: true, name: true, expires_at: true },
    orderBy: { expires_at: 'asc' },
    take: 500,
  })

  const newAlerts: { document_no: string; name: string; expires_at: Date; window: number }[] = []
  for (const document of documents) {
    if (!document.expires_at) continue
    const remaining = document.expires_at.getTime() - now.getTime()
    const window = remaining <= 0 ? 0 : remaining <= 7 * 86400000 ? 7 : 30
    const title = window === 0
      ? `Expired document: ${document.name}`
      : `Document expires in ${window} days: ${document.name}`
    const message = `${document.document_no} · ${document.name} · expiry ${document.expires_at.toISOString().slice(0, 10)}`
    const existing = await prisma.mrd_alert.findUnique({
      where: { hospital_id_document_id_kind_window_days: { hospital_id: hospitalId, document_id: document.id, kind: 'expiry', window_days: window } },
      select: { id: true },
    })
    await prisma.mrd_alert.upsert({
      where: { hospital_id_document_id_kind_window_days: { hospital_id: hospitalId, document_id: document.id, kind: 'expiry', window_days: window } },
      update: { title, message, due_at: document.expires_at },
      create: { hospital_id: hospitalId, document_id: document.id, kind: 'expiry', window_days: window, title, message, due_at: document.expires_at },
    })
    if (!existing) newAlerts.push({ document_no: document.document_no, name: document.name, expires_at: document.expires_at, window })
  }

  let emailed = 0
  if (newAlerts.length && isMailConfigured()) {
    const members = await prisma.hospital_user.findMany({
      where: { hospital_id: hospitalId, is_active: true, role: 'hospital_admin' },
      select: { user_id: true },
    })
    const userIds = members.map((member) => member.user_id).filter((id): id is number => id !== null)
    const people = userIds.length
      ? await prisma.authentication.findMany({ where: { UserId: { in: userIds }, email: { not: null }, Active: 'Y' }, select: { email: true } })
      : []
    const emails = [...new Set(people.map((person) => person.email).filter((email): email is string => Boolean(email)))]
    const hospital = await prisma.hospital.findUnique({ where: { hospital_id: hospitalId }, select: { hospital_name: true } })
    const lines = newAlerts.map((alert) => `${alert.window === 0 ? 'EXPIRED' : `${alert.window} days`} · ${alert.document_no} · ${alert.name} · ${alert.expires_at.toISOString().slice(0, 10)}`)
    for (const email of emails) {
      const result = await sendMail({
        to: email,
        subject: `MRD expiry alert · ${newAlerts.length} document(s)`,
        text: `${hospital?.hospital_name ?? 'Hospital'} MRD expiry alert\n\n${lines.join('\n')}\n\nOpen the MRD alerts page to review and acknowledge.`,
        html: `<h2>${hospital?.hospital_name ?? 'Hospital'} MRD expiry alert</h2><p>${newAlerts.length} document(s) need attention.</p><ul>${lines.map((line) => `<li>${line}</li>`).join('')}</ul>`,
      })
      if (result.ok) emailed += 1
    }
  }

  return { hospitalId, created: newAlerts.length, emailed, documents: documents.length }
}

export async function runAllMrdExpiryAlerts(now = new Date()): Promise<AlertSummary[]> {
  const settings = await prisma.mrd_setting.findMany({ select: { hospital_id: true } })
  const results: AlertSummary[] = []
  for (const setting of settings) results.push(await runMrdExpiryAlerts(setting.hospital_id, now))
  return results
}
