import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getUsableLlmProviders } from '@/lib/ai/store'
import { callLlmChat, LlmUnavailableError } from '@/lib/ai/llm'

export const dynamic = 'force-dynamic'

type ChatMessage = { role: 'user' | 'assistant'; content: string }

const SYSTEM_PROMPT = [
  'You are an expert medical AI assistant embedded in a hospital practice management system, helping a licensed doctor.',
  'The doctor may ask about any topic — clinical medicine, diagnosis, treatment, medication dosing, lab interpretation, procedures, documentation, discharge summaries, billing/operations, medical coding, or general knowledge. Answer helpfully and directly.',
  '',
  'Guidelines:',
  '- Be concise but complete. Use markdown headings and bullets when they improve clarity.',
  '- For clinical questions, provide evidence-based options, contraindications, allergies, drug interactions and red-flag warnings.',
  '- If patient context is supplied, ground the answer in that context. Never invent patient data that is not present.',
  '- State clearly when information is missing or when examination/investigations are needed.',
  '- Never claim to have examined the patient. The treating doctor makes the final decision.',
  '- For emergencies or deteriorating patients, advise immediate escalation.',
  '- Do not refuse non-clinical questions; answer them normally and helpfully.',
].join('\n')

function messageList(input: unknown): ChatMessage[] {
  if (!Array.isArray(input)) return []
  const out: ChatMessage[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const role = (item as { role?: unknown }).role
    const content = (item as { content?: unknown }).content
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') continue
    const trimmed = content.trim()
    if (!trimmed) continue
    out.push({ role, content: trimmed.slice(0, 8000) })
  }
  return out.slice(-24)
}

/**
 * GET /api/ai/doctor-chat
 *
 * Reports whether a connected AI provider is available. API keys never leave
 * the server; only the configured model name is returned.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  try {
    const providers = await getUsableLlmProviders()
    const first = providers[0]
    return NextResponse.json(
      {
        success: true,
        data: {
          configured: providers.length > 0,
          model: first?.model ?? null,
          provider: first?.key ?? null,
          chain: providers.map((provider) => ({
            key: provider.key,
            label: provider.label,
            model: provider.model,
            free: provider.free,
          })),
          message: first
            ? `Connected AI provider is ready (${first.label}).`
            : 'No connected AI provider. Connect and enable one in AI API Settings.',
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Failed to read AI provider status' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/ai/doctor-chat
 *
 * Body: { messages: {role,content}[], patientContext?: string }
 * Calls the connected OpenAI-compatible provider from Platform Settings → AI
 * (or the MONITORING_LLM_* environment fallback). Returns the assistant reply.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const history = messageList(body.messages)
  if (!history.length) {
    return NextResponse.json({ success: false, message: 'At least one message is required' }, { status: 400 })
  }

  const patientContext =
    typeof body.patientContext === 'string' ? body.patientContext.trim().slice(0, 6000) : ''

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: SYSTEM_PROMPT },
  ]
  if (patientContext) {
    messages.push({
      role: 'system',
      content: `Patient context from the hospital database (may be incomplete):\n${patientContext}`,
    })
  }
  messages.push(...history)

  try {
    const result = await callLlmChat({
      messages,
      temperature: 0.4,
      maxTokens: 1600,
      module: 'AI Doctor Chat',
    })
    return NextResponse.json(
      {
        success: true,
        data: {
          content: result.content,
          model: result.model,
          provider: result.providerKey,
          providerLabel: result.providerLabel,
          fallbackUsed: result.fallbackUsed,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    const message =
      error instanceof LlmUnavailableError
        ? error.message
        : `Could not complete the AI request: ${error instanceof Error ? error.message : 'unknown error'}`
    return NextResponse.json(
      {
        success: false,
        code: error instanceof LlmUnavailableError ? error.code : 'AI_REQUEST_FAILED',
        message,
      },
      { status: error instanceof LlmUnavailableError ? 503 : 502 }
    )
  }
}
