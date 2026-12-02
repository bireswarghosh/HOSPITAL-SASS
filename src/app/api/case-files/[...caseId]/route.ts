import { NextResponse, type NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/**
 * Ported from legacy `GET /api/v1/case-files/:caseId`
 * (`lords_backend-main/routes/caseFiles.router.js`).
 *
 * Lists the Google Drive files whose names contain the case's short pattern
 * (`"000001/17-18"` -> `"1-17-18"`). Same Drive folder, same match rule, same
 * `{ success, files: [{ name, link }] }` shape.
 *
 * The folder id and API key come from the environment
 * (`GOOGLE_DRIVE_CASE_FOLDER_ID`, `GOOGLE_DRIVE_API_KEY`).
 * The key stays server-side here - it is never sent to the browser.
 */

const FOLDER_ID = process.env.GOOGLE_DRIVE_CASE_FOLDER_ID ?? ''
const API_KEY = process.env.GOOGLE_DRIVE_API_KEY ?? ''

type Ctx = { params: Promise<{ caseId: string[] }> }

export async function GET(_request: NextRequest, context: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const { caseId: segments } = await context.params
  const caseId = segments.join('/')
  const parts = caseId.split('/')
  if (parts.length < 2 || !parts[0] || !parts[1]) {
    return NextResponse.json({ success: false, message: 'Invalid case id', files: [] }, { status: 400 })
  }

  // The Drive folder is shared: file names only contain the case pattern, so
  // ownership must be proven against our own case row first — otherwise any
  // hospital could pull another hospital's reports by guessing its case id.
  const owned = await prisma.case01.findFirst({
    where: { CaseId: caseId, hospital_id: session.hospitalId },
    select: { CaseId: true },
  })
  if (!owned) {
    return NextResponse.json({ success: false, message: 'Case not found', files: [] }, { status: 404 })
  }

  const pattern = `${parts[0].replace(/^0+/, '')}-${parts[1]}`.toLowerCase()

  try {
    const url =
      `https://www.googleapis.com/drive/v3/files` +
      `?q='${encodeURIComponent(FOLDER_ID)}'+in+parents` +
      `&key=${API_KEY}&fields=files(id,name,webViewLink)&pageSize=1000`
    const res = await fetch(url, { cache: 'no-store' })
    const json = (await res.json()) as {
      error?: { message?: string }
      files?: { id?: string; name?: string; webViewLink?: string }[]
    }
    if (json.error) {
      console.error('[case-files] drive error:', json.error.message)
      return NextResponse.json({ success: false, files: [], error: json.error.message ?? 'Drive error' })
    }
    const files = (json.files ?? [])
      .filter((f) => String(f.name ?? '').toLowerCase().includes(pattern))
      .map((f) => ({ name: f.name ?? '', link: f.webViewLink ?? '' }))
    return NextResponse.json({ success: true, files })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Drive request failed'
    console.error('[case-files] failed:', message)
    return NextResponse.json({ success: false, files: [], error: message })
  }
}
