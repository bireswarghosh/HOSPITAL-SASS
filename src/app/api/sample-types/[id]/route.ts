import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import {
  findDuplicateSampleType,
  sampleTypeReferenceCounts,
  sanitizeSampleType,
} from '@/lib/sample-type-fields'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const SampleTypeId = Number(id)
  if (!Number.isInteger(SampleTypeId)) {
    return NextResponse.json({ success: false, error: 'Invalid sample type id' }, { status: 400 })
  }
  const row = await prisma.sampletype.findUnique({ where: { SampleTypeId, hospital_id: session.hospitalId } })
  if (!row) return NextResponse.json({ success: false, error: 'Sample type not found' }, { status: 404 })
  return NextResponse.json({ success: true, data: row })
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const SampleTypeId = Number(id)
  if (!Number.isInteger(SampleTypeId)) {
    return NextResponse.json({ success: false, error: 'Invalid sample type id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const parsed = sanitizeSampleType(body)
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  const { fields } = parsed

  try {
    const exists = await prisma.sampletype.findUnique({
      where: { SampleTypeId, hospital_id: session.hospitalId },
      select: { SampleTypeId: true },
    })
    if (!exists) return NextResponse.json({ success: false, error: 'Sample type not found' }, { status: 404 })

    const duplicate = await findDuplicateSampleType(fields.SampleType, session.hospitalId, SampleTypeId)
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Sample type "${fields.SampleType}" already exists` },
        { status: 409 }
      )
    }

    // Colour stays untouched when the client omits it, so a rename cannot
    // silently clear the tube colour.
    const data: { SampleType: string; Colour?: string | null } = { SampleType: fields.SampleType }
    if (fields.Colour !== undefined) data.Colour = fields.Colour

    const row = await prisma.sampletype.update({ where: { SampleTypeId, hospital_id: session.hospitalId }, data })
    return NextResponse.json({
      success: true,
      data: row,
      message: 'Sample type updated successfully',
    })
  } catch (e) {
    console.error('sample type update error:', e)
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
  const SampleTypeId = Number(id)
  if (!Number.isInteger(SampleTypeId)) {
    return NextResponse.json({ success: false, error: 'Invalid sample type id' }, { status: 400 })
  }

  try {
    const exists = await prisma.sampletype.findUnique({
      where: { SampleTypeId, hospital_id: session.hospitalId },
      select: { SampleTypeId: true, SampleType: true },
    })
    if (!exists) return NextResponse.json({ success: false, error: 'Sample type not found' }, { status: 404 })

    // Lab orders in test and barcodeseq point at a SampleTypeId with no foreign
    // key, so deleting anyway would leave them referencing nothing.
    const refs = await sampleTypeReferenceCounts(SampleTypeId, session.hospitalId)
    if (refs.test > 0 || refs.barcodeseq > 0) {
      const parts = [
        refs.test > 0 ? `${refs.test} lab test(s)` : null,
        refs.barcodeseq > 0 ? `${refs.barcodeseq} barcode sequence(s)` : null,
      ].filter(Boolean)
      return NextResponse.json(
        {
          success: false,
          error: `"${exists.SampleType}" is used by ${parts.join(' and ')}. Reassign those records before deleting it.`,
          references: refs,
        },
        { status: 409 }
      )
    }

    await prisma.sampletype.delete({ where: { SampleTypeId, hospital_id: session.hospitalId } })
    return NextResponse.json({ success: true, message: 'Sample type deleted successfully' })
  } catch (e) {
    console.error('sample type delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
