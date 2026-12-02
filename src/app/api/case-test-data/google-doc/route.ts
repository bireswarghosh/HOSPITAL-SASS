import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import {
  getGoogleConfig,
  getDrive,
  editorUrlFor,
} from '@/lib/google-docs'

export const dynamic = 'force-dynamic'

function esc(s: unknown): string {
  return String(s ?? '-')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * `POST /api/case-test-data/google-doc` — opens the descriptive (format 1)
 * report in the real Google Docs editor, like TestMaster's per-test Google
 * Doc flow. The document is created per case+test with the patient header on
 * top (report format), seeded from the saved report or the test template,
 * and its id is remembered on `case_test_data` for every later click.
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const caseId = typeof body?.caseId === 'string' ? body.caseId.trim() : ''
  const testId = Number(body?.testId)
  const pathologistId =
    body?.pathologistId === undefined || body?.pathologistId === null || body?.pathologistId === ''
      ? null
      : Number(body.pathologistId)
  if (!caseId || !Number.isInteger(testId)) {
    return NextResponse.json({ success: false, message: 'caseId and testId are required' }, { status: 400 })
  }
  const pathoOrNull = Number.isInteger(pathologistId) ? (pathologistId as number) : null

  try {
    const [cases, tests] = await Promise.all([
      prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT c."CaseId", c."CaseNo", c."CaseDate", c."PatientId", c."PatientName",
                c."Age", c."AgeType", c."Sex", c."Phone", d."Doctor" AS "DoctorName"
           FROM "case01" c
           LEFT JOIN "doctormaster" d ON c."DoctorId" = d."DoctorId"
          WHERE c."CaseId" = $1 AND c."hospital_id" = $2::integer`,
        caseId,
        tenant.hospitalId
      ),
      prisma.test.findFirst({
        where: { TestId: testId, hospital_id: tenant.hospitalId },
        select: { TestId: true, Test: true, html_content: true },
      }),
    ])
    const c = cases[0]
    if (!c) return NextResponse.json({ success: false, message: 'Case not found' }, { status: 404 })
    if (!tests) return NextResponse.json({ success: false, message: 'Test not found' }, { status: 404 })

    const saved = await prisma.case_test_data.findFirst({
      where: { case_id: caseId, test_id: String(testId), hospital_id: tenant.hospitalId },
      orderBy: { id: 'desc' },
    })

    // Selected pathologist → signature image + name, stamped at the bottom of
    // the Google Doc (mirrors the legacy report footer).
    let signatureHtml = ''
    let pathologistName = ''
    if (pathoOrNull !== null) {
      const p = await prisma.$queryRawUnsafe<
        { Pathologist: string | null; Signature: Buffer | null }[]
      >(
        `SELECT "Pathologist", "Signature" FROM "pathologist" WHERE "PathologistId" = $1::integer AND "hospital_id" = $2::integer`,
        pathoOrNull,
        tenant.hospitalId
      )
      const sig = p[0]
      if (sig) {
        pathologistName = String(sig.Pathologist ?? '')
        if (sig.Signature && sig.Signature.length > 0) {
          const b64 = sig.Signature.toString('base64')
          const mime = b64.startsWith('iVBOR') ? 'image/png' : 'image/jpeg'
          signatureHtml =
            `<br/><div style="margin-top:32px;text-align:right;">` +
            `<div style="font-size:12px;font-weight:bold;">Signature</div>` +
            `<img src="data:${mime};base64,${b64}" style="max-height:70px;max-width:200px;" alt="signature"/>` +
            (pathologistName ? `<div style="font-size:12px;font-weight:bold;">${esc(pathologistName)}</div>` : '') +
            `</div>`
        }
      }
    }

    const driveRes = await getDrive()
    if (!driveRes.ok) return NextResponse.json({ success: false, message: driveRes.message }, { status: 502 })
    const { drive } = driveRes

    // Reuse the stored doc when it is still reachable.
    if (saved?.google_doc_id) {
      try {
        await drive.files.get({ fileId: saved.google_doc_id, fields: 'id' })
        return NextResponse.json({
          success: true,
          docId: saved.google_doc_id,
          created: false,
          editorUrl: editorUrlFor(saved.google_doc_id),
          reportId: saved.id,
        })
      } catch {
        // stale id — fall through and create a replacement
      }
    }

    const patientName = String(c.PatientName ?? '-')
    const testName = tests.Test ?? `Test ${testId}`
    const age = c.Age !== null && c.Age !== undefined && c.Age !== '' ? `${c.Age}${c.AgeType ?? ''}` : '-'
    const caseDate = c.CaseDate ? String(c.CaseDate).slice(0, 10) : '-'
    const bodyHtml = saved?.html_content?.trim() || tests.html_content?.trim() || '<p><br/></p>'

    const html =
      `<h2 style="text-align:center;">${esc(testName)}</h2>` +
      `<table border="1" cellpadding="6" cellspacing="0" width="100%"><tbody>` +
      `<tr><td><b>Patient</b></td><td>${esc(patientName)}</td><td><b>Patient ID</b></td><td>${esc(c.PatientId)}</td></tr>` +
      `<tr><td><b>Age / Sex</b></td><td>${esc(age)} / ${esc(c.Sex)}</td><td><b>Phone</b></td><td>${esc(c.Phone)}</td></tr>` +
      `<tr><td><b>Case No</b></td><td>${esc(c.CaseNo ?? caseId)}</td><td><b>Case Date</b></td><td>${esc(caseDate)}</td></tr>` +
      `<tr><td><b>Doctor</b></td><td colspan="3">${esc(c.DoctorName ? `Dr. ${c.DoctorName}` : '-')}</td></tr>` +
      `</tbody></table><br/>${bodyHtml}${signatureHtml}`

    const title = `${testName} - ${patientName} (${c.CaseNo ?? caseId})`
    const config = await getGoogleConfig()
    const resource: { name: string; mimeType: string; parents?: string[] } = {
      name: title.slice(0, 200),
      mimeType: 'application/vnd.google-apps.document',
    }
    if (config.driveFolderId) resource.parents = [config.driveFolderId]

    const created = await drive.files.create({
      requestBody: resource,
      media: { mimeType: 'text/html', body: html },
      fields: 'id',
    })
    const docId = created.data.id
    if (!docId) return NextResponse.json({ success: false, message: 'Google did not return a document id' }, { status: 502 })

    try {
      await drive.permissions.create({
        fileId: docId,
        sendNotificationEmail: false,
        requestBody: { role: 'writer', type: 'anyone' },
      })
    } catch {
      // best-effort sharing; the owner link still works
    }

    let reportId = saved?.id ?? null
    if (saved) {
      await prisma.case_test_data.update({
        where: { id: saved.id },
        data: { google_doc_id: docId, ...(pathoOrNull !== null ? { pathologist_id: pathoOrNull } : {}) },
      })
    } else {
      const row = await prisma.case_test_data.create({
        data: {
          case_id: caseId,
          test_id: String(testId),
          html_content: html,
          hospital_id: tenant.hospitalId,
          google_doc_id: docId,
          pathologist_id: pathoOrNull,
        },
      })
      reportId = row.id
    }

    return NextResponse.json({
      success: true,
      docId,
      created: true,
      editorUrl: editorUrlFor(docId),
      reportId,
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Google Drive request failed'
    return NextResponse.json({ success: false, message }, { status: 502 })
  }
}
