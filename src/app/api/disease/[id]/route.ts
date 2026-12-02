import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { diseaseReferenceCounts, findDuplicateDisease, sanitizeDisease } from '@/lib/disease-fields'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const DiseaseId = Number(id)
  if (!Number.isInteger(DiseaseId)) {
    return NextResponse.json({ success: false, error: 'Invalid disease id' }, { status: 400 })
  }
  const disease = await prisma.disease.findUnique({ where: { hospital_id: session.hospitalId, DiseaseId } })
  if (!disease) return NextResponse.json({ success: false, error: 'Disease not found' }, { status: 404 })
  return NextResponse.json({ success: true, data: disease })
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const DiseaseId = Number(id)
  if (!Number.isInteger(DiseaseId)) {
    return NextResponse.json({ success: false, error: 'Invalid disease id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const fields = sanitizeDisease(body)
  if (!fields.Disease) {
    return NextResponse.json({ success: false, error: 'Disease name is required' }, { status: 400 })
  }

  try {
    const exists = await prisma.disease.findUnique({ where: { hospital_id: session.hospitalId, DiseaseId }, select: { DiseaseId: true } })
    if (!exists) return NextResponse.json({ success: false, error: 'Disease not found' }, { status: 404 })

    const duplicate = await findDuplicateDisease(fields.Disease, session.hospitalId, DiseaseId)
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Disease "${fields.Disease}" already exists` },
        { status: 409 }
      )
    }

    // Diseasecode stays untouched when the client omits it.
    const disease = await prisma.disease.update({ where: { hospital_id: session.hospitalId, DiseaseId }, data: fields })
    return NextResponse.json({
      success: true,
      data: disease,
      message: 'Disease updated successfully',
    })
  } catch (e) {
    console.error('disease update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const DiseaseId = Number(id)
  if (!Number.isInteger(DiseaseId)) {
    return NextResponse.json({ success: false, error: 'Invalid disease id' }, { status: 400 })
  }

  try {
    const exists = await prisma.disease.findUnique({ where: { hospital_id: session.hospitalId, DiseaseId },
      select: { DiseaseId: true, Disease: true },
    })
    if (!exists) return NextResponse.json({ success: false, error: 'Disease not found' }, { status: 404 })

    // These are clinical records with no FK to disease. Deleting anyway would
    // silently strip the diagnosis from every admission, so it is refused
    // rather than cascaded - the reference has to be reassigned deliberately.
    const refs = await diseaseReferenceCounts(DiseaseId, session.hospitalId)
    if (refs.admition > 0 || refs.ipdbooking > 0) {
      const parts = [
        refs.admition > 0 ? `${refs.admition} admission record(s)` : null,
        refs.ipdbooking > 0 ? `${refs.ipdbooking} IPD booking(s)` : null,
      ].filter(Boolean)
      return NextResponse.json(
        {
          success: false,
          error: `"${exists.Disease}" is used by ${parts.join(' and ')}. Reassign those diagnoses before deleting it.`,
          references: refs,
        },
        { status: 409 }
      )
    }

    await prisma.disease.delete({ where: { hospital_id: session.hospitalId, DiseaseId } })
    return NextResponse.json({ success: true, message: 'Disease deleted successfully' })
  } catch (e) {
    console.error('disease delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
