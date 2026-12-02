import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import {
  findDuplicateSampleType,
  listSampleTypes,
  nextSampleTypeId,
  sanitizeSampleType,
} from '@/lib/sample-type-fields'
import { COLOURS, DEFAULT_LIMIT, MAX_LIMIT, normaliseColour } from '@/lib/sample-type-types'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const sp = request.nextUrl.searchParams
  const page = Math.max(1, Number(sp.get('page')) || 1)
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(sp.get('limit')) || DEFAULT_LIMIT))

  // Legacy query param names: /sampletypes/search?sampletype=&colour=
  const sampletype = (sp.get('sampletype') ?? sp.get('search') ?? '').trim()
  const colourRaw = (sp.get('colour') ?? '').trim()
  // An unrecognised colour would silently match nothing, so reject it instead.
  const colour = colourRaw ? normaliseColour(colourRaw) : ''
  if (colourRaw && !colour) {
    return NextResponse.json(
      { success: false, error: `Colour must be one of: ${COLOURS.join(', ')}` },
      { status: 400 }
    )
  }

  try {
    const { data, pagination } = await listSampleTypes({
      hospitalId: session.hospitalId,
      page,
      limit,
      ...(sampletype ? { sampletype } : {}),
      ...(colour ? { colour } : {}),
    })
    return NextResponse.json({ success: true, data, pagination })
  } catch (e) {
    console.error('sample type list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const parsed = sanitizeSampleType(body)
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  const { fields } = parsed

  try {
    const duplicate = await findDuplicateSampleType(fields.SampleType, session.hospitalId)
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Sample type "${fields.SampleType}" already exists` },
        { status: 409 }
      )
    }

    const created = await prisma.$transaction(async (tx) =>
      tx.sampletype.create({
        data: {
          hospital_id: session.hospitalId,
          SampleTypeId: await nextSampleTypeId(tx),
          SampleType: fields.SampleType,
          Colour: fields.Colour ?? null,
        },
      })
    )

    return NextResponse.json(
      { success: true, data: created, message: 'Sample type created successfully' },
      { status: 201 }
    )
  } catch (e) {
    console.error('sample type create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
