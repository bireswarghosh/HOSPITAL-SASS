import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'
import { callLlmChat } from '@/lib/ai/llm'

export const dynamic = 'force-dynamic'

/** POST /api/mrd/ask — grounded document Q&A over live MRD metadata. */
export async function POST(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({})) as { question?: unknown }
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 2000) : ''
  if (!question) return NextResponse.json({ success: false, message: 'Question is required' }, { status: 400 })

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const words = question.split(/\s+/).map((word) => word.replace(/[^a-zA-Z0-9-]/g, '')).filter((word) => word.length >= 3).slice(0, 8)
  const accessWhere = access.canViewAll
    ? {}
    : {
        OR: [
          { created_by: access.userId },
          {
            shares: {
              some: {
                hospital_id: access.hospitalId,
                user_id: access.userId,
                AND: [
                  { OR: [{ start_date: null }, { start_date: { lte: today } }] },
                  { OR: [{ end_date: null }, { end_date: { gte: today } }] },
                ],
              },
            },
          },
        ],
      }

  const searchWhere = words.length
    ? {
        OR: words.flatMap((word) => [
          { name: { contains: word, mode: 'insensitive' as const } },
          { description: { contains: word, mode: 'insensitive' as const } },
          { extracted_text: { contains: word, mode: 'insensitive' as const } },
          { document_no: { contains: word, mode: 'insensitive' as const } },
          { patient_registration_id: { contains: word, mode: 'insensitive' as const } },
          { admission_id: { contains: word, mode: 'insensitive' as const } },
          { case_id: { contains: word, mode: 'insensitive' as const } },
          { files: { some: { original_name: { contains: word, mode: 'insensitive' as const } } } },
        ]),
      }
    : {}

  const documents = await prisma.mrd_document.findMany({
    where: {
      hospital_id: access.hospitalId,
      deleted_at: null,
      AND: [accessWhere, searchWhere],
    },
    orderBy: { created_at: 'desc' },
    take: 8,
    include: { files: { select: { original_name: true, mime_type: true } }, tags: true },
  })

  const categoryIds = documents.map((document) => document.category_id).filter((id): id is number => Boolean(id))
  const tagIds = [...new Set(documents.flatMap((document) => document.tags.map((tag) => tag.tag_id)))]
  const [categories, tags] = await Promise.all([
    categoryIds.length ? prisma.mrd_category.findMany({ where: { hospital_id: access.hospitalId, id: { in: categoryIds } } }) : [],
    tagIds.length ? prisma.mrd_tag.findMany({ where: { hospital_id: access.hospitalId, id: { in: tagIds } } }) : [],
  ])
  const categoryById = new Map(categories.map((category) => [category.id, category.title]))
  const tagById = new Map(tags.map((tag) => [tag.id, tag.title]))

  const sources = documents.map((document) => ({
    id: document.id,
    document_no: document.document_no,
    name: document.name,
    category: document.category_id ? categoryById.get(document.category_id) ?? null : null,
    tags: document.tags.map((tag) => tagById.get(tag.tag_id)).filter(Boolean),
    files: document.files.map((file) => file.original_name),
    snippet: document.extracted_text ? document.extracted_text.slice(0, 1200) : null,
    created_at: document.created_at,
  }))

  const context = sources.length
    ? sources.map((source, index) => `${index + 1}. ${source.name} (${source.document_no}) · ${source.category || 'Uncategorised'} · tags: ${source.tags.join(', ') || 'none'} · files: ${source.files.join(', ') || 'none'}${source.snippet ? `\nExcerpt: ${source.snippet}` : ''}`).join('\n\n')
    : 'No matching documents were found in this hospital.'

  let answer = ''
  try {
    const result = await callLlmChat({
      temperature: 0.3,
      maxTokens: 1000,
      module: 'MRD Ask Documents',
      messages: [
        {
          role: 'system',
          content: 'You answer questions for hospital MRD staff using only the supplied document metadata. Do not invent document contents, diagnoses or patient facts. If the metadata is insufficient, say so and suggest which record or file the user should open. Keep the answer concise and cite matching document numbers.',
        },
        { role: 'user', content: `Question: ${question}\n\nMatching MRD documents:\n${context}` },
      ],
    })
    answer = result.content
  } catch {
    answer = sources.length
      ? `I found ${sources.length} matching record(s) in your MRD database:\n\n${sources.map((source, index) => `${index + 1}. **${source.name}** (${source.document_no})${source.category ? ` · ${source.category}` : ''}`).join('\n')}\n\nA connected AI provider is not available, so I can only show metadata matches. Open a record to review its files.`
      : 'I could not find matching documents in your MRD database. Try a patient ID, document number, category or file name.'
  }

  return NextResponse.json({ success: true, data: { answer, sources } }, { headers: { 'Cache-Control': 'no-store' } })
}
