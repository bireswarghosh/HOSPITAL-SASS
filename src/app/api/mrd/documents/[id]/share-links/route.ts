import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { canEditDocument, getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { requestIp } from '@/lib/mrd/documents'
import { sendMail } from '@/lib/mailer'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

async function documentFor(id: number, hospitalId: number) {
  return prisma.mrd_document.findFirst({ where: { id, hospital_id: hospitalId }, select: { id: true, hospital_id: true, created_by: true, document_no: true, name: true } })
}

/** GET /api/mrd/documents/[id]/share-links */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (access && !access.canShare) return NextResponse.json({ success: false, message: 'Sharing permission is not assigned to this user' }, { status: 403 })
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const document = await documentFor(documentId, access.hospitalId)
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const links = await prisma.mrd_share_link.findMany({ where: { hospital_id: access.hospitalId, document_id: documentId }, orderBy: { id: 'desc' } })
  return NextResponse.json({
    success: true,
    data: links.map((link) => ({ ...link, password_hash: undefined, has_password: Boolean(link.password_hash) })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/documents/[id]/share-links — create a public link. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (access && !access.canShare) return NextResponse.json({ success: false, message: 'Sharing permission is not assigned to this user' }, { status: 403 })
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const document = await documentFor(documentId, access.hospitalId)
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const token = randomBytes(24).toString('hex')
  const password = typeof body.password === 'string' ? body.password.trim() : ''
  const maxViews = Number(body.max_views)
  const expires = typeof body.expires_at === 'string' && body.expires_at.trim() ? new Date(body.expires_at) : null
  if (expires && Number.isNaN(expires.getTime())) return NextResponse.json({ success: false, message: 'Invalid expiry date' }, { status: 400 })

  const link = await prisma.mrd_share_link.create({
    data: {
      hospital_id: access.hospitalId,
      document_id: documentId,
      token,
      password_hash: password ? await bcrypt.hash(password, 10) : null,
      allow_download: body.allow_download !== false,
      max_views: Number.isInteger(maxViews) && maxViews > 0 ? maxViews : null,
      expires_at: expires,
      created_by: access.userId,
    },
  })
  const publicUrl = `${request.nextUrl.origin}/mrd/share/${token}`
  const email = typeof body.email === 'string' ? body.email.trim().slice(0, 255) : ''
  let emailResult: { ok: boolean; reason?: string } | null = null
  if (email) {
    const result = await sendMail({
      to: email,
      subject: `Medical record shared: ${document.name}`,
      text: `A medical record has been shared with you.\n\n${document.name} (${document.document_no})\n${publicUrl}${password ? `\n\nPassword: ${password}` : ''}\n\nThis link may expire or be revoked.`,
      html: `<p>A medical record has been shared with you.</p><p><strong>${document.name}</strong> (${document.document_no})</p><p><a href="${publicUrl}">Open secure record</a></p>${password ? `<p>Password: <strong>${password}</strong></p>` : ''}<p>This link may expire or be revoked.</p>`,
    })
    emailResult = result.ok ? { ok: true } : { ok: false, reason: result.reason }
  }
  await recordMrdAudit({
    hospitalId: access.hospitalId,
    documentId,
    action: 'document.share_link_create',
    description: `Created public share link for ${document.document_no}${email ? ` and emailed ${email}` : ''}`,
    actorId: access.userId,
    actorName: access.userName,
    ip: requestIp(request),
    userAgent: request.headers.get('user-agent'),
  })
  return NextResponse.json({
    success: true,
    data: {
      ...link,
      password_hash: undefined,
      has_password: Boolean(link.password_hash),
      url: publicUrl,
      email: emailResult,
    },
    message: email ? (emailResult?.ok ? 'Share link created and emailed' : 'Share link created; email was not sent') : 'Share link created',
  }, { status: 201 })
}

/** DELETE /api/mrd/documents/[id]/share-links?linkId=... */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (access && !access.canShare) return NextResponse.json({ success: false, message: 'Sharing permission is not assigned to this user' }, { status: 403 })
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const documentId = Number(id)
  const linkId = Number(request.nextUrl.searchParams.get('linkId'))
  if (!Number.isInteger(documentId) || !Number.isInteger(linkId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const document = await documentFor(documentId, access.hospitalId)
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  await prisma.mrd_share_link.updateMany({
    where: { id: linkId, document_id: documentId, hospital_id: access.hospitalId },
    data: { revoked_at: new Date() },
  })
  await recordMrdAudit({
    hospitalId: access.hospitalId,
    documentId,
    action: 'document.share_link_revoke',
    description: `Revoked public share link for ${document.document_no}`,
    actorId: access.userId,
    actorName: access.userName,
    ip: requestIp(request),
    userAgent: request.headers.get('user-agent'),
  })
  return NextResponse.json({ success: true, message: 'Share link revoked' })
}
