import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getUsableLlmProviders } from '@/lib/ai/store'
import { callLlmChat } from '@/lib/ai/llm'

export const dynamic = 'force-dynamic'

type RiskLevel = 'low' | 'medium' | 'high' | 'critical'

type RiskInput = {
  name: string
  age: number
  gender: string
  bmi: number
  riskFactors: string[]
  patientContext?: string
}

type RiskResult = {
  level: RiskLevel
  score: number
  confidence: number
  cvdRisk: number
  diabetesRisk: number
  engine: string
  model: string | null
  aiUsed: boolean
  assessmentTimeMs: number
  recommendations: string[]
  monitoring: string[]
  redFlags: string[]
  content: string
}

const MAX_SCORE = 20

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function normalizeFactors(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  const allowed = new Set(['diabetes', 'hypertension', 'smoking', 'familyHistory', 'obesity', 'sedentary'])
  return input
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => allowed.has(item))
}

function localAssessment(input: RiskInput): Omit<RiskResult, 'engine' | 'model' | 'aiUsed' | 'assessmentTimeMs'> {
  const age = clamp(Number.isFinite(input.age) ? input.age : 0, 0, 120)
  const bmi = clamp(Number.isFinite(input.bmi) ? input.bmi : 0, 0, 80)
  const factors = new Set(input.riskFactors)
  const male = /^m/i.test(input.gender)

  let score = 0
  if (age >= 70) score += 4
  else if (age >= 60) score += 3
  else if (age >= 50) score += 2
  else if (age >= 40) score += 1

  if (bmi >= 35) score += 3
  else if (bmi >= 30) score += 2
  else if (bmi >= 25) score += 1

  if (factors.has('diabetes')) score += 3
  if (factors.has('hypertension')) score += 2
  if (factors.has('smoking')) score += 3
  if (factors.has('familyHistory')) score += 2
  if (factors.has('obesity')) score += 2
  if (factors.has('sedentary')) score += 1
  if (male) score += 1

  score = clamp(score, 0, MAX_SCORE)
  const level: RiskLevel = score >= 15 ? 'critical' : score >= 10 ? 'high' : score >= 5 ? 'medium' : 'low'
  const cvdRisk = clamp(Math.round(score * 2.1 + Math.max(0, age - 40) * 0.25 + (male ? 2 : 0)), 1, 45)
  const diabetesRisk = clamp(
    Math.round(score * 1.7 + (bmi >= 30 ? 8 : bmi >= 25 ? 3 : 0) + (factors.has('familyHistory') ? 6 : 0)),
    1,
    60
  )
  const confidence = clamp(80 + factors.size * 2 + (age > 0 ? 2 : 0) + (bmi > 0 ? 2 : 0), 80, 94)

  const recommendations: string[] = []
  if (factors.has('smoking')) recommendations.push('Stop smoking — offer counselling and pharmacotherapy; avoid second-hand smoke.')
  if (factors.has('diabetes')) recommendations.push('Check HbA1c, fasting glucose, kidney function, urine albumin, eyes and feet.')
  if (factors.has('hypertension')) recommendations.push('Monitor home blood pressure, reduce salt and review antihypertensive therapy.')
  if (bmi >= 25 || factors.has('obesity')) recommendations.push('Aim for 5–10% weight reduction through diet and regular activity.')
  if (factors.has('sedentary')) recommendations.push('Build up to at least 150 minutes of moderate activity per week.')
  if (factors.has('familyHistory')) recommendations.push('Discuss family history and age-appropriate screening with the patient.')
  recommendations.push('Check blood pressure, lipid profile and fasting glucose if not recently done.')
  recommendations.push('Review all current medicines for cardiovascular and metabolic effects.')

  const monitoring =
    level === 'critical' || level === 'high'
      ? ['Clinical review within 1–4 weeks', 'Blood pressure and weight at every visit', 'Lipids, HbA1c and kidney function as clinically indicated']
      : level === 'medium'
        ? ['Review in 3–6 months', 'Annual blood pressure, lipid and glucose screening']
        : ['Routine annual review', 'Reassess risk if new symptoms or risk factors appear']

  const redFlags = [
    'Chest pain, pressure or breathlessness at rest — seek emergency care.',
    'Sudden weakness, facial droop or speech difficulty — stroke pathway.',
    'Blood pressure ≥180/120 mmHg with symptoms — urgent assessment.',
    'Very high glucose with vomiting, dehydration or confusion — urgent assessment.',
  ]

  const factorLabels: Record<string, string> = {
    diabetes: 'Diabetes',
    hypertension: 'Hypertension',
    smoking: 'Smoking',
    familyHistory: 'Family history',
    obesity: 'Obesity',
    sedentary: 'Sedentary lifestyle',
  }
  const activeFactors = input.riskFactors.map((factor) => factorLabels[factor] ?? factor)

  const content = [
    '**Overall Risk Assessment**',
    `- Risk level: ${level.toUpperCase()} (score ${score}/${MAX_SCORE})`,
    `- Confidence: ${confidence}%`,
    `- Estimated 10-year cardiovascular risk: ${cvdRisk}%`,
    `- Estimated 3-year type 2 diabetes risk: ${diabetesRisk}%`,
    '',
    '**Key Risk Factors**',
    age ? `- Age: ${age}` : '- Age: not provided',
    bmi ? `- BMI: ${bmi.toFixed(1)}` : '- BMI: not provided',
    input.gender ? `- Gender: ${input.gender}` : '- Gender: not provided',
    ...(activeFactors.length ? activeFactors.map((factor) => `- ${factor}`) : ['- No additional risk factors selected']),
    '',
    '**Preventive Recommendations**',
    ...recommendations.map((item) => `- ${item}`),
    '',
    '**Monitoring Plan**',
    ...monitoring.map((item) => `- ${item}`),
    '',
    '**Red Flags**',
    ...redFlags.map((item) => `- ${item}`),
    '',
    '_This is a risk-stratification aid, not a diagnosis. Confirm the plan with the treating clinician._',
  ].join('\n')

  return { level, score, confidence, cvdRisk, diabetesRisk, recommendations, monitoring, redFlags, content }
}

function parseBody(body: Record<string, unknown>): RiskInput | null {
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 150) : ''
  const age = Number(body.age)
  const bmi = Number(body.bmi)
  if (!name || !Number.isFinite(age) || age <= 0 || age > 120) return null
  if (!Number.isFinite(bmi) || bmi <= 0 || bmi > 80) return null
  return {
    name,
    age,
    gender: typeof body.gender === 'string' ? body.gender.trim().slice(0, 30) : '',
    bmi,
    riskFactors: normalizeFactors(body.riskFactors),
    patientContext: typeof body.patientContext === 'string' ? body.patientContext.trim().slice(0, 5000) : '',
  }
}

function aiPrompt(input: RiskInput, local: ReturnType<typeof localAssessment>): string {
  return [
    'Perform a comprehensive, evidence-based health risk assessment for this patient.',
    '',
    'Patient information:',
    `- Name: ${input.name}`,
    `- Age: ${input.age}`,
    `- Gender: ${input.gender || 'not provided'}`,
    `- BMI: ${input.bmi || 'not provided'}`,
    `- Risk factors: ${input.riskFactors.join(', ') || 'none selected'}`,
    input.patientContext ? `\nHospital record context:\n${input.patientContext}` : '',
    '',
    'Local risk engine output:',
    `- Overall level: ${local.level} (score ${local.score}/${MAX_SCORE})`,
    `- Estimated 10-year cardiovascular risk: ${local.cvdRisk}%`,
    `- Estimated 3-year type 2 diabetes risk: ${local.diabetesRisk}%`,
    '',
    'Write the response in this exact structure, using concise markdown:',
    '**Overall Risk Assessment** (level, key drivers, confidence)',
    '**Key Risk Factors** (explain impact of each relevant factor)',
    '**Preventive Recommendations** (specific, actionable, evidence-based)',
    '**Monitoring Plan** (tests and follow-up frequency)',
    '**Red Flags** (when to seek urgent care)',
    '',
    'Do not invent patient data. Do not give definitive diagnoses. State that clinician review is required.',
  ].join('\n')
}

/**
 * GET /api/ai/risk-assessment
 *
 * Reports whether a connected AI provider is available for narrative risk
 * assessments. The deterministic risk engine works without a provider.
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
          message: first
            ? `Connected AI provider is ready (${first.label}).`
            : 'No connected AI provider. The local clinical risk engine will be used.',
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
 * POST /api/ai/risk-assessment
 *
 * Body: { name, age, gender, bmi, riskFactors[], patientContext? }
 * Always returns a deterministic clinical risk result. When a connected AI
 * provider is available it generates the narrative assessment as well; if the
 * provider fails, the local narrative is returned instead.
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

  const input = parseBody(body)
  if (!input) {
    return NextResponse.json({ success: false, message: 'name, age and a valid BMI are required' }, { status: 400 })
  }

  const started = Date.now()
  const local = localAssessment(input)
  let aiUsed = false
  let model: string | null = null
  let content = local.content
  let engine = 'Local clinical risk engine'

  try {
    const result = await callLlmChat({
      temperature: 0.25,
      maxTokens: 1200,
      module: 'AI Risk Assessment',
      messages: [
        {
          role: 'system',
          content:
            'You are a clinical risk-assessment assistant. Be evidence-based, concise and safety-conscious. Never claim to have examined the patient.',
        },
        { role: 'user', content: aiPrompt(input, local) },
      ],
    })
    content = result.content
    model = result.model
    aiUsed = true
    engine = `Connected AI provider · ${result.providerLabel}${result.fallbackUsed ? ' (fallback)' : ''}`
  } catch {
    // Local result remains available when no provider is connected or every
    // provider is cooling down / over its free allowance.
  }

  const result: RiskResult = {
    ...local,
    content,
    engine,
    model,
    aiUsed,
    assessmentTimeMs: Date.now() - started,
  }

  return NextResponse.json({ success: true, data: result }, { headers: { 'Cache-Control': 'no-store' } })
}
