import 'server-only'

import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { inflateRawSync } from 'node:zlib'
import { google } from 'googleapis'
import { prisma } from '@/lib/prisma'
import {
  editorUrlFor,
  getDrive,
  getGoogleAuth,
  getGoogleConfig,
} from '@/lib/google-docs'

const DOC_MIME = 'application/vnd.google-apps.document'
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const HTML_MIME = 'text/html'

export type DietChartTemplateRow = {
  id: number
  hospital_id: number
  title: string
  file_name: string | null
  google_doc_id: string | null
  html_content: string | null
  is_default: number
  top_margin_mode: string
  created_at: Date | string
  updated_at: Date | string
}

export const DEFAULT_DIET_CHART_HTML = `
<div style="font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b;">
  <h2 style="text-align: center; margin: 0 0 8px; font-size: 16px; color: #065f46;">STANDARD THERAPEUTIC DIET CHART</h2>
  <p style="text-align: center; margin: 0 0 12px; font-size: 12px; color: #475569;">Balanced Hospital Meal Plan (General / Diabetic Care)</p>
  <table style="width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px;">
    <thead>
      <tr style="background: #ecfdf5;">
        <th style="border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; width: 22%;">Timing</th>
        <th style="border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; width: 18%;">Meal</th>
        <th style="border: 1px solid #94a3b8; padding: 6px 8px; text-align: left;">Recommended Food Items &amp; Portion</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">6:30 AM – 7:00 AM</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;"><strong>Early Morning</strong></td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">1 cup lukewarm water / Sugar-free liquor tea + 2 Marie biscuits or 4 soaked almonds.</td>
      </tr>
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">8:30 AM – 9:00 AM</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;"><strong>Breakfast</strong></td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">2–3 thin chapatis / Dalia / Oats / 2 Idli with mild vegetable stew + 1 boiled egg white or paneer (50g).</td>
      </tr>
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">11:00 AM – 11:30 AM</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;"><strong>Mid-Morning</strong></td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">Clear vegetable soup / 1 small seasonal low-sugar fruit (apple, guava, or papaya) / buttermilk.</td>
      </tr>
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">1:00 PM – 1:30 PM</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;"><strong>Lunch</strong></td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">Steamed soft rice (1 small cup) or 2 chapatis, yellow/moong dal (1 bowl), leafy green vegetables, lean fish/chicken curry (less oil &amp; spice), cucumber salad.</td>
      </tr>
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">4:30 PM – 5:00 PM</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;"><strong>Evening Tea</strong></td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">Sugar-free tea / Green tea + Roasted puffed rice (muri) or Makhana / 2 cream cracker biscuits.</td>
      </tr>
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">8:00 PM – 8:30 PM</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;"><strong>Dinner</strong></td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">2–3 soft chapatis (or soft khichdi / rice), 1 bowl mild vegetable curry, dal or lightly cooked protein (paneer / fish / chicken).</td>
      </tr>
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">10:00 PM</td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;"><strong>Bedtime</strong></td>
        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">1 glass skimmed/toned lukewarm milk without sugar (if advised).</td>
      </tr>
    </tbody>
  </table>
  <p style="margin: 6px 0 4px; font-size: 12px;"><strong>General Dietary Instructions:</strong></p>
  <ul style="margin: 0 0 8px 18px; padding: 0; font-size: 11.5px; line-height: 1.55;">
    <li>Avoid deep-fried, spicy, oily foods, pickles, packaged juices, sweets, and carbonated beverages.</li>
    <li>Take small, frequent meals on time and maintain adequate hydration unless fluid is restricted by physician.</li>
    <li>Limit added table salt and refined sugar. Follow portion control as advised by your doctor/dietitian.</li>
  </ul>
</div>
`.trim()

let schemaVerified = false

/**
 * Ensures the Postgres tables & multi-tenant indexes for Diet Chart exist, and
 * seeds a default Diet Chart template for the acting hospital if none exists yet.
 */
export async function ensureDietChartTables(hospitalId: number): Promise<void> {
  if (!schemaVerified) {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "diet_chart_templates" (
        "id" SERIAL PRIMARY KEY,
        "hospital_id" INTEGER NOT NULL DEFAULT 1,
        "title" VARCHAR(255) NOT NULL,
        "file_name" VARCHAR(255) DEFAULT NULL,
        "google_doc_id" VARCHAR(255) DEFAULT NULL,
        "html_content" TEXT DEFAULT NULL,
        "is_default" INTEGER NOT NULL DEFAULT 0,
        "top_margin_mode" VARCHAR(32) NOT NULL DEFAULT 'standard',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `)
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "diet_chart_templates_hospital_idx" ON "diet_chart_templates" ("hospital_id", "is_default" DESC, "id" ASC)`
    )

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "patient_diet_charts" (
        "id" SERIAL PRIMARY KEY,
        "hospital_id" INTEGER NOT NULL DEFAULT 1,
        "admition_id" VARCHAR(50) NOT NULL,
        "dis_cer_id" VARCHAR(50) DEFAULT NULL,
        "template_id" INTEGER NOT NULL DEFAULT 1,
        "google_doc_id" VARCHAR(255) DEFAULT NULL,
        "html_content" TEXT DEFAULT NULL,
        "updated_by" VARCHAR(100) DEFAULT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE ("hospital_id", "admition_id", "template_id")
      )
    `)
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "patient_diet_charts_hospital_adm_idx" ON "patient_diet_charts" ("hospital_id", "admition_id", "template_id")`
    )
    schemaVerified = true
  }

  const countRows = await prisma.$queryRawUnsafe<{ cnt: number }[]>(
    `SELECT COUNT(*)::integer AS cnt FROM "diet_chart_templates" WHERE "hospital_id" = $1::integer`,
    hospitalId
  )
  if ((countRows[0]?.cnt ?? 0) === 0) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "diet_chart_templates" ("hospital_id", "title", "file_name", "html_content", "is_default", "top_margin_mode")
       VALUES ($1::integer, $2, $3, $4, 1, 'standard')`,
      hospitalId,
      'Standard Diet Chart (Diabetic and General)',
      'Standard_Diet_Chart.docx',
      DEFAULT_DIET_CHART_HTML
    )
  }
}

export async function resolveDefaultTemplateId(hospitalId: number): Promise<number> {
  await ensureDietChartTables(hospitalId)
  const rows = await prisma.$queryRawUnsafe<{ id: number }[]>(
    `SELECT "id" FROM "diet_chart_templates"
      WHERE "hospital_id" = $1::integer
      ORDER BY "is_default" DESC, "id" ASC
      LIMIT 1`,
    hospitalId
  )
  if (rows[0]?.id) return rows[0].id
  const ins = await prisma.$queryRawUnsafe<{ id: number }[]>(
    `INSERT INTO "diet_chart_templates" ("hospital_id", "title", "html_content", "is_default", "top_margin_mode")
     VALUES ($1::integer, 'Standard Diet Chart (Diabetic and General)', $2, 1, 'standard')
     RETURNING "id"`,
    hospitalId,
    DEFAULT_DIET_CHART_HTML
  )
  return ins[0].id
}

function toDDMMYYYY(dateInput: unknown): string {
  const d = dateInput ? new Date(String(dateInput)) : new Date()
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }).replace(/\//g, '-')
}

function escapeHtmlText(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return map[ch] ?? ch
  })
}

/**
 * Lightweight zero-dependency `.docx` (`word/document.xml`) parser using Node's
 * built-in `zlib` so DOCX uploads still extract paragraphs & tables when Google
 * Drive is offline or unconfigured.
 */
export function extractHtmlFromDocxBuffer(buf: Buffer): string {
  const SIG_LOCAL = 0x04034b50
  let offset = 0
  let documentXml = ''
  while (offset + 30 <= buf.length) {
    if (buf.readUInt32LE(offset) !== SIG_LOCAL) {
      offset += 1
      continue
    }
    const method = buf.readUInt16LE(offset + 8)
    const compSize = buf.readUInt32LE(offset + 18)
    const nameLen = buf.readUInt16LE(offset + 26)
    const extraLen = buf.readUInt16LE(offset + 28)
    const nameStart = offset + 30
    const dataStart = nameStart + nameLen + extraLen
    if (dataStart > buf.length) break
    const entryName = buf.subarray(nameStart, nameStart + nameLen).toString('utf8')
    const dataEnd = dataStart + compSize
    if (entryName === 'word/document.xml' && dataEnd <= buf.length) {
      const payload = buf.subarray(dataStart, dataEnd)
      if (method === 0) {
        documentXml = payload.toString('utf8')
      } else if (method === 8) {
        documentXml = inflateRawSync(payload).toString('utf8')
      }
      break
    }
    offset = Math.max(offset + 1, dataEnd)
  }

  if (!documentXml) return ''

  const extractRuns = (fragment: string) =>
    Array.from(fragment.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g))
      .map((m) => m[1])
      .join('')
      .trim()

  const blocks: string[] = []
  const bodyMatch = documentXml.match(/<w:body[^>]*>([\s\S]*?)<\/w:body>/)
  const bodyXml = bodyMatch ? bodyMatch[1] : documentXml
  const tokenRegex = /<w:tbl[\s>][\s\S]*?<\/w:tbl>|<w:p[\s>][\s\S]*?<\/w:p>/g
  let match: RegExpExecArray | null
  while ((match = tokenRegex.exec(bodyXml)) !== null) {
    const chunk = match[0]
    if (chunk.startsWith('<w:tbl')) {
      const rowsHtml: string[] = []
      for (const trMatch of chunk.matchAll(/<w:tr[\s>][\s\S]*?<\/w:tr>/g)) {
        const cellsHtml: string[] = []
        for (const tcMatch of trMatch[0].matchAll(/<w:tc[\s>][\s\S]*?<\/w:tc>/g)) {
          const pTexts = Array.from(tcMatch[0].matchAll(/<w:p[\s>][\s\S]*?<\/w:p>/g))
            .map((p) => escapeHtmlText(extractRuns(p[0])))
            .filter(Boolean)
          cellsHtml.push(`<td>${pTexts.join('<br/>') || '&nbsp;'}</td>`)
        }
        if (cellsHtml.length > 0) rowsHtml.push(`<tr>${cellsHtml.join('')}</tr>`)
      }
      if (rowsHtml.length > 0) blocks.push(`<table>${rowsHtml.join('')}</table>`)
    } else {
      const text = extractRuns(chunk)
      if (text) blocks.push(`<p>${escapeHtmlText(text)}</p>`)
    }
  }

  return blocks.join('\n')
}

async function shareDocAnyone(docId: string): Promise<void> {
  const driveRes = await getDrive()
  if (!driveRes.ok) return
  try {
    const existing = await driveRes.drive.permissions.list({
      fileId: docId,
      fields: 'permissions(id,type,role)',
    })
    const already = existing.data.permissions?.some(
      (p) => p.type === 'anyone' && (p.role === 'writer' || p.role === 'owner')
    )
    if (already) return
    await driveRes.drive.permissions.create({
      fileId: docId,
      sendNotificationEmail: false,
      requestBody: { role: 'writer', type: 'anyone' },
    })
  } catch {
    // Shared drives may ignore anyone permissions while keeping editors working
  }
}

export async function applyDietDocumentMargins(
  docId: string,
  topMarginMode: string = 'standard'
): Promise<void> {
  const authRes = await getGoogleAuth()
  if (!authRes.ok) throw new Error(authRes.message)
  const docs = google.docs({ version: 'v1', auth: authRes.auth })
  const isLetterhead = topMarginMode === 'letterhead'
  await docs.documents.batchUpdate({
    documentId: docId,
    requestBody: {
      requests: [
        {
          updateDocumentStyle: {
            documentStyle: {
              pageSize: {
                width: { magnitude: 595.28, unit: 'PT' },
                height: { magnitude: 841.89, unit: 'PT' },
              },
              marginLeft: { magnitude: 36, unit: 'PT' },
              marginRight: { magnitude: 36, unit: 'PT' },
              marginHeader: { magnitude: isLetterhead ? 141.7 : 18, unit: 'PT' },
              marginTop: { magnitude: isLetterhead ? 290 : 175, unit: 'PT' },
              marginBottom: { magnitude: isLetterhead ? 36 : 24, unit: 'PT' },
            },
            fields: 'pageSize,marginLeft,marginRight,marginHeader,marginTop,marginBottom',
          },
        },
      ],
    },
  })
}

async function getHospitalLogoDriveUrl(): Promise<string> {
  try {
    const cfg = await prisma.google_oauth_config.findFirst({
      where: { cfg_key: 'HOSPITAL_LOGO_DRIVE_URL' },
      select: { cfg_value: true },
    })
    if (cfg?.cfg_value?.trim()) return cfg.cfg_value.trim()
  } catch {
    // non-fatal
  }
  const driveRes = await getDrive()
  if (!driveRes.ok) return ''
  const logoCandidates = [
    path.resolve(process.cwd(), 'public/assets/lords.png'),
    path.resolve(process.cwd(), 'public/assets/images/lords.png'),
  ]
  const foundPath = logoCandidates.find((p) => fs.existsSync(p))
  if (!foundPath) return ''
  try {
    const file = await driveRes.drive.files.create({
      requestBody: { name: 'hospital-diet-logo.png', mimeType: 'image/png' },
      media: { mimeType: 'image/png', body: fs.createReadStream(foundPath) },
      fields: 'id',
    })
    const fid = file.data.id
    if (!fid) return ''
    await driveRes.drive.permissions.create({
      fileId: fid,
      requestBody: { role: 'reader', type: 'anyone' },
    })
    return `https://docs.google.com/uc?export=download&id=${fid}`
  } catch {
    return ''
  }
}

export async function ensureMasterDietTemplateDoc(
  hospitalId: number,
  tplId: number
): Promise<{ docId: string; editorUrl: string }> {
  await ensureDietChartTables(hospitalId)
  const rows = await prisma.$queryRawUnsafe<DietChartTemplateRow[]>(
    `SELECT * FROM "diet_chart_templates" WHERE "id" = $1::integer AND "hospital_id" = $2::integer LIMIT 1`,
    tplId,
    hospitalId
  )
  const tpl = rows[0]
  if (!tpl) throw new Error(`Diet chart template ${tplId} not found`)

  const driveRes = await getDrive()
  if (!driveRes.ok) throw new Error(driveRes.message)
  const { drive } = driveRes

  if (tpl.google_doc_id) {
    try {
      const existing = await drive.files.get({ fileId: tpl.google_doc_id, fields: 'id,trashed' })
      if (existing.data && !existing.data.trashed) {
        await shareDocAnyone(tpl.google_doc_id)
        return { docId: tpl.google_doc_id, editorUrl: editorUrlFor(tpl.google_doc_id) }
      }
    } catch {
      await prisma.$executeRawUnsafe(
        `UPDATE "diet_chart_templates" SET "google_doc_id" = NULL, "updated_at" = CURRENT_TIMESTAMP
          WHERE "id" = $1::integer AND "hospital_id" = $2::integer`,
        tplId,
        hospitalId
      )
    }
  }

  const config = await getGoogleConfig()
  const requestBody: { name: string; mimeType: string; parents?: string[] } = {
    name: tpl.title || 'Diet Chart Template',
    mimeType: DOC_MIME,
  }
  if (config.driveFolderId) requestBody.parents = [config.driveFolderId]

  const htmlSeed = tpl.html_content || DEFAULT_DIET_CHART_HTML
  const created = await drive.files.create({
    requestBody,
    media: { mimeType: HTML_MIME, body: htmlSeed },
    fields: 'id',
  })
  const newDocId = created.data.id
  if (!newDocId) throw new Error('Google Drive did not return a document id')

  await applyDietDocumentMargins(newDocId, tpl.top_margin_mode || 'standard').catch(() => {})
  await shareDocAnyone(newDocId)

  let exportedHtml = htmlSeed
  try {
    const exp = await drive.files.export({ fileId: newDocId, mimeType: HTML_MIME })
    if (typeof exp.data === 'string' && exp.data.trim()) exportedHtml = exp.data
  } catch {
    // keep htmlSeed
  }

  await prisma.$executeRawUnsafe(
    `UPDATE "diet_chart_templates"
        SET "google_doc_id" = $1,
            "html_content" = COALESCE(NULLIF("html_content", ''), $2),
            "updated_at" = CURRENT_TIMESTAMP
      WHERE "id" = $3::integer AND "hospital_id" = $4::integer`,
    newDocId,
    exportedHtml,
    tplId,
    hospitalId
  )

  return { docId: newDocId, editorUrl: editorUrlFor(newDocId) }
}

export async function uploadDocxBufferToTemplate(
  hospitalId: number,
  tplId: number,
  fileName: string,
  buffer: Buffer
): Promise<{ templateId: number; htmlContent: string; fileName: string; googleDocId: string | null }> {
  await ensureDietChartTables(hospitalId)
  const rows = await prisma.$queryRawUnsafe<DietChartTemplateRow[]>(
    `SELECT * FROM "diet_chart_templates" WHERE "id" = $1::integer AND "hospital_id" = $2::integer LIMIT 1`,
    tplId,
    hospitalId
  )
  const tpl = rows[0]
  if (!tpl) throw new Error('Diet chart template not found')

  const isHtml = /\.html?$/i.test(fileName)
  let htmlContent = isHtml ? buffer.toString('utf8') : extractHtmlFromDocxBuffer(buffer)
  let docId: string | null = null

  const driveRes = await getDrive()
  if (driveRes.ok) {
    try {
      const cfg = await getGoogleConfig()
      const requestBody: { name: string; mimeType: string; parents?: string[] } = {
        name: fileName,
        mimeType: DOC_MIME,
      }
      if (cfg.driveFolderId) requestBody.parents = [cfg.driveFolderId]

      const created = await driveRes.drive.files.create({
        requestBody,
        media: {
          mimeType: isHtml ? HTML_MIME : DOCX_MIME,
          body: Readable.from(buffer),
        },
        fields: 'id',
      })
      if (created.data.id) {
        docId = created.data.id
        await applyDietDocumentMargins(docId, tpl.top_margin_mode || 'standard').catch(() => {})
        await shareDocAnyone(docId)
        const exp = await driveRes.drive.files.export({ fileId: docId, mimeType: HTML_MIME })
        if (typeof exp.data === 'string' && exp.data.trim()) {
          htmlContent = exp.data
        }
      }
    } catch {
      // Fallback to extracted HTML locally if Drive upload fails
    }
  }

  if (!htmlContent && !docId) {
    throw new Error('Could not parse content from the uploaded file.')
  }

  await prisma.$executeRawUnsafe(
    `UPDATE "diet_chart_templates"
        SET "google_doc_id" = COALESCE($1, "google_doc_id"),
            "html_content" = $2,
            "file_name" = $3,
            "updated_at" = CURRENT_TIMESTAMP
      WHERE "id" = $4::integer AND "hospital_id" = $5::integer`,
    docId,
    htmlContent,
    fileName,
    tplId,
    hospitalId
  )

  return { templateId: tplId, htmlContent, fileName, googleDocId: docId }
}

/**
 * Injects the hospital header + 5x4 patient/barcode table into the patient's
 * Google Doc header, mirroring legacy `setDietChartHeader` while scoping
 * every lookup to `hospital_id`.
 */
export async function setDietChartHeader(
  docId: string,
  hospitalId: number,
  admitionId: string,
  disCerId: string | null,
  topMarginMode: string = 'standard'
): Promise<void> {
  const authRes = await getGoogleAuth()
  if (!authRes.ok) throw new Error(authRes.message)
  const docs = google.docs({ version: 'v1', auth: authRes.auth })

  const [admRows, discRows, hsRows, docRes, logoUrl] = await Promise.all([
    prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT a."AdmitionId", a."AdmitionNo", a."PatientName", a."Age", a."AgeType",
              a."Sex", a."AdmitionDate", a."Discharge",
              dm."Doctor" AS "DoctorName", b."Bed" AS "BedName"
         FROM "admition" a
         LEFT JOIN "doctormaster" dm
           ON dm."DoctorId" = a."UCDoctor1Id" AND dm."hospital_id" = a."hospital_id"
         LEFT JOIN "bedmaster" b
           ON b."BedId" = a."BedId" AND b."hospital_id" = a."hospital_id"
        WHERE a."AdmitionId" = $1 AND a."hospital_id" = $2::integer
        LIMIT 1`,
      admitionId,
      hospitalId
    ),
    prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      disCerId
        ? `SELECT "DisCerId", "DisCerNo", "DisCerDate" FROM "discert"
            WHERE "DisCerId" = $1 AND "hospital_id" = $2::integer
            ORDER BY "DisCerDate" DESC NULLS LAST LIMIT 1`
        : `SELECT "DisCerId", "DisCerNo", "DisCerDate" FROM "discert"
            WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer
            ORDER BY "DisCerDate" DESC NULLS LAST LIMIT 1`,
      disCerId || admitionId,
      hospitalId
    ),
    prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT "hospitalName", "address", "phone", "email"
         FROM "hospital_settings"
        WHERE "hospital_id" = $1::integer
        ORDER BY "id" ASC LIMIT 1`,
      hospitalId
    ),
    docs.documents.get({ documentId: docId, fields: 'headers' }),
    getHospitalLogoDriveUrl(),
  ])

  const adm = admRows[0] ?? {}
  const disc = discRows[0] ?? {}
  const hs = hsRows[0] ?? {}

  const hospitalName = String(hs.hospitalName || 'HOSPITAL').toUpperCase()
  const hospitalAddress = String(hs.address || '')
  const hospitalPhone = String(hs.phone || '')
  const hospitalEmail = String(hs.email || '')

  const doctorName = String(adm.DoctorName ?? '')
  const bedName = String(adm.BedName ?? '')
  const patientName = String(adm.PatientName ?? '')
  const sex = String(adm.Sex ?? '')
  const ageStr = `${adm.Age ?? ''}${adm.AgeType ?? ''}`.trim()
  const admNo = String(adm.AdmitionNo || adm.AdmitionId || admitionId)
  const admDateStr = adm.AdmitionDate ? toDDMMYYYY(adm.AdmitionDate) : ''
  const dischDateStr = disc.DisCerDate
    ? toDDMMYYYY(disc.DisCerDate)
    : adm.Discharge === 'Y'
      ? 'Discharged'
      : 'Admitted'
  const todayDDMMYYYY = toDDMMYYYY(null)

  const headers = (docRes.data.headers ?? {}) as Record<
    string,
    { content?: Array<{ startIndex?: number | null; endIndex?: number | null }> }
  >
  let headerId: string | null = Object.keys(headers)[0] || null
  const isLetterhead = topMarginMode === 'letterhead'

  const styleRequests: Array<Record<string, unknown>> = [
    {
      updateDocumentStyle: {
        documentStyle: {
          pageSize: {
            width: { magnitude: 595.28, unit: 'PT' },
            height: { magnitude: 841.89, unit: 'PT' },
          },
          marginLeft: { magnitude: 36, unit: 'PT' },
          marginRight: { magnitude: 36, unit: 'PT' },
          marginHeader: { magnitude: isLetterhead ? 141.7 : 18, unit: 'PT' },
          marginTop: { magnitude: isLetterhead ? 290 : 175, unit: 'PT' },
          marginBottom: { magnitude: isLetterhead ? 36 : 24, unit: 'PT' },
        },
        fields: 'pageSize,marginLeft,marginRight,marginHeader,marginTop,marginBottom',
      },
    },
  ]
  if (!headerId) {
    styleRequests.push({ createHeader: { type: 'DEFAULT', sectionBreakLocation: { index: 0 } } })
  }

  const styleRes = await docs.documents.batchUpdate({
    documentId: docId,
    requestBody: { requests: styleRequests },
  })
  for (const reply of styleRes.data.replies ?? []) {
    if (reply.createHeader?.headerId) headerId = reply.createHeader.headerId
  }
  if (!headerId) return

  const headerContent = headers[headerId]?.content ?? []
  const headerStartIdx =
    headerContent.length > 0 && headerContent[0].startIndex != null ? headerContent[0].startIndex : 0
  const oneShotReqs: Array<Record<string, unknown>> = []
  if (headerContent.length > 0) {
    const lastEl = headerContent[headerContent.length - 1]
    const endIdx = lastEl.endIndex || headerStartIdx + 1
    if (endIdx > headerStartIdx + 1) {
      oneShotReqs.push({
        deleteContentRange: {
          range: { segmentId: headerId, startIndex: headerStartIdx, endIndex: endIdx - 1 },
        },
      })
    }
  }

  const insertBase = headerStartIdx
  const tblIdx = insertBase + 1
  oneShotReqs.push(
    {
      insertTable: {
        rows: 5,
        columns: 4,
        location: { segmentId: headerId, index: insertBase },
      },
    },
    {
      updateTableColumnProperties: {
        tableStartLocation: { segmentId: headerId, index: tblIdx },
        columnIndices: [0],
        tableColumnProperties: { width: { magnitude: 95, unit: 'PT' }, widthType: 'FIXED_WIDTH' },
        fields: 'width,widthType',
      },
    },
    {
      updateTableColumnProperties: {
        tableStartLocation: { segmentId: headerId, index: tblIdx },
        columnIndices: [1],
        tableColumnProperties: { width: { magnitude: 165, unit: 'PT' }, widthType: 'FIXED_WIDTH' },
        fields: 'width,widthType',
      },
    },
    {
      updateTableColumnProperties: {
        tableStartLocation: { segmentId: headerId, index: tblIdx },
        columnIndices: [2],
        tableColumnProperties: { width: { magnitude: 168, unit: 'PT' }, widthType: 'FIXED_WIDTH' },
        fields: 'width,widthType',
      },
    },
    {
      updateTableColumnProperties: {
        tableStartLocation: { segmentId: headerId, index: tblIdx },
        columnIndices: [3],
        tableColumnProperties: { width: { magnitude: 95, unit: 'PT' }, widthType: 'FIXED_WIDTH' },
        fields: 'width,widthType',
      },
    }
  )

  const addDescCell = (cellIdx: number, label: string, val: string) => {
    const idx = insertBase + cellIdx
    const text = `${label} : ${val}`
    oneShotReqs.push({ insertText: { location: { segmentId: headerId, index: idx }, text } })
    oneShotReqs.push({
      updateTextStyle: {
        range: { segmentId: headerId, startIndex: idx, endIndex: idx + text.length },
        textStyle: { fontSize: { magnitude: 9, unit: 'PT' }, bold: true },
        fields: 'fontSize,bold',
      },
    })
  }

  addDescCell(44, 'Diet Date', todayDDMMYYYY)
  addDescCell(40, 'Under Care', doctorName || '-')
  addDescCell(35, 'Disch. Date', dischDateStr)
  addDescCell(31, 'Bed', bedName || '-')
  addDescCell(26, 'Adm. Date', admDateStr || '-')
  addDescCell(22, 'Adm. No', admNo)
  addDescCell(17, 'Age / Sex', `${ageStr || '-'} / ${sex || '-'}`)
  addDescCell(13, 'Patient', patientName || '-')

  const bIdx = insertBase + 10
  const barcodeUrl = `https://bwipjs-api.metafloor.com/?bcid=code128&text=${encodeURIComponent(admNo)}&scale=2&height=10`
  oneShotReqs.push(
    {
      updateParagraphStyle: {
        range: { segmentId: headerId, startIndex: bIdx, endIndex: bIdx + 1 },
        paragraphStyle: { alignment: 'CENTER' },
        fields: 'alignment',
      },
    },
    {
      insertInlineImage: {
        location: { segmentId: headerId, index: bIdx },
        uri: barcodeUrl,
        objectSize: { height: { magnitude: 24, unit: 'PT' }, width: { magnitude: 82, unit: 'PT' } },
      },
    }
  )

  const hIdx = insertBase + 6
  const hLine1 = `${hospitalName}\n`
  const hDetails = [hospitalAddress, hospitalPhone ? `Phone: ${hospitalPhone}` : '', hospitalEmail ? `E-mail: ${hospitalEmail}` : '']
    .filter(Boolean)
    .join('\n')
  const hFullText = `${hLine1}${hDetails}`

  oneShotReqs.push(
    { insertText: { location: { segmentId: headerId, index: hIdx }, text: hFullText } },
    {
      updateParagraphStyle: {
        range: { segmentId: headerId, startIndex: hIdx, endIndex: hIdx + hFullText.length },
        paragraphStyle: { alignment: 'CENTER', lineSpacing: 105 },
        fields: 'alignment,lineSpacing',
      },
    },
    {
      updateTextStyle: {
        range: { segmentId: headerId, startIndex: hIdx, endIndex: hIdx + hLine1.length },
        textStyle: { fontSize: { magnitude: 11.5, unit: 'PT' }, bold: true },
        fields: 'fontSize,bold',
      },
    }
  )
  if (hDetails.length > 0) {
    oneShotReqs.push({
      updateTextStyle: {
        range: {
          segmentId: headerId,
          startIndex: hIdx + hLine1.length,
          endIndex: hIdx + hFullText.length,
        },
        textStyle: { fontSize: { magnitude: 8, unit: 'PT' }, bold: false },
        fields: 'fontSize,bold',
      },
    })
  }

  if (logoUrl) {
    const lIdx = insertBase + 4
    oneShotReqs.push(
      {
        updateParagraphStyle: {
          range: { segmentId: headerId, startIndex: lIdx, endIndex: lIdx + 1 },
          paragraphStyle: { alignment: 'CENTER' },
          fields: 'alignment',
        },
      },
      {
        insertInlineImage: {
          location: { segmentId: headerId, index: lIdx },
          uri: logoUrl,
          objectSize: { height: { magnitude: 56, unit: 'PT' }, width: { magnitude: 56, unit: 'PT' } },
        },
      }
    )
  }

  oneShotReqs.push(
    {
      mergeTableCells: {
        tableRange: {
          columnSpan: 2,
          rowSpan: 1,
          tableCellLocation: {
            tableStartLocation: { segmentId: headerId, index: tblIdx },
            rowIndex: 0,
            columnIndex: 1,
          },
        },
      },
    },
    ...[1, 2, 3, 4].flatMap((rowIdx) => [
      {
        mergeTableCells: {
          tableRange: {
            columnSpan: 2,
            rowSpan: 1,
            tableCellLocation: {
              tableStartLocation: { segmentId: headerId, index: tblIdx },
              rowIndex: rowIdx,
              columnIndex: 0,
            },
          },
        },
      },
      {
        mergeTableCells: {
          tableRange: {
            columnSpan: 2,
            rowSpan: 1,
            tableCellLocation: {
              tableStartLocation: { segmentId: headerId, index: tblIdx },
              rowIndex: rowIdx,
              columnIndex: 2,
            },
          },
        },
      },
    ])
  )

  await docs.documents.batchUpdate({
    documentId: docId,
    requestBody: { requests: oneShotReqs as never[] },
  })
}
