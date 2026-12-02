import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { getMrdAccess, canAccessMrdDocument, type MrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { readMrdFile } from '@/lib/mrd/storage'
import { watermarkPdf } from '@/lib/mrd/watermark'
import { requestIp } from '@/lib/mrd/documents'
import { sendPushNotification } from '@/lib/firebase'
import { sendMail } from '@/lib/mailer'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

const CODE_TTL_MS = 10 * 60 * 1000
const TOKEN_TTL_MS = 2 * 60 * 1000
const MAX_CODE_ATTEMPTS = 5

function hash(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

async function loadDocumentForAccess(access: MrdAccess, documentId: number) {
  const document = await prisma.mrd_document.findFirst({
    where: { id: documentId, hospital_id: access.hospitalId },
    select: {
      id: true,
      created_by: true,
      hospital_id: true,
      document_no: true,
      name: true,
      watermark_enabled: true,
      restricted: true,
      assign_to: true,
    },
  })
  if (!document) return null
  if (!(await canAccessMrdDocument(access, document))) return null
  return document
}

async function loadFile(access: MrdAccess, documentId: number, fileId: number) {
  return prisma.mrd_document_file.findFirst({
    where: { id: fileId, document_id: documentId, hospital_id: access.hospitalId },
  })
}

/**
 * Find the hospital owner's notification channel. The owner is the earliest
 * active Admin=1 member of the hospital; an FCM token can be stored in
 * tenant_setting under `mrd_owner_fcm_token` (or supplied with
 * HOSPITAL_OWNER_FCM_TOKEN for a single-tenant deployment).
 */
async function resolveOwnerChannel(hospitalId: number) {
  const members = await prisma.hospital_user.findMany({
    where: { hospital_id: hospitalId, is_active: true, user_id: { not: null } },
    orderBy: { id: 'asc' },
    select: { user_id: true },
  })
  const ids = members.map((m) => m.user_id).filter((id): id is number => typeof id === 'number')
  if (!ids.length) return { owner: null, fcmToken: null, email: null }

  const users = await prisma.authentication.findMany({
    where: { UserId: { in: ids } },
    select: { UserId: true, UserName: true, email: true, Admin: true },
  })
  const byId = new Map(users.map((user) => [user.UserId, user]))
  const owner =
    members
      .map((m) => (m.user_id ? byId.get(m.user_id) : undefined))
      .find((user) => user?.Admin === 1) ?? members.map((m) => (m.user_id ? byId.get(m.user_id) : undefined)).find(Boolean)

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { hospital_email: true, contact_email: true },
  })
  const setting = await prisma.tenant_setting.findUnique({
    where: { hospital_id_key: { hospital_id: hospitalId, key: 'mrd_owner_fcm_token' } },
    select: { value: true },
  })

  return {
    owner: owner ?? null,
    fcmToken:
      setting?.value?.trim() || process.env.HOSPITAL_OWNER_FCM_TOKEN?.trim() || null,
    email: owner?.email?.trim() || hospital?.hospital_email?.trim() || hospital?.contact_email?.trim() || null,
  }
}

async function deliverOwnerCode(input: {
  hospitalId: number
  code: string
  documentNo: string
  documentName: string
  actorName: string
}) {
  const channel = await resolveOwnerChannel(input.hospitalId)
  const title = 'MRD download verification code'
  const message = `Code ${input.code} verifies the download of ${input.documentNo} — ${input.documentName}. Requested by ${input.actorName}. Expires in 10 minutes.`

  let pushed = false
  if (channel.fcmToken) {
    const result = await sendPushNotification(channel.fcmToken, title, message, {
      category: 'mrd_security',
      event: 'download_code',
      documentNo: input.documentNo,
    })
    pushed = Boolean(result)
  }

  let emailed = false
  if (channel.email) {
    const result = await sendMail({
      to: channel.email,
      subject: title,
      text: message,
      html: `<p><strong>${title}</strong></p><p>${message}</p>`,
    })
    emailed = result.ok
  }

  return {
    pushed,
    emailed,
    ownerName: channel.owner?.UserName ?? null,
    hasChannel: Boolean(channel.fcmToken || channel.email),
  }
}

/**
 * POST /api/mrd/documents/[id]/download
 *
 * Body: `{ "action": "request-code", "fileId": 12 }`
 *       `{ "action": "verify", "fileId": 12, "code": "482913" }`
 *       `{ "action": "preview-token", "fileId": 12 }`
 *
 * `request-code` sends a six-digit code to the hospital owner (FCM push when a
 * device token is configured, otherwise email). `verify` exchanges the code
 * for a one-time download token. `preview-token` issues a one-time token for
 * the in-page viewer. The GET handler below refuses to stream anything without
 * one of those tokens, so a copied download URL cannot be opened directly.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId) || documentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid document id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const action = typeof body.action === 'string' ? body.action : ''
  const fileId = Number(body.fileId)
  if (!Number.isInteger(fileId) || fileId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid file id' }, { status: 400 })
  }
  if (action === 'preview-token' && !access.canPreview) {
    return NextResponse.json({ success: false, message: 'Preview permission is not assigned to this user' }, { status: 403 })
  }
  if ((action === 'request-code' || action === 'verify') && !access.canDownload) {
    return NextResponse.json({ success: false, message: 'Download permission is not assigned to this user' }, { status: 403 })
  }

  const document = await loadDocumentForAccess(access, documentId)
  if (!document) return NextResponse.json({ success: false, message: 'Document not found or access denied' }, { status: 404 })
  const file = await loadFile(access, documentId, fileId)
  if (!file) return NextResponse.json({ success: false, message: 'File not found' }, { status: 404 })

  const now = new Date()
  const scope = { hospital_id: access.hospitalId, document_id: documentId, file_id: fileId, user_id: access.userId }

  if (action === 'request-code') {
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
    // Retire any earlier code/token for this file and user.
    await prisma.mrd_secure_access.updateMany({
      where: { ...scope, used_at: null },
      data: { used_at: now },
    })
    await prisma.mrd_secure_access.create({
      data: {
        ...scope,
        purpose: 'download_code',
        code_hash: hash(code),
        expires_at: new Date(now.getTime() + CODE_TTL_MS),
      },
    })

    const delivery = await deliverOwnerCode({
      hospitalId: access.hospitalId,
      code,
      documentNo: document.document_no,
      documentName: document.name,
      actorName: access.userName,
    })

    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId,
      action: 'document.download_code_sent',
      description: `Download verification code sent for ${file.original_name} (push: ${delivery.pushed ? 'yes' : 'no'}, email: ${delivery.emailed ? 'yes' : 'no'})`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    })

    // In local development the code is echoed so the flow can be tested before
    // Firebase/SMTP is configured. Production never returns it.
    const devCode = process.env.NODE_ENV !== 'production' ? code : undefined

    if (!delivery.hasChannel && process.env.NODE_ENV === 'production') {
      return NextResponse.json(
        {
          success: false,
          message: 'No hospital-owner push device or email is configured. Ask the owner to register a device or set the hospital email.',
        },
        { status: 503 }
      )
    }

    return NextResponse.json({
      success: true,
      message: delivery.pushed
        ? 'Verification code sent to the hospital owner by push notification.'
        : delivery.emailed
          ? 'Verification code sent to the hospital owner by email.'
          : 'Verification code generated for this development environment.',
      owner: delivery.ownerName,
      push: delivery.pushed,
      email: delivery.emailed,
      ...(devCode ? { devCode } : {}),
    })
  }

  if (action === 'preview-token') {
    const token = crypto.randomBytes(32).toString('hex')
    await prisma.mrd_secure_access.create({
      data: {
        ...scope,
        purpose: 'preview_token',
        token_hash: hash(token),
        expires_at: new Date(now.getTime() + TOKEN_TTL_MS),
      },
    })
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId,
      action: 'document.preview_opened',
      description: `Opened secure preview for ${file.original_name}`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    })
    return NextResponse.json({ success: true, token, expiresIn: Math.floor(TOKEN_TTL_MS / 1000) })
  }

  if (action === 'verify') {
    const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : ''
    if (code.length !== 6) {
      return NextResponse.json({ success: false, message: 'Enter the six-digit code' }, { status: 400 })
    }
    const row = await prisma.mrd_secure_access.findFirst({
      where: { ...scope, purpose: 'download_code', used_at: null, expires_at: { gt: now } },
      orderBy: { id: 'desc' },
    })
    if (!row?.code_hash) {
      return NextResponse.json({ success: false, message: 'Code expired. Request a new code.' }, { status: 400 })
    }
    if (row.attempts >= MAX_CODE_ATTEMPTS) {
      return NextResponse.json({ success: false, message: 'Too many wrong attempts. Request a new code.' }, { status: 429 })
    }
    if (!safeEqual(hash(code), row.code_hash)) {
      const attempts = row.attempts + 1
      await prisma.mrd_secure_access.update({
        where: { id: row.id },
        data: { attempts, ...(attempts >= MAX_CODE_ATTEMPTS ? { used_at: now } : {}) },
      })
      return NextResponse.json(
        {
          success: false,
          message: attempts >= MAX_CODE_ATTEMPTS ? 'Too many wrong attempts. Request a new code.' : 'Incorrect code',
        },
        { status: attempts >= MAX_CODE_ATTEMPTS ? 429 : 400 }
      )
    }

    await prisma.mrd_secure_access.update({ where: { id: row.id }, data: { used_at: now } })
    const token = crypto.randomBytes(32).toString('hex')
    await prisma.mrd_secure_access.create({
      data: {
        ...scope,
        purpose: 'download_token',
        token_hash: hash(token),
        expires_at: new Date(now.getTime() + TOKEN_TTL_MS),
      },
    })
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId,
      action: 'document.download_verified',
      description: `Hospital-owner code verified for ${file.original_name}`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    })
    return NextResponse.json({ success: true, token, expiresIn: Math.floor(TOKEN_TTL_MS / 1000) })
  }

  return NextResponse.json({ success: false, message: 'Unknown action' }, { status: 400 })
}

/**
 * GET /api/mrd/documents/[id]/download?fileId=...&token=...&watermark=1
 *
 * Streams a private MRD file only when the caller is signed in and presents a
 * live one-time token issued by POST. The token is consumed before the bytes
 * are sent, so a URL copied from devtools/network cannot be replayed. The
 * watermark query is `1`/`0`; when omitted the document setting is used.
 */
export async function GET(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const documentId = Number(id)
  const fileId = Number(request.nextUrl.searchParams.get('fileId'))
  const token = request.nextUrl.searchParams.get('token') ?? ''
  if (!Number.isInteger(documentId) || !Number.isInteger(fileId) || !token) {
    return NextResponse.json({ success: false, message: 'Invalid or missing secure access token' }, { status: 400 })
  }

  const document = await loadDocumentForAccess(access, documentId)
  if (!document) return NextResponse.json({ success: false, message: 'Document not found or access denied' }, { status: 404 })
  const file = await loadFile(access, documentId, fileId)
  if (!file) return NextResponse.json({ success: false, message: 'File not found' }, { status: 404 })

  const now = new Date()
  const row = await prisma.mrd_secure_access.findFirst({
    where: {
      hospital_id: access.hospitalId,
      document_id: documentId,
      file_id: fileId,
      user_id: access.userId,
      purpose: { in: ['preview_token', 'download_token'] },
      token_hash: hash(token),
      used_at: null,
      expires_at: { gt: now },
    },
    select: { id: true, purpose: true },
  })
  if (!row) {
    return NextResponse.json(
      { success: false, message: 'This link expired or was already used. Open the document again.' },
      { status: 403 }
    )
  }

  // Claim the token before reading the file: two parallel requests cannot both
  // pass this update, so the second one is refused.
  const claim = await prisma.mrd_secure_access.updateMany({
    where: { id: row.id, used_at: null },
    data: { used_at: now },
  })
  if (claim.count === 0) {
    return NextResponse.json({ success: false, message: 'This link was already used.' }, { status: 403 })
  }

  try {
    let buffer = await readMrdFile(file.storage_key)
    const watermarkParam = request.nextUrl.searchParams.get('watermark')
    const wantsWatermark =
      watermarkParam === null ? document.watermark_enabled : watermarkParam === '1'
    const isPdf = file.mime_type === 'application/pdf' || file.original_name.toLowerCase().endsWith('.pdf')
    if (wantsWatermark && isPdf) {
      const hospital = await prisma.hospital.findUnique({
        where: { hospital_id: access.hospitalId },
        select: { hospital_name: true },
      })
      const hospitalName = hospital?.hospital_name ?? 'HOSPITAL'
      buffer = await watermarkPdf(
        buffer,
        `${hospitalName} · CONFIDENTIAL · ${document.document_no} · ${access.userName} · ${new Date().toISOString().slice(0, 10)}`
      )
    }
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId,
      action:
        row.purpose === 'preview_token'
          ? 'document.preview_served'
          : wantsWatermark && isPdf
            ? 'document.download_watermarked'
            : 'document.download',
      description: `${row.purpose === 'preview_token' ? 'Previewed' : 'Downloaded'} ${file.original_name}`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    })
    const inline = row.purpose === 'preview_token' || request.nextUrl.searchParams.get('inline') === '1'
    const filename = file.original_name.replace(/["\r\n]/g, '_')
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': file.mime_type || 'application/octet-stream',
        'Content-Length': String(buffer.length),
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${filename}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    })
  } catch {
    return NextResponse.json({ success: false, message: 'File is missing from storage' }, { status: 404 })
  }
}
