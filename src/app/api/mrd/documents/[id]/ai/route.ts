import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canAccessMrdDocument, getMrdAccess } from '@/lib/mrd/access'
import { callLlmChat } from '@/lib/ai/llm'
import { readMrdFile } from '@/lib/mrd/storage'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/mrd/documents/[id]/ai
 * Generates a grounded summary/extraction for one document using the connected
 * AI provider. Falls back to a deterministic metadata summary when no provider
 * is configured or the provider fails.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canAi) return NextResponse.json({ success: false, message: 'AI permission is not assigned to this user' }, { status: 403 })
  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })

  const document = await prisma.mrd_document.findFirst({
    where: { id: documentId, hospital_id: access.hospitalId },
    include: { files: { orderBy: { id: 'asc' } }, tags: true, versions: { where: { current: true }, take: 1 } },
  })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!(await canAccessMrdDocument(access, document))) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const [category, stage, folder, tags] = await Promise.all([
    document.category_id ? prisma.mrd_category.findFirst({ where: { id: document.category_id, hospital_id: access.hospitalId } }) : null,
    document.stage_id ? prisma.mrd_stage.findFirst({ where: { id: document.stage_id, hospital_id: access.hospitalId } }) : null,
    document.folder_id ? prisma.mrd_folder.findFirst({ where: { id: document.folder_id, hospital_id: access.hospitalId } }) : null,
    prisma.mrd_tag.findMany({ where: { hospital_id: access.hospitalId, id: { in: document.tags.map((tag) => tag.tag_id) } } }),
  ])

  const textParts: string[] = []
  if (document.extracted_text) textParts.push(document.extracted_text.slice(0, 30000))
  for (const file of document.files) {
    if (!document.extracted_text && file.mime_type.startsWith('text/') && file.size_bytes < 200_000) {
      try {
        const buffer = await readMrdFile(file.storage_key)
        textParts.push(`${file.original_name}:\n${buffer.toString('utf8').slice(0, 12000)}`)
      } catch {
        // optional text extraction only
      }
    }
  }

  const context = [
    `Document: ${document.name}`,
    `Number: ${document.document_no}`,
    `Description: ${document.description || '—'}`,
    `Category: ${category?.title || 'Uncategorised'}`,
    `Subcategory: ${document.subcategory_id ? 'linked' : '—'}`,
    `Stage: ${stage?.title || '—'}`,
    `Folder: ${folder?.name || '—'}`,
    `Tags: ${tags.map((tag) => tag.title).join(', ') || '—'}`,
    `Patient registration: ${document.patient_registration_id || '—'}`,
    `Admission: ${document.admission_id || '—'}`,
    `Case: ${document.case_id || '—'}`,
    `Files: ${document.files.map((file) => `${file.original_name} (${file.mime_type}, ${file.size_bytes} bytes)`).join('; ') || '—'}`,
    `Version: ${document.versions[0]?.version_no ?? 1}`,
    textParts.length ? `Extracted text:\n${textParts.join('\n\n').slice(0, 18000)}` : 'No text content was extractable from the files.',
  ].join('\n')

  let summary = `**Document summary**\n\n${document.name} (${document.document_no}) is stored in ${category?.title || 'an uncategorised folder'}${tags.length ? ` and tagged ${tags.map((tag) => tag.title).join(', ')}` : ''}. The record contains ${document.files.length} file(s)${document.patient_registration_id ? ` and is linked to patient registration ${document.patient_registration_id}` : ''}. ${document.description ? `Description: ${document.description}` : 'No description was added.'}\n\n_Provider-backed AI was unavailable, so this is a metadata-only summary. A clinician or records officer should review the source file._`
  let aiUsed = false
  let model: string | null = null

  try {
    const result = await callLlmChat({
      temperature: 0.2,
      maxTokens: 1200,
      module: 'MRD Document AI',
      messages: [
        {
          role: 'system',
          content: 'You are a medical records assistant. Summarize only from the supplied document metadata and extracted text. Never invent clinical facts. Use short markdown sections: Document summary, Key metadata, Clinical relevance if apparent, Recommended follow-up. Clearly say when text was unavailable.',
        },
        { role: 'user', content: context },
      ],
    })
    summary = result.content
    aiUsed = true
    model = result.model
  } catch {
    // deterministic summary above
  }

  await prisma.mrd_document.update({
    where: { id: documentId },
    data: { ai_summary: summary, ai_summary_at: new Date(), ai_extraction: { summary, tags: tags.map((tag) => tag.title), files: document.files.length, aiUsed } },
  })

  return NextResponse.json({ success: true, data: { summary, aiUsed, model } })
}
