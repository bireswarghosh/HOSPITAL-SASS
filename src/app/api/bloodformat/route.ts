import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

const NUM_FIELDS = [
  'PathologistId1', 'PathologistId2', 'PathologistId3',
  'Himoglobin1', 'Himoglobin2', 'Himoglobin3',
  'Erythrocytes', 'Leucocytes', 'Neutrophils', 'Lymphocytes', 'Monocytes',
  'Eosinophils', 'Basophils',
  'AbnCell1Val', 'AbnCell2Val', 'AbnCell3Val', 'AbnCell4Val', 'AbnCell5Val', 'AbnCell6Val',
  'StHrsCount', 'ndHrsCount', 'MeanESR',
  'PCV', 'MCV', 'MCH', 'MCHC', 'RDW', 'PDW',
  'PalletsCount', 'ReticulocyCount', 'AdEosCount', 'NucleatedRBC', 'CorrectedWBCCount',
  'BleedTimeMin', 'BleedTimeSec', 'CoagulMin', 'CoagulSec',
] as const

const STR_FIELDS = [
  'CaseId',
  'ErythrocytesUnit', 'LeucocytesUnit',
  'AbnCell1', 'AbnCell2', 'AbnCell3', 'AbnCell4', 'AbnCell5', 'AbnCell6',
  'SemearStudy1', 'SemearStudy2', 'SemearStudy3',
  'PCVUnit', 'MCVUnit', 'MCHUnit', 'MCHCUnit', 'RDWUnit', 'PDWUnit',
  'MaleriaParasite', 'Remarks', 'PalateCountUnit', 'LabId',
  'NucleatedRBCUnit', 'CorrectedWBCCountUnit',
  'ReportTime', 'BloodGroup', 'RHType',
] as const

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function str(v: unknown, max = 250): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === '' ? null : s.slice(0, max)
}

function sessionYear(d: Date): string {
  const m = d.getMonth() + 1
  const y = d.getFullYear()
  return m >= 4
    ? `${String(y).slice(-2)}-${String(y + 1).slice(-2)}`
    : `${String(y - 1).slice(-2)}-${String(y).slice(-2)}`
}

export function pickBloodFields(body: Record<string, unknown> | null): Record<string, unknown> {
  const data: Record<string, unknown> = {}
  for (const f of NUM_FIELDS) {
    const v = num(body?.[f])
    // Pathologist ids must be integers; measurements stay float.
    data[f] = v === null ? null : f.startsWith('PathologistId') ? Math.trunc(v) : v
  }
  for (const f of STR_FIELDS) data[f] = str(body?.[f])
  return data
}

/**
 * `POST /api/bloodformat` — creates a blood report, auto-generating BloodId
 * as NNNNNN/YY-YY from the ReportDt session year (legacy parity).
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const reportDtRaw = body?.ReportDt
  const reportDt =
    typeof reportDtRaw === 'string' && reportDtRaw
      ? new Date(reportDtRaw.length === 10 ? `${reportDtRaw}T00:00:00` : reportDtRaw)
      : null
  if (!reportDt || Number.isNaN(reportDt.getTime())) {
    return NextResponse.json(
      { success: false, message: 'ReportDt is required for auto-generating BloodId' },
      { status: 400 }
    )
  }

  try {
    const sessYr = sessionYear(reportDt)
    const last = await prisma.$queryRawUnsafe<{ BloodId: string }[]>(
      `SELECT "BloodId" FROM "bloodformat" WHERE "BloodId" LIKE $1 ORDER BY "BloodId" DESC LIMIT 1`,
      `%/${sessYr}`
    )
    let next = 1
    if (last.length > 0) {
      const parsed = parseInt(String(last[0].BloodId).split('/')[0], 10)
      if (!Number.isNaN(parsed)) next = parsed + 1
    }
    const bloodId = `${String(next).padStart(6, '0')}/${sessYr}`

    const created = await prisma.bloodformat.create({
      data: {
        BloodId: bloodId,
        ReportDt: reportDt,
        hospital_id: session.hospitalId,
        ...pickBloodFields(body),
      } as Parameters<typeof prisma.bloodformat.create>[0]['data'],
    })
    return NextResponse.json(
      { success: true, message: 'Blood record created successfully', data: created },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'bloodformat create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to create blood record' }, { status: 500 })
  }
}
