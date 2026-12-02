import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ token: string }> }

async function readLink(token: string) {
  return prisma.mrd_share_link.findUnique({
    where: { token },
    include: {
      document: {
        select: {
          id: true,
          hospital_id: true,
          document_no: true,
          name: true,
          description: true,
          created_at: true,
          files: { select: { id: true, original_name: true, mime_type: true, size_bytes: true }, orderBy: { id: 'asc' } },
        },
      },
    },
  })
}

function linkError(link: { revoked_at: Date | null; expires_at: Date | null; max_views: number | null; view_count: number } | null) {
  if (!link) return 'This share link was not found.'
  if (link.revoked_at) return 'This share link has been revoked.'
  if (link.expires_at && link.expires_at.getTime() < Date.now()) return 'This share link has expired.'
  if (link.max_views !== null && link.view_count >= link.max_views) return 'This share link has reached its view limit.'
  return null
}

async function respond(link: NonNullable<Awaited<ReturnType<typeof readLink>>>, password: string, request: NextRequest) {
  const error = linkError(link)
  if (error) return NextResponse.json({ success: false, message: error }, { status: 410 })
  if (link.password_hash && !password) {
    return NextResponse.json({ success: false, requiresPassword: true, message: 'This link is password protected.' }, { status: 401 })
  }
  if (link.password_hash && !(await bcrypt.compare(password, link.password_hash))) {
    return NextResponse.json({ success: false, requiresPassword: true, message: 'Incorrect password.' }, { status: 401 })
  }

  await prisma.$transaction([
    prisma.mrd_share_link.update({ where: { id: link.id }, data: { view_count: { increment: 1 } } }),
    prisma.mrd_share_link_access.create({
      data: {
        link_id: link.id,
        ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? request.headers.get('x-real-ip'),
        user_agent: request.headers.get('user-agent')?.slice(0, 255),
      },
    }),
  ])

  return NextResponse.json({
    success: true,
    data: {
      document: {
        id: link.document.id,
        document_no: link.document.document_no,
        name: link.document.name,
        description: link.document.description,
        created_at: link.document.created_at,
      },
      files: link.document.files,
      allow_download: link.allow_download,
      expires_at: link.expires_at,
      views_left: link.max_views === null ? null : Math.max(0, link.max_views - link.view_count - 1),
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** GET /api/mrd/share/[token]?password=... */
export async function GET(request: NextRequest, { params }: Ctx) {
  const { token } = await params
  const link = await readLink(token)
  if (!link) return NextResponse.json({ success: false, message: 'This share link was not found.' }, { status: 404 })
  return respond(link, request.nextUrl.searchParams.get('password') ?? '', request)
}

/** POST /api/mrd/share/[token] { password } */
export async function POST(request: NextRequest, { params }: Ctx) {
  const { token } = await params
  const link = await readLink(token)
  if (!link) return NextResponse.json({ success: false, message: 'This share link was not found.' }, { status: 404 })
  const body = await request.json().catch(() => ({})) as { password?: unknown }
  return respond(link, typeof body.password === 'string' ? body.password : '', request)
}
