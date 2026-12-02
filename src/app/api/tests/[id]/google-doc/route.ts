import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import {
  editorUrlFor,
  exportDocAsHtml,
  getGoogleDocMeta,
  getGoogleStatus,
  getOrCreateTemplateDoc,
} from '@/lib/google-docs'

export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }

async function loadOwnedTest(testId: number) {
  const session = await getSession()
  if (!session) return { error: NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 }) }
  const tenant = await getTenant()
  if (!tenant) {
    return { error: NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 }) }
  }
  const row = await prisma.test.findFirst({
    where: { TestId: testId, hospital_id: tenant.hospitalId },
    select: {
      TestId: true,
      Test: true,
      html_content: true,
      google_doc_id: true,
      google_doc_version: true,
      file_name: true,
    },
  })
  if (!row) {
    return { error: NextResponse.json({ success: false, message: 'Test not found' }, { status: 404 }) }
  }
  return { row }
}

/** Reports Google availability plus the currently linked doc for this test. */
export async function GET(_request: NextRequest, context: Context) {
  const { id } = await context.params
  const testId = parseInt(id, 10)
  if (Number.isNaN(testId) || testId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  const loaded = await loadOwnedTest(testId)
  if ('error' in loaded) return loaded.error

  const status = await getGoogleStatus()
  const { row } = loaded
  return NextResponse.json({
    success: true,
    testId: row.TestId,
    test: row.Test,
    hasHtml: Boolean(row.html_content?.trim()),
    fileName: row.file_name,
    googleDocId: row.google_doc_id,
    googleEditorUrl: row.google_doc_id ? editorUrlFor(row.google_doc_id) : null,
    google: {
      configured: status.configured,
      connected: status.connected,
      tokenExpired: status.tokenExpired,
      problems: status.problems,
    },
  })
}

/** Creates the Google Doc from html_content (or reuses the stored one) and returns the editor URL. */
export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params
  const testId = parseInt(id, 10)
  if (Number.isNaN(testId) || testId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  const loaded = await loadOwnedTest(testId)
  if ('error' in loaded) return loaded.error
  const { row } = loaded

  let title: string | undefined
  let syncBack = false
  try {
    const body = (await request.json()) as { title?: unknown; syncBack?: unknown }
    if (typeof body?.title === 'string' && body.title.trim()) title = body.title.trim()
    syncBack = body?.syncBack === true
  } catch {
    // an empty body is fine: defaults apply
  }

  try {
    const result = await getOrCreateTemplateDoc({
      testId: row.TestId,
      test: row.Test,
      htmlContent: row.html_content,
      googleDocId: row.google_doc_id,
      title,
    })

    if (result.docId !== row.google_doc_id) {
      await prisma.test.update({
        where: { TestId: row.TestId },
        data: { google_doc_id: result.docId },
      })
    }

    // Stamp the version we just created or verified. A doc we made ourselves
    // already matches the database, so the first sync poll should be a no-op;
    // for a pre-existing doc with no stamp, leaving it null means the first
    // poll imports whatever the document currently holds.
    let currentVersion: string | null = row.google_doc_version
    if (result.created || !row.google_doc_version) {
      try {
        const meta = await getGoogleDocMeta(result.docId)
        currentVersion = meta.version || null
      } catch {
        currentVersion = row.google_doc_version
      }
      await prisma.test.update({
        where: { TestId: row.TestId },
        data: { google_doc_version: currentVersion },
      })
    }

    let syncedHtml: string | null = null
    if (syncBack && !result.created) {
      try {
        syncedHtml = await exportDocAsHtml(result.docId)
      } catch {
        syncedHtml = null
      }
    }

    return NextResponse.json({
      success: true,
      testId: row.TestId,
      docId: result.docId,
      created: result.created,
      editorUrl: result.editorUrl,
      syncedHtml,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Google Drive request failed'
    return NextResponse.json({ success: false, message }, { status: 502 })
  }
}
