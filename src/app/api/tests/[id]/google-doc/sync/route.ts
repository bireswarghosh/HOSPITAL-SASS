import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import {
  exportDocAsHtml,
  getGoogleDocMeta,
  getGoogleStatus,
} from '@/lib/google-docs'
import { sanitizeTemplateHtml, toTemplateFragment, TEMPLATE_MAX_BYTES } from '@/lib/test-template'

export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }

/**
 * Pulls edits made in Google Docs back into `test.html_content`.
 *
 * Google has no push channel for this, so the client polls this endpoint; the
 * stored `google_doc_version` makes each poll a single metadata call, and the
 * document is only exported when Drive says the version actually moved.
 */
export async function POST(_request: NextRequest, context: Context) {
  const { id } = await context.params
  const testId = parseInt(id, 10)
  if (Number.isNaN(testId) || testId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const row = await prisma.test.findFirst({
    where: { TestId: testId, hospital_id: tenant.hospitalId },
    select: { TestId: true, google_doc_id: true, google_doc_version: true, html_content: true },
  })
  if (!row) return NextResponse.json({ success: false, message: 'Test not found' }, { status: 404 })

  // nothing to pull from yet: the caller has to create the doc first
  if (!row.google_doc_id) {
    return NextResponse.json({ success: true, changed: false, needsDoc: true })
  }

  const status = await getGoogleStatus()
  if (!status.connected) {
    return NextResponse.json(
      {
        success: false,
        changed: false,
        message: 'Google is not connected, so changes cannot be pulled back',
        problems: status.problems,
      },
      { status: 409 }
    )
  }

  let meta
  try {
    meta = await getGoogleDocMeta(row.google_doc_id)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not read the Google Doc'
    return NextResponse.json({ success: false, changed: false, message }, { status: 502 })
  }

  if (meta.trashed) {
    return NextResponse.json({ success: false, changed: false, message: 'The Google Doc was deleted' }, { status: 409 })
  }

  // already up to date: the common case, and deliberately cheap
  if (row.google_doc_version && meta.version === row.google_doc_version) {
    return NextResponse.json({
      success: true,
      changed: false,
      version: meta.version,
      modifiedTime: meta.modifiedTime,
    })
  }

  let exported: string
  try {
    exported = await exportDocAsHtml(row.google_doc_id)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not export the Google Doc'
    return NextResponse.json({ success: false, changed: false, message }, { status: 502 })
  }

  const fragment = toTemplateFragment(exported)
  if (!fragment) {
    return NextResponse.json(
      { success: false, changed: false, message: 'The Google Doc came back empty' },
      { status: 422 }
    )
  }
  if (Buffer.byteLength(fragment, 'utf8') > TEMPLATE_MAX_BYTES) {
    return NextResponse.json(
      { success: false, changed: false, message: 'The Google Doc is too large to store as a template' },
      { status: 413 }
    )
  }

  // the doc is untrusted input like any other upload
  const clean = sanitizeTemplateHtml(fragment)
  if (!clean.ok) {
    return NextResponse.json({ success: false, changed: false, message: clean.error }, { status: 422 })
  }

  await prisma.test.update({
    where: { TestId: row.TestId },
    data: {
      html_content: clean.html,
      google_doc_version: meta.version,
    },
  })

  return NextResponse.json({
    success: true,
    changed: true,
    version: meta.version,
    modifiedTime: meta.modifiedTime,
    bytes: Buffer.byteLength(clean.html, 'utf8'),
    // tells the user whether Google -> DB round-tripping altered anything
    normalized: clean.html !== fragment,
  })
}
