import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { findDuplicateDisease, nextDiseaseId, sanitizeDisease } from '@/lib/disease-fields'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  try {
    // The legacy screen loaded the whole list unpaginated; it is a small master.
    const data = await prisma.disease.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { DiseaseId: 'asc' } })
    return NextResponse.json({ success: true, data, total: data.length })
  } catch (e) {
    console.error('disease list error:', e)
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
  const fields = sanitizeDisease(body)
  if (!fields.Disease) {
    return NextResponse.json({ success: false, error: 'Disease name is required' }, { status: 400 })
  }

  try {
    const duplicate = await findDuplicateDisease(fields.Disease, session.hospitalId)
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Disease "${fields.Disease}" already exists` },
        { status: 409 }
      )
    }

    const disease = await prisma.$transaction(async (tx) =>
      tx.disease.create({ data: { hospital_id: session.hospitalId, DiseaseId: await nextDiseaseId(tx), ...fields } })
    )

    return NextResponse.json(
      { success: true, data: disease, message: 'Disease created successfully' },
      { status: 201 }
    )
  } catch (e) {
    console.error('disease create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
