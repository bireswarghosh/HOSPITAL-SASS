import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { sanitizeTemplateHtml } from '@/lib/test-template'

export const dynamic = 'force-dynamic'

async function loadOwnedTemplate(testId: number) {
  const session = await getSession()
  if (!session) return { error: NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 }) }
  const tenant = await getTenant()
  if (!tenant) {
    return { error: NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 }) }
  }
  const row = await prisma.test.findFirst({
    where: { TestId: testId, hospital_id: tenant.hospitalId },
    select: { TestId: true, Test: true, file_name: true, html_content: true, google_doc_id: true },
  })
  if (!row) {
    return { error: NextResponse.json({ success: false, message: 'Test not found' }, { status: 404 }) }
  }
  return { row }
}

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const testId = parseInt(id, 10)
  if (Number.isNaN(testId) || testId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  const loaded = await loadOwnedTemplate(testId)
  if ('error' in loaded) return loaded.error

  const { row } = loaded
  const html = row.html_content ?? ''
  return NextResponse.json({
    success: true,
    testId: row.TestId,
    test: row.Test,
    fileName: row.file_name,
    googleDocId: row.google_doc_id,
    html,
    hasTemplate: Boolean(html.trim()),
  })
}

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const testId = parseInt(id, 10)
  if (Number.isNaN(testId) || testId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const html = (body as { html?: unknown } | null)?.html
  if (typeof html !== 'string') {
    return NextResponse.json({ success: false, message: '`html` must be a string' }, { status: 400 })
  }

  const sanitized = sanitizeTemplateHtml(html)
  if (!sanitized.ok) {
    return NextResponse.json({ success: false, message: sanitized.error }, { status: 400 })
  }

  const loaded = await loadOwnedTemplate(testId)
  if ('error' in loaded) return loaded.error

  const trimmed = sanitized.html.trim()
  await prisma.test.update({
    where: { TestId: testId },
    data: {
      html_content: trimmed.length ? trimmed : null,
      // clearing the template also clears the now-meaningless original filename
      ...(trimmed.length ? {} : { file_name: null }),
    },
  })

  return NextResponse.json({
    success: true,
    testId,
    hasTemplate: Boolean(trimmed),
    bytes: Buffer.byteLength(trimmed, 'utf8'),
  })
}
