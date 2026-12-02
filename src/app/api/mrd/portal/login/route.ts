import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isMailConfigured, sendMail } from '@/lib/mailer'

export const dynamic = 'force-dynamic'

/** POST /api/mrd/portal/login — send a patient portal magic link. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({})) as { email?: unknown; hospital_slug?: unknown }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const slug = typeof body.hospital_slug === 'string' ? body.hospital_slug.trim() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ success: false, message: 'A valid email is required' }, { status: 400 })

  let hospitalId: number | null = null
  if (slug) {
    const hospital = await prisma.hospital.findFirst({ where: { slug, status: 'active' }, select: { hospital_id: true } })
    hospitalId = hospital?.hospital_id ?? null
  } else {
    const matches = await prisma.mrd_document_request.findMany({ where: { email: { equals: email, mode: 'insensitive' } }, select: { hospital_id: true }, distinct: ['hospital_id'], take: 2 })
    if (matches.length === 1) hospitalId = matches[0].hospital_id
    if (matches.length > 1) return NextResponse.json({ success: false, message: 'This email belongs to more than one hospital. Enter the hospital slug.' }, { status: 409 })
  }
  if (!hospitalId) return NextResponse.json({ success: false, message: 'No hospital record matches that email' }, { status: 404 })

  const requestCount = await prisma.mrd_document_request.count({ where: { hospital_id: hospitalId, email: { equals: email, mode: 'insensitive' } } })
  if (!requestCount) return NextResponse.json({ success: false, message: 'No document requests were found for that email' }, { status: 404 })

  const token = randomBytes(32).toString('hex')
  await prisma.mrd_portal_session.create({
    data: { hospital_id: hospitalId, email, token, expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000) },
  })
  const origin = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || request.nextUrl.origin
  const link = `${origin}/api/mrd/portal/access?token=${token}`
  const mail = isMailConfigured()
    ? await sendMail({
        to: email,
        subject: 'Your MRD patient portal link',
        text: `Use this single-use link to open your MRD patient portal. It expires in 24 hours.\n\n${link}`,
        html: `<p>Use the link below to open your MRD patient portal. It expires in 24 hours.</p><p><a href="${link}">Open patient portal</a></p>`,
      })
    : { ok: false as const, reason: 'not-configured' as const }

  if (!mail.ok && process.env.NODE_ENV === 'production') {
    return NextResponse.json({ success: false, message: 'Email delivery is not configured. Contact the hospital records desk.' }, { status: 503 })
  }
  return NextResponse.json({
    success: true,
    message: mail.ok ? 'Portal link sent to your email' : 'Email is not configured in this environment. Use the development link below.',
    data: { sent: mail.ok, dev_url: mail.ok ? null : link },
  })
}
